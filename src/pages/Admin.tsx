import { useEffect, useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Link } from "react-router-dom";
import { isAnswerCorrect } from "@/lib/answerMatcher";
import { getAnswerVariants } from "@/lib/answerResolver";

function getCandidateName(session: any): string {
  const direct = (session?.candidateName || "").toString().trim();
  if (direct) return direct;
  try {
    const fallbackSS = (sessionStorage.getItem("candidateName") || "").trim();
    if (fallbackSS) return fallbackSS;
  } catch {}
  try {
    const fallbackLS = (localStorage.getItem("candidateName") || "").trim();
    if (fallbackLS) return fallbackLS;
  } catch {}
  return "Unknown";
}

function getDisplayName(session: any): string {
  const raw = getCandidateName(session);
  if (!raw) return "Unknown";
  if (raw.includes("@")) {
    const left = raw.split("@")[0];
    const cleaned = left.replace(/[._-]+/g, " ").trim();
    const titled = cleaned
      .split(/\s+/)
      .filter(Boolean)
      .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
      .join(" ");
    return titled || raw;
  }
  return raw;
}

// Use backend-computed scores when available
function computeScores(session: any) {
  // If we have backend-computed summary, use it directly
  if (session?.summary) {
    const { percentage, correct, answered_questions, total_questions } = session.summary;
    const overallScore = typeof percentage === 'number' ? percentage : 0;
    const correctCount = correct || 0;
    const attemptedCount = answered_questions || 0;
    const totalQuestions = total_questions || 25;
    const qualified = overallScore >= 60; // 60% threshold for qualification

    return {
      overallScore,
      correctCount,
      attemptedCount,
      totalQuestions,
      qualified,
      accuracy: overallScore, // Use the backend-calculated percentage as accuracy
      metrics: {
        completeness: Math.round((attemptedCount / totalQuestions) * 100),
        accuracy: overallScore,
        depth: 0, // Not calculated in backend
        clarity: 0, // Not calculated in backend
        structure: 0, // Not calculated in backend
      },
      sessionSummary: session.summary // Include full backend summary
    };
  }

  // Fallback to frontend calculation if no backend summary is available
  const totalQuestions: number = session?.totalQuestions ?? 25;
  const responses: { question: string; answer: string; }[] = session?.responses ?? [];
  const answered = responses.filter(r => (r.answer || "").trim().length > 0);
  const attemptedCount = answered.length;

  // Basic score calculation based on correct answers
  const correctCount = answered.filter(r => {
    const ans = (r.answer || "").trim();
    if (!ans) return false;
    const variants = getAnswerVariants(r.question as string);
    return isAnswerCorrect(ans, variants);
  }).length;

  const overallScore = Math.round((correctCount / totalQuestions) * 100);
  const qualified = overallScore >= 60; // 60% threshold for qualification

  // Get role from session or use a default value
  const role = session?.role || 'General Role';
  
  return {
    overallScore,
    correctCount,
    attemptedCount,
    totalQuestions,
    qualified,
    accuracy: overallScore,
    metrics: {
      completeness: Math.round((attemptedCount / totalQuestions) * 100),
      accuracy: overallScore,
      depth: 0,
      clarity: 0,
      structure: 0,
    },
    role,
    answeredCount: attemptedCount
  };
}

const Admin = () => {
  const [history, setHistory] = useState<any[]>([]);

  useEffect(() => {
    const load = async () => {
      try {
        // Try backend first
        const resp = await fetch("/api/sessions");
        if (resp.ok) {
          const json = await resp.json();
          const items = Array.isArray(json?.items) ? json.items : [];
          if (items.length) {
            setHistory(items.map((it: any) => ({
              candidateName: it.candidate_name,
              role: it.role,
              totalQuestions: it.summary?.answered_questions + it.summary?.unanswered || it.total_questions,
              responses: [],
              backendSummary: it.summary,
              sessionId: it._id,
            })));
            return;
          }
        }
      } catch {}
      // Fallback to localStorage
      try {
        const raw = localStorage.getItem("interviewHistory");
        const arr = raw ? JSON.parse(raw) : [];
      // One-time migration: add candidateName to entries missing it (only if a name exists)
      const candidate = (() => {
        try {
          const ss = (sessionStorage.getItem("candidateName") || "").trim();
          if (ss) return ss;
        } catch {}
          try {
            const ss = (sessionStorage.getItem("candidateName") || "").trim();
            if (ss) return ss;
          } catch {}
          try {
            const ls = (localStorage.getItem("candidateName") || "").trim();
            if (ls) return ls;
          } catch {}
          return "";
        })();
        if (Array.isArray(arr)) {
          let working = arr;
          if (candidate) {
            let changed = false;
            working = arr.map((s) => {
              if (!s || (s.candidateName && String(s.candidateName).trim().length)) return s;
              changed = true;
              return { ...s, candidateName: candidate };
            });
            if (changed) {
              try { localStorage.setItem("interviewHistory", JSON.stringify(working)); } catch {}
            }
          }
          // Attempt to backfill backend summaries for any entries with a sessionId but missing backendSummary
          (async () => {
            try {
              const updates = await Promise.all(
                working.map(async (s: any) => {
                  if (s?.sessionId && !s?.backendSummary) {
                    try {
                      const res = await fetch(`/api/session/summary?sessionId=${encodeURIComponent(s.sessionId)}`);
                      if (res.ok) {
                        const json = await res.json();
                        const summary = json?.summary;
                        if (summary) return { ...s, backendSummary: summary };
                      }
                    } catch {}
                  }
                  return s;
                })
              );
              try { localStorage.setItem("interviewHistory", JSON.stringify(updates)); } catch {}
              setHistory(updates);
            } catch {
              setHistory(working);
            }
          })();
        } else {
          setHistory([]);
        }
      } catch {
        setHistory([]);
      }
    };
    load();
  }, []);

  const enriched = useMemo(() => history.map((s) => {
    const scores = computeScores(s);
    const backend = s?.summary; // Changed from backendSummary to summary
    const displayScore = backend ? Math.round(backend.percentage) : scores.overallScore;
    const displayQualified = backend ? backend.status === "Shortlisted" : scores.qualified;
    const answeredCount = backend ? Number(backend.answered_questions || 0) : scores.attemptedCount;
    return { 
      session: s, 
      scores, 
      displayScore, 
      displayQualified, 
      answeredCount 
    };
  }), [history]);
  const shortlisted = enriched.filter((e) => e.displayQualified);
  const rejected = enriched.filter((e) => !e.displayQualified);

  const clearHistory = () => {
    try {
      localStorage.removeItem("interviewHistory");
      setHistory([]);
    } catch {}
  };

  return (
    <div className="min-h-screen bg-gradient-light p-4">
      <div className="container mx-auto max-w-6xl py-6">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-primary-dark">Admin Dashboard</h1>
            <p className="text-muted-foreground">Interview results overview</p>
          </div>
          <div className="flex gap-3">
            <Link to="/">
              <Button variant="outline">Home</Button>
            </Link>
            <Button variant="destructive" onClick={clearHistory}>Clear History</Button>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-4 mb-6">
          <Card className="p-4">
            <div className="text-sm text-muted-foreground">Total Sessions</div>
            <div className="text-3xl font-semibold text-card-foreground">{enriched.length}</div>
          </Card>
          <Card className="p-4">
            <div className="text-sm text-muted-foreground">Shortlisted</div>
            <div className="text-3xl font-semibold text-green-700">{shortlisted.length}</div>
          </Card>
          <Card className="p-4">
            <div className="text-sm text-muted-foreground">Not Shortlisted</div>
            <div className="text-3xl font-semibold text-red-700">{rejected.length}</div>
          </Card>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <Card className="p-4">
            <h2 className="text-xl font-semibold mb-3 text-card-foreground">Shortlisted for HR</h2>
            {!shortlisted.length && <div className="text-sm text-muted-foreground">No candidates shortlisted yet.</div>}
            <div className="space-y-3">
              {shortlisted.map((e, idx) => (
                <div key={idx} className="p-3 bg-secondary rounded">
                  <div className="flex justify-between items-center">
                    <div>
                      <div className="font-semibold text-card-foreground">
                        {getDisplayName(e.session)}
                        <span className="ml-2 text-sm text-muted-foreground">({e.session.role || "General Role"})</span>
                      </div>
                      <div className="text-xs text-muted-foreground">Answered: {e.answeredCount} / {e.session.totalQuestions}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm text-muted-foreground">Overall</div>
                      <div className="text-xl font-semibold text-primary">{e.displayScore}%</div>
                    </div>
                  </div>
                  <Progress value={e.displayScore} className="h-2 mt-2" />
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-4">
            <h2 className="text-xl font-semibold mb-3 text-card-foreground">Not Shortlisted</h2>
            {!rejected.length && <div className="text-sm text-muted-foreground">No candidates rejected.</div>}
            <div className="space-y-3">
              {rejected.map((e, idx) => (
                <div key={idx} className="p-3 bg-secondary rounded">
                  <div className="flex justify-between items-center">
                    <div>
                      <p className="text-sm text-muted-foreground">
                        {e.session.role || "General Role"}
                      </p>
                      <span className="ml-2 text-xs text-muted-foreground">• {getDisplayName(e.session)}</span>
                      <div className="text-xs text-muted-foreground">Answered: {e.answeredCount} / {e.session.totalQuestions}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm text-muted-foreground">Overall</div>
                      <div className="text-xl font-semibold text-primary">{e.displayScore}%</div>
                    </div>
                  </div>
                  <Progress value={e.displayScore} className="h-2 mt-2" />
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default Admin;
