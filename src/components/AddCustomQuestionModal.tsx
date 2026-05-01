import { useEffect, useState } from "react";

export const CUSTOM_QUESTION_TYPES = [
  "Product Sense",
  "Metrics",
  "Execution",
  "Strategy",
  "Behavioural",
  "Design",
] as const;

export type CustomQuestionType = (typeof CUSTOM_QUESTION_TYPES)[number];

interface Props {
  open: boolean;
  onClose: () => void;
  initialText?: string;
  onAdd: (input: {
    question_text: string;
    question_type: string;
    company: string | null;
    is_public: boolean;
  }) => Promise<void> | void;
}

export function AddCustomQuestionModal({ open, onClose, onAdd, initialText }: Props) {
  const [text, setText] = useState(initialText ?? "");
  const [type, setType] = useState<CustomQuestionType>("Product Sense");
  const [company, setCompany] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setText(initialText ?? "");
      setError(null);
    }
  }, [open, initialText]);

  if (!open) return null;

  const reset = () => {
    setText("");
    setType("Product Sense");
    setCompany("");
    setIsPublic(false);
    setError(null);
  };

  const handleConfirm = async () => {
    if (!text.trim()) {
      setError("Question is required");
      return;
    }
    setSubmitting(true);
    try {
      await onAdd({
        question_text: text.trim(),
        question_type: type,
        company: company.trim() ? company.trim() : null,
        is_public: isPublic,
      });
      reset();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not add question");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed", inset: 0, backgroundColor: "rgba(0,0,0,0.4)",
        display: "flex", alignItems: "center", justifyContent: "center",
        zIndex: 100, padding: "16px", fontFamily: "Inter, system-ui, sans-serif",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%", maxWidth: "440px", backgroundColor: "#ffffff",
          borderRadius: "12px", padding: "24px",
        }}
      >
        <h2 style={{ fontSize: "18px", fontWeight: 500, color: "#1a1a1a", margin: 0 }}>
          Add a custom question
        </h2>
        <p style={{ fontSize: "13px", color: "#666", marginTop: "4px", marginBottom: "20px" }}>
          Practice on something you've actually been asked.
        </p>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label style={labelStyle}>Your question</label>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="e.g., How would you improve the Swiggy checkout experience?"
              rows={3}
              style={{
                ...inputStyle, height: "auto", padding: "10px 12px",
                resize: "vertical", lineHeight: 1.5,
              }}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label style={labelStyle}>Question type</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as CustomQuestionType)}
              style={inputStyle}
            >
              {CUSTOM_QUESTION_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label style={labelStyle}>Company (optional)</label>
            <input
              type="text"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="e.g., Swiggy, Zomato, Google."
              style={inputStyle}
            />
          </div>

          <label
            style={{
              display: "flex", alignItems: "center", justifyContent: "space-between",
              gap: "12px", cursor: "pointer",
            }}
          >
            <div>
              <div style={{ fontSize: "13px", color: "#1a1a1a", fontWeight: 500 }}>
                Share with community
              </div>
              <div style={{ fontSize: "12px", color: "#666" }}>
                Let other learners practice this question.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isPublic}
              onClick={() => setIsPublic((v) => !v)}
              style={{
                width: "40px", height: "22px", borderRadius: "999px",
                border: "none", padding: 0,
                backgroundColor: isPublic ? "#534AB7" : "#d4d4d4",
                position: "relative", cursor: "pointer", flexShrink: 0,
              }}
            >
              <span
                style={{
                  position: "absolute", top: "2px", left: isPublic ? "20px" : "2px",
                  width: "18px", height: "18px", borderRadius: "50%",
                  backgroundColor: "#ffffff", transition: "left 0.15s ease",
                }}
              />
            </button>
          </label>

          {error && (
            <div
              style={{
                backgroundColor: "#FAEEDA", color: "#633806",
                fontSize: "13px", padding: "10px 12px", borderRadius: "8px",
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
                flex: 1, height: "44px", backgroundColor: "#ffffff",
                color: "#1a1a1a", border: "1px solid #e5e5e5",
                borderRadius: "8px", fontSize: "14px", fontWeight: 500,
                cursor: "pointer", fontFamily: "inherit",
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={submitting}
              style={{
                flex: 1, height: "44px", backgroundColor: "#534AB7",
                color: "#ffffff", border: "none", borderRadius: "8px",
                fontSize: "14px", fontWeight: 500,
                cursor: submitting ? "not-allowed" : "pointer",
                opacity: submitting ? 0.7 : 1, fontFamily: "inherit",
              }}
            >
              {submitting ? "Adding…" : "Add question"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const labelStyle: React.CSSProperties = {
  fontSize: "13px", color: "#1a1a1a", fontWeight: 500,
};

const inputStyle: React.CSSProperties = {
  height: "44px", padding: "0 12px", border: "1px solid #e5e5e5",
  borderRadius: "8px", fontSize: "14px", outline: "none",
  fontFamily: "inherit", backgroundColor: "#ffffff", color: "#1a1a1a",
};