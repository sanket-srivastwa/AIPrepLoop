import { useEffect, useState } from "react";
import { Link, useSearchParams, useNavigate } from "react-router-dom";
import { Flame, Sparkles, ChevronDown, Home, RotateCcw, History } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { RequireAuth } from "@/components/RequireAuth";
import { HomeButton } from "@/components/HomeButton";
import { SaveProgressBanner } from "@/components/SaveProgressBanner";
import { useAuth } from "@/hooks/use-auth";
import { questions as bankQuestions } from "@/data/questions";

export type Feedback = {
  overall_score: number;
  overall_comment: string;
  strongest_dimension: string;
  dimensions: {
    structure: { score: number; comment: string };
    depth: { score: number; comment: string };
    insight: { score: number; comment: string };
    recommendation: { score: number; comment: string };
  };
  biggest_gap: string;
  what_worked: string;
  model_answer_outline: string;
  clarification_quality?: { score: number; comment: string };
  next_question_type: string;
};

const DIMENSION_LABELS: Array<{ key: keyof Feedback["dimensions"]; label: string }> = [
  { key: "structure", label: "Structure" },
  { key: "depth", label: "Depth" },
  { key: "insight", label: "Insight" },
  { key: "recommendation", label: "Recommendation" },
];

function colorForScore(score: number): string {
  return score >= 65 ? "#534AB7" : "#EF9F27";
}

export default function FeedbackPage() {
  return (
    <RequireAuth>
      <FeedbackView />
    </RequireAuth>
  );
}

function FeedbackView() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { isAnonymous } = useAuth();
  const [saved, setSaved] = useState(false);
  const id = params.get("id") ?? undefined;
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [company, setCompany] = useState<string>("");
  const [questionType, setQuestionType] = useState<string>("");
  const [questionText, setQuestionText] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const q = id
          ? supabase.from("sessions").select("id, full_feedback_json, company, question_text, question_type, user_answer").eq("id", id).maybeSingle()
          : supabase.from("sessions").select("id, full_feedback_json, company, question_text, question_type, user_answer").order("created_at", { ascending: false }).limit(1).maybeSingle();
        const { data, error } = await q;
        if (cancelled) return;
        if (error) throw error;
        if (!data) { setError("No feedback found yet. Try practicing a question first."); return; }
        setFeedback(data.full_feedback_json as unknown as Feedback);
        setCompany((data as any).company ?? "");
        setQuestionType((data as any).question_type ?? "");
        setQuestionText((data as any).question_text ?? "");
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not load feedback");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [id]);

  if (loading) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Inter, system-ui, sans-serif", color: "#534AB7", fontSize: "14px" }}>
        Loading your feedback…
      </div>
    );
  }

  if (error || !feedback) {
    return (
      <div style={{ minHeight: "100vh", fontFamily: "Inter, system-ui, sans-serif", padding: "24px" }}>
        <div className="mx-auto" style={{ maxWidth: "600px" }}>
          <div style={{ backgroundColor: "#FAEEDA", color: "#633806", padding: "16px", borderRadius: "12px", fontSize: "14px", marginBottom: "16px" }}>
            {error ?? "No feedback available."}
          </div>
          <Link to="/practice" style={{ display: "flex", alignItems: "center", justifyContent: "center", width: "100%", height: "44px", backgroundColor: "#534AB7", color: "#ffffff", borderRadius: "8px", fontSize: "14px", fontWeight: 500, textDecoration: "none" }}>
            Go to Practice
          </Link>
        </div>
      </div>
    );
  }

  const overall = feedback.overall_score;
  const overallSummary =
    overall >= 80 ? "Strong — close to interview-ready."
    : overall >= 65 ? "Good — above average. Room to improve."
    : overall >= 50 ? "Decent — clear gaps to address."
    : "Needs work — focus on the basics first.";

  return (
    <div style={{ fontFamily: "Inter, system-ui, sans-serif", backgroundColor: "#ffffff" }} className="min-h-screen">
      <div className="mx-auto" style={{ maxWidth: "600px", padding: "24px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "32px 1fr 32px", alignItems: "center", marginBottom: "20px" }}>
          <HomeButton />
          <div style={{ textAlign: "center", color: "#1a1a1a", fontSize: "15px", fontWeight: 500 }}>Your feedback</div>
          <div />
        </div>

        <div style={{ backgroundColor: "#534AB7", borderRadius: "12px", padding: "24px", color: "#ffffff", textAlign: "center", marginBottom: "16px" }}>
          {company && <div style={{ fontSize: "12px", opacity: 0.85, marginBottom: "4px" }}>For {company}</div>}
          <div style={{ fontSize: "14px", opacity: 0.85 }}>Your answer scored</div>
          <div style={{ fontSize: "48px", fontWeight: 500, margin: "8px 0", lineHeight: 1.1 }}>{overall} / 100</div>
          <div style={{ fontSize: "14px", opacity: 0.85 }}>{overallSummary}</div>
        </div>

        <div style={{ backgroundColor: "#ffffff", border: "1px solid #e5e5e5", borderRadius: "12px", padding: "20px", marginBottom: "16px" }}>
          <div style={{ fontSize: "14px", fontWeight: 500, color: "#1a1a1a", marginBottom: "14px" }}>Score breakdown</div>
          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            {DIMENSION_LABELS.map(({ key, label }) => {
              const d = feedback.dimensions[key];
              const color = colorForScore(d.score);
              return (
                <div key={key}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
                    <span style={{ fontSize: "13px", color: "#1a1a1a" }}>{label}</span>
                    <span style={{ fontSize: "13px", fontWeight: 500, color: "#1a1a1a" }}>{d.score}</span>
                  </div>
                  <div style={{ width: "100%", height: "5px", backgroundColor: "#e5e5e5", borderRadius: "3px", overflow: "hidden" }}>
                    <div style={{ width: `${d.score}%`, height: "100%", backgroundColor: color }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {feedback.clarification_quality && (
          <div style={{ backgroundColor: "#EEEDFE", border: "1px solid #d8d4f5", borderRadius: "12px", padding: "20px", marginBottom: "16px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "8px" }}>
              <span style={{ fontSize: "14px", fontWeight: 500, color: "#3a338f" }}>Clarification quality</span>
              <span style={{ fontSize: "13px", fontWeight: 500, color: "#3a338f" }}>{feedback.clarification_quality.score}/100</span>
            </div>
            <div style={{ width: "100%", height: "5px", backgroundColor: "#ffffff", borderRadius: "3px", overflow: "hidden", marginBottom: "10px" }}>
              <div style={{ width: `${feedback.clarification_quality.score}%`, height: "100%", backgroundColor: "#534AB7" }} />
            </div>
            <p style={{ fontSize: "13px", color: "#3a338f", lineHeight: 1.6, margin: 0 }}>{feedback.clarification_quality.comment}</p>
          </div>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "16px" }}>
          <div style={{ backgroundColor: "#E1F5EE", borderRadius: "12px", padding: "16px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
              <Sparkles size={16} color="#0F6E56" />
              <span style={{ fontSize: "13px", fontWeight: 500, color: "#0F6E56" }}>Strongest</span>
            </div>
            <p style={{ fontSize: "13px", color: "#0F6E56", lineHeight: 1.6, margin: 0 }}>{feedback.strongest_dimension}</p>
          </div>
          <div style={{ backgroundColor: "#FAEEDA", borderRadius: "12px", padding: "16px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
              <Flame size={16} color="#633806" />
              <span style={{ fontSize: "13px", fontWeight: 500, color: "#633806" }}>Biggest gap</span>
            </div>
            <p style={{ fontSize: "13px", color: "#633806", lineHeight: 1.6, margin: 0 }}>{feedback.biggest_gap}</p>
          </div>
        </div>

        <div style={{ backgroundColor: "#ffffff", border: "1px solid #e5e5e5", borderRadius: "12px", marginBottom: "16px", overflow: "hidden" }}>
          <button type="button" onClick={() => setOutlineOpen((v) => !v)} aria-expanded={outlineOpen}
            style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 20px", background: "transparent", border: "none", cursor: "pointer", fontFamily: "inherit", fontSize: "14px", fontWeight: 500, color: "#1a1a1a", textAlign: "left" }}>
            <span>See a strong answer outline.</span>
            <ChevronDown size={18} style={{ transform: outlineOpen ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.2s", color: "#534AB7" }} />
          </button>
          {outlineOpen && (
            <div style={{ padding: "0 20px 20px", fontSize: "13px", color: "#444", lineHeight: 1.7, whiteSpace: "pre-wrap" }}>
              {feedback.model_answer_outline}
            </div>
          )}
        </div>

        <div style={{ backgroundColor: "#ffffff", border: "1px solid #e5e5e5", borderRadius: "12px", padding: "20px", marginBottom: "16px" }}>
          <div style={{ fontSize: "14px", fontWeight: 500, color: "#1a1a1a", marginBottom: "12px" }}>Detailed feedback</div>
          {DIMENSION_LABELS.map(({ key, label }, i) => {
            const d = feedback.dimensions[key];
            return (
              <div key={key}>
                {i > 0 && <div style={{ height: "1px", backgroundColor: "#e5e5e5", margin: "14px 0" }} />}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "8px" }}>
                  <span style={{ fontSize: "13px", fontWeight: 500, color: "#1a1a1a" }}>{label}</span>
                  <span style={{ fontSize: "12px", color: "#888" }}>{d.score}/100</span>
                </div>
                <p style={{ fontSize: "13px", color: "#555", lineHeight: 1.7, margin: 0, whiteSpace: "pre-wrap" }}>{d.comment}</p>
              </div>
            );
          })}
        </div>

{/* Save progress banner for anonymous users */}
        {isAnonymous && !saved && (
          <SaveProgressBanner onSaved={() => {
            setSaved(true);
            setTimeout(() => navigate("/history"), 1500);
          }} />
        )}
        {saved && (
          <div style={{ border: "1px solid #d1fae5", borderRadius: "12px", padding: "16px", backgroundColor: "#f0fdf4", textAlign: "center", marginTop: "16px" }}>
            <div style={{ fontSize: "20px", marginBottom: "6px" }}>✅</div>
            <div style={{ fontSize: "14px", fontWeight: 500, color: "#065f46" }}>Progress saved!</div>
            <div style={{ fontSize: "12px", color: "#6b7280", marginTop: "4px" }}>You can now access your full history and dashboard.</div>
          </div>
        )}

{/* Primary — Retry same question */}
        <button
          type="button"
          onClick={async () => {
            const normalized = questionText.trim().toLowerCase();
            // Try bank questions first
            const bankMatch = bankQuestions.find(
              (q) => q.text.trim().toLowerCase() === normalized
            );
            if (bankMatch) {
              navigate(`/practice?qid=${encodeURIComponent(String(bankMatch.id))}`);
              return;
            }
            // Then custom questions
            const { data: custom } = await supabase
              .from("custom_questions")
              .select("id")
              .ilike("question_text", questionText.trim())
              .limit(1)
              .maybeSingle();
            if (custom?.id) {
              navigate(`/practice?cqid=${encodeURIComponent(custom.id)}`);
              return;
            }
            // Fallback
            navigate(`/practice`);
          }}
          style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", width: "100%", height: "48px", backgroundColor: "#534AB7", color: "#ffffff", borderRadius: "8px", fontSize: "15px", fontWeight: 500, border: "none", cursor: "pointer", fontFamily: "inherit" }}
        >
          <RotateCcw size={16} /> Retry this question
        </button>

        {/* Secondary row — Practice new + History */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", marginTop: "10px" }}>
          <Link to="/practice" style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "44px", backgroundColor: "#ffffff", border: "1px solid #534AB7", color: "#534AB7", borderRadius: "8px", fontSize: "13px", fontWeight: 500, textDecoration: "none" }}>
            New question →
          </Link>
          <Link to="/history" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", height: "44px", backgroundColor: "#ffffff", border: "1px solid #e5e5e5", color: "#1a1a1a", borderRadius: "8px", fontSize: "13px", fontWeight: 500, textDecoration: "none" }}>
            <History size={14} /> Past sessions
          </Link>
        </div>

        {/* Tertiary — Dashboard */}
        <Link to="/dashboard" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", width: "100%", height: "40px", backgroundColor: "transparent", border: "none", color: "#888", borderRadius: "8px", fontSize: "13px", textDecoration: "none", marginTop: "6px" }}>
          <Home size={14} /> Back to dashboard
        </Link>
      </div>
    </div>
  );
}
