import { Link } from "react-router-dom";
import { Home } from "lucide-react";
import { useState } from "react";

export function HomeButton({ ariaLabel = "Go to dashboard" }: { ariaLabel?: string }) {
  const [hover, setHover] = useState(false);
  return (
    <Link
      to="/dashboard"
      aria-label={ariaLabel}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        width: "32px",
        height: "32px",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        color: hover ? "#534AB7" : "#666",
        textDecoration: "none",
        transition: "color 0.15s",
      }}
    >
      <Home size={20} />
    </Link>
  );
}