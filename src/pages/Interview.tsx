import { useState, useRef, useEffect } from "react";
import * as tf from '@tensorflow/tfjs';
import * as faceLandmarksDetection from '@tensorflow-models/face-landmarks-detection';
import '@tensorflow/tfjs-backend-webgl';
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Bot, Mic, Video, MicOff, VideoOff, MessageSquare } from "lucide-react";
import { useNavigate, useLocation } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { roles, questionBank, RoleKey } from "@/lib/questionBank";
import { analyzeText } from "@/lib/nlp";

type BackendSummary = {
  candidate_name: string;
  answered_questions: number;
  correct: number;
  wrong: number;
  unanswered: number;
  total_score: number;
  percentage: number;
  status: string;
} | null;

const Interview = () => {
  const navigate = useNavigate();
  const location = useLocation() as { state?: { role?: RoleKey } } as any;
  const { toast } = useToast();
  const [isInterviewStarted, setIsInterviewStarted] = useState(false);
  const [isMicOn, setIsMicOn] = useState(false);
  const [isVideoOn, setIsVideoOn] = useState(false);
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [aiSpeaking, setAiSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [userResponse, setUserResponse] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const speechSynthRef = useRef<SpeechSynthesisUtterance | null>(null);
  const recognitionRef = useRef<any>(null);
  const transcriptBufferRef = useRef<string>("");
  const [selectedRole, setSelectedRole] = useState<RoleKey>(roles[0]);
  const lockedRoleRef = useRef<RoleKey | null>(null);
  const activeRole: RoleKey = (lockedRoleRef.current ?? selectedRole) as RoleKey;
  const questions = questionBank[activeRole];
  const responsesRef = useRef<{ index: number; question: string; answer: string }[]>([]);
  const transitioningRef = useRef<boolean>(false);
  const currentQuestionRef = useRef<number>(0);
  const lastSpokenIndexRef = useRef<number | null>(null);
  const endedRef = useRef<boolean>(false);
  const tabSwitchesRef = useRef<string[]>([]);
  const faceDetectorRef = useRef<any>(null);
  const [faceCount, setFaceCount] = useState<number>(0);
  const multiPersonEventsRef = useRef<string[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const noiseIntervalRef = useRef<number | null>(null);
  const noiseEventsRef = useRef<string[]>([]);
  const answerStartRef = useRef<number | null>(null);
  const [nlp, setNlp] = useState({ sentiment: 0, fillerCount: 0, fillerRatio: 0, wpm: 0, keywordCoverage: 0, topKeywords: [] as string[] });
  const lastNlpAtRef = useRef<number>(0);
  const speakTimerRef = useRef<number | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const [backendSummary, setBackendSummary] = useState<BackendSummary>(null);

  const evaluateAnswer = async (question: string, answer: string): Promise<boolean | null> => {
    try {
      const res = await fetch("/api/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, answer, sessionId: sessionIdRef.current ?? undefined }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (data?.summary) {
        setBackendSummary(data.summary as BackendSummary);
        try {
          const raw = sessionStorage.getItem("interviewSession");
          const parsed = raw ? JSON.parse(raw) : {};
          parsed.backendSummary = data.summary;
          if (sessionIdRef.current) parsed.sessionId = sessionIdRef.current;
          sessionStorage.setItem("interviewSession", JSON.stringify(parsed));
        } catch {}
      }
      return !!data?.correct;
    } catch {
      return null;
    }
  };


  // Function to make AI speak using browser's speech synthesis
  const speakQuestion = (text: string) => {
    if (endedRef.current) return;
    // Cancel any ongoing speech
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.9;
    utterance.pitch = 1;
    utterance.volume = 1;
    
    // Select a voice (prefer female voice for professional tone)
    const voices = window.speechSynthesis.getVoices();
    const preferredVoice = voices.find(voice => 
      voice.name.includes('Google US English') || 
      voice.name.includes('Microsoft Zira') ||
      voice.name.includes('Samantha')
    );
    if (preferredVoice) {
      utterance.voice = preferredVoice;
    }

    utterance.onstart = () => {
      if (endedRef.current) {
        try { window.speechSynthesis.cancel(); } catch {}
        return;
      }
      setAiSpeaking(true);
    };

    utterance.onend = () => {
      setAiSpeaking(false);
      transitioningRef.current = false; // allow next transitions again once speech finished
      if (endedRef.current) return;
      setIsListening(true);
      setUserResponse("");
      toast({
        title: "Your Turn",
        description: "Please answer the question using your microphone",
      });
      startRecognition();
    };

    utterance.onerror = (event) => {
      console.error('Speech synthesis error:', event);
      setAiSpeaking(false);
      transitioningRef.current = false;
    };

    speechSynthRef.current = utterance;
    if (!endedRef.current) {
      window.speechSynthesis.speak(utterance);
    }
  };

  // Clear any pending speak timer when conditions change
  useEffect(() => {
    return () => {
      if (speakTimerRef.current) {
        window.clearTimeout(speakTimerRef.current);
        speakTimerRef.current = null;
      }
    };
  }, []);

  // Proctoring: detect tab switches via visibility change and window blur
  useEffect(() => {
    if (!isInterviewStarted) return;
    const onHidden = () => {
      const ts = new Date().toLocaleTimeString();
      tabSwitchesRef.current.push(ts);
    };
    const onVisibility = () => {
      if (document.hidden) onHidden();
    };
    const onBlur = () => onHidden();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
    };
  }, [isInterviewStarted]);

  // Reset progress when role changes before interview starts
  useEffect(() => {
    if (!isInterviewStarted) {
      setCurrentQuestion(0);
      setUserResponse("");
      responsesRef.current = [];
    }
  }, [selectedRole, isInterviewStarted]);

  // Keep a ref in sync with currentQuestion to avoid stale values in timeouts
  useEffect(() => {
    currentQuestionRef.current = currentQuestion;
  }, [currentQuestion]);

  // Initialize role from router state if available and valid
  useEffect(() => {
    if (isInterviewStarted) return;
    const incoming = (location?.state as any)?.role as RoleKey | undefined;
    if (incoming && roles.includes(incoming)) {
      setSelectedRole(incoming);
    }
  }, [location, isInterviewStarted]);

  // Face detection using motion detection as a fallback
  useEffect(() => {
    if (!isInterviewStarted) return;
    
    let isMounted = true;
    let animationFrameId: number;
    let lastFrame: ImageData | null = null;
    let faceCount = 1; // Default to 1 face
    
    const detectMotion = async () => {
      if (!isMounted || !videoRef.current) {
        return;
      }
      
      try {
        // Check if video is ready
        if (videoRef.current.readyState < 2) {
          animationFrameId = requestAnimationFrame(detectMotion);
          return;
        }
        
        // Create canvas for processing
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        
        // Set canvas dimensions to match video
        canvas.width = videoRef.current.videoWidth;
        canvas.height = videoRef.current.videoHeight;
        
        // Draw current video frame to canvas
        ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
        const currentFrame = ctx.getImageData(0, 0, canvas.width, canvas.height);
        
        if (lastFrame) {
          // Simple motion detection by comparing frames
          const diff = frameDifference(lastFrame, currentFrame, canvas.width, canvas.height);
          
          // Adjust this threshold based on testing
          const motionThreshold = 30;
          
          // If significant motion is detected, assume multiple people
          const newFaceCount = diff > motionThreshold ? 2 : 1;
          
          if (faceCount !== newFaceCount) {
            faceCount = newFaceCount;
            setFaceCount(faceCount);
            
            if (faceCount > 1) {
              const ts = new Date().toLocaleTimeString();
              const last = multiPersonEventsRef.current[multiPersonEventsRef.current.length - 1];
              if (last !== ts) {
                multiPersonEventsRef.current.push(ts);
                console.log('Multiple persons detected at:', ts);
              }
            }
          }
        }
        
        // Store current frame for next comparison
        lastFrame = currentFrame;
        
      } catch (error) {
        console.error('Error in motion detection:', error);
      } finally {
        // Continue detection loop
        if (isMounted) {
          animationFrameId = requestAnimationFrame(detectMotion);
        }
      }
    };
    
    // Helper function to calculate difference between frames
    const frameDifference = (frame1: ImageData, frame2: ImageData, width: number, height: number) => {
      let diff = 0;
      const data1 = frame1.data;
      const data2 = frame2.data;
      
      // Compare pixel data
      for (let i = 0; i < data1.length; i += 4) {
        // Simple grayscale difference
        const gray1 = (data1[i] + data1[i + 1] + data1[i + 2]) / 3;
        const gray2 = (data2[i] + data2[i + 1] + data2[i + 2]) / 3;
        diff += Math.abs(gray1 - gray2);
      }
      
      // Normalize by number of pixels
      return diff / (width * height);
    };
    
    // Start detection
    detectMotion();
    
    // Cleanup function
    return () => {
      isMounted = false;
      if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
      }
    };
  }, [isInterviewStarted]);

  // Proctoring: background noise detection via Web Audio API RMS threshold
  useEffect(() => {
    if (!isInterviewStarted) return;
    const setup = async () => {
      try {
        if (!streamRef.current) return;
        const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
        audioCtxRef.current = audioCtx;
        const source = audioCtx.createMediaStreamSource(streamRef.current);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 2048;
        analyserRef.current = analyser;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const checkNoise = () => {
          if (!analyserRef.current) return;
          analyserRef.current.getByteTimeDomainData(data);
          // Compute RMS (0..1)
          let sum = 0;
          for (let i = 0; i < data.length; i++) {
            const v = (data[i] - 128) / 128;
            sum += v * v;
          }
          const rms = Math.sqrt(sum / data.length);
          // Heuristic: consider background noise when RMS consistently above ~0.08
          if (rms > 0.08) {
            const ts = new Date().toLocaleTimeString();
            const last = noiseEventsRef.current[noiseEventsRef.current.length - 1];
            if (last !== ts) noiseEventsRef.current.push(ts);
          }
        };
        const id = window.setInterval(checkNoise, 2500);
        noiseIntervalRef.current = id as unknown as number;
      } catch {
        // ignore
      }
    };
    setup();
    return () => {
      if (noiseIntervalRef.current) {
        window.clearInterval(noiseIntervalRef.current as unknown as number);
        noiseIntervalRef.current = null;
      }
      if (audioCtxRef.current) {
        try { audioCtxRef.current.close(); } catch {}
        audioCtxRef.current = null;
      }
      analyserRef.current = null;
    };
  }, [isInterviewStarted]);

  // Load voices when available
  useEffect(() => {
    const loadVoices = () => {
      window.speechSynthesis.getVoices();
    };
    
    loadVoices();
    if (window.speechSynthesis.onvoiceschanged !== undefined) {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
  }, []);

  const startInterview = async () => {
    try {
      console.log("Requesting camera and microphone access...");
      
      // Request microphone and camera permissions with specific constraints
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
        },
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: "user"
        },
      });

      console.log("Stream obtained:", stream);
      console.log("Video tracks:", stream.getVideoTracks());
      
      streamRef.current = stream;
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onloadedmetadata = () => {
          console.log("Video metadata loaded");
          videoRef.current?.play().catch(e => {
            console.error("Error playing video:", e);
          });
        };
      }

      // lock role for this session
      lockedRoleRef.current = selectedRole;
      console.log("Locked role:", lockedRoleRef.current);
      console.log("First question:", questionBank[lockedRoleRef.current as RoleKey][0]);
      endedRef.current = false;
      setIsMicOn(true);
      setIsVideoOn(true);
      // Start backend scoring session
      try {
        const candidateName = (() => { try { return sessionStorage.getItem("candidateName") || "Unknown"; } catch { return "Unknown"; } })();
        const resp = await fetch("/api/session/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            candidate_name: candidateName,
            total_questions: questions.length,
            max_score_per_question: 4,
            threshold: 70,
          }),
        });
        if (resp.ok) {
          const json = await resp.json();
          sessionIdRef.current = json.sessionId as string;
          try {
            const raw = sessionStorage.getItem("interviewSession");
            const parsed = raw ? JSON.parse(raw) : {};
            parsed.sessionId = sessionIdRef.current;
            sessionStorage.setItem("interviewSession", JSON.stringify(parsed));
          } catch {}
        }
      } catch {}
      setIsInterviewStarted(true);

      toast({
        title: "Interview Started",
        description: `Role: ${lockedRoleRef.current}. Starting with: "${questionBank[lockedRoleRef.current as RoleKey][0]}"`,
      });
      // Speak first question explicitly (slight delay for UX)
      if (speakTimerRef.current) { window.clearTimeout(speakTimerRef.current); speakTimerRef.current = null; }
      speakTimerRef.current = window.setTimeout(() => {
        toast({ title: "AI Interviewer Speaking", description: "Listen carefully to the question..." });
        speakQuestion(questions[0]);
      }, 1000) as unknown as number;
    } catch (error) {
      console.error("Media access error:", error);
      toast({
        title: "Permission Required",
        description: "Please allow camera and microphone access to proceed with the interview.",
        variant: "destructive",
      });
    }
  };

  const startRecognition = async () => {
    try {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (!SpeechRecognition) {
        toast({
          title: "Speech-to-Text Unavailable",
          description: "Your browser does not support speech recognition.",
          variant: "destructive",
        });
        setIsListening(false);
        return;
      }
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.lang = "en-US";
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      recognition.onresult = (event: any) => {
        let finalText = transcriptBufferRef.current || "";
        let interimText = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          if (res.isFinal) {
            finalText += res[0].transcript + " ";
          } else {
            interimText += res[0].transcript;
          }
        }
        transcriptBufferRef.current = finalText;
        const combined = (finalText + interimText).trim();
        setUserResponse(combined);
        const startedAt = answerStartRef.current ?? null;
        const now = Date.now();
        const elapsedSeconds = startedAt ? Math.max(0, (now - startedAt) / 1000) : 0;
        // Throttle NLP updates to at most every 250ms
        if (now - lastNlpAtRef.current > 250) {
          lastNlpAtRef.current = now;
          try {
            const metrics = analyzeText(combined, questions[currentQuestion], elapsedSeconds);
            setNlp(metrics);
          } catch {}
        }
      };

      recognition.onstart = () => {
        setIsListening(true);
        transcriptBufferRef.current = "";
        answerStartRef.current = Date.now();
        setNlp({ sentiment: 0, fillerCount: 0, fillerRatio: 0, wpm: 0, keywordCoverage: 0, topKeywords: [] });
      };

      recognition.onend = () => {
        setIsListening(false);
        // persist this answer for the current question
        const answer = (transcriptBufferRef.current || "").trim();
        const idx = currentQuestionRef.current;
        const existingIdx = responsesRef.current.findIndex(r => r.index === idx);
        const endedAt = Date.now();
        const elapsedSeconds = answerStartRef.current ? Math.max(0, (endedAt - answerStartRef.current) / 1000) : 0;
        let finalMetrics = nlp;
        try {
          finalMetrics = analyzeText(answer, questions[idx], elapsedSeconds);
        } catch {}
        const entry = { index: idx, question: questions[idx], answer, nlp: finalMetrics } as any;
        if (existingIdx >= 0) {
          responsesRef.current[existingIdx] = entry;
        } else {
          responsesRef.current.push(entry);
        }
        if (answer.length > 0) {
          toast({
            title: "Response Recorded",
            description: "Processing your answer...",
          });
        }
        // Save partial session so Results has up-to-date answers
        try {
          const payload = {
            role: activeRole,
            totalQuestions: questions.length,
            questions,
            responses: responsesRef.current,
            proctoring: {
              tabSwitches: tabSwitchesRef.current,
              multiPerson: multiPersonEventsRef.current,
              noise: noiseEventsRef.current,
              faceCountLast: faceCount,
            },
            candidateName: (() => { try { return sessionStorage.getItem("candidateName") || "Unknown"; } catch { return "Unknown"; } })(),
            lastSavedAt: new Date().toISOString(),
          };
          sessionStorage.setItem("interviewSession", JSON.stringify(payload));
        } catch {}

        if (answer.length > 0) {
          (async () => {
            const correct = await evaluateAnswer(questions[idx], answer);
            if (correct !== null) {
              const i = responsesRef.current.findIndex(r => r.index === idx);
              if (i >= 0) {
                (responsesRef.current[i] as any).backendCorrect = correct;
              }
              try {
                const payload = {
                  role: activeRole,
                  totalQuestions: questions.length,
                  questions,
                  responses: responsesRef.current,
                  proctoring: {
                    tabSwitches: tabSwitchesRef.current,
                    multiPerson: multiPersonEventsRef.current,
                    noise: noiseEventsRef.current,
                    faceCountLast: faceCount,
                  },
                  candidateName: (() => { try { return sessionStorage.getItem("candidateName") || "Unknown"; } catch { return "Unknown"; } })(),
                  lastSavedAt: new Date().toISOString(),
                };
                sessionStorage.setItem("interviewSession", JSON.stringify(payload));
              } catch {}
            }
          })();
        }
        setTimeout(() => {
          // clear transcript for next question
          setUserResponse("");
          transcriptBufferRef.current = "";
          handleNextQuestion();
        }, 800);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
    }
  };

  const toggleMic = () => {
    if (streamRef.current) {
      const audioTracks = streamRef.current.getAudioTracks();
      audioTracks.forEach(track => {
        track.enabled = !isMicOn;
      });
    }
    setIsMicOn(!isMicOn);
    toast({
      title: isMicOn ? "Microphone Off" : "Microphone On",
      description: isMicOn ? "Your microphone has been muted" : "Your microphone is now active",
    });
  };

  const toggleVideo = () => {
    if (streamRef.current) {
      const videoTracks = streamRef.current.getVideoTracks();
      videoTracks.forEach(track => {
        track.enabled = !track.enabled;
      });
    }
    setIsVideoOn(!isVideoOn);
  };

  const handleNextQuestion = () => {
    if (transitioningRef.current) return; // guard against double-advance
    if (endedRef.current) return;
    transitioningRef.current = true;
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch {}
    }
    setIsListening(false);
    setUserResponse("");
    
    if (!endedRef.current && currentQuestionRef.current < questions.length - 1) {
      const nextIdx = Math.min(currentQuestionRef.current + 1, questions.length - 1);
      setCurrentQuestion((prev) => Math.min(prev + 1, questions.length - 1));
      toast({
        title: "Moving to Next Question",
        description: `Question ${nextIdx + 1} of ${questions.length}`,
      });
      // Speak next question explicitly (cancel any pending)
      if (speakTimerRef.current) { window.clearTimeout(speakTimerRef.current); speakTimerRef.current = null; }
      speakTimerRef.current = window.setTimeout(() => {
        if (endedRef.current) { transitioningRef.current = false; return; }
        toast({ title: "AI Interviewer Speaking", description: "Listen carefully to the question..." });
        // Cancel any ongoing TTS before speaking the next question
        try { window.speechSynthesis.cancel(); } catch {}
        // Prevent duplicate replay of the same index
        if (lastSpokenIndexRef.current !== nextIdx) {
          lastSpokenIndexRef.current = nextIdx;
          if (!endedRef.current) speakQuestion(questions[nextIdx]);
        } else {
          transitioningRef.current = false; // release guard if we skip
        }
      }, 800) as unknown as number;
    } else {
      endInterview();
    }
  };

  const simulateResponse = () => {
    // Simulate user finishing their answer
    setUserResponse("I have experience in Python development...");
    
    setTimeout(() => {
      toast({
        title: "Response Recorded",
        description: "AI is processing your answer...",
      });
      
      setTimeout(() => {
        handleNextQuestion();
      }, 2000);
    }, 3000);
  };

  const endInterview = async () => {
    // Stop speech synthesis
    window.speechSynthesis.cancel();
    transitioningRef.current = false;
    endedRef.current = true;
    if (speakTimerRef.current) { window.clearTimeout(speakTimerRef.current); speakTimerRef.current = null; }
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch {}
    }
    // If user was answering, flush the current transcript as the final answer for this question
    try {
      const answer = (transcriptBufferRef.current || "").trim();
      if (answer.length > 0) {
        const idx = currentQuestionRef.current;
        const endedAt = Date.now();
        const elapsedSeconds = answerStartRef.current ? Math.max(0, (endedAt - answerStartRef.current) / 1000) : 0;
        let finalMetrics = nlp;
        try {
          finalMetrics = analyzeText(answer, questions[idx], elapsedSeconds);
        } catch {}
        const entry = { index: idx, question: questions[idx], answer, nlp: finalMetrics } as any;
        const existingIdx = responsesRef.current.findIndex(r => r.index === idx);
        if (existingIdx >= 0) {
          responsesRef.current[existingIdx] = entry;
        } else {
          responsesRef.current.push(entry);
        }

        (async () => {
          const correct = await evaluateAnswer(questions[idx], answer);
          if (correct !== null) {
            const i = responsesRef.current.findIndex(r => r.index === idx);
            if (i >= 0) {
              (responsesRef.current[i] as any).backendCorrect = correct;
            }
            try {
              const payload = {
                role: activeRole,
                totalQuestions: questions.length,
                questions,
                responses: responsesRef.current,
                proctoring: {
                  tabSwitches: tabSwitchesRef.current,
                  multiPerson: multiPersonEventsRef.current,
                  noise: noiseEventsRef.current,
                  faceCountLast: faceCount,
                },
                candidateName: (() => { try { return sessionStorage.getItem("candidateName") || "Unknown"; } catch { return "Unknown"; } })(),
                endedAt: new Date().toISOString(),
              };
              sessionStorage.setItem("interviewSession", JSON.stringify(payload));
            } catch {}
          }
        })();
      }
    } catch {}
    
    // Stop all media tracks
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => {
        track.stop();
        console.log("Stopped track:", track.kind);
      });
    }
    // Save session to sessionStorage for Results page consumption
    try {
      const payload = {
        role: activeRole,
        totalQuestions: questions.length,
        questions,
        responses: responsesRef.current,
        proctoring: {
          tabSwitches: tabSwitchesRef.current,
          multiPerson: multiPersonEventsRef.current,
          noise: noiseEventsRef.current,
          faceCountLast: faceCount,
        },
        candidateName: (() => { try { return sessionStorage.getItem("candidateName") || "Unknown"; } catch { return "Unknown"; } })(),
        endedAt: new Date().toISOString(),
        sessionId: sessionIdRef.current,
        backendSummary,
      };
      sessionStorage.setItem("interviewSession", JSON.stringify(payload));
      // Append to localStorage history for Admin dashboard
      try {
        const raw = localStorage.getItem("interviewHistory");
        const arr = raw ? JSON.parse(raw) : [];
        arr.push(payload);
        localStorage.setItem("interviewHistory", JSON.stringify(arr));
      } catch {}
    } catch {}
    // Finalize backend session for a definitive summary
    try {
      if (sessionIdRef.current) {
        const resp = await fetch("/api/session/finalize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId: sessionIdRef.current }),
        });
        if (resp.ok) {
          const json = await resp.json();
          setBackendSummary(json.summary as BackendSummary);
          try {
            const raw = sessionStorage.getItem("interviewSession");
            const parsed = raw ? JSON.parse(raw) : {};
            parsed.backendSummary = json.summary;
            sessionStorage.setItem("interviewSession", JSON.stringify(parsed));
          } catch {}
        }
      }
    } catch {}
    navigate("/results");
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      window.speechSynthesis.cancel();
      if (speakTimerRef.current) { window.clearTimeout(speakTimerRef.current); speakTimerRef.current = null; }
      if (recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch {}
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  return (
    <div className="min-h-screen bg-gradient-light p-4">
      <div className="container mx-auto max-w-6xl">
        {/* Header */}
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-primary-dark">Technical Interview</h1>
            <p className="text-muted-foreground">Role: {activeRole}</p>
          </div>
          <div className="text-right">
            <p className="text-sm text-muted-foreground">Question {currentQuestion + 1} of {questions.length}</p>
          </div>
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          {/* AI Interviewer */}
          <Card className="lg:col-span-1 p-6 shadow-medium">
            <div className="text-center">
              <div className={`inline-block p-8 rounded-full bg-gradient-primary mb-4 transition-all ${
                aiSpeaking ? 'animate-pulse-slow scale-110' : isListening ? 'animate-pulse' : 'animate-float'
              }`}>
                <Bot className="w-20 h-20 text-white" />
              </div>
              <h2 className="text-xl font-semibold text-card-foreground mb-2">AI Interviewer</h2>
              <div className="mb-4">
                {aiSpeaking && (
                  <div className="inline-flex items-center gap-2 px-4 py-2 bg-primary/10 rounded-full">
                    <div className="flex gap-1">
                      <div className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                      <div className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                      <div className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
                    </div>
                    <span className="text-sm font-medium text-primary">Speaking...</span>
                  </div>
                )}
                {isListening && !aiSpeaking && (
                  <div className="inline-flex items-center gap-2 px-4 py-2 bg-green-50 rounded-full">
                    <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                    <span className="text-sm font-medium text-green-700">Listening to you...</span>
                  </div>
                )}
                {!aiSpeaking && !isListening && isInterviewStarted && (
                  <span className="text-sm text-muted-foreground">Ready</span>
                )}
              </div>
              {isInterviewStarted && (
                <div className="mt-6 p-4 bg-secondary rounded-lg text-left">
                  <div className="flex items-start gap-3 mb-3">
                    <MessageSquare className="w-5 h-5 text-primary flex-shrink-0 mt-1" />
                    <div className="flex-1">
                      <p className="text-xs text-muted-foreground mb-1">Current Question:</p>
                      <p className="text-sm text-card-foreground font-medium leading-relaxed">
                        {questions[currentQuestion]}
                      </p>
                    </div>
                  </div>
                  {isListening && (
                    <div className="space-y-2 mt-2">
                      <div className="text-xs text-muted-foreground">Your answer (speech-to-text):</div>
                      <div className="p-3 bg-background rounded border text-sm min-h-[60px]">{userResponse || "Listening..."}</div>
                      <Button onClick={() => { try { recognitionRef.current?.stop(); } catch {} }} size="sm" className="w-full mt-2" variant="outline">
                        Stop Listening
                      </Button>
                      <div className="grid grid-cols-2 gap-2 text-xs mt-2">
                        <div className="p-2 bg-background rounded border">
                          <div className="text-muted-foreground">Sentiment</div>
                          <div className="font-medium">{nlp.sentiment.toFixed(2)}</div>
                        </div>
                        <div className="p-2 bg-background rounded border">
                          <div className="text-muted-foreground">Fillers</div>
                          <div className="font-medium">{nlp.fillerCount} ({Math.round(nlp.fillerRatio*100)}%)</div>
                        </div>
                        <div className="p-2 bg-background rounded border">
                          <div className="text-muted-foreground">WPM</div>
                          <div className="font-medium">{nlp.wpm}</div>
                        </div>
                        <div className="p-2 bg-background rounded border">
                          <div className="text-muted-foreground">Keyword Coverage</div>
                          <div className="font-medium">{Math.round(nlp.keywordCoverage*100)}%</div>
                        </div>
                        <div className="col-span-2 p-2 bg-background rounded border">
                          <div className="text-muted-foreground">Top Keywords</div>
                          <div className="font-medium truncate">{nlp.topKeywords.join(", ") || "-"}</div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </Card>

          {/* Video & Controls */}
          <Card className="lg:col-span-2 p-6 shadow-medium">
            <div className="space-y-4">
              {/* Video Preview */}
              <div className="relative aspect-video bg-primary-dark rounded-lg overflow-hidden shadow-medium">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                  style={{ display: isInterviewStarted && isVideoOn ? 'block' : 'none' }}
                />
                
                {!isInterviewStarted && (
                  <div className="absolute inset-0 flex items-center justify-center bg-gradient-primary">
                    <div className="text-center">
                      <Video className="w-16 h-16 text-white/50 mx-auto mb-4" />
                      <p className="text-white/90 text-lg font-medium">Camera Preview</p>
                      <p className="text-white/70 text-sm mt-2">Start interview to enable camera</p>
                    </div>
                  </div>
                )}
                
                {isInterviewStarted && !isVideoOn && (
                  <div className="absolute inset-0 bg-primary-dark flex items-center justify-center">
                    <div className="text-center">
                      <VideoOff className="w-16 h-16 text-white/50 mx-auto mb-2" />
                      <p className="text-white/70 text-sm">Camera is off</p>
                    </div>
                  </div>
                )}
                
                {/* Proctoring Indicators */}
                {isInterviewStarted && isVideoOn && (
                  <div className="absolute top-4 left-4 space-y-2">
                    <div className="flex items-center gap-2 bg-card/90 backdrop-blur px-3 py-2 rounded-full text-sm shadow-soft">
                      <div className={`w-2 h-2 rounded-full ${faceCount > 0 ? 'bg-green-500 animate-pulse' : 'bg-yellow-500'}`}></div>
                      <span className="text-card-foreground font-medium">{faceCount > 0 ? `Faces: ${faceCount}` : 'No Face Detected'}</span>
                    </div>
                    <div className="flex items-center gap-2 bg-card/90 backdrop-blur px-3 py-2 rounded-full text-sm shadow-soft">
                      <div className={`w-2 h-2 rounded-full ${
                        faceCount > 1 ? 'bg-red-500' : 'bg-green-500'
                      }`}></div>
                      <span className="text-card-foreground font-medium">
                        {faceCount > 1 ? 'Multiple Persons Detected' : 'Single Person'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 bg-card/90 backdrop-blur px-3 py-2 rounded-full text-sm shadow-soft">
                      <div className={`w-2 h-2 rounded-full ${tabSwitchesRef.current.length ? 'bg-yellow-500' : 'bg-green-500'}`}></div>
                      <span className="text-card-foreground font-medium">
                        {tabSwitchesRef.current.length ? `Tab Switches: ${tabSwitchesRef.current.length}` : 'No Tab Switch'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 bg-card/90 backdrop-blur px-3 py-2 rounded-full text-sm shadow-soft">
                      <div className={`w-2 h-2 rounded-full ${noiseEventsRef.current.length ? 'bg-yellow-500' : 'bg-green-500'}`}></div>
                      <span className="text-card-foreground font-medium">{noiseEventsRef.current.length ? `Background Noise` : 'Quiet Environment'}</span>
                    </div>
                  </div>
                )}
                
                {/* Recording Indicator */}
                {isInterviewStarted && (
                  <div className="absolute top-4 right-4">
                    <div className="flex items-center gap-2 bg-red-500/90 backdrop-blur px-3 py-2 rounded-full text-sm shadow-soft">
                      <div className="w-2 h-2 rounded-full bg-white animate-pulse"></div>
                      <span className="text-white font-medium">Recording</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Controls */}
              <div className="flex justify-center gap-4">
                {!isInterviewStarted ? (
                  <Button onClick={startInterview} size="lg" className="bg-gradient-primary shadow-medium">
                    <Video className="w-5 h-5 mr-2" />
                    Start Interview
                  </Button>
                ) : (
                  <>
                    <Button onClick={toggleMic} variant={isMicOn ? "default" : "destructive"} size="lg">
                      {isMicOn ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
                    </Button>
                    <Button onClick={toggleVideo} variant={isVideoOn ? "default" : "secondary"} size="lg">
                      {isVideoOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
                    </Button>
                    <Button onClick={endInterview} variant="destructive" size="lg">
                      End Interview
                    </Button>
                  </>
                )}
              </div>

              {/* Instructions */}
              {!isInterviewStarted && (
                <Card className="p-4 bg-secondary">
                  <h3 className="font-semibold text-card-foreground mb-2">Before You Start:</h3>
                  <ul className="text-sm text-muted-foreground space-y-1">
                    <li>• Ensure you're in a quiet, well-lit room</li>
                    <li>• Check your camera and microphone</li>
                    <li>• Stay focused - tab switching is monitored</li>
                    <li>• Answer questions clearly and honestly</li>
                  </ul>
                  <div className="mt-4">
                    <div className="mb-2 text-sm text-card-foreground">Select Role</div>
                    <Select value={selectedRole} onValueChange={(v) => { if (isInterviewStarted) return; setSelectedRole(v as RoleKey); }}>
                      <SelectTrigger className="w-full" disabled={isInterviewStarted}>
                        <SelectValue placeholder="Select a role" />
                      </SelectTrigger>
                      <SelectContent>
                        {roles.map((r) => (
                          <SelectItem key={r} value={r}>{r}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </Card>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default Interview;
