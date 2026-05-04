import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import posthog from "posthog-js";

interface Props {
  onSaved: () => void;
}

export function SaveProgressBanner({ onSaved }: Props) {
  const [step, setStep] = useState<"email" | "password">("email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nudge, setNudge] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleEmailSubmit = () => {
    if (!email.trim()) { setError("Please enter your email"); return; }
    setStep("password");
    setError(null);
  };

const handleSave = async () => {
    if (!password || password.length < 6) {
      setError("Password must be at least 6 characters");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const { data: { user: anonUser } } = await supabase.auth.getUser();
      const anonId = anonUser?.id;
      console.log("MIGRATION DEBUG - anonId:", anonId);

      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({ email, password });
      console.log("MIGRATION DEBUG - signUp result:", JSON.stringify({ user: signUpData?.user?.id, session: signUpData?.session?.user?.id, error: signUpError?.message }));
      if (signUpError) throw signUpError;

      const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      console.log("MIGRATION DEBUG - signIn result:", JSON.stringify({ user: signInData?.user?.id, error: signInError?.message }));
      if (signInError) throw signInError;

      const newUserId = signUpData.user?.id ?? signUpData.session?.user?.id ?? signInData.user?.id;
      console.log("MIGRATION DEBUG - newUserId:", newUserId);
      console.log("MIGRATION DEBUG - will migrate:", !!(anonId && newUserId && anonId !== newUserId));

      if (anonId && newUserId && anonId !== newUserId) {
        // Migrate sessions and custom questions via RPC
        const { error: migrateError } = await supabase.rpc("migrate_anonymous_sessions", {
          p_anon_id: anonId,
          p_new_id: newUserId,
        });
        console.log("MIGRATION DEBUG - rpc result:", migrateError?.message ?? "success");

        // Migrate interview date and company from anonymous profile
        try {
          const { data: anonProfile } = await supabase
            .from("profiles")
            .select("interview_date, target_company, interviews")
            .eq("user_id", anonId)
            .maybeSingle();

          if (anonProfile?.interview_date || anonProfile?.target_company || anonProfile?.interviews) {
            await supabase
              .from("profiles")
              .update({
                interview_date: anonProfile.interview_date,
                target_company: anonProfile.target_company,
                interviews: anonProfile.interviews,
              })
              .eq("user_id", newUserId);
          }
          console.log("MIGRATION DEBUG - profile migration done");
        } catch (profileErr) {
          console.error("MIGRATION DEBUG - profile migration failed:", profileErr);
        }
      } else {
        console.log("MIGRATION DEBUG - skipped migration, anonId === newUserId or one is undefined");
      }

      // Send welcome email before navigating away
      try {
        const emailRes = await supabase.functions.invoke("send-welcome-email", { body: { email } });
        console.log("welcome email result:", JSON.stringify(emailRes));
      } catch (err) {
        console.error("welcome email failed", err);
      }

      onSaved();
    } catch (e) {
      console.log("MIGRATION DEBUG - caught error:", e instanceof Error ? e.message : e);
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{
      border: "1px solid #e5e5e5", borderRadius: "12px",
      padding: "20px", backgroundColor: "#fafafa",
      marginTop: "16px", fontFamily: "Inter, system-ui, sans-serif",
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
        <span style={{ fontSize: "16px" }}>💾</span>
        <span style={{ fontSize: "15px", fontWeight: 600, color: "#1a1a1a" }}>
          Want to keep this result?
        </span>
      </div>
      <p style={{ fontSize: "13px", color: "#666", margin: "0 0 16px", lineHeight: 1.5 }}>
        Save your history and get interview countdown reminders.
      </p>

      {step === "email" ? (
        <>
          <div style={{ display: "flex", gap: "8px", marginBottom: "12px" }}>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="your@email.com"
              onKeyDown={(e) => e.key === "Enter" && handleEmailSubmit()}
              style={{ flex: 1, height: "40px", padding: "0 12px", border: "1px solid #e5e5e5", borderRadius: "8px", fontSize: "14px", fontFamily: "inherit", outline: "none" }}
            />
            <button
              type="button"
              onClick={handleEmailSubmit}
              style={{ height: "40px", padding: "0 16px", backgroundColor: "#534AB7", color: "#ffffff", border: "none", borderRadius: "8px", fontSize: "13px", fontWeight: 500, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}
            >
              Save →
            </button>
          </div>

          <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "#444", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={nudge}
              onChange={(e) => setNudge(e.target.checked)}
              style={{ width: "14px", height: "14px", cursor: "pointer" }}
            />
            Send me interview countdown reminders
          </label>
        </>
      ) : (
        <>
          <p style={{ fontSize: "13px", color: "#444", marginBottom: "12px" }}>
            Almost done — set a password for <strong>{email}</strong>
          </p>
          <div style={{ display: "flex", gap: "8px", marginBottom: "8px" }}>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              onKeyDown={(e) => e.key === "Enter" && handleSave()}
              style={{ flex: 1, height: "40px", padding: "0 12px", border: "1px solid #e5e5e5", borderRadius: "8px", fontSize: "14px", fontFamily: "inherit", outline: "none" }}
            />
            <button
              type="button"
              onClick={handleSave}
              disabled={submitting}
              style={{ height: "40px", padding: "0 16px", backgroundColor: "#534AB7", color: "#ffffff", border: "none", borderRadius: "8px", fontSize: "13px", fontWeight: 500, cursor: submitting ? "not-allowed" : "pointer", fontFamily: "inherit", opacity: submitting ? 0.7 : 1, whiteSpace: "nowrap" }}
            >
              {submitting ? "Saving…" : "Create account"}
            </button>
          </div>
          <button
            type="button"
            onClick={() => { setStep("email"); setError(null); }}
            style={{ background: "none", border: "none", color: "#888", fontSize: "12px", cursor: "pointer", padding: 0, fontFamily: "inherit" }}
          >
            ← Use a different email
          </button>
        </>
      )}

      {error && (
        <div style={{ marginTop: "8px", fontSize: "12px", color: "#dc2626" }}>{error}</div>
      )}

      <div style={{ marginTop: "12px", borderTop: "1px solid #e5e5e5", paddingTop: "10px" }}>
        <a href="/auth" style={{ fontSize: "12px", color: "#888", textDecoration: "none" }}>
          Already have an account? Sign in
        </a>
      </div>
    </div>
  );
}
