import { Link, useLocation } from "react-router-dom";
import { Home, MessageSquare, Clock } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";

const ALL_ITEMS = [
  { to: "/dashboard", label: "Dashboard", Icon: Home, requiresAuth: true },
  { to: "/practice", label: "Practice", Icon: MessageSquare, requiresAuth: false },
  { to: "/history", label: "History", Icon: Clock, requiresAuth: true },
] as const;

const HIDE_ON = new Set(["/", "/auth", "/onboarding"]);

export function BottomNav() {
  const { pathname } = useLocation();
  const { isAnonymous, loading } = useAuth();

  if (HIDE_ON.has(pathname)) return null;

  const items = ALL_ITEMS.filter((item) => {
    if (item.requiresAuth && isAnonymous) return false;
    return true;
  });

  return (
    <>
      <div aria-hidden style={{ height: "56px" }} />
      <nav
        style={{
          position: "fixed",
          left: 0, right: 0, bottom: 0,
          height: "56px",
          backgroundColor: "#ffffff",
          borderTop: "1px solid #e5e5e5",
          display: "flex",
          alignItems: "stretch",
          justifyContent: "space-around",
          zIndex: 50,
          fontFamily: "Inter, system-ui, sans-serif",
        }}
      >
        {items.map(({ to, label, Icon }) => {
          const active = pathname === to;
          const color = active ? "#534AB7" : "#888";
          return (
            <Link
              key={to}
              to={to}
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: "2px",
                color,
                textDecoration: "none",
                fontSize: "11px",
                fontWeight: 500,
              }}
            >
              <Icon size={20} color={color} />
              <span>{label}</span>
            </Link>
          );
        })}

        {/* Show Sign in link for anonymous users */}
        {isAnonymous && !loading && (
          <Link
            to="/auth"
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: "2px",
              color: "#888",
              textDecoration: "none",
              fontSize: "11px",
              fontWeight: 500,
            }}
          >
            <span style={{ fontSize: "20px", lineHeight: 1 }}>👤</span>
            <span>Sign in</span>
          </Link>
        )}
      </nav>
    </>
  );
}
