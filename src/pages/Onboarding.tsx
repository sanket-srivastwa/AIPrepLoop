import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { newInterviewId } from "@/lib/interviews";

export default function Onboarding() {
  const navigate = useNavigate();
  const { session, loading } = useAuth();
  const [date, setDate] = useState("");
  const [company, setCompany] = useState("");

  useEffect(() => {
    if (loading) return;
    // Real signed-in users go straight to dashboard
    if (session && session.user.email) {
      navigate("/dashboard", { replace: true });
    }
    // No session at all → go to root to get anonymous session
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

  const handleStart = async () => {
    try {
      localStorage.setItem("pmic.interviewDate", date);
      localStorage.setItem("pmic.targetCompany", company);
    } catch {}

    try {
      if (session?.user) {
        const interviews =
          date && company.trim()
            ? [{ id: newInterviewId(), company: company.trim(), interview_date: date, status: "active" }]
            : [];
        await supabase
          .from("profiles")
          .update({ interview_date: date || null, target_company: company.trim() || null, interviews })
          .eq("user_id", session.user.id);
      }
    } catch (err) {
      console.error(err);
    }

    localStorage.setItem("pmcoach.onboardingSeen", "1");
    navigate("/dashboard");
  };

  return (
    <div style={{ fontFamily: "Inter, system-ui, sans-serif", backgroundColor: "#ffffff" }} className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full" style={{ maxWidth: "480px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "32px" }}>
          <div style={{ color: "#534AB7", fontSize: "18px", fontWeight: 500 }}>
            PM Interview Coach
          </div>
          <div style={{ display: "flex", gap: "8px" }}>
            <a href="/auth?mode=signin" style={{ fontSize: "13px", color: "#534AB7", fontWeight: 500, textDecoration: "none", padding: "6px 12px", border: "1px solid #534AB7", borderRadius: "8px" }}>
              Sign in
            </a>
            <a href="/auth" style={{ fontSize: "13px", color: "#ffffff", fontWeight: 500, textDecoration: "none", padding: "6px 12px", backgroundColor: "#534AB7", borderRadius: "8px" }}>
              Sign up
            </a>
          </div>
        </div>
        <h1 style={{ fontSize: "24px", fontWeight: 500, color: "#1a1a1a", margin: 0, lineHeight: 1.3 }}>
          When is your interview?
        </h1>
        <p style={{ fontSize: "14px", color: "#666", marginTop: "8px", marginBottom: "28px", lineHeight: 1.5 }}>
          We'll track your readiness and focus your practice on what matters most.
        </p>

        <form onSubmit={(e) => { e.preventDefault(); handleStart(); }} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="interview-date" style={{ fontSize: "13px", color: "#1a1a1a", fontWeight: 500 }}>Interview date</label>
            <input id="interview-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} style={inputStyle} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="target-company" style={{ fontSize: "13px", color: "#1a1a1a", fontWeight: 500 }}>Target company (optional)</label>
            <input id="target-company" type="text" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="e.g., Google, Meta, Amazon" style={inputStyle} />
          </div>

          <button type="submit" style={{ width: "100%", height: "44px", backgroundColor: "#534AB7", color: "#ffffff", borderRadius: "8px", border: "none", fontSize: "15px", fontWeight: 500, cursor: "pointer", marginTop: "8px", fontFamily: "inherit" }}>
            Start practicing →
          </button>

          <button type="button" onClick={handleStart} style={{ background: "none", border: "none", color: "#666", fontSize: "13px", cursor: "pointer", marginTop: "4px", fontFamily: "inherit" }}>
            No interview scheduled yet? Skip for now
          </button>

          <div style={{ marginTop: "24px", paddingTop: "20px", borderTop: "1px solid #f0f0f0", textAlign: "center" }}>
            <span style={{ fontSize: "13px", color: "#888" }}>Already been here before? </span>
            <a href="/auth?mode=signin" style={{ fontSize: "13px", color: "#534AB7", fontWeight: 500, textDecoration: "none" }}>
              Sign in →
            </a>
          </div>
        </form>
      </div>
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  width: "100%", height: "44px", padding: "0 12px",
  border: "1px solid #e5e5e5", borderRadius: "8px",
  fontSize: "14px", color: "#1a1a1a", backgroundColor: "#ffffff",
  outline: "none", fontFamily: "inherit",
};
