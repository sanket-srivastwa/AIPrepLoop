import { useState } from "react";
import { MessageCircle, X, Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useLocation } from "react-router-dom";

type State = "closed" | "open" | "submitted";

export function FeedbackWidget() {
  const [state, setState] = useState<State>("closed");
  const [rating, setRating] = useState(0);
  const [hovered, setHovered] = useState(0);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const location = useLocation();

  const reset = () => {
    setRating(0);
    setHovered(0);
    setComment("");
    setError(null);
  };

  const handleClose = () => {
    setState("closed");
    reset();
  };

  const handleSubmit = async () => {
    if (!rating || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) throw new Error("Not signed in");
      const { error: insertError } = await supabase.from("feedback").insert({
        user_id: session.user.id,
        rating,
        comment: comment.trim() || null,
        page: location.pathname,
      });
      if (insertError) throw insertError;
      setState("submitted");
      setTimeout(() => {
        setState("closed");
        reset();
      }, 2500);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  };

  const activeStars = hovered || rating;

  return (
    <>
      {/* Floating button — hidden when modal is open */}
      {state === "closed" && (
        <button
          type="button"
          onClick={() => setState("open")}
          style={{
            position: "fixed", bottom: "80px", right: "16px",
            display: "flex", alignItems: "center", gap: "6px",
            backgroundColor: "#534AB7", color: "#ffffff",
            border: "none", borderRadius: "999px",
            padding: "10px 14px", fontSize: "13px", fontWeight: 500,
            cursor: "pointer", fontFamily: "Inter, system-ui, sans-serif",
            boxShadow: "0 4px 12px rgba(83,74,183,0.35)",
            zIndex: 999,
          }}
        >
          <MessageCircle size={15} />
          <span style={{ display: "none" }} className="feedback-label">Feedback</span>
        </button>
      )}

      {/* Modal overlay */}
      {(state === "open" || state === "submitted") && (
        <div
          onClick={handleClose}
          style={{
            position: "fixed", inset: 0,
            backgroundColor: "rgba(0,0,0,0.35)",
            display: "flex", alignItems: "center", justifyContent: "center",
            zIndex: 1000, padding: "16px",
            fontFamily: "Inter, system-ui, sans-serif",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%", maxWidth: "400px",
              backgroundColor: "#ffffff", borderRadius: "16px",
              padding: "28px", position: "relative",
            }}
          >
            {/* Close button */}
            <button
              type="button"
              onClick={handleClose}
              style={{
                position: "absolute", top: "16px", right: "16px",
                width: "28px", height: "28px", borderRadius: "50%",
                border: "none", backgroundColor: "#f4f4f5",
                color: "#666", display: "flex", alignItems: "center",
                justifyContent: "center", cursor: "pointer",
              }}
            >
              <X size={14} />
            </button>

            {state === "submitted" ? (
              /* Thank you state */
              <div style={{ textAlign: "center", padding: "16px 0" }}>
                <div style={{
                  width: "56px", height: "56px", borderRadius: "50%",
                  backgroundColor: "#E1F5EE", display: "flex",
                  alignItems: "center", justifyContent: "center",
                  margin: "0 auto 16px",
                }}>
                  <Check size={28} color="#085041" strokeWidth={2.5} />
                </div>
                <div style={{ fontSize: "20px", fontWeight: 600, color: "#1a1a1a", marginBottom: "6px" }}>
                  Thank you!
                </div>
                <div style={{ fontSize: "14px", color: "#666" }}>
                  Your feedback helps us improve.
                </div>
              </div>
            ) : (
              /* Feedback form */
              <>
                <div style={{ marginBottom: "4px", fontSize: "18px", fontWeight: 600, color: "#1a1a1a", paddingRight: "24px" }}>
                  How's your experience?
                </div>
                <div style={{ fontSize: "13px", color: "#666", marginBottom: "24px" }}>
                  Your feedback shapes what we build next.
                </div>

                {/* Star rating */}
                <div style={{ display: "flex", gap: "8px", justifyContent: "center", marginBottom: "20px" }}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      onMouseEnter={() => setHovered(star)}
                      onMouseLeave={() => setHovered(0)}
                      style={{
                        background: "none", border: "none",
                        cursor: "pointer", padding: "4px",
                        fontSize: "32px", lineHeight: 1,
                        color: star <= activeStars ? "#F59E0B" : "#e5e5e5",
                        transition: "color 0.1s ease",
                      }}
                    >
                      ★
                    </button>
                  ))}
                </div>

                {/* Rating label */}
                <div style={{ textAlign: "center", fontSize: "12px", color: "#888", marginBottom: "16px", minHeight: "16px" }}>
                  {activeStars === 1 && "Needs a lot of work"}
                  {activeStars === 2 && "Could be better"}
                  {activeStars === 3 && "It's okay"}
                  {activeStars === 4 && "Pretty good!"}
                  {activeStars === 5 && "Love it! 🎉"}
                </div>

                {/* Comment */}
                <textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Tell us more (optional)"
                  rows={3}
                  style={{
                    width: "100%", padding: "10px 12px",
                    border: "1px solid #e5e5e5", borderRadius: "8px",
                    fontSize: "14px", fontFamily: "inherit",
                    resize: "none", outline: "none",
                    boxSizing: "border-box", color: "#1a1a1a",
                    marginBottom: "8px",
                  }}
                />

                {error && (
                  <div style={{ fontSize: "12px", color: "#dc2626", marginBottom: "8px" }}>
                    {error}
                  </div>
                )}

                {/* Submit */}
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={!rating || submitting}
                  style={{
                    width: "100%", height: "44px",
                    backgroundColor: !rating ? "#a8a4d8" : "#534AB7",
                    color: "#ffffff", border: "none", borderRadius: "8px",
                    fontSize: "14px", fontWeight: 500,
                    cursor: !rating || submitting ? "not-allowed" : "pointer",
                    fontFamily: "inherit", marginTop: "4px",
                  }}
                >
                  {submitting ? "Submitting…" : "Submit feedback"}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
