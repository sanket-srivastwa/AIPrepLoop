import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/use-auth";

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { session, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (loading) return;
    if (!session || session.user.is_anonymous) {
      navigate("/auth");
    }
  }, [loading, session, navigate]);

  if (loading || !session || session.user.is_anonymous) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Inter, system-ui, sans-serif", color: "#534AB7", fontSize: "14px" }}>
        Loading…
      </div>
    );
  }

  return <>{children}</>;
}
