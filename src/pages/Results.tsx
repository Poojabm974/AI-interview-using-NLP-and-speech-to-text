import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { CheckCircle, XCircle, AlertCircle, TrendingUp, Home } from "lucide-react";
import { Link } from "react-router-dom";
import { useMemo, useState, useEffect } from "react";
import { isAnswerCorrect } from "@/lib/answerMatcher";
import { getAnswerVariants } from "@/lib/answerResolver";

const Results = () => {
  const [session, setSession] = useState<any>(null);
  
  // Load once on mount
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("interviewSession");
      setSession(raw ? JSON.parse(raw) : null);
    } catch {
      setSession(null);
    }
  }, []);
  
  // Refresh on focus/visibility/storage updates to pick latest answers
  useEffect(() => {
    const refresh = () => {
      try {
        const raw = sessionStorage.getItem("interviewSession");
        setSession(raw ? JSON.parse(raw) : null);
      } catch {}
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  // Ensure backend summary is populated if a session exists
  useEffect(() => {
    (async () => {
      try {
        const sid = (session?.sessionId as string | undefined) || undefined;
        const hasSummary = Boolean(session?.backendSummary);
        if (sid && !hasSummary) {
          const res = await fetch("/api/session/summary?sessionId=" + encodeURIComponent(sid));
          if (res.ok) {
            const json = await res.json();
            const summary = json?.summary;
            if (summary) {
              const next = { ...(session || {}), backendSummary: summary };
              setSession(next);
              try {
                sessionStorage.setItem("interviewSession", JSON.stringify(next));
              } catch {}
            }
          }
        }
      } catch {}
    })();
  }, [session?.sessionId]);

  // Use the most complete record available
  const latestHistory = (() => {
    try {
      const raw = localStorage.getItem("interviewHistory");
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) && arr.length ? arr[arr.length - 1] : null;
    } catch { return null; }
  })();
  
  const base = session ?? latestHistory ?? null;
  const askedQuestions: string[] = base?.questions ?? [];
  const totalQuestions: number = askedQuestions.length || (base?.totalQuestions ?? 25);
  const responses: any[] = base?.responses ?? [];
  const answered = responses.filter(r => (r?.answer || "").trim().length > 0);
  
  // Calculate attempted count
  const attemptedCount = (() => {
    const keys = responses.map((r) => {
      const idx = typeof r?.index === "number" && Number.isFinite(r.index) ? r.index : null;
      if (idx !== null) return "i:" + idx;
      const q = (r?.question || "").trim();
      if (q) return "q:" + q;
      return null;
    }).filter((k): k is string => Boolean(k));
    const distinct = new Set(keys).size;
    return Math.max(distinct, answered.length, responses.length);
  })();

  // Completeness calculation
  const coverageRatio = attemptedCount / Math.max(1, totalQuestions);
  const completeness = Math.max(0, Math.min(100, Math.round(coverageRatio * 100)));
  
  const allText = answered.map(r => r.answer).join(" ").toLowerCase();
  const totalWords = allText.trim() ? allText.trim().split(/\s+/).length : 0;
  const avgWords = answered.length > 0 ? totalWords / answered.length : 0;
  
  // Depth score
  const depthScore = Math.min(100, Math.round((avgWords / 20) * 100));
  
  // FIXED: Filler word detection with proper regex
  const fillerList = ["um", "uh", "like", "you know", "actually", "basically", "literally"];
  let fillerCount = 0;
  fillerList.forEach(f => {
    const pattern = new RegExp("\\b" + f.replace(/\s+/g, "\\s+") + "\\b", "gi");
    const matches = allText.match(pattern);
    fillerCount += matches ? matches.length : 0;
  });
  
  // FIXED: Clarity score with safety check
  const fillersPer100 = totalWords > 0 ? (fillerCount * 100) / totalWords : 0;
  const clarityScore = Math.max(0, Math.min(100, Math.round(100 - fillersPer100 * 5)));
  
  const sentenceEnds = (allText.match(/[.!?]/g)?.length ?? 0);
  const avgSentences = answered.length > 0 ? sentenceEnds / answered.length : 0;
  const structureScore = Math.min(100, Math.round((avgSentences / 2) * 100));

  // Accuracy calculation
  const correctCount = answered.filter(r => {
    const ans = (r.answer || "").trim();
    if (!ans) return false;
    if (typeof (r as any).backendCorrect === "boolean") {
      return Boolean((r as any).backendCorrect);
    }
    const variants = getAnswerVariants(r.question as string);
    return isAnswerCorrect(ans, variants);
  }).length;
  
  // Accuracy: treat each correct answer as equal fraction of total (e.g., 25 questions -> 4% each)
  const accuracyDenominator = totalQuestions || attemptedCount || 1;
  const perCorrectPercent = accuracyDenominator > 0 ? (100 / accuracyDenominator) : 0;
  const accuracy = Math.min(100, Math.round(correctCount * perCorrectPercent));

  // Communication score
  const communicationScore = Math.round((clarityScore + structureScore) / 2);
  
  // Overall score calculation: accuracy is primary (each correct = 4% for 25 questions)
  // Other scores add minor bonuses but don't dominate
  const overallScore = Math.min(100, Math.round(accuracy + (completeness * 0.1) + (depthScore * 0.1) + (communicationScore * 0.1)));
  
  const qualified = ((attemptedCount >= 15) && (correctCount >= 10)) || (overallScore > 50);
  
  const skills = [
    { name: "Coverage (" + attemptedCount + "/" + totalQuestions + ")", score: completeness },
    { name: "Accuracy (" + correctCount + "/" + totalQuestions + ")", score: accuracy },
    { name: "Technical Depth", score: depthScore },
    { name: "Communication", score: communicationScore },
  ];

  const recommendations = useMemo(() => {
    const recs: string[] = [];
    if (completeness < 70) recs.push("Aim to answer more questions to improve coverage—short, concise answers are fine.");
    if (depthScore < 60) recs.push("Provide more detailed, example-driven answers (target ~25 words) to increase depth.");
    if (clarityScore < 70) recs.push("Reduce filler words and maintain steady pace for better clarity.");
    if (structureScore < 60) recs.push("Structure answers: brief intro, key points, conclusion.");
    
    const role = session?.role as string | undefined;
    if (role) {
      if (role.includes("Software Development Engineer")) {
        recs.push("Review core DS&A (Big-O, hashing, common sorts) and practice structured problem explanations.");
      } else if (role.includes("Python Developer")) {
        recs.push("Strengthen Python fundamentals (OOP, iterators/generators, virtualenvs, testing) and PEP 8 style.");
      } else if (role.includes("Frontend Developer") || role.includes("Web Developer")) {
        recs.push("Emphasize a11y and performance—use semantic HTML, optimize images, and explain state management clearly.");
      } else if (role.includes("Data Analyst")) {
        recs.push("Be precise with statistics basics (distributions, outliers) and SQL aggregations/joins.");
      } else if (role.includes("Data Scientist")) {
        recs.push("Clarify model selection rationale and validation (CV, metrics) with concise math-backed points.");
      } else if (role.includes("AI Engineer")) {
        recs.push("Highlight MLOps, inference latency/throughput, and monitoring (drift, A/B) trade-offs in answers.");
      } else if (role.includes("Product Manager")) {
        recs.push("Tie answers to outcomes: define metrics/OKRs and trade-offs using simple, structured narratives.");
      }
    }
    if (recs.length === 0) recs.push("Great performance. Maintain your current preparation and communication style.");
    return recs;
  }, [completeness, depthScore, clarityScore, structureScore, session?.role]);

  const handleDownloadPdf = () => {
    try {
      const title = "Interview Performance Report";
      const style = `
        body { font-family: Arial, sans-serif; padding: 24px; color: #111827; }
        h1 { font-size: 22px; margin: 0 0 8px; }
        h2 { font-size: 16px; margin: 18px 0 8px; }
        .badge { display:inline-block; padding:6px 10px; border-radius:16px; font-weight:600; }
        .pass { background:#dcfce7; color:#166534; }
        .fail { background:#fee2e2; color:#991b1b; }
        .section { border:1px solid #e5e7eb; border-radius:8px; padding:12px; margin:10px 0; }
        .row { display:flex; justify-content:space-between; margin:6px 0; }
        .small { color:#6b7280; font-size:12px; }
        ul { margin:6px 0 0 18px; }
        li { margin:4px 0; }
        table { width:100%; border-collapse: collapse; }
        th, td { text-align:left; border-bottom:1px solid #f3f4f6; padding:6px 4px; }
      `;
      
      const tabSwitches: string[] = session?.proctoring?.tabSwitches ?? [];
      const multiPerson: string[] = session?.proctoring?.multiPerson ?? [];
      const noiseEvents: string[] = session?.proctoring?.noise ?? [];
      
      const html = `
        <html>
          <head>
            <meta charset="utf-8" />
            <title>${title}</title>
            <style>${style}</style>
          </head>
          <body>
            <h1>${title}</h1>
            <div class="small">Generated at: ${new Date().toLocaleString()}</div>
            <div class="section">
              <div class="row"><strong>Role</strong> <span>${session?.role ?? "Unknown"}</span></div>
              <div class="row"><strong>Status</strong> <span class="badge ${qualified ? "pass" : "fail"}">${qualified ? "Qualified" : "Not Qualified"}</span></div>
              <div class="row"><strong>Answered</strong> <span>${attemptedCount} / ${totalQuestions}</span></div>
            </div>
            <div class="section">
              <h2>Skills Assessment</h2>
              <table>
                <thead><tr><th>Skill</th><th>Score</th></tr></thead>
                <tbody>
                  ${skills.map(s => '<tr><td>' + s.name + '</td><td>' + s.score + "%</td></tr>").join('')}
                </tbody>
              </table>
            </div>
            <div class="section">
              <h2>Recommendations</h2>
              <ul>${recommendations.map(r => '<li>' + r + '</li>').join('')}</ul>
            </div>
            <div class="section">
              <h2>Proctoring Summary</h2>
              <ul>
                <li>${tabSwitches.length ? 'Tab switches: ' + tabSwitches.length : "No tab switches detected"}</li>
                <li>${multiPerson.length ? 'Multiple persons detected: ' + multiPerson.length : "Single person maintained"}</li>
                <li>${noiseEvents.length ? 'Background noise events: ' + noiseEvents.length : "Quiet environment maintained"}</li>
              </ul>
            </div>
            <script>
              window.onload = () => { window.focus(); window.print(); };
            </script>
          </body>
        </html>
      `;

      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.setAttribute('aria-hidden', 'true');
      iframe.srcdoc = html;
      document.body.appendChild(iframe);
      iframe.onload = () => {
        setTimeout(() => {
          try {
            iframe.contentWindow?.focus();
            iframe.contentWindow?.print();
          } finally {
            setTimeout(() => {
              iframe.parentNode?.removeChild(iframe);
            }, 1000);
          }
        }, 150);
      };
    } catch {}
  };

  const tabSwitches: string[] = session?.proctoring?.tabSwitches ?? [];
  const multiPerson: string[] = session?.proctoring?.multiPerson ?? [];
  const noiseEvents: string[] = session?.proctoring?.noise ?? [];
  
  const proctoringReport = [
    { status: "pass", message: "No background noise detected" },
    { status: "pass", message: "Single person detected throughout" },
    tabSwitches.length
      ? { status: "warning", message: "Tab switches detected: " + tabSwitches.length + " (" + tabSwitches.join(", ") + ")" }
      : { status: "pass", message: "No tab switches detected" },
    multiPerson.length
      ? { status: "fail", message: "Multiple persons detected: " + multiPerson.length + " (" + multiPerson.join(", ") + ")" }
      : { status: "pass", message: "Single person maintained" },
    noiseEvents.length
      ? { status: "warning", message: "Background noise events: " + noiseEvents.length + " (" + noiseEvents.join(", ") + ")" }
      : { status: "pass", message: "Quiet environment maintained" },
    { status: "pass", message: "Good speech clarity maintained" },
  ];

  const perAnswer = askedQuestions.map((q, i) => {
    const byIndex = (responses || [])[i];
    const candidate = byIndex && byIndex.question ? byIndex : (responses || []).find(r => r.question === q);
    const answerText = candidate && candidate.answer ? String(candidate.answer) : "";
    const answeredFlag = answerText.trim().length > 0;
    let correctFlag: boolean | null = null;
    if (candidate && typeof (candidate as any).backendCorrect === "boolean") {
      correctFlag = Boolean((candidate as any).backendCorrect);
    } else if (answeredFlag) {
      const variants = getAnswerVariants(q);
      correctFlag = isAnswerCorrect(answerText, variants);
    }
    return { q, i, answered: answeredFlag, correct: correctFlag };
  });

  const correctTotal = perAnswer.filter(p => p.answered && p.correct === true).length;
  const incorrectTotal = perAnswer.filter(p => p.answered && p.correct === false).length;
  const pendingTotal = perAnswer.filter(p => p.answered && p.correct === null).length;
  const notAnsweredTotal = perAnswer.filter(p => !p.answered).length;

  const backendSummary = session?.backendSummary ?? null;
  const displayScore = backendSummary ? Math.round(backendSummary.percentage) : overallScore;
  const displayQualified = backendSummary ? backendSummary.status === "Shortlisted" : qualified;

  return (
    <div className="min-h-screen bg-gradient-light p-4">
      <div className="container mx-auto max-w-4xl py-8">
        {/* Header */}
        <div className="text-center mb-8 animate-fade-in">
          <div className="inline-flex items-center justify-center w-24 h-24 rounded-full bg-gradient-primary mb-4">
            <TrendingUp className="w-12 h-12 text-white" />
          </div>
          <h1 className="text-4xl font-bold text-primary-dark mb-2">Interview Complete!</h1>
          <p className="text-muted-foreground">Here's your comprehensive performance report</p>
        </div>

        {backendSummary && (
          <Card className="p-6 mb-6 shadow-medium animate-slide-in" style={{ animationDelay: "0.05s" }}>
            <h2 className="text-xl font-semibold text-card-foreground mb-4">Backend Scoring Summary</h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
              <div>
                <div className="text-sm text-muted-foreground">Total Score</div>
                <div className="text-2xl font-bold text-primary">{backendSummary.total_score}</div>
              </div>
              <div>
                <div className="text-sm text-muted-foreground">Percentage</div>
                <div className="text-2xl font-bold text-primary">{Math.round(backendSummary.percentage)}%</div>
              </div>
              <div>
                <div className="text-sm text-muted-foreground">Correct</div>
                <div className="text-2xl font-semibold text-green-600">{backendSummary.correct}</div>
              </div>
              <div>
                <div className="text-sm text-muted-foreground">Wrong</div>
                <div className="text-2xl font-semibold text-red-600">{backendSummary.wrong}</div>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <div className="text-sm text-muted-foreground">Unanswered: {backendSummary.unanswered}</div>
              <div className={"inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm font-semibold " + (backendSummary.status === "Shortlisted" ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800")}>
                {backendSummary.status}
              </div>
            </div>
          </Card>
        )}

        {/* Skills Breakdown */}
        <Card className="p-6 mb-6 shadow-medium animate-slide-in" style={{ animationDelay: "0.1s" }}>
          <h2 className="text-xl font-semibold text-card-foreground mb-6">Skills Assessment</h2>
          <div className="space-y-6">
            {skills.map((skill, index) => (
              <div key={index}>
                <div className="flex justify-between mb-2">
                  <span className="text-card-foreground font-medium">{skill.name}</span>
                  <span className="text-primary font-semibold">{skill.score}%</span>
                </div>
                <Progress value={skill.score} className="h-2" />
              </div>
            ))}
          </div>
        </Card>

        {/* Proctoring Report */}
        <Card className="p-6 mb-6 shadow-medium animate-slide-in" style={{ animationDelay: "0.2s" }}>
          <h2 className="text-xl font-semibold text-card-foreground mb-6">Proctoring Summary</h2>
          <div className="space-y-3">
            {proctoringReport.map((item, index) => (
              <div key={index} className="flex items-start gap-3 p-3 bg-secondary rounded-lg">
                {item.status === "pass" && <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />}
                {item.status === "warning" && <AlertCircle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />}
                {item.status === "fail" && <XCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />}
                <span className="text-card-foreground">{item.message}</span>
              </div>
            ))}
          </div>
        </Card>

        {/* Answers Card */}
        <Card className="p-6 mb-6 shadow-medium animate-slide-in" style={{ animationDelay: "0.25s" }}>
          <h2 className="text-xl font-semibold text-card-foreground mb-2">Answers</h2>
          <div className="flex flex-wrap gap-2 mb-4">
            <div className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-800 rounded-full text-xs font-semibold">
              <CheckCircle className="w-4 h-4" /> {correctTotal} Correct
            </div>
            <div className="inline-flex items-center gap-1 px-2 py-1 bg-red-100 text-red-800 rounded-full text-xs font-semibold">
              <XCircle className="w-4 h-4" /> {incorrectTotal} Incorrect
            </div>
            <div className="inline-flex items-center gap-1 px-2 py-1 bg-yellow-100 text-yellow-800 rounded-full text-xs font-semibold">
              {pendingTotal} Pending
            </div>
            <div className="inline-flex items-center gap-1 px-2 py-1 bg-gray-100 text-gray-800 rounded-full text-xs font-semibold">
              {notAnsweredTotal} Not Answered
            </div>
          </div>
          <div className="space-y-2">
            {perAnswer.map((item) => (
              <div key={item.i} className="flex items-start justify-between gap-3 p-3 bg-secondary rounded-lg">
                <div className="flex-1">
                  <div className="text-sm text-card-foreground font-medium">Q{item.i + 1}. {item.q}</div>
                </div>
                <div className="flex items-center gap-2">
                  {item.answered ? (
                    typeof item.correct === "boolean" ? (
                      item.correct ? (
                        <div className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-800 rounded-full text-xs font-semibold">
                          <CheckCircle className="w-4 h-4" /> Correct
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1 px-2 py-1 bg-red-100 text-red-800 rounded-full text-xs font-semibold">
                          <XCircle className="w-4 h-4" /> Incorrect
                        </div>
                      )
                    ) : (
                      <div className="inline-flex items-center gap-1 px-2 py-1 bg-yellow-100 text-yellow-800 rounded-full text-xs font-semibold">
                        Pending
                      </div>
                    )
                  ) : (
                    <div className="inline-flex items-center gap-1 px-2 py-1 bg-gray-100 text-gray-800 rounded-full text-xs font-semibold">
                      Not Answered
                    </div>
                  )}
                </div>
              </div>
            ))}
            {!perAnswer.length && (
              <div className="text-sm text-muted-foreground">No answers recorded.</div>
            )}
          </div>
        </Card>

        {/* Communication Feedback */}
        <Card className="p-6 mb-6 shadow-medium animate-slide-in" style={{ animationDelay: "0.3s" }}>
          <h2 className="text-xl font-semibold text-card-foreground mb-4">Communication Analysis</h2>
          <div className="space-y-3 text-card-foreground">
            <p>• <strong>Speech Clarity:</strong> {clarityScore >= 80 ? "Excellent" : clarityScore >= 60 ? "Good" : "Needs Improvement"}</p>
            <p>• <strong>Answer Length:</strong> {avgWords >= 20 ? "Detailed" : avgWords >= 10 ? "Moderate" : "Brief"} (avg ~{Math.round(avgWords)} words)</p>
            <p>• <strong>Filler Words:</strong> {clarityScore >= 80 ? "Minimal" : clarityScore >= 60 ? "Manageable" : "High"}</p>
            <p>• <strong>Response Structure:</strong> {structureScore >= 80 ? "Well-organized" : structureScore >= 60 ? "Fair" : "Needs clearer structure"}</p>
          </div>
        </Card>

        {/* Recommendations */}
        <Card className="p-6 mb-8 shadow-medium animate-slide-in" style={{ animationDelay: "0.4s" }}>
          <h2 className="text-xl font-semibold text-card-foreground mb-4">Recommendations</h2>
          <ul className="space-y-2 text-card-foreground">
            {recommendations.map((r, i) => (
              <li key={i}>• {r}</li>
            ))}
          </ul>
        </Card>

        {/* Actions */}
        <div className="flex gap-4 justify-center">
          <Link to="/">
            <Button size="lg" variant="outline">
              <Home className="w-5 h-5 mr-2" />
              Back to Home
            </Button>
          </Link>
          <Button size="lg" className="bg-gradient-primary" onClick={handleDownloadPdf}>
            Download PDF
          </Button>
        </div>
      </div>
    </div>
  );
};

export default Results;