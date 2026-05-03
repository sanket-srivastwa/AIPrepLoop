import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { HomeButton } from "@/components/HomeButton";
import { supabase } from "@/integrations/supabase/client";
import { RequireAuth } from "@/components/RequireAuth";
import { parseInterviews } from "@/lib/interviews";
import { SaveProgressBanner } from "@/components/SaveProgressBanner";
import { useAuth } from "@/hooks/use-auth";

type Dimensions = {
  structure?: { score: number };
  depth?: { score: number };
  insight?: { score: number };
  recommendation?: { score: number };
};

type SessionRow = {
  id: string;
  question_type: string;
  question_text: string;
  overall_score: number;
  created_at: string;
  company: string | null;
  full_feedback_json: { dimensions?: Dimensions } | null;
};

const DIM_LABELS: Record<keyof Dimensions, string> = {
  structure: "Structure",
  depth: "Depth",
  insight: "Insight",
  recommendation: "Recommendation",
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

function companyPalette(name: string): { bg: string; fg: string } {
  const k = name.trim().toLowerCase();
  if (k === "google") return { bg: "#E6F1FB", fg: "#185FA5" };
  if (k === "meta" || k === "facebook") return { bg: "#EEEDFE", fg: "#534AB7" };
  if (k === "amazon") return { bg: "#FAEEDA", fg: "#633806" };
  if (k === "microsoft") return { bg: "#E1F5EE", fg: "#085041" };
  return { bg: "#f4f4f5", fg: "#666666" };
}

const ALL = "__all__";
const GENERAL = "__general__";

function companyKey(c: string | null): string {
  const t = (c ?? "").trim();
  return t ? t.toLowerCase() : GENERAL;
}
function companyDisplay(c: string | null): string {
  const t = (c ?? "").trim();
  return t || "General";
}

export default function HistoryPage() {
  return <History />;
}

function History() {
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saved, setSaved] = useState(false);
  const { isAnonymous, session } = useAuth();
  const [activeTab, setActiveTab] = useState<string>(ALL);
  const [activeCompanyKeys, setActiveCompanyKeys] = useState<Set<string> | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [{ data: sessData }, { data: { user } }] = await Promise.all([
        supabase
          .from("sessions")
          .select("id, question_type, question_text, overall_score, created_at, company, full_feedback_json")
          .order("created_at", { ascending: false })
          .limit(100),
        supabase.auth.getUser(),
      ]);
      let activeKeys: Set<string> | null = null;
      if (user) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("interviews")
          .eq("user_id", user.id)
          .maybeSingle();
        const ivs = parseInterviews(profile?.interviews).filter((i) => i.status === "active");
        activeKeys = new Set(ivs.map((i) => i.company.trim().toLowerCase()));
      }
      if (cancelled) return;
      if (sessData) setSessions(sessData as unknown as SessionRow[]);
      setActiveCompanyKeys(activeKeys);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, []);

  // Sessions whose company is still an active target (or have no company at all).
  // When a user removes a company from their targets, its sessions are hidden everywhere
  // but kept in the DB — re-adding the company brings them back.
  const visibleSessions = useMemo(() => {
    if (!activeCompanyKeys) return sessions;
    return sessions.filter((s) => {
      const k = companyKey(s.company);
      if (k === GENERAL) return true;
      return activeCompanyKeys.has(k);
    });
  }, [sessions, activeCompanyKeys]);

  // Tabs: All + each unique company present in sessions
  const companyTabs = useMemo(() => {
    const seen = new Map<string, string>(); // key -> display name
    for (const s of visibleSessions) {
      const k = companyKey(s.company);
      if (!seen.has(k)) seen.set(k, companyDisplay(s.company));
    }
    return Array.from(seen.entries()).map(([key, name]) => ({ key, name }));
  }, [visibleSessions]);

  // If the active tab is no longer in the list (e.g. company was just removed), reset to All.
  useEffect(() => {
    if (activeTab === ALL) return;
    if (!companyTabs.some((t) => t.key === activeTab)) setActiveTab(ALL);
  }, [companyTabs, activeTab]);

  // Filtered sessions for the active tab (most recent first, original order)
  const filteredSessions = useMemo(() => {
    if (activeTab === ALL) return visibleSessions;
    return visibleSessions.filter((s) => companyKey(s.company) === activeTab);
  }, [visibleSessions, activeTab]);

  // Stats for the selected scope
  const stats = useMemo(() => {
    const list = filteredSessions;
    if (!list.length) return { count: 0, avg: 0, best: 0 };
    const sum = list.reduce((a, b) => a + b.overall_score, 0);
    const best = list.reduce((a, b) => Math.max(a, b.overall_score), 0);
    return { count: list.length, avg: Math.round(sum / list.length), best };
  }, [filteredSessions]);

  // Focus areas grouped by question type for the selected scope
  const focusAreas = useMemo(() => {
    const sums: Record<string, { sum: number; n: number; label: string }> = {};
    for (const s of filteredSessions) {
      const raw = (s.question_type ?? "").trim();
      if (!raw) continue;
      const k = raw.toLowerCase();
      // Title-case the type (e.g. "product sense" -> "Product Sense")
      const pretty = raw
        .split(/\s+/)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(" ");
      (sums[k] ??= { sum: 0, n: 0, label: `${pretty} questions` });
      sums[k].sum += s.overall_score;
      sums[k].n += 1;
    }
    const arr = Object.entries(sums).map(([k, v]) => ({
      key: k,
      label: v.label,
      avg: Math.round(v.sum / v.n),
    }));
    arr.sort((a, b) => a.avg - b.avg);
    return arr;
  }, [filteredSessions]);

  // Trend lines: per-company series of last-10 scores in chronological order
  const trendByCompany = useMemo(() => {
    const map = new Map<string, { name: string; scores: number[] }>();
    // sessions are most-recent-first; reverse for chronological
    const chrono = [...visibleSessions].reverse();
    for (const s of chrono) {
      const k = companyKey(s.company);
      if (!map.has(k)) map.set(k, { name: companyDisplay(s.company), scores: [] });
      map.get(k)!.scores.push(s.overall_score);
    }
    // keep last 10 of each
    for (const v of map.values()) v.scores = v.scores.slice(-10);
    return map;
  }, [visibleSessions]);

  const singleCompanyTrend = useMemo(() => {
    if (activeTab === ALL) return null;
    const series = trendByCompany.get(activeTab);
    if (!series || !series.scores.length) return null;
    const last5 = series.scores.slice(-5);
    return { name: series.name, scores: series.scores, last5 };
  }, [trendByCompany, activeTab]);

  const trendDelta = singleCompanyTrend && singleCompanyTrend.last5.length >= 2
    ? singleCompanyTrend.last5[singleCompanyTrend.last5.length - 1] - singleCompanyTrend.last5[0]
    : 0;

  const plateauHint = useMemo(() => {
    if (!singleCompanyTrend || singleCompanyTrend.last5.length < 3) return null;
    const last3 = singleCompanyTrend.last5.slice(-3);
    const max = Math.max(...last3);
    const min = Math.min(...last3);
    if (max - min <= 5) {
      const weakest = focusAreas[0]?.label ?? "depth";
      return `Plateauing — your last 3 scores are similar. Try focusing on ${weakest}.`;
    }
    return null;
  }, [singleCompanyTrend, focusAreas]);

  const scopeLabel = activeTab === ALL
    ? null
    : companyTabs.find((t) => t.key === activeTab)?.name ?? null;

if (!loading && (!session || session.user.is_anonymous)) {
    return (
      <div style={{ fontFamily: "Inter, system-ui, sans-serif", backgroundColor: "#ffffff", minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: "24px" }}>
        <div style={{ maxWidth: "400px", width: "100%", textAlign: "center" }}>
          <div style={{ fontSize: "40px", marginBottom: "16px" }}>📊</div>
          <h1 style={{ fontSize: "22px", fontWeight: 600, color: "#1a1a1a", margin: "0 0 8px" }}>
            Your practice history lives here
          </h1>
          <p style={{ fontSize: "14px", color: "#666", lineHeight: 1.6, margin: "0 0 24px" }}>
            Create a free account to save your sessions, track your scores over time, and see exactly where you're improving — so you walk into your interview knowing you're ready.
          </p>
          <a href="/auth" style={{ display: "block", width: "100%", height: "48px", backgroundColor: "#534AB7", color: "#ffffff", borderRadius: "8px", fontSize: "15px", fontWeight: 500, textDecoration: "none", lineHeight: "48px", marginBottom: "12px" }}>
            Create free account →
          </a>
          <a href="/auth?mode=signin" style={{ display: "block", width: "100%", height: "44px", backgroundColor: "#ffffff", border: "1px solid #e5e5e5", color: "#1a1a1a", borderRadius: "8px", fontSize: "14px", fontWeight: 500, textDecoration: "none", lineHeight: "44px" }}>
            Already have an account? Sign in
          </a>
          <div style={{ marginTop: "24px", padding: "16px", backgroundColor: "#fafafa", borderRadius: "8px", border: "1px solid #e5e5e5" }}>
            <div style={{ fontSize: "12px", color: "#888", marginBottom: "8px", fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.04em" }}>What you'll unlock</div>
            {["Full session history with scores", "Progress trends across categories", "Interview countdown tracking", "Practice nudge reminders"].map((item) => (
              <div key={item} style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "#444", marginBottom: "6px" }}>
                <span style={{ color: "#534AB7", fontWeight: 600 }}>✓</span> {item}
              </div>
            ))}
          </div>
          <a href="/practice" style={{ display: "block", marginTop: "16px", fontSize: "13px", color: "#888", textDecoration: "none" }}>
            ← Back to practice
          </a>
        </div>
      </div>
    );
  }

  return (
    <div style={{ fontFamily: "Inter, system-ui, sans-serif", backgroundColor: "#ffffff" }} className="min-h-screen">
      <div className="mx-auto" style={{ maxWidth: "600px", padding: "24px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "32px 1fr 32px", alignItems: "center", marginBottom: "20px" }}>
          <HomeButton />
          <div style={{ textAlign: "center", color: "#1a1a1a", fontSize: "15px", fontWeight: 500 }}>Your sessions</div>
          <div />
        </div>

        {/* Save progress banner for anonymous users */}
        {isAnonymous && !saved && (
          <div style={{ marginBottom: "20px" }}>
            <div style={{ border: "2px solid #534AB7", borderRadius: "12px", padding: "20px", backgroundColor: "#fafafa" }}>
              <div style={{ fontSize: "16px", fontWeight: 600, color: "#1a1a1a", marginBottom: "6px" }}>
                🔒 Your sessions aren't saved yet
              </div>
              <p style={{ fontSize: "13px", color: "#666", lineHeight: 1.6, margin: "0 0 16px" }}>
                Create a free account to permanently save your practice history, track your progress over time, and get interview countdown reminders. Takes 30 seconds.
              </p>
              <SaveProgressBanner onSaved={() => setSaved(true)} />
            </div>
          </div>
        )}
        {saved && (
          <div style={{ border: "1px solid #d1fae5", borderRadius: "12px", padding: "16px", backgroundColor: "#f0fdf4", textAlign: "center", marginBottom: "20px" }}>
            <div style={{ fontSize: "20px", marginBottom: "6px" }}>✅</div>
            <div style={{ fontSize: "14px", fontWeight: 500, color: "#065f46" }}>Account created! Your history is now saved permanently.</div>
          </div>
        )}

        {/* Section 1 — Company tabs */}
        {!loading && visibleSessions.length > 0 && (
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginBottom: "16px" }}>
            {[{ key: ALL, name: "All" }, ...companyTabs].map((t) => {
              const active = activeTab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setActiveTab(t.key)}
                  style={{
                    fontSize: "12px",
                    padding: "5px 14px",
                    border: "0.5px solid #e5e5e5",
                    borderRadius: "20px",
                    background: active ? "#E6F1FB" : "transparent",
                    color: active ? "#185FA5" : "#1a1a1a",
                    cursor: "pointer",
                    fontFamily: "inherit",
                    fontWeight: 500,
                  }}
                >
                  {t.name}
                </button>
              );
            })}
          </div>
        )}

        {loading ? (
          <div style={{ color: "#666", fontSize: "14px", padding: "20px 0" }}>Loading…</div>
        ) : visibleSessions.length === 0 ? (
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
            {/* Section 2 — Readiness trend */}
            <div style={cardStyle}>
              {activeTab === ALL ? (
                <>
                  <div style={{ fontSize: "13px", color: "#666", marginBottom: "10px" }}>Readiness trend</div>
                  <MultiLineChart trendByCompany={trendByCompany} />
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "12px" }}>
                    {Array.from(trendByCompany.entries()).map(([key, v]) => {
                      const palette = companyPalette(v.name);
                      const cur = v.scores[v.scores.length - 1];
                      return (
                        <div key={key} style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "11px", color: "#444" }}>
                          <span style={{ width: "8px", height: "8px", borderRadius: "50%", backgroundColor: palette.fg }} />
                          {v.name} · <span style={{ fontWeight: 500, color: "#1a1a1a" }}>{cur}</span>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : singleCompanyTrend ? (
                <>
                  <div style={{ fontSize: "13px", color: "#666", marginBottom: "10px" }}>
                    {singleCompanyTrend.name} readiness trend
                  </div>
                  <SingleLineChart scores={singleCompanyTrend.scores} color={companyPalette(singleCompanyTrend.name).fg} />
                  <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", marginTop: "12px" }}>
                    {singleCompanyTrend.last5.map((score, i) => (
                      <div key={i} style={{ display: "flex", alignItems: "center" }}>
                        <span style={{ fontSize: "20px", fontWeight: 500, color: companyPalette(singleCompanyTrend.name).fg }}>{score}</span>
                        {i < singleCompanyTrend.last5.length - 1 && <ArrowRight size={14} color="#999" style={{ marginInline: "6px" }} />}
                      </div>
                    ))}
                  </div>
                  <div style={{ fontSize: "12px", color: "#666", marginTop: "8px" }}>
                    {plateauHint ?? (
                      singleCompanyTrend.last5.length < 2
                        ? "Practice more to see your trend"
                        : trendDelta > 0
                          ? `Improving ${trendDelta} points in last ${singleCompanyTrend.last5.length} sessions`
                          : trendDelta < 0
                            ? `Down ${Math.abs(trendDelta)} points in last ${singleCompanyTrend.last5.length} sessions`
                            : "Holding steady"
                    )}
                  </div>
                </>
              ) : (
                <div style={{ fontSize: "13px", color: "#666" }}>No trend data yet</div>
              )}
            </div>

            {/* Section 5 — Stats row */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "8px", marginBottom: "16px" }}>
              <StatCard label="Total sessions" value={stats.count} />
              <StatCard label="Avg score" value={stats.avg} />
              <StatCard label="Best score" value={stats.best} />
            </div>

            {/* Section 4 — Focus areas */}
            {focusAreas.length > 0 && (
              <div style={cardStyle}>
                <div style={{ fontSize: "15px", fontWeight: 600, color: "#1a1a1a", marginBottom: "16px" }}>
                  {scopeLabel ? `Focus areas for ${scopeLabel}` : "Focus areas"}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                  {focusAreas.map((f) => (
                    <div key={f.key} style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                        <span style={{ fontSize: "14px", color: "#1a1a1a" }}>{f.label}</span>
                        <span style={{ fontSize: "14px", fontWeight: 500, color: "#EF9F27" }}>
                          Avg: {f.avg} / 100
                        </span>
                      </div>
                      <div style={{ width: "100%", height: "6px", backgroundColor: "#ececec", borderRadius: "999px", overflow: "hidden" }}>
                        <div
                          style={{
                            width: `${Math.max(0, Math.min(100, f.avg))}%`,
                            height: "100%",
                            backgroundColor: "#EF9F27",
                            borderRadius: "999px",
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Section 3 — Session list */}
            <div style={{ backgroundColor: "#ffffff", border: "1px solid #e5e5e5", borderRadius: "12px", overflow: "hidden", marginBottom: "16px" }}>
              <div style={{ padding: "16px 20px", borderBottom: "1px solid #e5e5e5", fontSize: "14px", fontWeight: 500, color: "#1a1a1a" }}>
                {scopeLabel
                  ? `${filteredSessions.length} ${filteredSessions.length === 1 ? "session" : "sessions"} for ${scopeLabel}`
                  : "Recent sessions"}
              </div>
              {filteredSessions.length === 0 ? (
                <div style={{ padding: "20px", fontSize: "13px", color: "#666", textAlign: "center" }}>
                  No sessions for this filter yet.
                </div>
              ) : (
                filteredSessions.map((s, i) => {
                  const scoreColor = s.overall_score >= 65 ? "#0F6E56" : "#EF9F27";
                  const isLast = i === filteredSessions.length - 1;
                  const tag = tagColors(s.question_type);
                  const cName = companyDisplay(s.company);
                  const cPal = companyPalette(cName);
                  return (
                    <Link key={s.id} to={`/feedback?id=${s.id}`}
                      style={{ padding: "14px 20px", borderBottom: isLast ? "none" : "1px solid #e5e5e5", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", textDecoration: "none", color: "inherit" }}>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: "13px", color: "#1a1a1a", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", marginBottom: "4px" }}>
                          {s.question_text}
                        </div>
                        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                          <span style={{ display: "inline-block", fontSize: "11px", backgroundColor: cPal.bg, color: cPal.fg, padding: "2px 8px", borderRadius: "20px", fontWeight: 500 }}>
                            {cName}
                          </span>
                          <span style={{ display: "inline-block", fontSize: "11px", backgroundColor: tag.bg, color: tag.color, padding: "2px 8px", borderRadius: "20px", fontWeight: 500 }}>
                            {s.question_type}
                          </span>
                        </div>
                      </div>
                      <div style={{ textAlign: "right", flexShrink: 0 }}>
                        <div style={{ fontSize: "16px", fontWeight: 500, color: scoreColor }}>{s.overall_score}</div>
                        <div style={{ fontSize: "11px", color: "#888", marginTop: "2px" }}>{relativeDate(s.created_at)}</div>
                      </div>
                    </Link>
                  );
                })
              )}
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

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div style={{ backgroundColor: "#fafafa", borderRadius: "10px", padding: "10px 12px" }}>
      <div style={{ fontSize: "11px", color: "#888" }}>{label}</div>
      <div style={{ fontSize: "20px", fontWeight: 500, color: "#1a1a1a", marginTop: "2px" }}>{value}</div>
    </div>
  );
}

const cardStyle: React.CSSProperties = {
  backgroundColor: "#ffffff",
  border: "1px solid #e5e5e5",
  borderRadius: "12px",
  padding: "20px",
  marginBottom: "16px",
};

// --- Charts ---

const CHART_W = 280;
const CHART_H = 80;
const PAD_X = 8;
const PAD_Y = 8;

function plotPoints(scores: number[], maxLen: number): Array<{ x: number; y: number }> {
  if (scores.length === 0) return [];
  const innerW = CHART_W - PAD_X * 2;
  const innerH = CHART_H - PAD_Y * 2;
  const denom = Math.max(1, maxLen - 1);
  return scores.map((s, i) => ({
    x: PAD_X + (i * innerW) / denom,
    y: PAD_Y + innerH - (Math.max(0, Math.min(100, s)) / 100) * innerH,
  }));
}

function SingleLineChart({ scores, color }: { scores: number[]; color: string }) {
  const points = plotPoints(scores, Math.max(scores.length, 2));
  const pathD = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${CHART_W} ${CHART_H}`} width="100%" height={CHART_H} style={{ display: "block" }}>
      {points.length > 1 && <path d={pathD} fill="none" stroke={color} strokeWidth="1.5" />}
      {points.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r="5" fill={color} />
      ))}
    </svg>
  );
}

function MultiLineChart({
  trendByCompany,
}: { trendByCompany: Map<string, { name: string; scores: number[] }> }) {
  const series = Array.from(trendByCompany.values()).filter((s) => s.scores.length > 0);
  const maxLen = Math.max(2, ...series.map((s) => s.scores.length));
  if (series.length === 0) {
    return <div style={{ fontSize: "12px", color: "#888" }}>No trend data yet</div>;
  }
  return (
    <svg viewBox={`0 0 ${CHART_W} ${CHART_H}`} width="100%" height={CHART_H} style={{ display: "block" }}>
      {series.map((s, idx) => {
        const palette = companyPalette(s.name);
        const points = plotPoints(s.scores, maxLen);
        const pathD = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
        return (
          <g key={idx}>
            {points.length > 1 && <path d={pathD} fill="none" stroke={palette.fg} strokeWidth="1.5" />}
            {points.map((p, i) => (
              <circle key={i} cx={p.x} cy={p.y} r="5" fill={palette.fg} />
            ))}
          </g>
        );
      })}
    </svg>
  );
}
