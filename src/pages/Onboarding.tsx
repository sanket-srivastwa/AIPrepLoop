import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { INTERVIEW_ROUNDS } from "@/lib/interviews";

export default function Onboarding() {
  const navigate = useNavigate();
  const { session, loading } = useAuth();
  const [step, setStep] = useState<1 | 2>(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [company, setCompany] = useState("");
  const [role, setRole] = useState("Product Manager");
  const [date, setDate] = useState("");
  const [round, setRound] = useState<string>("Product Sense");

  useEffect(() => {
    if (loading) return;
    if (session && session.user.email) {
      navigate("/dashboard", { replace: true });
    }
    if (!session) {
      navigate("/", { replace: true });
    }
  }, [session, loading, navigate]);

  if (loading || !session || session.user.email) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Inter, system-ui, sans-serif", color: "#534AB7", fontSize: "14px" }}>
        Loading…
      </div>
    );
  }

  const finishWithoutInterview = () => {
    localStorage.setItem("pmcoach.onboardingSeen", "1");
    navigate("/dashboard");
  };

  const handleSubmit = async () => {
    setError(null);
    if (!company.trim()) return setError("Company is required");
    if (!role.trim()) return setError("Role is required");
    if (!date) return setError("Pick an interview date");

    setSubmitting(true);
    try {
      if (!session?.user) throw new Error("Not signed in");
      const { error: insertErr } = await supabase.from("interviews").insert({
        user_id: session.user.id,
        company: company.trim(),
        role: role.trim(),
        interview_date: date,
        round,
      });
      if (insertErr) throw insertErr;
      localStorage.setItem("pmcoach.onboardingSeen", "1");
      navigate("/dashboard");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save interview");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ fontFamily: "Inter, system-ui, sans-serif", backgroundColor: "#ffffff" }} className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full" style={{ maxWidth: "480px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "32px" }}>
          <div style={{ color: "#534AB7", fontSize: "18px", fontWeight: 500 }}>
            PM Interview Coach
          </div>
          <div />
        </div>

        {step === 1 ? (
          <>
            <h1 style={{ fontSize: "24px", fontWeight: 500, color: "#1a1a1a", margin: 0, lineHeight: 1.3 }}>
              Do you have an interview coming up?
            </h1>
            <p style={{ fontSize: "14px", color: "#666", marginTop: "8px", marginBottom: "28px", lineHeight: 1.5 }}>
              We'll tailor your prep around your timeline.
            </p>
            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={() => setStep(2)}
                style={{ width: "100%", height: "48px", backgroundColor: "#534AB7", color: "#ffffff", borderRadius: "8px", border: "none", fontSize: "15px", fontWeight: 500, cursor: "pointer", fontFamily: "inherit" }}
              >
                Yes, I have one coming up
              </button>
              <button
                type="button"
                onClick={finishWithoutInterview}
                style={{ width: "100%", height: "48px", backgroundColor: "#ffffff", color: "#534AB7", border: "1px solid #534AB7", borderRadius: "8px", fontSize: "15px", fontWeight: 500, cursor: "pointer", fontFamily: "inherit" }}
              >
                No, just exploring
              </button>

              <div style={{ marginTop: "24px", paddingTop: "20px", borderTop: "1px solid #f0f0f0", textAlign: "center" }}>
                <span style={{ fontSize: "13px", color: "#888" }}>Already been here before? </span>
                <a href="/auth?mode=signin" style={{ fontSize: "13px", color: "#534AB7", fontWeight: 500, textDecoration: "none" }}>
                  Sign in →
                </a>
              </div>
            </div>
          </>
        ) : (
          <>
            <h1 style={{ fontSize: "24px", fontWeight: 500, color: "#1a1a1a", margin: 0, lineHeight: 1.3 }}>
              Tell us about your interview
            </h1>
            <p style={{ fontSize: "14px", color: "#666", marginTop: "8px", marginBottom: "28px", lineHeight: 1.5 }}>
              We'll track your readiness and focus your practice on what matters most.
            </p>

            <form onSubmit={(e) => { e.preventDefault(); handleSubmit(); }} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label style={labelStyle}>Company</label>
                <input type="text" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="e.g., Google" style={inputStyle} />
              </div>
              <div className="flex flex-col gap-1.5">
                <label style={labelStyle}>Role</label>
                <input type="text" value={role} onChange={(e) => setRole(e.target.value)} placeholder="Product Manager" style={inputStyle} />
              </div>
              <div className="flex flex-col gap-1.5">
                <label style={labelStyle}>Interview date</label>
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={inputStyle} />
              </div>
              <div className="flex flex-col gap-1.5">
                <label style={labelStyle}>Round</label>
                <select value={round} onChange={(e) => setRound(e.target.value)} style={{ ...inputStyle, backgroundColor: "#ffffff" }}>
                  {INTERVIEW_ROUNDS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>

              {error && (
                <div style={{ backgroundColor: "#FAEEDA", color: "#633806", fontSize: "13px", padding: "10px 12px", borderRadius: "8px" }}>
                  {error}
                </div>
              )}

              <button type="submit" disabled={submitting} style={{ width: "100%", height: "44px", backgroundColor: "#534AB7", color: "#ffffff", borderRadius: "8px", border: "none", fontSize: "15px", fontWeight: 500, cursor: submitting ? "not-allowed" : "pointer", marginTop: "8px", fontFamily: "inherit", opacity: submitting ? 0.7 : 1 }}>
                {submitting ? "Saving…" : "Start practicing →"}
              </button>
              <button type="button" onClick={() => setStep(1)} disabled={submitting} style={{ background: "none", border: "none", color: "#666", fontSize: "13px", cursor: "pointer", marginTop: "4px", fontFamily: "inherit" }}>
                ← Back
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

const labelStyle: React.CSSProperties = { fontSize: "13px", color: "#1a1a1a", fontWeight: 500 };

const inputStyle: React.CSSProperties = {
  width: "100%", height: "44px", padding: "0 12px",
  border: "1px solid #e5e5e5", borderRadius: "8px",
  fontSize: "14px", color: "#1a1a1a", backgroundColor: "#ffffff",
  outline: "none", fontFamily: "inherit",
};
