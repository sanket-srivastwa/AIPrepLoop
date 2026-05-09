import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { newInterviewId } from "@/lib/interviews";

export default function Auth() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session && data.session.user.email) {
        navigate("/dashboard");
      }
    });
  }, [navigate]);

  const flushOnboardingStash = async (userId: string) => {
    let interviewDate: string | null = null;
    let targetCompany: string | null = null;
    try {
      interviewDate = localStorage.getItem("pmic.interviewDate");
      targetCompany = localStorage.getItem("pmic.targetCompany");
    } catch {
      return;
    }
    if (!interviewDate && !targetCompany) return;

    const interviews =
      interviewDate && targetCompany
        ? [
            {
              id: newInterviewId(),
              company: targetCompany.trim(),
              interview_date: interviewDate,
              status: "active",
            },
          ]
        : [];

    // Also persist to the interviews table (the source of truth for the dashboard)
    if (interviewDate && targetCompany) {
      try {
        await supabase.from("interviews").insert({
          user_id: userId,
          company: targetCompany.trim(),
          role: "Product Manager",
          interview_date: interviewDate,
          round: "Product Sense",
        });
      } catch (err) {
        console.error("interview insert failed", err);
      }
    }

    for (let i = 0; i < 3; i++) {
      const { error } = await supabase
        .from("profiles")
        .update({
          interview_date: interviewDate || null,
          target_company: targetCompany?.trim() || null,
          interviews,
        })
        .eq("user_id", userId);
      if (!error) {
        try {
          localStorage.removeItem("pmic.interviewDate");
          localStorage.removeItem("pmic.targetCompany");
        } catch {}
        return;
      }
      await new Promise((r) => setTimeout(r, 300));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === "signup") {
        const { error: signUpError, data } = await supabase.auth.signUp({
          email,
          password,
        });
        if (signUpError) throw signUpError;
        if (data.user) await flushOnboardingStash(data.user.id);
        // Fire-and-forget welcome email; don't block signup if it fails
        supabase.functions
          .invoke("send-welcome-email", { body: { email } })
          .catch((err) => console.error("welcome email failed", err));
      } else {
        const { error: signInError, data } = await supabase.auth.signInWithPassword({ email, password });
        if (signInError) throw signInError;
        if (data.user) await flushOnboardingStash(data.user.id);
      }
      navigate("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{ fontFamily: "Inter, system-ui, sans-serif", backgroundColor: "#ffffff" }}
      className="flex min-h-screen items-center justify-center px-4"
    >
      <div className="w-full" style={{ maxWidth: "400px" }}>
        <div style={{ color: "#534AB7", fontSize: "18px", fontWeight: 500, marginBottom: "32px" }}>
          PM Interview Coach
        </div>
        <h1 style={{ fontSize: "24px", fontWeight: 500, color: "#1a1a1a", margin: 0, lineHeight: 1.3 }}>
          {mode === "signin" ? "Welcome back" : "Create your account"}
        </h1>
        <p style={{ fontSize: "14px", color: "#666", marginTop: "8px", marginBottom: "24px" }}>
          {mode === "signin" ? "Sign in to track your readiness." : "Start practicing PM interview questions."}
        </p>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="email" style={{ fontSize: "13px", color: "#1a1a1a", fontWeight: 500 }}>
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={inputStyle}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="password" style={{ fontSize: "13px", color: "#1a1a1a", fontWeight: 500 }}>
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={inputStyle}
            />
          </div>

          {error && (
            <div style={{ backgroundColor: "#FAEEDA", color: "#633806", fontSize: "13px", padding: "10px 12px", borderRadius: "8px" }}>
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            style={{
              width: "100%", height: "44px", backgroundColor: "#534AB7", color: "#ffffff",
              borderRadius: "8px", border: "none", fontSize: "15px", fontWeight: 500,
              cursor: submitting ? "not-allowed" : "pointer", opacity: submitting ? 0.7 : 1,
              marginTop: "4px", fontFamily: "inherit",
            }}
          >
            {submitting ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}
          </button>
        </form>

        <div style={{ marginTop: "16px", textAlign: "center" }}>
          <button
            type="button"
            onClick={() => { setError(null); setMode(mode === "signin" ? "signup" : "signin"); }}
            style={{ background: "none", border: "none", color: "#534AB7", fontSize: "13px", cursor: "pointer", fontFamily: "inherit" }}
          >
            {mode === "signin" ? "New here? Create an account" : "Already have an account? Sign in"}
          </button>
        </div>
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
