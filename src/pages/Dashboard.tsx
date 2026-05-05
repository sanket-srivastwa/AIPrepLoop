import { useEffect, useMemo, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { LogOut, Plus, Pencil } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { RequireAuth } from "@/components/RequireAuth";
import { AddInterviewModal } from "@/components/AddInterviewModal";
import { HomeButton } from "@/components/HomeButton";
import { useAuth } from "@/hooks/use-auth";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  daysUntil,
  formatInterviewDate,
  countdownLabel,
  type Interview,
} from "@/lib/interviews";

export default function DashboardPage() {
  return (
    <RequireAuth>
      <Dashboard />
    </RequireAuth>
  );
}

function Dashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [scoresByCompany, setScoresByCompany] = useState<Record<string, number>>({});
  const [companyStats, setCompanyStats] = useState<Record<string, { score: number | null; count: number; lastAt: string | null }>>({});
  const [sessionsThisWeek, setSessionsThisWeek] = useState(0);
  const [customQuestionCount, setCustomQuestionCount] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCompany, setEditCompany] = useState("");
  const [editDate, setEditDate] = useState("");
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!user) return;
    const { data: ivs } = await supabase
      .from("interviews")
      .select("id, company, role, interview_date, round")
      .eq("user_id", user.id)
      .order("interview_date", { ascending: true });
    setInterviews(
      (ivs ?? []).map((i) => ({
        id: i.id,
        company: i.company,
        interview_date: i.interview_date,
        role: i.role ?? "Product Manager",
        round: i.round ?? "Product Sense",
        status: "active" as const,
      })),
    );

    const { data: sessions } = await supabase
      .from("sessions")
      .select("overall_score, created_at, company")
      .order("created_at", { ascending: false })
      .limit(100);
    if (sessions) {
      const weekAgo = Date.now() - 7 * 86400000;
      setSessionsThisWeek(sessions.filter((s) => new Date(s.created_at).getTime() >= weekAgo).length);

      // Group by company key (lowercased). Empty/null company => "__general__"
      const grouped: Record<string, { scores: number[]; lastAt: string | null }> = {};
      for (const s of sessions) {
        const raw = (s.company ?? "").trim();
        const key = raw ? raw.toLowerCase() : "__general__";
        const g = (grouped[key] ??= { scores: [], lastAt: null });
        g.scores.push(s.overall_score);
        if (!g.lastAt || new Date(s.created_at).getTime() > new Date(g.lastAt).getTime()) {
          g.lastAt = s.created_at;
        }
      }
      // Sessions are ordered desc; weighted average uses last 5 with most recent = highest weight
      const weights = [0.1, 0.15, 0.2, 0.25, 0.3]; // index 0 = oldest of last 5, index 4 = most recent
      const stats: Record<string, { score: number | null; count: number; lastAt: string | null }> = {};
      const avgMap: Record<string, number> = {};
      for (const [k, g] of Object.entries(grouped)) {
        const lastFiveDescFirst = g.scores.slice(0, 5); // most recent first
        const lastFiveOldestFirst = lastFiveDescFirst.slice().reverse();
        let score: number | null = null;
        if (lastFiveOldestFirst.length >= 3) {
          // Use only the available count, normalize the weights to match
          const used = lastFiveOldestFirst.slice(-Math.min(5, lastFiveOldestFirst.length));
          // Align weights to the right (most recent gets 0.3)
          const w = weights.slice(-used.length);
          const wSum = w.reduce((a, b) => a + b, 0);
          const weighted = used.reduce((acc, v, i) => acc + v * w[i], 0) / wSum;
          score = Math.round(weighted);
          avgMap[k] = score;
        }
        stats[k] = { score, count: g.scores.length, lastAt: g.lastAt };
      }
      setScoresByCompany(avgMap);
      setCompanyStats(stats);
    }

    const { count } = await supabase
      .from("custom_questions")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id);
    setCustomQuestionCount(count ?? 0);
  }, [user]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const activeInterviews = useMemo(
    () => interviews.filter((i) => i.status === "active"),
    [interviews],
  );

  // Build the union of companies: from interviews + from sessions
  const companyCards = useMemo(() => {
    const map = new Map<string, { name: string; interview?: Interview }>();
    for (const iv of activeInterviews) {
      map.set(iv.company.toLowerCase(), { name: iv.company, interview: iv });
    }
    // Only show "General" (sessions without a company) bucket from session stats.
    // Do NOT surface companies that exist only in sessions but not in active interviews —
    // when a user removes a company from their targets, its sessions stay in the DB but
    // the readiness card is hidden until the company is re-added.
    if (companyStats["__general__"] && !map.has("__general__")) {
      map.set("__general__", { name: "General" });
    }
    return Array.from(map.entries()).map(([key, v]) => ({ key, ...v }));
  }, [activeInterviews, companyStats]);

  const mostUrgentCompany = useMemo(() => {
    const withDates = companyCards
      .filter((c) => c.interview?.interview_date)
      .map((c) => ({ name: c.name, days: daysUntil(c.interview!.interview_date) }));
    if (!withDates.length) return null;
    withDates.sort((a, b) => a.days - b.days);
    return withDates[0].name;
  }, [companyCards]);

  const practiceUrl = (companyName?: string) => {
    if (!companyName) return "/practice";
    return `/practice?company=${encodeURIComponent(companyName)}`;
  };

  const lastPracticedLabel = (iso: string | null): string => {
    if (!iso) return "never";
    const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
    if (days <= 0) return "today";
    if (days === 1) return "1 day ago";
    return `${days} days ago`;
  };

  const handleSignOut = async () => {
    localStorage.removeItem("pmcoach.onboardingSeen");
    localStorage.removeItem("pmcoach.practiceCompany");
    await supabase.auth.signOut();
    navigate("/", { replace: true });
  };

  const handleAdd = async (company: string, role: string, interview_date: string, round: string) => {
    if (!user) return;
    const { data, error } = await supabase
      .from("interviews")
      .insert({ user_id: user.id, company, role, interview_date, round })
      .select("id, company, role, interview_date, round")
      .single();
    if (error) throw error;
    setInterviews((prev) => [
      ...prev,
      {
        id: data.id,
        company: data.company,
        interview_date: data.interview_date,
        role: data.role,
        round: data.round,
        status: "active",
      },
    ]);
  };

  const startEdit = (iv: Interview) => {
    setEditingId(iv.id);
    setEditCompany(iv.company);
    setEditDate(iv.interview_date);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditCompany("");
    setEditDate("");
  };

  const saveEdit = async (id: string) => {
    if (!editCompany.trim() || !editDate) return;
    const { error } = await supabase
      .from("interviews")
      .update({ company: editCompany.trim(), interview_date: editDate })
      .eq("id", id);
    if (error) throw error;
    setInterviews((prev) =>
      prev.map((iv) =>
        iv.id === id ? { ...iv, company: editCompany.trim(), interview_date: editDate } : iv,
      ),
    );
    cancelEdit();
  };

const removeInterview = async (id: string) => {
    if (!user) return;
    const iv = interviews.find((i) => i.id === id);
    const companyName = iv?.company ?? "";

    // Permanently delete the interview row
    await supabase.from("interviews").delete().eq("id", id);
    setInterviews((prev) => prev.filter((i) => i.id !== id));

    // Permanently delete all practice sessions for this company (case-insensitive match)
    if (companyName) {
      await supabase
        .from("sessions")
        .delete()
        .eq("user_id", user.id)
        .ilike("company", companyName);
    }

    // Clear local state
    setCompanyStats((prev) => {
      const updated = { ...prev };
      delete updated[companyName.toLowerCase()];
      return updated;
    });
    setScoresByCompany((prev) => {
      const updated = { ...prev };
      delete updated[companyName.toLowerCase()];
      return updated;
    });

    setConfirmRemoveId(null);
    if (editingId === id) cancelEdit();
  };

  return (
    <div
      style={{ fontFamily: "Inter, system-ui, sans-serif", backgroundColor: "#ffffff" }}
      className="min-h-screen"
    >
      <div className="mx-auto" style={{ maxWidth: "640px", padding: "24px" }}>
        {/* Top bar */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "20px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <HomeButton />
            <div style={{ color: "#534AB7", fontSize: "15px", fontWeight: 500 }}>
              PM Interview Coach
            </div>
          </div>
          {user?.email && <button
                type="button"
                onClick={handleSignOut}
            aria-label="Sign out"
            style={{
              width: "32px", height: "32px", borderRadius: "50%",
              backgroundColor: "transparent", border: "1px solid #e5e5e5",
              color: "#666", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer",
            }}
          >
            <LogOut size={14} />
          </button>}
        </div>

        {/* My Interviews */}
        <div style={{ marginBottom: "24px" }}>
          <h1 style={{ fontSize: "18px", fontWeight: 500, color: "#1a1a1a", margin: "0 0 12px 0" }}>
            My interviews
          </h1>

          {activeInterviews.length === 0 ? (
            <div
              style={{
                backgroundColor: "#EEEDFE", borderRadius: "12px", padding: "24px",
                textAlign: "center", color: "#1a1a1a", fontSize: "14px",
              }}
            >
              <div style={{ marginBottom: "12px", fontWeight: 500 }}>
                When is your next interview?
              </div>
              <div style={{ marginBottom: "16px", color: "#534AB7", fontSize: "13px" }}>
                Set your interview date to track your readiness →
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                style={{
                  backgroundColor: "#534AB7", color: "#ffffff", border: "none",
                  borderRadius: "8px", padding: "8px 16px", fontSize: "13px", fontWeight: 500,
                  cursor: "pointer", fontFamily: "inherit",
                }}
              >
                Set date →
              </button>
            </div>
          ) : (
            <div
              style={{
                display: "flex", gap: "12px", overflowX: "auto", paddingBottom: "8px",
                scrollSnapType: "x mandatory",
              }}
            >
              {activeInterviews.map((iv) => {
                const days = daysUntil(iv.interview_date);
                const readiness = scoresByCompany[iv.company.toLowerCase()] ?? 0;
                const isEditing = editingId === iv.id;
                return (
                  <div
                    key={iv.id}
                    style={{
                      flex: "0 0 240px", scrollSnapAlign: "start",
                      display: "flex", flexDirection: "column", gap: "6px",
                    }}
                  >
                    <div
                      style={{
                        position: "relative",
                        backgroundColor: "#534AB7", color: "#ffffff",
                        borderRadius: "12px", padding: "16px",
                      }}
                    >
                      {!isEditing && (
                        <button
                          type="button"
                          onClick={() => startEdit(iv)}
                          aria-label="Edit interview"
                          style={{
                            position: "absolute", top: "10px", right: "10px",
                            width: "28px", height: "28px", borderRadius: "6px",
                            backgroundColor: "rgba(255,255,255,0.15)", border: "none",
                            color: "#ffffff", display: "flex", alignItems: "center", justifyContent: "center",
                            cursor: "pointer",
                          }}
                        >
                          <Pencil size={13} />
                        </button>
                      )}

                      {isEditing ? (
                        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                          <label style={{ fontSize: "11px", opacity: 0.85 }}>Company</label>
                          <input
                            type="text"
                            value={editCompany}
                            onChange={(e) => setEditCompany(e.target.value)}
                            style={{
                              height: "34px", padding: "0 10px", borderRadius: "6px",
                              border: "none", fontSize: "13px", outline: "none",
                              fontFamily: "inherit", color: "#1a1a1a",
                            }}
                          />
                          <label style={{ fontSize: "11px", opacity: 0.85 }}>Interview date</label>
                          <input
                            type="date"
                            value={editDate}
                            onChange={(e) => setEditDate(e.target.value)}
                            style={{
                              height: "34px", padding: "0 10px", borderRadius: "6px",
                              border: "none", fontSize: "13px", outline: "none",
                              fontFamily: "inherit", color: "#1a1a1a",
                            }}
                          />
                          <div style={{ display: "flex", gap: "8px", marginTop: "4px", alignItems: "center" }}>
                            <button
                              type="button"
                              onClick={() => saveEdit(iv.id)}
                              style={{
                                flex: 1, height: "34px", backgroundColor: "#ffffff",
                                color: "#534AB7", border: "none", borderRadius: "6px",
                                fontSize: "13px", fontWeight: 500, cursor: "pointer",
                                fontFamily: "inherit",
                              }}
                            >
                              Save changes
                            </button>
                            <button
                              type="button"
                              onClick={cancelEdit}
                              style={{
                                background: "none", border: "none", color: "#ffffff",
                                fontSize: "13px", cursor: "pointer", fontFamily: "inherit",
                                textDecoration: "underline", padding: "0 6px",
                              }}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div style={{ fontSize: "14px", opacity: 0.85, marginBottom: "4px", paddingRight: "32px" }}>
                            {iv.company}
                          </div>
                          {(iv.role || iv.round) && (
                            <div style={{ fontSize: "11px", opacity: 0.75, marginBottom: "8px", paddingRight: "32px" }}>
                              {iv.role}{iv.role && iv.round ? " · " : ""}{iv.round}
                            </div>
                          )}
                          <div style={{ fontSize: "36px", fontWeight: 500, lineHeight: 1.1 }}>
                            {days < 0 ? 0 : days}
                          </div>
                          <div style={{ fontSize: "12px", opacity: 0.75, marginBottom: "12px" }}>
                            {countdownLabel(iv.interview_date)} · {formatInterviewDate(iv.interview_date)}
                          </div>
                          <div style={{ fontSize: "11px", opacity: 0.85, marginBottom: "4px" }}>
                            Readiness · {readiness}/100
                          </div>
                          <div style={{ width: "100%", height: "5px", backgroundColor: "rgba(255,255,255,0.25)", borderRadius: "3px", overflow: "hidden" }}>
                            <div style={{ width: `${readiness}%`, height: "100%", backgroundColor: "#ffffff" }} />
                          </div>
                        </>
                      )}
                    </div>
                    {!isEditing && (
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveId(iv.id)}
                        style={{
                          background: "none", border: "none", color: "#dc2626",
                          fontSize: "12px", cursor: "pointer", fontFamily: "inherit",
                          padding: "2px 4px", textAlign: "left", alignSelf: "flex-start",
                        }}
                      >
                        Remove interview date
                      </button>
                    )}
                  </div>
                );
              })}
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                style={{
                  flex: "0 0 160px", scrollSnapAlign: "start",
                  border: "1px dashed #534AB7", color: "#534AB7", backgroundColor: "#ffffff",
                  borderRadius: "12px", padding: "16px",
                  display: "flex", alignItems: "center", justifyContent: "center", gap: "6px",
                  fontSize: "14px", fontWeight: 500, cursor: "pointer", fontFamily: "inherit",
                }}
              >
                <Plus size={16} /> Add interview
              </button>
            </div>
          )}
        </div>

        {/* Your interviews — per-company readiness */}
        {companyCards.length === 0 ? (
          <div style={{ ...cardStyle, backgroundColor: "#EEEDFE", textAlign: "center" }}>
            <div style={{ fontSize: "14px", fontWeight: 500, color: "#1a1a1a", marginBottom: "8px" }}>
              Add your first interview to track readiness →
            </div>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              style={{
                backgroundColor: "#534AB7", color: "#ffffff", border: "none",
                borderRadius: "8px", padding: "8px 16px", fontSize: "13px", fontWeight: 500,
                cursor: "pointer", fontFamily: "inherit", marginTop: "4px",
              }}
            >
              Add interview
            </button>
          </div>
        ) : (
          <div style={{ marginBottom: "16px" }}>
            <div style={{ fontSize: "14px", fontWeight: 500, color: "#1a1a1a", marginBottom: "12px" }}>
              Your interviews
            </div>
            {companyCards.map((c) => {
              const stats = companyStats[c.key] ?? { score: null, count: 0, lastAt: null };
              const palette = companyPalette(c.name);
              const days = c.interview ? daysUntil(c.interview.interview_date) : null;
              const daysBadge = renderDaysBadge(days);
              return (
                <div
                  key={c.key}
                  style={{
                    backgroundColor: "#ffffff", border: "0.5px solid #e5e5e5",
                    borderRadius: "12px", padding: "14px 16px", marginBottom: "10px",
                  }}
                >
                  {/* Top row */}
                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <div
                      style={{
                        width: "28px", height: "28px", borderRadius: "6px",
                        backgroundColor: palette.bg, color: palette.fg,
                        display: "flex", alignItems: "center", justifyContent: "center",
                        fontSize: "12px", fontWeight: 600, flexShrink: 0,
                      }}
                    >
                      {companyInitials(c.name)}
                    </div>
                    <div style={{ fontSize: "13px", fontWeight: 500, color: "#1a1a1a", flex: 1 }}>
                      {c.name}
                    </div>
                    <div
                      style={{
                        fontSize: "11px", padding: "3px 8px", borderRadius: "10px",
                        backgroundColor: daysBadge.bg, color: daysBadge.fg,
                      }}
                    >
                      {daysBadge.label}
                    </div>
                  </div>

                  {/* Score row */}
                  <div style={{ marginTop: "8px" }}>
                    {stats.score === null ? (
                      <div style={{ fontSize: "12px", color: "#888" }}>
                        Complete 3 sessions to unlock your score
                      </div>
                    ) : (
                      <>
                        <div style={{ display: "flex", alignItems: "baseline", gap: "2px" }}>
                          <div style={{ fontSize: "24px", fontWeight: 500, color: "#534AB7", lineHeight: 1 }}>
                            {stats.score}
                          </div>
                          <div style={{ fontSize: "14px", color: "#888" }}>/100</div>
                        </div>
                        <div style={{ width: "100%", height: "5px", backgroundColor: "#e5e5e5", borderRadius: "3px", overflow: "hidden", marginTop: "8px" }}>
                          <div style={{ width: `${stats.score}%`, height: "100%", backgroundColor: palette.fg }} />
                        </div>
                        <div style={{ fontSize: "11px", color: "#888", marginTop: "6px" }}>
                          {stats.count} {stats.count === 1 ? "session" : "sessions"} · last practiced {lastPracticedLabel(stats.lastAt)}
                        </div>
                      </>
                    )}
                  </div>

                  {/* Action row */}
                  <div style={{ marginTop: "10px", borderTop: "0.5px solid #e5e5e5", paddingTop: "10px" }}>
                    <button
                      type="button"
                      onClick={() => navigate(practiceUrl(c.name === "General" ? undefined : c.name))}
                      style={{
                        background: "none", border: "none", color: "#534AB7",
                        fontSize: "12px", cursor: "pointer", fontFamily: "inherit", padding: 0,
                      }}
                    >
                      Practice for {c.name} →
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Global stats card */}
        <div style={cardStyle}>
          <div style={{ fontSize: "13px", color: "#666" }}>
            Sessions this week: <span style={{ color: "#1a1a1a", fontWeight: 500 }}>{sessionsThisWeek}</span>
          </div>
          {customQuestionCount > 0 && (
            <div style={{ fontSize: "13px", color: "#666", marginTop: "4px" }}>
              {customQuestionCount} {customQuestionCount === 1 ? "question" : "questions"} added by you
            </div>
          )}
        </div>

        {/* CTAs */}
        <button
          type="button"
          onClick={() => navigate(practiceUrl(mostUrgentCompany ?? undefined))}
          style={{ ...primaryCta, border: "none", cursor: "pointer", fontFamily: "inherit" }}
        >
          Practice now →
        </button>
        <button
          type="button"
          onClick={() => navigate("/history")}
          style={{ ...secondaryCta, cursor: "pointer", fontFamily: "inherit" }}
        >
          Review past sessions
        </button>
      </div>

      <AddInterviewModal open={modalOpen} onClose={() => setModalOpen(false)} onAdd={handleAdd} />

      <AlertDialog
        open={confirmRemoveId !== null}
        onOpenChange={(open) => !open && setConfirmRemoveId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {(() => {
                const iv = interviews.find((x) => x.id === confirmRemoveId);
                return `Remove ${iv?.company ?? "this company"} from your targets?`;
              })()}
            </AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the interview and all practice sessions for this company. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => confirmRemoveId && removeInterview(confirmRemoveId)}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

const cardStyle: React.CSSProperties = {
  backgroundColor: "#ffffff", border: "1px solid #e5e5e5",
  borderRadius: "12px", padding: "20px", marginBottom: "16px",
};

const primaryCta: React.CSSProperties = {
  display: "flex", alignItems: "center", justifyContent: "center",
  width: "100%", height: "48px", backgroundColor: "#534AB7", color: "#ffffff",
  borderRadius: "8px", fontSize: "15px", fontWeight: 500, textDecoration: "none",
};

const secondaryCta: React.CSSProperties = {
  display: "flex", alignItems: "center", justifyContent: "center",
  width: "100%", height: "44px", backgroundColor: "#ffffff",
  border: "1px solid #534AB7", color: "#534AB7",
  borderRadius: "8px", fontSize: "14px", fontWeight: 500, textDecoration: "none", marginTop: "10px",
};

function companyInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.slice(0, name.length >= 2 ? 2 : 1).toUpperCase();
}

function companyPalette(name: string): { bg: string; fg: string } {
  const k = name.trim().toLowerCase();
  if (k === "google") return { bg: "#E6F1FB", fg: "#185FA5" };
  if (k === "meta" || k === "facebook") return { bg: "#EEEDFE", fg: "#534AB7" };
  if (k === "amazon") return { bg: "#FAEEDA", fg: "#633806" };
  if (k === "microsoft") return { bg: "#E1F5EE", fg: "#085041" };
  return { bg: "#f4f4f5", fg: "#666666" };
}

function renderDaysBadge(days: number | null): { label: string; bg: string; fg: string } {
  if (days === null) return { label: "No date set", bg: "#f4f4f5", fg: "#888888" };
  const d = days < 0 ? 0 : days;
  if (d < 7) return { label: `${d} days`, bg: "#FAECE7", fg: "#993C1D" };
  if (d <= 14) return { label: `${d} days`, bg: "#FAEEDA", fg: "#633806" };
  return { label: `${d} days`, bg: "#E1F5EE", fg: "#085041" };
}
