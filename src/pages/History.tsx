import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { RequireAuth } from "@/components/RequireAuth";

type SessionRow = {
  id: string;
  question_type: string;
  question_text: string;
  overall_score: number;
  created_at: string;
  company: string | null;
};

function relativeDate(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const day = 86400000;
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfThat = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const dayDiff = Math.round((startOfToday - startOfThat) / day);
  if (dayDiff <= 0) return "Today";
  if (dayDiff === 1) return "Yesterday";
  if (dayDiff < 7) return `${dayDiff} days ago`;
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function tagColors(type: string): { bg: string; color: string } {
  const t = type.toLowerCase();
  if (t.includes("metric")) return { bg: "#FAEEDA", color: "#633806" };
  if (t.includes("design") || t.includes("execution")) return { bg: "#E1F5EE", color: "#0F6E56" };
  return { bg: "#EEEDFE", color: "#534AB7" };
}

export default function HistoryPage() {
  return (
    <RequireAuth>
      <History />
    </RequireAuth>
  );
}

function History() {
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("sessions")
        .select("id, question_type, question_text, overall_score, created_at, company")
        .order("created_at", { ascending: false })
        .limit(50);
      if (cancelled) return;
      if (data) setSessions(data as SessionRow[]);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, []);

  const trend = sessions.slice(0, 3).map((s) => s.overall_score).reverse();
  const trendDelta = trend.length >= 2 ? trend[trend.length - 1] - trend[0] : 0;

  return (
    <div style={{ fontFamily: "Inter, system-ui, sans-serif", backgroundColor: "#ffffff" }} className="min-h-screen">
      <div className="mx-auto" style={{ maxWidth: "600px", padding: "24px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "32px 1fr 32px", alignItems: "center", marginBottom: "20px" }}>
          <Link to="/dashboard" aria-label="Back" style={{ color: "#1a1a1a", textDecoration: "none", display: "inline-flex" }}>
            <ArrowLeft size={20} />
          </Link>
          <div style={{ textAlign: "center", color: "#1a1a1a", fontSize: "15px", fontWeight: 500 }}>Your sessions</div>
          <div />
        </div>

        {loading ? (
          <div style={{ color: "#666", fontSize: "14px", padding: "20px 0" }}>Loading…</div>
        ) : sessions.length === 0 ? (
          <div style={{ backgroundColor: "#ffffff", border: "1px solid #e5e5e5", borderRadius: "12px", padding: "20px", marginBottom: "16px", textAlign: "center" }}>
            <div style={{ fontSize: "14px", color: "#1a1a1a", marginBottom: "8px" }}>No sessions yet</div>
            <div style={{ fontSize: "13px", color: "#666", marginBottom: "16px" }}>
              Practice your first question to start building your readiness trend.
            </div>
            <Link to="/practice" style={{ display: "inline-block", backgroundColor: "#534AB7", color: "#ffffff", padding: "10px 20px", borderRadius: "8px", fontSize: "14px", fontWeight: 500, textDecoration: "none" }}>
              Start practicing →
            </Link>
          </div>
        ) : (
          <>
            {trend.length > 0 && (
              <div style={{ backgroundColor: "#ffffff", border: "1px solid #e5e5e5", borderRadius: "12px", padding: "20px", marginBottom: "16px" }}>
                <div style={{ fontSize: "13px", color: "#666", marginBottom: "8px" }}>Readiness trend</div>
                <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap" }}>
                  {trend.map((score, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "center" }}>
                      <span style={{ fontSize: "24px", fontWeight: 500, color: "#534AB7" }}>{score}</span>
                      {i < trend.length - 1 && <ArrowRight size={16} color="#999" style={{ marginInline: "8px" }} />}
                    </div>
                  ))}
                </div>
                <div style={{ fontSize: "13px", color: trendDelta >= 0 ? "#0F6E56" : "#EF9F27", marginTop: "8px" }}>
                  {trend.length < 2
                    ? "Practice more to see your trend"
                    : trendDelta > 0 ? `Improving — up ${trendDelta} points`
                    : trendDelta < 0 ? `Down ${Math.abs(trendDelta)} points`
                    : "Holding steady"}
                </div>
              </div>
            )}

            <div style={{ backgroundColor: "#ffffff", border: "1px solid #e5e5e5", borderRadius: "12px", overflow: "hidden", marginBottom: "16px" }}>
              <div style={{ padding: "16px 20px", borderBottom: "1px solid #e5e5e5", fontSize: "14px", fontWeight: 500, color: "#1a1a1a" }}>
                Recent sessions
              </div>
              {sessions.map((s, i) => {
                const scoreColor = s.overall_score >= 65 ? "#0F6E56" : "#EF9F27";
                const isLast = i === sessions.length - 1;
                const tag = tagColors(s.question_type);
                return (
                  <Link key={s.id} to={`/feedback?id=${s.id}`}
                    style={{ padding: "14px 20px", borderBottom: isLast ? "none" : "1px solid #e5e5e5", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", textDecoration: "none", color: "inherit" }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: "13px", color: "#1a1a1a", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", marginBottom: "4px" }}>
                        {s.question_text}
                      </div>
                      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                        <span style={{ display: "inline-block", fontSize: "11px", backgroundColor: tag.bg, color: tag.color, padding: "2px 8px", borderRadius: "20px", fontWeight: 500 }}>
                          {s.question_type}
                        </span>
                        {s.company && (
                          <span style={{ display: "inline-block", fontSize: "11px", backgroundColor: "#f0f0f0", color: "#444", padding: "2px 8px", borderRadius: "20px", fontWeight: 500 }}>
                            {s.company}
                          </span>
                        )}
                      </div>
                    </div>
                    <div style={{ textAlign: "right", flexShrink: 0 }}>
                      <div style={{ fontSize: "16px", fontWeight: 500, color: scoreColor }}>{s.overall_score}</div>
                      <div style={{ fontSize: "11px", color: "#888", marginTop: "2px" }}>{relativeDate(s.created_at)}</div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </>
        )}

        <Link to="/practice" style={{ display: "flex", alignItems: "center", justifyContent: "center", width: "100%", height: "48px", backgroundColor: "#534AB7", color: "#ffffff", borderRadius: "8px", fontSize: "15px", fontWeight: 500, textDecoration: "none" }}>
          Practice a question →
        </Link>
      </div>
    </div>
  );
}