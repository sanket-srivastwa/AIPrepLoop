import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";

export default function Index() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (loading) return;
    if (user && !user.is_anonymous) {
      // Signed-in real user → dashboard
      navigate("/dashboard", { replace: true });
    } else if (user && user.is_anonymous) {
      // Already anonymous → practice
      navigate("/practice", { replace: true });
    } else {
      // No session at all → sign in anonymously then go to practice
      supabase.auth.signInAnonymously().then(() => {
        navigate("/practice", { replace: true });
      });
    }
  }, [user, loading, navigate]);

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Inter, system-ui, sans-serif", color: "#534AB7", fontSize: "14px" }}>
      Loading…
    </div>
  );
}
