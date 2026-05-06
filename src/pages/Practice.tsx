import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Mic, Square, Plus, Send } from "lucide-react";
import { HomeButton } from "@/components/HomeButton";
import { supabase } from "@/integrations/supabase/client";
import posthog from "posthog-js";
import { RequireAuth } from "@/components/RequireAuth";
import { useAuth } from "@/hooks/use-auth";
import { questions, categories, type Question, type QuestionCategory } from "@/data/questions";
import { useSpeechRecognition } from "@/hooks/use-speech-recognition";
import { parseInterviews, type Interview } from "@/lib/interviews";
import { AddCustomQuestionModal } from "@/components/AddCustomQuestionModal";

type InterviewPhase = "clarification" | "answering" | "feedback";
type ChatPhaseTag = "clarification" | "answer";
type ChatMsg = { role: "user" | "interviewer"; text: string; phase: ChatPhaseTag };

const READY_REGEX = /\b(i['’]?m ready|ready to answer|let me (start|begin)|i['’]?ll (start|begin)|start my answer|begin my answer|i['’]?m going to (start|begin)|here['’]?s my answer)\b/i;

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
  const companyParam = searchParams.get("company") ?? undefined;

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
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [company, setCompany] = useState<string>("");
  const [tab, setTab] = useState<Tab>("bank");
  const [customQuestions, setCustomQuestions] = useState<CustomQuestion[]>([]);
  const [communityQuestions, setCommunityQuestions] = useState<CustomQuestion[]>([]);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [prefillQuestion, setPrefillQuestion] = useState("");

  // Track whether the user has explicitly started practicing a question.
  // Controls visibility of the "Now Practicing" card above the chat.
  const [practiceStarted, setPracticeStarted] = useState<boolean>(() => Boolean(qid || cqid));
  const nowPracticingRef = useRef<HTMLDivElement | null>(null);

  const scrollToNowPracticing = useCallback(() => {
    // Defer to next frame so the card is mounted before scrolling.
    requestAnimationFrame(() => {
      nowPracticingRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }, []);

  // My Questions list controls
  type MineSort = "newest" | "oldest" | "category";
  const [mineSort, setMineSort] = useState<MineSort>("newest");
  const [minePage, setMinePage] = useState(1);
  const [bankPage, setBankPage] = useState(1);
  const BANK_PAGE_SIZE = 5;
  const [expandedMineId, setExpandedMineId] = useState<string | null>(null);
  const MINE_PAGE_SIZE = 5;

  // Clarification phase state
  const [phase, setPhase] = useState<InterviewPhase>("clarification");
  const [chat, setChat] = useState<ChatMsg[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  // Whether the user has revealed the answer textarea in the answering phase.
  // The textarea is hidden until they explicitly click "Start writing my answer",
  // and stays hidden once they submit (until they reset / try again).
  const [answerInputVisible, setAnswerInputVisible] = useState(false);

  const resetClarification = useCallback(() => {
    setPhase("clarification");
    setChat([]);
    setChatInput("");
    setChatError(null);
    setAnswer("");
    setAnswerInputVisible(false);
  }, []);

  const speech = useSpeechRecognition({
    onTranscript: (text) => {
      // Always replace — never append to existing input
      setChatInput(text);
    },
  });

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await supabase
        .from("interviews")
        .select("id, company, interview_date, role, round")
        .eq("user_id", user.id)
        .order("interview_date", { ascending: true });
      let list = (data ?? []).map((i) => ({
        id: i.id,
        company: i.company,
        interview_date: i.interview_date,
        role: i.role ?? "Product Manager",
        round: i.round ?? "Product Sense",
        status: "active" as const,
      }));

      // If DB returned nothing (anon user blocked by RLS), fall back to localStorage
      if (list.length === 0) {
        const lsCompany = localStorage.getItem("pmic.targetCompany");
        const lsDate = localStorage.getItem("pmic.interviewDate");
        if (lsCompany) {
          list = [{
            id: "local",
            company: lsCompany,
            interview_date: lsDate ?? "",
            role: "Product Manager",
            round: "Product Sense",
            status: "active" as const,
          }];
        }
      }

      setInterviews(list);
      try {
        const fromUrl = companyParam && list.find((i) => i.company.toLowerCase() === companyParam.toLowerCase())?.company;
        if (fromUrl) {
          setCompany(fromUrl);
          try { localStorage.setItem("pmcoach.practiceCompany", fromUrl); } catch {}
        } else {
          const saved = localStorage.getItem("pmcoach.practiceCompany");
          if (saved && list.find((i) => i.company === saved)) setCompany(saved);
          else if (list.length) setCompany(list[0].company);
        }
      } catch {
        if (list.length) setCompany(list[0].company);
      }
    })();
  }, [user, companyParam]);

const handleToggleRecording = () => {
    if (speech.listening) {
      speech.stop();
    } else {
      setChatInput("");
      void speech.start();
    }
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
      setPracticeStarted(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qid]);

  const loadCustomQuestions = useCallback(async () => {
    if (!user) return;
    const { data: myData } = await supabase
      .from("custom_questions")
      .select("id, question_text, question_type, company, is_public, created_at, user_id")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });
    // Deduplicate by question_text (case-insensitive)
    const seen = new Set<string>();
    const deduped = (myData ?? []).filter(q => {
      const key = q.question_text.trim().toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    setCustomQuestions(deduped);
    // Community questions — public questions from OTHER users only
    const { data: publicData } = await supabase
      .from("custom_questions")
      .select("id, question_text, question_type, company, is_public, created_at, user_id")
      .eq("is_public", true)
      .neq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50);
    // Deduplicate by question_text (case-insensitive)
    const seenPublic = new Set<string>();
    const dedupedPublic = (publicData ?? []).filter(q => {
      const key = q.question_text.trim().toLowerCase();
      if (seenPublic.has(key)) return false;
      seenPublic.add(key);
      return true;
    });
    setCommunityQuestions(dedupedPublic);
    return myData ?? [];
  }, [user]);

  useEffect(() => {
    void loadCustomQuestions();
  }, [loadCustomQuestions]);

  // Load a custom question if cqid is in URL
  useEffect(() => {
    if (!cqid || !user) return;
    // Avoid re-fetching/resetting if this custom question is already active.
    // Without this guard, calling setSearchParams({cqid}) after handlePracticeCustom
    // re-runs this effect, re-resets chat to [], and the greeting effect doesn't
    // re-fire (question.id/phase unchanged) — leaving the UI stuck on "Loading interviewer…".
    if (question.source === "custom" && question.id === cqid) return;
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
        setPracticeStarted(true);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cqid, user]);

const filteredQuestions = useMemo(
    () => (filter === "All" ? questions : questions.filter((q) => q.category === filter)),
    [filter],
  );

  const normalizeCategory = (raw: string | null | undefined): string => {
    if (!raw || !raw.trim()) return "General";
    return raw
      .trim()
      .split(/\s+/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(" ");
  };

  const filteredCommunityAsBank = useMemo(
    () =>
      communityQuestions
        .filter((cq) => filter === "All" || normalizeCategory(cq.question_type) === filter)
        .map((cq) => customToActive(cq)),
    [communityQuestions, filter],
  );

  const filteredCustomQuestions = useMemo(() => {
    if (filter === "All") return customQuestions;
    return customQuestions.filter(
      (cq) => normalizeCategory(cq.question_type) === filter,
    );
  }, [customQuestions, filter]);

  const sortedCustomQuestions = useMemo(() => {
    const arr = [...filteredCustomQuestions];
    if (mineSort === "newest") {
      arr.sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
    } else if (mineSort === "oldest") {
      arr.sort((a, b) => (a.created_at || "").localeCompare(b.created_at || ""));
    } else {
      arr.sort((a, b) =>
        normalizeCategory(a.question_type).localeCompare(normalizeCategory(b.question_type)),
      );
    }
    return arr;
  }, [filteredCustomQuestions, mineSort]);

  const allBankQuestions = useMemo(() => [
    ...filteredQuestions.map((q) => ({ ...bankToActive(q), isCommunity: false })),
    ...filteredCommunityAsBank.map((q) => ({ ...q, isCommunity: true })),
  ], [filteredQuestions, filteredCommunityAsBank]);

  const bankTotalPages = Math.max(1, Math.ceil(allBankQuestions.length / BANK_PAGE_SIZE));
  const bankCurrentPage = Math.min(bankPage, bankTotalPages);
  const paginatedBankQuestions = useMemo(
    () => allBankQuestions.slice((bankCurrentPage - 1) * BANK_PAGE_SIZE, bankCurrentPage * BANK_PAGE_SIZE),
    [allBankQuestions, bankCurrentPage],
  );

  const mineTotalPages = Math.max(1, Math.ceil(sortedCustomQuestions.length / MINE_PAGE_SIZE));
  const mineCurrentPage = Math.min(minePage, mineTotalPages);
  const paginatedCustomQuestions = useMemo(
    () =>
      sortedCustomQuestions.slice(
        (mineCurrentPage - 1) * MINE_PAGE_SIZE,
        mineCurrentPage * MINE_PAGE_SIZE,
      ),
    [sortedCustomQuestions, mineCurrentPage],
  );

  useEffect(() => {
    setMinePage(1);
    setBankPage(1);
  }, [filter, mineSort, tab]);

  const handleNext = () => {
    const allBankQuestions = [
      ...filteredQuestions.map(bankToActive),
      ...filteredCommunityAsBank,
    ];
    const cur = allBankQuestions.find((q) => q.id === question.id);
    setQuestion(pickRandom(allBankQuestions, cur));
    setAnswer(""); setError(null);
    if (cqid) setSearchParams({}, { replace: true });
    resetClarification();
    setPracticeStarted(true);
    scrollToNowPracticing();
  };
  const handleShuffle = () => {
    const cur = question.source === "bank"
      ? questions.find((q) => String(q.id) === question.id)
      : undefined;
    setQuestion(bankToActive(pickRandom(questions, cur)));
    setFilter("All"); setAnswer(""); setError(null);
    if (cqid) setSearchParams({}, { replace: true });
    resetClarification();
    setPracticeStarted(true);
    scrollToNowPracticing();
  };
  const handleFilterChange = (f: Filter) => {
    setFilter(f);
    setBankPage(1);
    setMinePage(1);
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
    posthog.capture("answer_submitted", {
      question_id: question.id,
      question_category: question.category,
      answer_length: answer.trim().length,
    });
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
      posthog.capture("feedback_received", {
        question_id: question.id,
        question_category: question.category,
        session_id: data.id,
      });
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
    setChatInput(""); // Clear immediately so mic starts fresh next time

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
      posthog.capture("feedback_received", {
        question_id: question.id,
        question_category: question.category,
        session_id: data.id,
      });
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
    setAnswerInputVisible(false);
  };

const handleAddCustom = async (input: {
    question_text: string;
    question_type: string;
    company: string | null;
    is_public: boolean;
  }) => {
    if (!user) throw new Error("Not signed in");
    // Check for duplicate before inserting
    const isDuplicate = customQuestions.some(
      q => q.question_text.trim().toLowerCase() === input.question_text.trim().toLowerCase()
    );
    if (isDuplicate) throw new Error("You've already added this question.");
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
    setPracticeStarted(true);
    scrollToNowPracticing();
  };

  const filterButtons: Filter[] = ["All", ...categories];

  const trimmedSearch = search.trim();
  const isSearching = trimmedSearch.length > 0;
  const searchLower = trimmedSearch.toLowerCase();

  const searchBankResults = useMemo(
    () =>
      isSearching
        ? questions.filter((q) => q.text.toLowerCase().includes(searchLower))
        : [],
    [isSearching, searchLower],
  );

const searchCustomResults = useMemo(
    () =>
      isSearching
        ? customQuestions.filter((cq) =>
            cq.question_text.toLowerCase().includes(searchLower),
          )
        : [],
    [isSearching, searchLower, customQuestions],
  );

  const searchCommunityResults = useMemo(
    () =>
      isSearching
        ? communityQuestions.filter((cq) =>
            cq.question_text.toLowerCase().includes(searchLower),
          )
        : [],
    [isSearching, searchLower, communityQuestions],
  );

  const totalSearchResults = searchBankResults.length + searchCustomResults.length + searchCommunityResults.length;

  const handlePracticeBank = (q: Question) => {
    setQuestion(bankToActive(q));
    setAnswer("");
    setError(null);
    setTab("bank");
    setSearchParams({ qid: String(q.id) }, { replace: true });
    resetClarification();
    setPracticeStarted(true);
    scrollToNowPracticing();
  };

  const openAddModalWithPrefill = (text: string) => {
    setPrefillQuestion(text);
    setAddModalOpen(true);
  };

  return (
    <div style={{ fontFamily: "Inter, system-ui, sans-serif", backgroundColor: "#ffffff" }} className="min-h-screen">
      <div className="mx-auto" style={{ maxWidth: "600px", padding: "24px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "32px 1fr 32px", alignItems: "center", marginBottom: "20px" }}>
          <HomeButton />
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

        {/* Search bar */}
        <div style={{ marginBottom: "12px" }}>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search questions..."
            style={{
              width: "100%", height: "42px", padding: "0 14px",
              border: "1px solid #e5e5e5", borderRadius: "10px",
              fontSize: "14px", fontFamily: "inherit", outline: "none",
              backgroundColor: "#ffffff", color: "#1a1a1a", boxSizing: "border-box",
            }}
          />
        </div>

        {!isSearching && (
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

        {/* Tabs: Question bank | My questions (hidden while searching) */}
        {!isSearching && (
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
        )}

        {isSearching ? (
          <div style={{ marginBottom: "16px" }}>
            {totalSearchResults === 0 ? (
              <div
                style={{
                  border: "1px dashed #e5e5e5", borderRadius: "12px",
                  padding: "24px", textAlign: "center",
                }}
              >
                <div style={{ color: "#666", fontSize: "14px", marginBottom: "12px" }}>
                  No questions found for "{trimmedSearch}".
                </div>
                <button
                  type="button"
                  onClick={() => openAddModalWithPrefill(trimmedSearch)}
                  style={{
                    display: "inline-flex", alignItems: "center", gap: "6px",
                    backgroundColor: "#534AB7", color: "#ffffff", border: "none",
                    borderRadius: "8px", padding: "8px 14px",
                    fontSize: "13px", fontWeight: 500, cursor: "pointer", fontFamily: "inherit",
                  }}
                >
                  <Plus size={14} /> Add this as a custom question
                </button>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                <div style={{ fontSize: "13px", color: "#666" }}>
                  {totalSearchResults} {totalSearchResults === 1 ? "result" : "results"}
                </div>
                {searchBankResults.map((q) => (
                  <div
                    key={`bank-${q.id}`}
                    style={{
                      backgroundColor: "#ffffff", border: "1px solid #e5e5e5",
                      borderRadius: "12px", padding: "14px",
                    }}
                  >
                    <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
                      <span style={badgeStyle}>{q.category}</span>
                    </div>
                    <div style={{ fontSize: "14px", color: "#1a1a1a", lineHeight: 1.5, marginTop: "10px", marginBottom: "12px" }}>
                      {q.text}
                    </div>
                    <button
                      type="button"
                      onClick={() => handlePracticeBank(q)}
                      disabled={loading}
                      style={{
                        backgroundColor: "#534AB7", color: "#ffffff", border: "none",
                        borderRadius: "8px", padding: "6px 14px",
                        fontSize: "13px", fontWeight: 500, cursor: "pointer", fontFamily: "inherit",
                      }}
                    >
                      Practice
                    </button>
                  </div>
                ))}
                {searchCustomResults.map((cq) => (
                  <div
                    key={`custom-${cq.id}`}
                    style={{
                      backgroundColor: "#ffffff", border: "1px solid #e5e5e5",
                      borderRadius: "12px", padding: "14px",
                    }}
                  >
                    <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
                      <span style={normalizeCategory(cq.question_type) === "General" ? neutralBadgeStyle : badgeStyle}>
                        {normalizeCategory(cq.question_type)}
                      </span>
                      <span style={customBadgeStyle}>My question</span>
                      {cq.company && <span style={companyTagStyle}>{cq.company}</span>}
                    </div>
                    <div style={{ fontSize: "14px", color: "#1a1a1a", lineHeight: 1.5, marginTop: "10px", marginBottom: "12px" }}>
                      {cq.question_text}
                    </div>
                    <button
                      type="button"
                      onClick={() => handlePracticeCustom(cq)}
                      disabled={loading}
                      style={{
                        backgroundColor: "#534AB7", color: "#ffffff", border: "none",
                        borderRadius: "8px", padding: "6px 14px",
                        fontSize: "13px", fontWeight: 500, cursor: "pointer", fontFamily: "inherit",
                      }}
                    >
                      Practice
                    </button>
                  </div>
                ))}
                {searchCommunityResults.map((cq) => (
                  <div
                    key={`community-${cq.id}`}
                    style={{
                      backgroundColor: "#ffffff", border: "1px solid #e5e5e5",
                      borderRadius: "12px", padding: "14px",
                    }}
                  >
                    <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
                      <span style={normalizeCategory(cq.question_type) === "General" ? neutralBadgeStyle : badgeStyle}>
                        {normalizeCategory(cq.question_type)}
                      </span>
                      <span style={{ ...companyTagStyle, backgroundColor: "#f0fdf4", color: "#166534" }}>Community</span>
                      {cq.company && <span style={companyTagStyle}>{cq.company}</span>}
                    </div>
                    <div style={{ fontSize: "14px", color: "#1a1a1a", lineHeight: 1.5, marginTop: "10px", marginBottom: "12px" }}>
                      {cq.question_text}
                    </div>
                    <button
                      type="button"
                      onClick={() => handlePracticeCustom(cq)}
                      disabled={loading}
                      style={{
                        backgroundColor: "#534AB7", color: "#ffffff", border: "none",
                        borderRadius: "8px", padding: "6px 14px",
                        fontSize: "13px", fontWeight: 500, cursor: "pointer", fontFamily: "inherit",
                      }}
                    >
                      Practice
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
) : tab === "bank" ? (
          <div style={{ marginBottom: "16px" }}>
            {/* Unified question list */}
            <div style={{ border: "1px solid #e5e5e5", borderRadius: "12px", overflow: "hidden", backgroundColor: "#ffffff", marginBottom: "12px" }}>
              {paginatedBankQuestions.map((q, idx) => (
                <div key={q.id} style={{ borderTop: idx === 0 ? "none" : "1px solid #f0f0f0" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", padding: "12px 14px" }}>
                    <span style={{ ...badgeStyle, flexShrink: 0, fontSize: "11px", padding: "2px 8px" }}>
                      {q.category}
                    </span>
                    {q.isCommunity && (
                      <span style={{ backgroundColor: "#f0fdf4", color: "#166534", fontSize: "11px", padding: "2px 8px", borderRadius: "20px", fontWeight: 500, flexShrink: 0 }}>
                        Community
                      </span>
                    )}
                    <span style={{ flex: 1, fontSize: "13px", color: "#1a1a1a", lineHeight: 1.4, minWidth: 0 }}>
                      {q.text}
                    </span>
                  <button
                      type="button"
                      onClick={() => {
                        setQuestion(q);
                        setPracticeStarted(true);
                        scrollToNowPracticing();
                        resetClarification();
                        setSearchParams(q.source === "bank" ? { qid: q.id } : { cqid: q.id }, { replace: true });
                        posthog.capture("practice_started", {
                          question_id: q.id,
                          question_category: q.category,
                          question_source: q.isCommunity ? "community" : "bank",
                        });
                      }}
                      disabled={loading}
                      style={{ backgroundColor: "#534AB7", color: "#ffffff", border: "none", borderRadius: "6px", padding: "5px 12px", fontSize: "12px", fontWeight: 500, cursor: "pointer", fontFamily: "inherit", flexShrink: 0 }}
                    >
                      Practice
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination */}
            {bankTotalPages > 1 && (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", marginBottom: "16px" }}>
                <button
                  type="button"
                  onClick={() => setBankPage((p) => Math.max(1, p - 1))}
                  disabled={bankCurrentPage === 1}
                  style={{ width: "32px", height: "32px", borderRadius: "8px", border: "1px solid #e5e5e5", backgroundColor: "#ffffff", color: bankCurrentPage === 1 ? "#bbb" : "#1a1a1a", fontSize: "14px", cursor: bankCurrentPage === 1 ? "not-allowed" : "pointer", fontFamily: "inherit", display: "flex", alignItems: "center", justifyContent: "center" }}
                >
                  ‹
                </button>
                {Array.from({ length: bankTotalPages }, (_, i) => i + 1)
                  .filter((p) => p === 1 || p === bankTotalPages || Math.abs(p - bankCurrentPage) <= 1)
                  .reduce<(number | "...")[]>((acc, p, i, arr) => {
                    if (i > 0 && p - (arr[i - 1] as number) > 1) acc.push("...");
                    acc.push(p);
                    return acc;
                  }, [])
                  .map((p, i) =>
                    p === "..." ? (
                      <span key={`ellipsis-${i}`} style={{ fontSize: "13px", color: "#888", padding: "0 4px" }}>…</span>
                    ) : (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setBankPage(p as number)}
                        style={{ width: "32px", height: "32px", borderRadius: "8px", border: `1px solid ${bankCurrentPage === p ? "#534AB7" : "#e5e5e5"}`, backgroundColor: bankCurrentPage === p ? "#534AB7" : "#ffffff", color: bankCurrentPage === p ? "#ffffff" : "#1a1a1a", fontSize: "13px", fontWeight: bankCurrentPage === p ? 600 : 400, cursor: "pointer", fontFamily: "inherit" }}
                      >
                        {p}
                      </button>
                    )
                  )}
                <button
                  type="button"
                  onClick={() => setBankPage((p) => Math.min(bankTotalPages, p + 1))}
                  disabled={bankCurrentPage === bankTotalPages}
                  style={{ width: "32px", height: "32px", borderRadius: "8px", border: "1px solid #e5e5e5", backgroundColor: "#ffffff", color: bankCurrentPage === bankTotalPages ? "#bbb" : "#1a1a1a", fontSize: "14px", cursor: bankCurrentPage === bankTotalPages ? "not-allowed" : "pointer", fontFamily: "inherit", display: "flex", alignItems: "center", justifyContent: "center" }}
                >
                  ›
                </button>
                <span style={{ fontSize: "12px", color: "#888", marginLeft: "8px" }}>
                  Page {bankCurrentPage} of {bankTotalPages}
                </span>
              </div>
            )}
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
                {sortedCustomQuestions.length} {sortedCustomQuestions.length === 1 ? "question" : "questions"}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <label style={{ fontSize: "12px", color: "#666" }}>Sort by:</label>
                <select
                  value={mineSort}
                  onChange={(e) => setMineSort(e.target.value as MineSort)}
                  style={{
                    fontSize: "12px", color: "#1a1a1a",
                    border: "1px solid #e5e5e5", borderRadius: "8px",
                    padding: "5px 8px", background: "#ffffff",
                    fontFamily: "inherit", cursor: "pointer",
                  }}
                >
                  <option value="newest">Newest</option>
                  <option value="oldest">Oldest</option>
                  <option value="category">Category</option>
                </select>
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
            </div>

            {sortedCustomQuestions.length === 0 ? (
              <div
                style={{
                  border: "1px dashed #e5e5e5", borderRadius: "12px",
                  padding: "24px", textAlign: "center", color: "#666", fontSize: "14px",
                }}
              >
                {customQuestions.length === 0
                  ? "You haven't added any custom questions yet."
                  : `No custom questions in ${filter}.`}
              </div>
            ) : (
              <>
                <div
                  style={{
                    border: "1px solid #e5e5e5", borderRadius: "12px",
                    overflow: "hidden", backgroundColor: "#ffffff",
                  }}
                >
                  {paginatedCustomQuestions.map((cq, idx) => {
                    const expanded = expandedMineId === cq.id;
                    const truncated =
                      cq.question_text.length > 60
                        ? cq.question_text.slice(0, 60).trimEnd() + "…"
                        : cq.question_text;
                    const cat = normalizeCategory(cq.question_type);
                    return (
                      <div
                        key={cq.id}
                        style={{
                          borderTop: idx === 0 ? "none" : "1px solid #f0f0f0",
                        }}
                      >
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => setExpandedMineId(expanded ? null : cq.id)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setExpandedMineId(expanded ? null : cq.id);
                            }
                          }}
                          style={{
                            display: "flex", alignItems: "center", gap: "10px",
                            padding: "8px 12px", cursor: "pointer",
                            backgroundColor: expanded ? "#fafafa" : "#ffffff",
                          }}
                        >
                          <span
                            style={{
                              ...(cat === "General" ? neutralBadgeStyle : badgeStyle),
                              flexShrink: 0, fontSize: "11px", padding: "2px 8px",
                            }}
                          >
                            {cat}
                          </span>
                          <span
                            style={{
                              flex: 1, fontSize: "13px", color: "#1a1a1a",
                              overflow: "hidden", textOverflow: "ellipsis",
                              whiteSpace: "nowrap", minWidth: 0,
                            }}
                          >
                            {truncated}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePracticeCustom(cq);
                            }}
                            disabled={loading}
                            style={{
                              backgroundColor: "#534AB7", color: "#ffffff", border: "none",
                              borderRadius: "6px", padding: "4px 10px",
                              fontSize: "12px", fontWeight: 500, cursor: "pointer",
                              fontFamily: "inherit", flexShrink: 0,
                            }}
                          >
                            Practice
                          </button>
                        </div>
                        {expanded && (
                          <div
                            style={{
                              padding: "0 12px 12px 12px",
                              backgroundColor: "#fafafa",
                            }}
                          >
                            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginBottom: "8px" }}>
                              {cq.company && <span style={companyTagStyle}>{cq.company}</span>}
                              {cq.is_public && (
                                <span style={{ ...companyTagStyle, backgroundColor: "#f3f4f6", color: "#666" }}>
                                  Public
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: "13px", color: "#1a1a1a", lineHeight: 1.55 }}>
                              {cq.question_text}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                {mineTotalPages > 1 && (
                  <div
                    style={{
                      display: "flex", justifyContent: "center", alignItems: "center",
                      gap: "12px", marginTop: "12px",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setMinePage((p) => Math.max(1, p - 1))}
                      disabled={mineCurrentPage === 1}
                      style={{
                        background: "#ffffff",
                        border: "1px solid #e5e5e5",
                        borderRadius: "8px", padding: "5px 12px",
                        fontSize: "12px", fontFamily: "inherit",
                        color: mineCurrentPage === 1 ? "#bbb" : "#1a1a1a",
                        cursor: mineCurrentPage === 1 ? "not-allowed" : "pointer",
                      }}
                    >
                      Previous
                    </button>
                    <span style={{ fontSize: "12px", color: "#666" }}>
                      Page {mineCurrentPage} of {mineTotalPages}
                    </span>
                    <button
                      type="button"
                      onClick={() => setMinePage((p) => Math.min(mineTotalPages, p + 1))}
                      disabled={mineCurrentPage === mineTotalPages}
                      style={{
                        background: "#ffffff",
                        border: "1px solid #e5e5e5",
                        borderRadius: "8px", padding: "5px 12px",
                        fontSize: "12px", fontFamily: "inherit",
                        color: mineCurrentPage === mineTotalPages ? "#bbb" : "#1a1a1a",
                        cursor: mineCurrentPage === mineTotalPages ? "not-allowed" : "pointer",
                      }}
                    >
                      Next
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {practiceStarted && (
          <div
            ref={nowPracticingRef}
            style={{
              backgroundColor: "#ffffff", border: "1px solid #534AB7",
              borderRadius: "12px", padding: "16px",
              marginTop: "8px", marginBottom: "16px",
              scrollMarginTop: "16px",
            }}
          >
            <div
              style={{
                fontSize: "11px", color: "#534AB7", fontWeight: 600,
                textTransform: "uppercase", letterSpacing: "0.06em",
                marginBottom: "8px",
              }}
            >
              Now practicing
            </div>
            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
              <span style={badgeStyle}>{question.category}</span>
              {question.source === "custom" && <span style={customBadgeStyle}>Custom</span>}
              {question.company && <span style={companyTagStyle}>{question.company}</span>}
            </div>
            <div
              style={{
                fontSize: "14px", color: "#1a1a1a", lineHeight: 1.55, marginTop: "10px",
              }}
            >
              {question.text}
            </div>
          </div>
        )}

        {practiceStarted ? (
          <UnifiedChat
            phase={phase}
            chat={chat}
            input={chatInput}
            onInputChange={setChatInput}
            onSend={handleSendChat}
            loading={chatLoading}
            submitting={loading}
            error={chatError || error}
            onStartAnswer={handleStartAnswer}
            showStartAnswer={phase === "clarification" && userClarifyCount >= 1}
            micListening={speech.listening}
            micSupported={speech.supported}
            onToggleMic={handleToggleRecording}
            answerInputVisible={answerInputVisible}
            onRevealAnswerInput={() => setAnswerInputVisible(true)}
          />
        ) : (
          <div style={{
            border: "1px dashed #e5e5e5", borderRadius: "12px",
            padding: "32px 24px", textAlign: "center",
            backgroundColor: "#fafafa",
          }}>
            <div style={{ fontSize: "24px", marginBottom: "12px" }}>☝️</div>
            <div style={{ fontSize: "14px", fontWeight: 500, color: "#1a1a1a", marginBottom: "6px" }}>
              Pick a question to start
            </div>
            <div style={{ fontSize: "13px", color: "#888", lineHeight: 1.5 }}>
              Choose any question from the list above and click Practice to begin your session.
            </div>
          </div>
        )}
      </div>
      <AddCustomQuestionModal
        open={addModalOpen}
        onClose={() => { setAddModalOpen(false); setPrefillQuestion(""); }}
        initialText={prefillQuestion}
        onAdd={handleAddCustom}
      />
    </div>
  );
}

interface UnifiedChatProps {
  phase: InterviewPhase;
  chat: ChatMsg[];
  input: string;
  onInputChange: (v: string) => void;
  onSend: () => void;
  loading: boolean;
  submitting: boolean;
  error: string | null;
  onStartAnswer: () => void;
  showStartAnswer: boolean;
  micListening: boolean;
  micSupported: boolean;
  onToggleMic: () => void;
  answerInputVisible: boolean;
  onRevealAnswerInput: () => void;
}

function UnifiedChat({
  phase, chat, input, onInputChange, onSend,
  loading, submitting, error, onStartAnswer, showStartAnswer,
  micListening, micSupported, onToggleMic,
  answerInputVisible, onRevealAnswerInput,
}: UnifiedChatProps) {
  const isAnswering = phase === "answering";
  const chatBottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chat, loading, submitting]);
  const disabled = loading || submitting;
  const canSend = !disabled && input.trim().length > 0;
  const placeholder = isAnswering
    ? "Type your full answer here..."
    : "Ask a clarifying question, or say 'I'm ready to answer'...";
  // Hide the entire input section while feedback is being generated, and
  // in the answering phase until the user explicitly clicks "Start writing".
  const showInputArea =
    !submitting && (!isAnswering || answerInputVisible);
  const showStartWritingCta =
    isAnswering && !answerInputVisible && !submitting;

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "10px" }}>
        <span style={{
          backgroundColor: isAnswering ? "#FAEEDA" : "#EEEDFE",
          color: isAnswering ? "#633806" : "#534AB7",
          fontSize: "11px",
          padding: "3px 10px", borderRadius: "20px", fontWeight: 500,
          textTransform: "uppercase", letterSpacing: "0.04em",
          transition: "background-color 0.3s ease, color 0.3s ease",
        }}>
          {isAnswering ? "Answering" : "Clarifying"}
        </span>
      </div>

      <div style={{
        backgroundColor: "#fafafa", border: "1px solid #e5e5e5",
        borderRadius: "12px", padding: "14px",
        display: "flex", flexDirection: "column", gap: "10px",
        marginBottom: "12px", maxHeight: "420px", overflowY: "auto",
      }}>
        {chat.length === 0 && (
          <div style={{ fontSize: "13px", color: "#888", padding: "8px" }}>
            Loading interviewer…
          </div>
        )}
        {chat.map((m, i) => (
          <div
            key={i}
            style={{
              alignSelf: m.role === "user" ? "flex-end" : "flex-start",
              maxWidth: "85%",
              backgroundColor: m.role === "user" ? "#534AB7" : "#ffffff",
              color: m.role === "user" ? "#ffffff" : "#1a1a1a",
              border: m.role === "user" ? "none" : "1px solid #e5e5e5",
              borderRadius: "14px",
              padding: "10px 13px",
              fontSize: "13px", lineHeight: 1.55,
              whiteSpace: "pre-wrap",
            }}
          >
            {m.text}
            {m.phase === "answer" && (
              <div style={{
                marginTop: "6px", fontSize: "10px", opacity: 0.7,
                textTransform: "uppercase", letterSpacing: "0.04em",
              }}>
                Your answer
              </div>
            )}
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
        {submitting && (
          <div style={{
            alignSelf: "flex-start", fontSize: "12px", color: "#534AB7",
            padding: "4px 8px",
          }}>
            Generating feedback…
          </div>
        )}
        <div ref={chatBottomRef} />
      </div>

      {error && (
        <div style={{
          marginBottom: "10px", backgroundColor: "#FAEEDA",
          color: "#633806", fontSize: "13px", padding: "10px 12px", borderRadius: "8px",
        }}>
          {error}
        </div>
      )}

      {showStartWritingCta && (
        <div style={{ display: "flex", justifyContent: "center", marginTop: "4px" }}>
          <button
            type="button"
            onClick={onRevealAnswerInput}
            style={{
              backgroundColor: "#534AB7", color: "#ffffff", border: "none",
              borderRadius: "10px", padding: "10px 18px",
              fontSize: "14px", fontWeight: 500, cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            Start writing my answer →
          </button>
        </div>
      )}

      {showInputArea && (
      <div style={{ display: "flex", gap: "8px", alignItems: "flex-end" }}>
        <div style={{ flex: 1, position: "relative" }}>
          <textarea
            value={input}
            onChange={(e) => onInputChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !isAnswering) {
                e.preventDefault();
                onSend();
              }
            }}
            disabled={disabled}
            placeholder={micListening ? "Listening…" : placeholder}
            rows={isAnswering ? 6 : 1}
            style={{
              width: "100%",
              minHeight: isAnswering ? "140px" : "44px",
              maxHeight: isAnswering ? "400px" : "120px",
              border: `1px solid ${micListening ? "#ef4444" : "#e5e5e5"}`,
              borderRadius: "10px",
              padding: "10px 44px 10px 12px",
              fontSize: "14px", lineHeight: 1.6,
              fontFamily: "inherit", resize: "vertical", outline: "none",
              boxSizing: "border-box", color: "#1a1a1a",
              transition: "min-height 0.3s ease, border-color 0.2s ease",
            }}
          />
          {micSupported && (
            <button
              type="button"
              onClick={onToggleMic}
              disabled={disabled}
              aria-label={micListening ? "Stop recording" : "Start voice input"}
              title={micListening ? "Stop recording" : "Start voice input"}
              style={{
                position: "absolute",
                right: "8px",
                bottom: "8px",
                width: "32px",
                height: "32px",
                borderRadius: "50%",
                border: "none",
                cursor: disabled ? "not-allowed" : "pointer",
                backgroundColor: micListening ? "#ef4444" : "#EEEDFE",
                color: micListening ? "#ffffff" : "#534AB7",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                animation: micListening ? "pmcoach-pulse 1.2s ease-in-out infinite" : "none",
                transition: "background-color 0.2s ease, color 0.2s ease",
              }}
            >
              {micListening ? <Square size={14} fill="currentColor" /> : <Mic size={16} />}
            </button>
          )}
        </div>
        {!isAnswering && (
          <button
            type="button"
            onClick={onSend}
            disabled={!canSend}
            style={{
              height: "44px", padding: "0 14px",
              backgroundColor: !canSend ? "#a8a4d8" : "#534AB7",
              color: "#ffffff", border: "none", borderRadius: "10px",
              fontSize: "13px", fontWeight: 500,
              cursor: !canSend ? "not-allowed" : "pointer",
              fontFamily: "inherit",
              display: "inline-flex", alignItems: "center", gap: "6px",
            }}
          >
            <Send size={14} /> Send
          </button>
        )}
      </div>
      )}

      {isAnswering && showInputArea && (
        <button
          type="button"
          onClick={onSend}
          disabled={!canSend}
          style={{
            marginTop: "12px", width: "100%", height: "48px",
            backgroundColor: !canSend ? "#a8a4d8" : "#534AB7",
            color: "#ffffff", border: "none", borderRadius: "8px",
            fontSize: "15px", fontWeight: 500,
            cursor: !canSend ? "not-allowed" : "pointer", fontFamily: "inherit",
          }}
        >
          {submitting ? "Generating feedback…" : "Submit answer →"}
        </button>
      )}

      {showStartAnswer && !isAnswering && !submitting && (
        <div style={{ marginTop: "12px", display: "flex", justifyContent: "center" }}>
          <button
            type="button"
            onClick={onStartAnswer}
            disabled={disabled}
            style={{
              background: "none", border: "1px dashed #534AB7",
              color: "#534AB7", borderRadius: "20px",
              padding: "6px 14px", fontSize: "12px", fontWeight: 500,
              cursor: disabled ? "not-allowed" : "pointer", fontFamily: "inherit",
            }}
          >
            Start my answer →
          </button>
        </div>
      )}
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

const neutralBadgeStyle: React.CSSProperties = {
  backgroundColor: "#f3f4f6", color: "#666", fontSize: "12px",
  padding: "3px 10px", borderRadius: "20px", fontWeight: 500,
};
