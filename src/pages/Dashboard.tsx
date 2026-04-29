import { useEffect, useMemo, useState, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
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
  parseInterviews,
  daysUntil,
  formatInterviewDate,
  newInterviewId,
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
  const [overallScore, setOverallScore] = useState(0);
  const [sessionsThisWeek, setSessionsThisWeek] = useState(0);
  const [customQuestionCount, setCustomQuestionCount] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCompany, setEditCompany] = useState("");
  const [editDate, setEditDate] = useState("");
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!user) return;
    const { data: profile } = await supabase
      .from("profiles")
      .select("interviews")
      .eq("user_id", user.id)
      .maybeSingle();
    setInterviews(parseInterviews(profile?.interviews));

    const { data: sessions } = await supabase
      .from("sessions")
      .select("overall_score, created_at, company")
      .order("created_at", { ascending: false })
      .limit(100);
    if (sessions) {
      const weekAgo = Date.now() - 7 * 86400000;
      setSessionsThisWeek(sessions.filter((s) => new Date(s.created_at).getTime() >= weekAgo).length);
      setOverallScore(sessions.length ? sessions[0].overall_score : 0);

      const byCompany: Record<string, number[]> = {};
      for (const s of sessions) {
        const key = (s.company ?? "").trim();
        if (!key) continue;
        (byCompany[key] ??= []).push(s.overall_score);
      }
      const avg: Record<string, number> = {};
      for (const [c, arr] of Object.entries(byCompany)) {
        avg[c.toLowerCase()] = Math.round(arr.reduce((a, b) => a + b, 0) / arr.length);
      }
      setScoresByCompany(avg);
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

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate("/auth");
  };

  const handleAdd = async (company: string, interview_date: string) => {
    if (!user) return;
    const newIv: Interview = {
      id: newInterviewId(),
      company,
      interview_date,
      status: "active",
    };
    const next = [...interviews, newIv];
    const { error } = await supabase
      .from("profiles")
      .update({ interviews: next as unknown as never })
      .eq("user_id", user.id);
    if (error) throw error;
    setInterviews(next);
  };

  const persistInterviews = async (next: Interview[]) => {
    if (!user) return;
    const { error } = await supabase
      .from("profiles")
      .update({ interviews: next as unknown as never })
      .eq("user_id", user.id);
    if (error) throw error;
    setInterviews(next);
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
    const next = interviews.map((iv) =>
      iv.id === id ? { ...iv, company: editCompany.trim(), interview_date: editDate } : iv,
    );
    await persistInterviews(next);
    cancelEdit();
  };

  const removeInterview = async (id: string) => {
    const next = interviews.filter((iv) => iv.id !== id);
    await persistInterviews(next);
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
          <button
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
          </button>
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
                          <div style={{ fontSize: "36px", fontWeight: 500, lineHeight: 1.1 }}>
                            {days < 0 ? 0 : days}
                          </div>
                          <div style={{ fontSize: "12px", opacity: 0.75, marginBottom: "12px" }}>
                            days · {formatInterviewDate(iv.interview_date)}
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

        {/* Readiness card */}
        <div style={cardStyle}>
          <div style={{ fontSize: "13px", color: "#666" }}>Latest readiness score</div>
          <div style={{ fontSize: "32px", fontWeight: 500, color: "#534AB7", marginTop: "4px", marginBottom: "12px" }}>
            {overallScore} / 100
          </div>
          <div style={{ width: "100%", height: "6px", backgroundColor: "#e5e5e5", borderRadius: "3px", overflow: "hidden" }}>
            <div style={{ width: `${overallScore}%`, height: "100%", backgroundColor: "#534AB7" }} />
          </div>
          <div style={{ fontSize: "13px", color: "#666", marginTop: "10px" }}>
            Sessions this week: {sessionsThisWeek}
          </div>
          {customQuestionCount > 0 && (
            <div style={{ fontSize: "13px", color: "#666", marginTop: "4px" }}>
              {customQuestionCount} {customQuestionCount === 1 ? "question" : "questions"} added by you
            </div>
          )}
        </div>

        {/* CTAs */}
        <Link to="/practice" style={primaryCta}>
          Practice now →
        </Link>
        <Link to="/history" style={secondaryCta}>
          Review past sessions
        </Link>
      </div>

      <AddInterviewModal open={modalOpen} onClose={() => setModalOpen(false)} onAdd={handleAdd} />

      <AlertDialog
        open={confirmRemoveId !== null}
        onOpenChange={(open) => !open && setConfirmRemoveId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove your interview countdown.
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