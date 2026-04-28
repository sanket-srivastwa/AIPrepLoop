import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Mic, Square } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { RequireAuth } from "@/components/RequireAuth";
import { useAuth } from "@/hooks/use-auth";
import { questions, categories, type Question, type QuestionCategory } from "@/data/questions";
import { useSpeechRecognition } from "@/hooks/use-speech-recognition";
import { parseInterviews, type Interview } from "@/lib/interviews";

type AnswerMode = "type" | "speak";
const ANSWER_MODE_KEY = "pmcoach.answerMode";

function isChromeOrEdge(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  return /Chrome|Edg/.test(ua) && !/Firefox|FxiOS/.test(ua);
}

type Filter = "All" | QuestionCategory;

function pickRandom<T>(arr: T[], exclude?: T): T {
  if (arr.length === 0) throw new Error("No questions");
  if (arr.length === 1) return arr[0];
  let pick = arr[Math.floor(Math.random() * arr.length)];
  let safety = 0;
  while (exclude !== undefined && pick === exclude && safety < 10) {
    pick = arr[Math.floor(Math.random() * arr.length)];
    safety++;
  }
  return pick;
}

export default function PracticePage() {
  return (
    <RequireAuth>
      <Practice />
    </RequireAuth>
  );
}

function Practice() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const qid = searchParams.get("qid") ?? undefined;

  const [filter, setFilter] = useState<Filter>("All");
  const [question, setQuestion] = useState<Question>(() => {
    if (qid) {
      const found = questions.find((q) => String(q.id) === qid);
      if (found) return found;
    }
    return questions[0];
  });
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answerMode, setAnswerMode] = useState<AnswerMode>("type");
  const [browserOk, setBrowserOk] = useState(true);
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [company, setCompany] = useState<string>("");

  const speech = useSpeechRecognition({
    onTranscript: (text) => setAnswer(text),
  });

  useEffect(() => {
    setBrowserOk(isChromeOrEdge());
    try {
      const saved = localStorage.getItem(ANSWER_MODE_KEY);
      if (saved === "type" || saved === "speak") setAnswerMode(saved);
    } catch {}
  }, []);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await supabase
        .from("profiles")
        .select("interviews")
        .eq("user_id", user.id)
        .maybeSingle();
      const list = parseInterviews(data?.interviews).filter((i) => i.status === "active");
      setInterviews(list);
      try {
        const saved = localStorage.getItem("pmcoach.practiceCompany");
        if (saved && list.find((i) => i.company === saved)) setCompany(saved);
        else if (list.length) setCompany(list[0].company);
      } catch {
        if (list.length) setCompany(list[0].company);
      }
    })();
  }, [user]);

  const handleModeChange = (mode: AnswerMode) => {
    setAnswerMode(mode);
    try { localStorage.setItem(ANSWER_MODE_KEY, mode); } catch {}
    if (mode === "type" && speech.listening) speech.stop();
  };

  const handleToggleRecording = () => {
    if (speech.listening) speech.stop();
    else void speech.start(answer);
  };

  useEffect(() => {
    if (!qid) return;
    const found = questions.find((q) => String(q.id) === qid);
    if (found && found.id !== question.id) {
      setQuestion(found);
      setAnswer("");
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qid]);

  const filteredQuestions = useMemo(
    () => (filter === "All" ? questions : questions.filter((q) => q.category === filter)),
    [filter],
  );

  const handleNext = () => {
    setQuestion(pickRandom(filteredQuestions, question));
    setAnswer(""); setError(null);
  };
  const handleShuffle = () => {
    setQuestion(pickRandom(questions, question));
    setFilter("All"); setAnswer(""); setError(null);
  };
  const handleFilterChange = (f: Filter) => {
    setFilter(f);
    const pool = f === "All" ? questions : questions.filter((q) => q.category === f);
    if (!pool.find((q) => q.id === question.id)) {
      setQuestion(pickRandom(pool));
      setAnswer(""); setError(null);
    }
  };

  const handleCompanyChange = (c: string) => {
    setCompany(c);
    try { localStorage.setItem("pmcoach.practiceCompany", c); } catch {}
  };

  const handleSubmit = async () => {
    if (!answer.trim() || loading) return;
    if (speech.listening) speech.stop();
    setError(null);
    setLoading(true);
    try {
      const { data, error: fnErr } = await supabase.functions.invoke("generate-feedback", {
        body: {
          question_type: question.category,
          question_text: question.text,
          user_answer: answer,
          company: company || null,
        },
      });
      if (fnErr) throw new Error(fnErr.message || "Failed to get feedback");
      if (!data?.id) throw new Error(data?.error || "Failed to get feedback");
      navigate(`/feedback?id=${data.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setLoading(false);
    }
  };

  const filterButtons: Filter[] = ["All", ...categories];

  return (
    <div style={{ fontFamily: "Inter, system-ui, sans-serif", backgroundColor: "#ffffff" }} className="min-h-screen">
      <div className="mx-auto" style={{ maxWidth: "600px", padding: "24px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "32px 1fr 32px", alignItems: "center", marginBottom: "20px" }}>
          <Link to="/dashboard" aria-label="Back to dashboard" style={{ display: "inline-flex", color: "#1a1a1a", textDecoration: "none" }}>
            <ArrowLeft size={20} />
          </Link>
          <div style={{ textAlign: "center", color: "#534AB7", fontSize: "15px", fontWeight: 500 }}>PM Interview Coach</div>
          <div />
        </div>

        {/* Practicing for company selector */}
        {interviews.length > 0 && (
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "14px" }}>
            <span style={{ fontSize: "13px", color: "#666" }}>Practicing for:</span>
            <select
              value={company}
              onChange={(e) => handleCompanyChange(e.target.value)}
              disabled={loading}
              style={{
                fontSize: "13px", fontWeight: 500, color: "#534AB7",
                border: "1px solid #e5e5e5", borderRadius: "8px",
                padding: "6px 10px", background: "#ffffff", fontFamily: "inherit", cursor: "pointer",
              }}
            >
              {interviews.map((iv) => (
                <option key={iv.id} value={iv.company}>{iv.company}</option>
              ))}
            </select>
          </div>
        )}

        <div style={{ display: "inline-flex", padding: "3px", border: "1px solid #e5e5e5", borderRadius: "10px", marginBottom: "16px", backgroundColor: "#fafafa" }}>
          {(["type", "speak"] as AnswerMode[]).map((mode) => {
            const active = answerMode === mode;
            return (
              <button key={mode} type="button" onClick={() => handleModeChange(mode)} disabled={loading}
                style={{
                  padding: "6px 14px", fontSize: "13px", fontWeight: 500, borderRadius: "8px",
                  border: "none", cursor: loading ? "not-allowed" : "pointer",
                  backgroundColor: active ? "#ffffff" : "transparent",
                  color: active ? "#534AB7" : "#666",
                  boxShadow: active ? "0 1px 2px rgba(0,0,0,0.06)" : "none",
                  fontFamily: "inherit",
                }}>
                {mode === "type" ? "Type answer" : "Speak answer"}
              </button>
            );
          })}
        </div>

        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "16px" }}>
          {filterButtons.map((f) => {
            const active = filter === f;
            return (
              <button key={f} type="button" onClick={() => handleFilterChange(f)} disabled={loading}
                style={{
                  backgroundColor: active ? "#534AB7" : "#ffffff",
                  color: active ? "#ffffff" : "#1a1a1a",
                  border: `1px solid ${active ? "#534AB7" : "#e5e5e5"}`,
                  borderRadius: "20px", padding: "6px 14px", fontSize: "13px", fontWeight: 500,
                  cursor: loading ? "not-allowed" : "pointer", fontFamily: "inherit",
                }}>
                {f}
              </button>
            );
          })}
        </div>

        <div style={{ backgroundColor: "#ffffff", border: "1px solid #e5e5e5", borderRadius: "12px", padding: "20px", marginBottom: "16px" }}>
          <span style={{ backgroundColor: "#EEEDFE", color: "#534AB7", fontSize: "12px", padding: "3px 10px", borderRadius: "20px", fontWeight: 500 }}>
            {question.category}
          </span>
          <h1 style={{ fontSize: "16px", fontWeight: 500, color: "#1a1a1a", lineHeight: 1.6, marginTop: "12px", marginBottom: "16px" }}>
            {question.text}
          </h1>
          <div style={{ height: "1px", backgroundColor: "#e5e5e5", marginBottom: "14px" }} />
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button type="button" onClick={handleNext} disabled={loading}
              style={{ backgroundColor: "#ffffff", color: "#534AB7", border: "1px solid #534AB7", borderRadius: "8px", padding: "6px 12px", fontSize: "13px", fontWeight: 500, cursor: "pointer", fontFamily: "inherit" }}>
              Next question
            </button>
            <button type="button" onClick={handleShuffle} disabled={loading}
              style={{ backgroundColor: "#ffffff", color: "#1a1a1a", border: "1px solid #e5e5e5", borderRadius: "8px", padding: "6px 12px", fontSize: "13px", fontWeight: 500, cursor: "pointer", fontFamily: "inherit" }}>
              Shuffle
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="answer" style={{ display: "block", fontSize: "13px", fontWeight: 500, color: "#1a1a1a", marginBottom: "8px" }}>
            Your answer
          </label>
          <textarea
            id="answer"
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            disabled={loading}
            placeholder="Start with clarifying questions. Then define the user and their goal. Work through your framework step by step..."
            style={{
              width: "100%", minHeight: "220px", border: "1px solid #e5e5e5",
              borderRadius: "8px", padding: "14px", fontSize: "14px", lineHeight: 1.7,
              fontFamily: "inherit", resize: "vertical", outline: "none", boxSizing: "border-box",
              color: "#1a1a1a", backgroundColor: loading ? "#fafafa" : "#ffffff",
            }}
          />

          {answerMode === "speak" && (
            <div style={{ marginTop: "12px" }}>
              {!speech.supported && (
                <div style={{ backgroundColor: "#FAEEDA", color: "#633806", fontSize: "13px", padding: "10px 12px", borderRadius: "8px", marginBottom: "10px" }}>
                  Voice input isn't supported in this browser. Voice input works best in Chrome.
                </div>
              )}
              {speech.supported && !browserOk && (
                <div style={{ backgroundColor: "#EEEDFE", color: "#3a338f", fontSize: "13px", padding: "10px 12px", borderRadius: "8px", marginBottom: "10px" }}>
                  Voice input works best in Chrome.
                </div>
              )}
              <button type="button" onClick={handleToggleRecording} disabled={loading || !speech.supported}
                style={{
                  display: "inline-flex", alignItems: "center", gap: "8px",
                  padding: "8px 14px", borderRadius: "8px",
                  border: speech.listening ? "1px solid #EF9F27" : "1px solid #534AB7",
                  backgroundColor: speech.listening ? "#FAEEDA" : "#ffffff",
                  color: speech.listening ? "#633806" : "#534AB7",
                  fontSize: "13px", fontWeight: 500, cursor: "pointer", fontFamily: "inherit",
                }}>
                {speech.listening ? <><Square size={14} /> Stop recording</> : <><Mic size={14} /> Start recording</>}
              </button>
              {speech.error && (
                <div style={{ marginTop: "8px", color: "#b94a3b", fontSize: "12px" }}>{speech.error}</div>
              )}
            </div>
          )}

          {error && (
            <div style={{ marginTop: "12px", backgroundColor: "#FAEEDA", color: "#633806", fontSize: "13px", padding: "10px 12px", borderRadius: "8px" }}>
              {error}
            </div>
          )}

          <button type="button" onClick={handleSubmit} disabled={loading || !answer.trim()}
            style={{
              marginTop: "16px", width: "100%", height: "48px",
              backgroundColor: loading || !answer.trim() ? "#a8a4d8" : "#534AB7",
              color: "#ffffff", border: "none", borderRadius: "8px",
              fontSize: "15px", fontWeight: 500,
              cursor: loading || !answer.trim() ? "not-allowed" : "pointer", fontFamily: "inherit",
            }}>
            {loading ? "Generating feedback…" : "Get feedback →"}
          </button>
        </div>
      </div>
    </div>
  );
}