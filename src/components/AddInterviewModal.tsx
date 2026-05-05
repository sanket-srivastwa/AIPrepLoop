// Interview modal — company and date only
import { useState } from "react";
import { INTERVIEW_ROUNDS } from "@/lib/interviews";

interface Props {
  open: boolean;
  onClose: () => void;
  onAdd: (company: string, role: string, date: string, round: string) => Promise<void> | void;
}

export function AddInterviewModal({ open, onClose, onAdd }: Props) {
  const [company, setCompany] = useState("");
  const [role, setRole] = useState("Product Manager");
  const [date, setDate] = useState("");
  const [round, setRound] = useState<string>("Product Sense");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const reset = () => {
    setCompany("");
    setRole("Product Manager");
    setDate("");
    setRound("Product Sense");
    setError(null);
  };

  const handleConfirm = async () => {
    if (!company.trim()) {
      setError("Company is required");
      return;
    }
    if (!role.trim()) {
      setError("Role is required");
      return;
    }
    if (!date) {
      setError("Pick an interview date");
      return;
    }
    setSubmitting(true);
    try {
      await onAdd(company.trim(), role.trim(), date, round);
      reset();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not add interview");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(0,0,0,0.4)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 100,
        padding: "16px",
        fontFamily: "Inter, system-ui, sans-serif",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: "400px",
          backgroundColor: "#ffffff",
          borderRadius: "12px",
          padding: "24px",
        }}
      >
        <h2 style={{ fontSize: "18px", fontWeight: 500, color: "#1a1a1a", margin: 0 }}>
          Add interview
        </h2>
        <p style={{ fontSize: "13px", color: "#666", marginTop: "4px", marginBottom: "20px" }}>
          Track another company you're prepping for.
        </p>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label style={{ fontSize: "13px", color: "#1a1a1a", fontWeight: 500 }}>
              Company
            </label>
            <input
              type="text"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="e.g. Google"
              style={{
                height: "44px",
                padding: "0 12px",
                border: "1px solid #e5e5e5",
                borderRadius: "8px",
                fontSize: "14px",
                outline: "none",
                fontFamily: "inherit",
              }}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label style={{ fontSize: "13px", color: "#1a1a1a", fontWeight: 500 }}>
              Role
            </label>
            <input
              type="text"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="Product Manager"
              style={{
                height: "44px",
                padding: "0 12px",
                border: "1px solid #e5e5e5",
                borderRadius: "8px",
                fontSize: "14px",
                outline: "none",
                fontFamily: "inherit",
              }}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label style={{ fontSize: "13px", color: "#1a1a1a", fontWeight: 500 }}>
              Interview date
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              style={{
                height: "44px",
                padding: "0 12px",
                border: "1px solid #e5e5e5",
                borderRadius: "8px",
                fontSize: "14px",
                outline: "none",
                fontFamily: "inherit",
              }}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label style={{ fontSize: "13px", color: "#1a1a1a", fontWeight: 500 }}>
              Round
            </label>
            <select
              value={round}
              onChange={(e) => setRound(e.target.value)}
              style={{
                height: "44px",
                padding: "0 12px",
                border: "1px solid #e5e5e5",
                borderRadius: "8px",
                fontSize: "14px",
                outline: "none",
                fontFamily: "inherit",
                backgroundColor: "#ffffff",
              }}
            >
              {INTERVIEW_ROUNDS.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>

          {error && (
            <div
              style={{
                backgroundColor: "#FAEEDA",
                color: "#633806",
                fontSize: "13px",
                padding: "10px 12px",
                borderRadius: "8px",
              }}
            >
              {error}
            </div>
          )}

          <div style={{ display: "flex", gap: "8px", marginTop: "4px" }}>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              style={{
                flex: 1,
                height: "44px",
                backgroundColor: "#ffffff",
                color: "#1a1a1a",
                border: "1px solid #e5e5e5",
                borderRadius: "8px",
                fontSize: "14px",
                fontWeight: 500,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={submitting}
              style={{
                flex: 1,
                height: "44px",
                backgroundColor: "#534AB7",
                color: "#ffffff",
                border: "none",
                borderRadius: "8px",
                fontSize: "14px",
                fontWeight: 500,
                cursor: submitting ? "not-allowed" : "pointer",
                opacity: submitting ? 0.7 : 1,
                fontFamily: "inherit",
              }}
            >
              {submitting ? "Adding…" : "Confirm"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
