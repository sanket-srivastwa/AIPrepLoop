import { Link, useLocation } from "react-router-dom";
import { Home, MessageSquare, Clock } from "lucide-react";

const ITEMS = [
  { to: "/dashboard", label: "Dashboard", Icon: Home },
  { to: "/practice", label: "Practice", Icon: MessageSquare },
  { to: "/history", label: "History", Icon: Clock },
] as const;

const HIDE_ON = new Set(["/", "/auth", "/onboarding"]);

export function BottomNav() {
  const { pathname } = useLocation();
  if (HIDE_ON.has(pathname)) return null;

  return (
    <>
      <div aria-hidden style={{ height: "56px" }} />
      <nav
        style={{
          position: "fixed",
          left: 0,
          right: 0,
          bottom: 0,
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
        {ITEMS.map(({ to, label, Icon }) => {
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
      </nav>
    </>
  );
}