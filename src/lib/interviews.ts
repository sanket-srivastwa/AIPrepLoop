export type InterviewStatus = "active" | "done";

export interface Interview {
  id: string;
  company: string;
  interview_date: string; // YYYY-MM-DD
  status: InterviewStatus;
  role?: string;
  round?: string;
}

export function daysUntil(dateStr: string): number {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return 0;
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startTarget = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((startTarget.getTime() - startToday.getTime()) / 86400000);
}

export function formatInterviewDate(dateStr: string): string {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export function countdownLabel(dateStr: string): string {
  const d = daysUntil(dateStr);
  if (d < 0) return "Past";
  if (d === 0) return "Today";
  if (d === 1) return "Tomorrow";
  return `${d} days away`;
}

export const INTERVIEW_ROUNDS = [
  "Phone Screen",
  "Product Sense",
  "Execution",
  "Strategy",
  "Final Round",
] as const;

export function newInterviewId(): string {
  return (
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `iv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  );
}

export function parseInterviews(raw: unknown): Interview[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((i): i is Record<string, unknown> => !!i && typeof i === "object")
    .map((i, idx) => ({
      id: typeof i.id === "string" ? i.id : `iv_${idx}`,
      company: String(i.company ?? ""),
      interview_date: String(i.interview_date ?? ""),
      status: (i.status === "done" ? "done" : "active") as InterviewStatus,
    }))
    .filter((i) => i.company && i.interview_date);
}