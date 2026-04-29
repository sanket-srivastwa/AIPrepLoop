import { useEffect, useMemo, useState, useCallback } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Mic, Square, Plus, Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { RequireAuth } from "@/components/RequireAuth";
import { useAuth } from "@/hooks/use-auth";
import { questions, categories, type Question, type QuestionCategory } from "@/data/questions";
import { useSpeechRecognition } from "@/hooks/use-speech-recognition";
import { parseInterviews, type Interview } from "@/lib/interviews";
import { AddCustomQuestionModal } from "@/components/AddCustomQuestionModal";

type AnswerMode = "type" | "speak";
const ANSWER_MODE_KEY = "pmcoach.answerMode";

type InterviewPhase = "clarification" | "answering" | "feedback";
type ChatPhaseTag = "clarification" | "answer";
type ChatMsg = { role: "user" | "interviewer"; text: string; phase: ChatPhaseTag };

const READY_REGEX = /\b(i['’]?m ready|ready to answer|let me (start|begin)|i['’]?ll (start|begin)|start my answer|begin my answer|i['’]?m going to (start|begin)|here['’]?s my answer)\b/i;

function isChromeOrEdge(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  return /Chrome|Edg/.test(ua) && !/Firefox|FxiOS/.test(ua);
}

type Filter = "All" | QuestionCategory;
type Tab = "bank" | "mine";

interface CustomQuestion {
  id: string;
  question_text: string;
  question_type: string;
  company: string | null;
  is_public: boolean;
  created_at: string;
}

interface ActiveQuestion {
  source: "bank" | "custom";
  id: string;
  text: string;
  category: string;
  company?: string | null;
}

function bankToActive(q: Question): ActiveQuestion {
  return { source: "bank", id: String(q.id), text: q.text, category: q.category };
}

function customToActive(q: CustomQuestion): ActiveQuestion {
  return {
    source: "custom", id: q.id, text: q.question_text,
    category: q.question_type, company: q.company,
  };
}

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
  const [searchParams, setSearchParams] = useSearchParams();
  const qid = searchParams.get("qid") ?? undefined;
  const cqid = searchParams.get("cqid") ?? undefined;

  const [filter, setFilter] = useState<Filter>("All");
  const [question, setQuestion] = useState<ActiveQuestion>(() => {
    if (qid) {
      const found = questions.find((q) => String(q.id) === qid);
      if (found) return bankToActive(found);
    }
    return bankToActive(questions[0]);
  });
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answerMode, setAnswerMode] = useState<AnswerMode>("type");
  const [browserOk, setBrowserOk] = useState(true);
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [company, setCompany] = useState<string>("");
  const [tab, setTab] = useState<Tab>("bank");
  const [customQuestions, setCustomQuestions] = useState<CustomQuestion[]>([]);
  const [addModalOpen, setAddModalOpen] = useState(false);

  // Clarification phase state
  const [phase, setPhase] = useState<InterviewPhase>("clarification");
  const [chat, setChat] = useState<ChatMsg[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const resetClarification = useCallback(() => {
    setPhase("clarification");
    setChat([]);
    setChatInput("");
    setChatError(null);
    setAnswer("");
  }, []);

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
    if (found && (question.source !== "bank" || String(found.id) !== question.id)) {
      setQuestion(bankToActive(found));
      setAnswer("");
      setError(null);
      setTab("bank");
      resetClarification();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qid]);

  const loadCustomQuestions = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase
      .from("custom_questions")
      .select("id, question_text, question_type, company, is_public, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });
    setCustomQuestions(data ?? []);
    return data ?? [];
  }, [user]);

  useEffect(() => {
    void loadCustomQuestions();
  }, [loadCustomQuestions]);

  // Load a custom question if cqid is in URL
  useEffect(() => {
    if (!cqid || !user) return;
    (async () => {
      const { data } = await supabase
        .from("custom_questions")
        .select("id, question_text, question_type, company, is_public, created_at")
        .eq("id", cqid)
        .maybeSingle();
      if (data) {
        setQuestion(customToActive(data as CustomQuestion));
        setAnswer("");
        setError(null);
        setTab("mine");
        resetClarification();
      }
    })();
  }, [cqid, user, resetClarification]);

  const filteredQuestions = useMemo(
    () => (filter === "All" ? questions : questions.filter((q) => q.category === filter)),
    [filter],
  );

  const handleNext = () => {
    const cur = question.source === "bank"
      ? filteredQuestions.find((q) => String(q.id) === question.id)
      : undefined;
    setQuestion(bankToActive(pickRandom(filteredQuestions, cur)));
    setAnswer(""); setError(null);
    if (cqid) setSearchParams({}, { replace: true });
    resetClarification();
  };
  const handleShuffle = () => {
    const cur = question.source === "bank"
      ? questions.find((q) => String(q.id) === question.id)
      : undefined;
    setQuestion(bankToActive(pickRandom(questions, cur)));
    setFilter("All"); setAnswer(""); setError(null);
    if (cqid) setSearchParams({}, { replace: true });
    resetClarification();
  };
  const handleFilterChange = (f: Filter) => {
    setFilter(f);
    const pool = f === "All" ? questions : questions.filter((q) => q.category === f);
    if (question.source !== "bank" || !pool.find((q) => String(q.id) === question.id)) {
      setQuestion(bankToActive(pickRandom(pool)));
      setAnswer(""); setError(null);
      resetClarification();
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
          mode: "feedback",
          question_type: question.category,
          question_text: question.text,
          user_answer: answer,
          company: company || question.company || null,
          clarification_history: chat.filter((m) => m.phase === "clarification").map(({ role, text }) => ({ role, text })),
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

  const userClarifyCount = chat.filter((m) => m.role === "user" && m.phase === "clarification").length;

  // Initial interviewer greeting when a question loads
  useEffect(() => {
    if (chat.length === 0 && phase === "clarification") {
      setChat([{
        role: "interviewer",
        phase: "clarification",
        text: "Take your time to ask me any clarifying questions before you begin. I'll respond just like a real interviewer would.",
      }]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question.id, phase]);

  const sendClarifyTurn = async (userText: string) => {
    const userMsg: ChatMsg = { role: "user", text: userText, phase: "clarification" };
    const nextChat = [...chat, userMsg];
    setChat(nextChat);
    setChatInput("");
    setChatError(null);
    setChatLoading(true);
    try {
      const history = nextChat
        .filter((m) => m.phase === "clarification")
        .map(({ role, text }) => ({ role, text }));
      const { data, error: fnErr } = await supabase.functions.invoke("generate-feedback", {
        body: {
          mode: "clarify",
          question_text: question.text,
          company: company || question.company || null,
          clarification_history: history,
        },
      });
      if (fnErr) throw new Error(fnErr.message || "Failed");
      const reply = (data?.reply as string | undefined)?.trim();
      if (!reply) throw new Error(data?.error || "No reply");
      const replyMsg: ChatMsg = { role: "interviewer", text: reply, phase: "clarification" };
      setChat([...nextChat, replyMsg]);
      // Detect transition to answering
      if (/^great\.?\s*go ahead\.?$/i.test(reply.trim())) {
        setPhase("answering");
      }
    } catch (err) {
      setChatError(err instanceof Error ? err.message : "Something went wrong");
      setChat(chat);
      setChatInput(userText);
    } finally {
      setChatLoading(false);
    }
  };

  const handleSendChat = async () => {
    const text = chatInput.trim();
    if (!text || chatLoading) return;

    if (phase === "clarification") {
      // Detect natural-language readiness signal
      if (READY_REGEX.test(text)) {
        setChat((c) => [
          ...c,
          { role: "user", text, phase: "clarification" },
          { role: "interviewer", text: "Great. Go ahead.", phase: "clarification" },
        ]);
        setChatInput("");
        setPhase("answering");
        return;
      }
      await sendClarifyTurn(text);
    } else if (phase === "answering") {
      // Append the user's answer to chat as well, then submit
      setChat((c) => [...c, { role: "user", text, phase: "answer" }]);
      setAnswer(text);
      setChatInput("");
      // Submit using the captured text directly (avoid waiting for state)
      await submitAnswer(text);
    }
  };

  const submitAnswer = async (answerText: string) => {
    if (!answerText.trim() || loading) return;
    if (speech.listening) speech.stop();
    setError(null);
    setLoading(true);
    try {
      const { data, error: fnErr } = await supabase.functions.invoke("generate-feedback", {
        body: {
          mode: "feedback",
          question_type: question.category,
          question_text: question.text,
          user_answer: answerText,
          company: company || question.company || null,
          clarification_history: chat
            .filter((m) => m.phase === "clarification")
            .map(({ role, text }) => ({ role, text })),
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

  const handleStartAnswer = () => {
    setChat((c) => [
      ...c,
      { role: "interviewer", text: "Great. Go ahead.", phase: "clarification" },
    ]);
    setPhase("answering");
  };

  const handleAddCustom = async (input: {
    question_text: string;
    question_type: string;
    company: string | null;
    is_public: boolean;
  }) => {
    if (!user) throw new Error("Not signed in");
    const { error: insErr } = await supabase.from("custom_questions").insert({
      user_id: user.id,
      question_text: input.question_text,
      question_type: input.question_type,
      company: input.company,
      is_public: input.is_public,
    });
    if (insErr) throw insErr;
    await loadCustomQuestions();
  };

  const handlePracticeCustom = (q: CustomQuestion) => {
    setQuestion(customToActive(q));
    setAnswer("");
    setError(null);
    setSearchParams({ cqid: q.id }, { replace: true });
    resetClarification();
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

        {tab === "bank" && (
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "12px" }}>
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
        )}

        {/* Tabs: Question bank | My questions */}
        <div
          style={{
            display: "flex", gap: "20px", borderBottom: "1px solid #e5e5e5",
            marginBottom: "16px",
          }}
        >
          {([
            { key: "bank", label: "Question bank" },
            { key: "mine", label: "My questions" },
          ] as { key: Tab; label: string }[]).map((t) => {
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                style={{
                  background: "none", border: "none", padding: "8px 0",
                  fontSize: "13px", fontWeight: 500, fontFamily: "inherit",
                  cursor: "pointer",
                  color: active ? "#534AB7" : "#666",
                  borderBottom: `2px solid ${active ? "#534AB7" : "transparent"}`,
                  marginBottom: "-1px",
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {tab === "bank" ? (
          <div style={{ backgroundColor: "#ffffff", border: "1px solid #e5e5e5", borderRadius: "12px", padding: "20px", marginBottom: "16px" }}>
            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
              <span style={badgeStyle}>{question.category}</span>
              {question.source === "custom" && <span style={customBadgeStyle}>Custom</span>}
              {question.company && <span style={companyTagStyle}>{question.company}</span>}
            </div>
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
        ) : (
          <div style={{ marginBottom: "16px" }}>
            <div
              style={{
                display: "flex", justifyContent: "space-between",
                alignItems: "center", marginBottom: "12px",
              }}
            >
              <div style={{ fontSize: "13px", color: "#666" }}>
                {customQuestions.length} {customQuestions.length === 1 ? "question" : "questions"}
              </div>
              <button
                type="button"
                onClick={() => setAddModalOpen(true)}
                style={{
                  display: "inline-flex", alignItems: "center", gap: "6px",
                  backgroundColor: "#534AB7", color: "#ffffff", border: "none",
                  borderRadius: "8px", padding: "6px 12px",
                  fontSize: "13px", fontWeight: 500, cursor: "pointer", fontFamily: "inherit",
                }}
              >
                <Plus size={14} /> Add question
              </button>
            </div>

            {question.source === "custom" && (
              <div
                style={{
                  backgroundColor: "#ffffff", border: "1px solid #534AB7",
                  borderRadius: "12px", padding: "16px", marginBottom: "12px",
                }}
              >
                <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
                  <span style={badgeStyle}>{question.category}</span>
                  <span style={customBadgeStyle}>Custom</span>
                  {question.company && <span style={companyTagStyle}>{question.company}</span>}
                </div>
                <div
                  style={{
                    fontSize: "12px", color: "#534AB7", fontWeight: 500,
                    marginTop: "10px",
                  }}
                >
                  Now practicing
                </div>
                <div style={{ fontSize: "14px", color: "#1a1a1a", lineHeight: 1.5, marginTop: "4px" }}>
                  {question.text}
                </div>
              </div>
            )}

            {customQuestions.length === 0 ? (
              <div
                style={{
                  border: "1px dashed #e5e5e5", borderRadius: "12px",
                  padding: "24px", textAlign: "center", color: "#666", fontSize: "14px",
                }}
              >
                You haven't added any custom questions yet.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {customQuestions.map((cq) => (
                  <div
                    key={cq.id}
                    style={{
                      backgroundColor: "#ffffff", border: "1px solid #e5e5e5",
                      borderRadius: "12px", padding: "14px",
                    }}
                  >
                    <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
                      <span style={badgeStyle}>{cq.question_type}</span>
                      {cq.company && <span style={companyTagStyle}>{cq.company}</span>}
                      {cq.is_public && (
                        <span style={{ ...companyTagStyle, backgroundColor: "#f3f4f6", color: "#666" }}>
                          Public
                        </span>
                      )}
                    </div>
                    <div
                      style={{
                        fontSize: "14px", color: "#1a1a1a", lineHeight: 1.5,
                        marginTop: "10px", marginBottom: "12px",
                      }}
                    >
                      {cq.question_text}
                    </div>
                    <button
                      type="button"
                      onClick={() => handlePracticeCustom(cq)}
                      disabled={loading}
                      style={{
                        backgroundColor: "#534AB7", color: "#ffffff", border: "none",
                        borderRadius: "8px", padding: "6px 14px",
                        fontSize: "13px", fontWeight: 500, cursor: "pointer",
                        fontFamily: "inherit",
                      }}
                    >
                      Practice
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {phase === "clarification" ? (
          <ClarificationPanel
            history={clarifyHistory}
            input={clarifyInput}
            onInputChange={setClarifyInput}
            onSend={handleSendClarify}
            onReady={handleReadyToAnswer}
            onSkip={handleSkipClarification}
            loading={clarifyLoading}
            error={clarifyError}
            limitReached={clarifyLimitReached}
            userExchangeCount={userExchangeCount}
          />
        ) : (
        <div style={{ animation: "fadeIn 0.3s ease" }}>
          {clarifyHistory.length > 0 && (
            <details style={{ marginBottom: "16px", border: "1px solid #e5e5e5", borderRadius: "12px", padding: "12px 16px", background: "#fafafa" }}>
              <summary style={{ cursor: "pointer", fontSize: "13px", color: "#534AB7", fontWeight: 500 }}>
                Clarification recap ({clarifyHistory.filter((m) => m.role === "user").length} {clarifyHistory.filter((m) => m.role === "user").length === 1 ? "question" : "questions"})
              </summary>
              <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "10px" }}>
                {clarifyHistory.map((m, i) => (
                  <div key={i} style={{ fontSize: "12px", color: m.role === "interviewer" ? "#3a338f" : "#444" }}>
                    <strong>{m.role === "interviewer" ? "Interviewer" : "You"}:</strong> {m.text}
                  </div>
                ))}
              </div>
            </details>
          )}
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
        )}
      </div>
      <AddCustomQuestionModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        onAdd={handleAddCustom}
      />
    </div>
  );
}

interface ClarificationPanelProps {
  history: ClarifyMsg[];
  input: string;
  onInputChange: (v: string) => void;
  onSend: () => void;
  onReady: () => void;
  onSkip: () => void;
  loading: boolean;
  error: string | null;
  limitReached: boolean;
  userExchangeCount: number;
}

function ClarificationPanel({
  history, input, onInputChange, onSend, onReady, onSkip,
  loading, error, limitReached, userExchangeCount,
}: ClarificationPanelProps) {
  const canReady = userExchangeCount >= 1 && !loading;
  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "10px" }}>
        <span style={{
          backgroundColor: "#EEEDFE", color: "#534AB7", fontSize: "11px",
          padding: "3px 10px", borderRadius: "20px", fontWeight: 500,
          textTransform: "uppercase", letterSpacing: "0.04em",
        }}>
          Clarification phase
        </span>
        <span style={{ fontSize: "12px", color: "#888" }}>
          {userExchangeCount}/{MAX_CLARIFY_EXCHANGES} questions
        </span>
      </div>

      {history.length === 0 && (
        <div style={{
          backgroundColor: "#EEEDFE", color: "#3a338f",
          fontSize: "13px", padding: "12px 14px", borderRadius: "10px",
          marginBottom: "12px", lineHeight: 1.5,
        }}>
          Before you answer, you can ask the interviewer any clarifying questions. Real interviewers expect this — it shows structured thinking.
        </div>
      )}

      {history.length > 0 && (
        <div style={{
          backgroundColor: "#fafafa", border: "1px solid #e5e5e5",
          borderRadius: "12px", padding: "14px",
          display: "flex", flexDirection: "column", gap: "10px",
          marginBottom: "12px", maxHeight: "320px", overflowY: "auto",
        }}>
          {history.map((m, i) => (
            <div
              key={i}
              style={{
                alignSelf: m.role === "user" ? "flex-end" : "flex-start",
                maxWidth: "82%",
                backgroundColor: m.role === "user" ? "#534AB7" : "#ffffff",
                color: m.role === "user" ? "#ffffff" : "#1a1a1a",
                border: m.role === "user" ? "none" : "1px solid #e5e5e5",
                borderRadius: "14px",
                padding: "8px 12px",
                fontSize: "13px", lineHeight: 1.5,
                whiteSpace: "pre-wrap",
              }}
            >
              {m.text}
            </div>
          ))}
          {loading && (
            <div style={{
              alignSelf: "flex-start", fontSize: "12px", color: "#888",
              padding: "4px 8px",
            }}>
              Interviewer is typing…
            </div>
          )}
        </div>
      )}

      {error && (
        <div style={{
          marginBottom: "10px", backgroundColor: "#FAEEDA",
          color: "#633806", fontSize: "13px", padding: "10px 12px", borderRadius: "8px",
        }}>
          {error}
        </div>
      )}

      {!limitReached && (
        <div style={{ display: "flex", gap: "8px", alignItems: "flex-end" }}>
          <textarea
            value={input}
            onChange={(e) => onInputChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                onSend();
              }
            }}
            disabled={loading}
            placeholder="Ask a clarifying question…"
            rows={1}
            style={{
              flex: 1, minHeight: "44px", maxHeight: "120px",
              border: "1px solid #e5e5e5", borderRadius: "10px",
              padding: "10px 12px", fontSize: "14px", lineHeight: 1.5,
              fontFamily: "inherit", resize: "vertical", outline: "none",
              boxSizing: "border-box", color: "#1a1a1a",
            }}
          />
          <button
            type="button"
            onClick={onSend}
            disabled={loading || !input.trim()}
            style={{
              height: "44px", padding: "0 14px",
              backgroundColor: loading || !input.trim() ? "#a8a4d8" : "#534AB7",
              color: "#ffffff", border: "none", borderRadius: "10px",
              fontSize: "13px", fontWeight: 500,
              cursor: loading || !input.trim() ? "not-allowed" : "pointer",
              fontFamily: "inherit",
              display: "inline-flex", alignItems: "center", gap: "6px",
            }}
          >
            <Send size={14} /> Send
          </button>
        </div>
      )}

      {limitReached && (
        <div style={{
          fontSize: "12px", color: "#888", marginBottom: "12px",
          fontStyle: "italic",
        }}>
          You've reached the clarification limit. Time to answer.
        </div>
      )}

      <div style={{
        display: "flex", justifyContent: "space-between", alignItems: "center",
        marginTop: "14px", gap: "10px", flexWrap: "wrap",
      }}>
        {history.length === 0 ? (
          <button
            type="button"
            onClick={onSkip}
            style={{
              background: "none", border: "none", padding: 0,
              color: "#666", fontSize: "13px", textDecoration: "underline",
              cursor: "pointer", fontFamily: "inherit",
            }}
          >
            Skip — I'll make assumptions
          </button>
        ) : <span />}
        <button
          type="button"
          onClick={onReady}
          disabled={!canReady && history.length === 0}
          style={{
            backgroundColor: canReady || limitReached ? "#534AB7" : "#a8a4d8",
            color: "#ffffff", border: "none", borderRadius: "8px",
            padding: "10px 16px", fontSize: "14px", fontWeight: 500,
            cursor: canReady || limitReached ? "pointer" : "not-allowed",
            fontFamily: "inherit",
          }}
        >
          I'm ready to answer →
        </button>
      </div>
    </div>
  );
}

const badgeStyle: React.CSSProperties = {
  backgroundColor: "#EEEDFE", color: "#534AB7", fontSize: "12px",
  padding: "3px 10px", borderRadius: "20px", fontWeight: 500,
};

const customBadgeStyle: React.CSSProperties = {
  backgroundColor: "#FAEEDA", color: "#633806", fontSize: "12px",
  padding: "3px 10px", borderRadius: "20px", fontWeight: 500,
};

const companyTagStyle: React.CSSProperties = {
  backgroundColor: "#f3f4f6", color: "#1a1a1a", fontSize: "12px",
  padding: "3px 10px", borderRadius: "20px", fontWeight: 500,
};