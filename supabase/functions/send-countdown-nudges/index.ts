const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");

const NUDGE_DAYS = [7, 3, 1];

interface InterviewRow {
  id: string;
  user_id: string;
  company: string;
  role: string;
  round: string;
  interview_date: string;
}

async function sb(path: string, init: RequestInit = {}) {
  const url = `${SUPABASE_URL}/rest/v1/${path}`;
  return fetch(url, {
    ...init,
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
}

function todayUTC(): Date {
  const n = new Date();
  return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()));
}

function daysBetween(targetISO: string): number {
  const t = new Date(targetISO + "T00:00:00Z").getTime();
  return Math.round((t - todayUTC().getTime()) / 86400000);
}

async function getUserEmail(userId: string): Promise<string | null> {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${userId}`, {
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
    },
  });
  if (!res.ok) return null;
  const u = await res.json();
  return u?.email ?? null;
}

async function isNudgeEnabled(userId: string): Promise<boolean> {
  const res = await sb(
    `profiles?user_id=eq.${userId}&select=email_nudges_enabled`,
  );
  if (!res.ok) return true;
  const rows = await res.json();
  if (!rows.length) return true;
  return rows[0].email_nudges_enabled !== false;
}

async function alreadyNudged(interviewId: string, days: number): Promise<boolean> {
  const res = await sb(
    `nudge_logs?interview_id=eq.${interviewId}&days_before=eq.${days}&select=id&limit=1`,
  );
  if (!res.ok) return false;
  const rows = await res.json();
  return rows.length > 0;
}

async function logNudge(userId: string, interviewId: string, days: number) {
  await sb("nudge_logs", {
    method: "POST",
    body: JSON.stringify({ user_id: userId, interview_id: interviewId, days_before: days }),
  });
}

async function getCategoryStats(userId: string): Promise<{ strongest: string | null; weakest: string | null; hasHistory: boolean }> {
  const res = await sb(
    `sessions?user_id=eq.${userId}&select=question_type,overall_score`,
  );
  if (!res.ok) return { strongest: null, weakest: null, hasHistory: false };
  const rows: { question_type: string; overall_score: number }[] = await res.json();
  if (!rows.length) return { strongest: null, weakest: null, hasHistory: false };
  const groups: Record<string, { sum: number; count: number }> = {};
  for (const r of rows) {
    const g = (groups[r.question_type] ??= { sum: 0, count: 0 });
    g.sum += r.overall_score;
    g.count += 1;
  }
  const avgs = Object.entries(groups).map(([k, v]) => ({ k, avg: v.sum / v.count }));
  avgs.sort((a, b) => b.avg - a.avg);
  return {
    strongest: avgs[0]?.k ?? null,
    weakest: avgs[avgs.length - 1]?.k ?? null,
    hasHistory: true,
  };
}

function prettyType(t: string | null): string {
  if (!t) return "";
  return t.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function buildHtml(args: {
  company: string;
  role: string;
  round: string;
  date: string;
  days: number;
  strongest: string | null;
  weakest: string | null;
  hasHistory: boolean;
}): string {
  const { company, role, round, date, days, strongest, weakest, hasHistory } = args;
  const dayLine = `Your <strong>${round}</strong> interview for the <strong>${role}</strong> role at <strong>${company}</strong> is in <strong>${days} day${days === 1 ? "" : "s"}</strong> (${date}).`;
  const scoresBlock = hasHistory
    ? `<p style="font-size:14px;line-height:1.6;color:#333;">Strongest area: <strong>${prettyType(strongest)}</strong>. Weakest area: <strong>${prettyType(weakest)}</strong> — focus your reps there.</p>`
    : `<p style="font-size:14px;line-height:1.6;color:#333;">You haven't practised yet — start today to know where you stand before ${company}.</p>`;

  return `
    <div style="font-family: Inter, system-ui, sans-serif; color: #1a1a1a; max-width: 560px; margin: 0 auto; padding: 24px;">
      <div style="color: #534AB7; font-size: 18px; font-weight: 500; margin-bottom: 24px;">AIPrepLoop</div>
      <h1 style="font-size: 22px; font-weight: 600; margin: 0 0 12px;">Your ${company} interview is in ${days} day${days === 1 ? "" : "s"} — are you ready?</h1>
      <p style="font-size: 14px; line-height: 1.6; color: #333;">${dayLine}</p>
      ${scoresBlock}
      <p style="margin: 24px 0;">
        <a href="https://aipreploop.com/practice" style="background:#534AB7;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-size:14px;font-weight:500;display:inline-block;">Practice now →</a>
      </p>
      <p style="font-size: 13px; color: #666; margin-top: 32px;">— The AIPrepLoop Team</p>
    </div>
  `;
}

async function sendEmail(to: string, subject: string, html: string) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${RESEND_API_KEY}`,
    },
    body: JSON.stringify({
      from: "AIPrepLoop <hello@aipreploop.com>",
      to: [to],
      subject,
      html,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    console.error("Resend error:", data);
    return { ok: false, data };
  }
  return { ok: true, data };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    if (!RESEND_API_KEY) {
      return new Response(JSON.stringify({ error: "RESEND_API_KEY not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const today = todayUTC().toISOString().slice(0, 10);
    const res = await sb(
      `interviews?interview_date=gte.${today}&select=id,user_id,company,role,round,interview_date`,
    );
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Failed to fetch interviews: ${text}`);
    }
    const interviews: InterviewRow[] = await res.json();
    console.log(`Fetched ${interviews.length} upcoming interviews`);

    const results: Array<Record<string, unknown>> = [];

    for (const iv of interviews) {
      const days = daysBetween(iv.interview_date);
      if (!NUDGE_DAYS.includes(days)) continue;

      if (await alreadyNudged(iv.id, days)) {
        results.push({ interview_id: iv.id, days, skipped: "already_sent" });
        continue;
      }

      if (!(await isNudgeEnabled(iv.user_id))) {
        results.push({ interview_id: iv.id, days, skipped: "nudges_disabled" });
        continue;
      }

      const email = await getUserEmail(iv.user_id);
      if (!email) {
        results.push({ interview_id: iv.id, days, skipped: "no_email" });
        continue;
      }

      const stats = await getCategoryStats(iv.user_id);
      const html = buildHtml({
        company: iv.company,
        role: iv.role,
        round: iv.round,
        date: iv.interview_date,
        days,
        strongest: stats.strongest,
        weakest: stats.weakest,
        hasHistory: stats.hasHistory,
      });
      const subject = `Your ${iv.company} interview is in ${days} day${days === 1 ? "" : "s"} — are you ready?`;

      const send = await sendEmail(email, subject, html);
      if (send.ok) {
        await logNudge(iv.user_id, iv.id, days);
        results.push({ interview_id: iv.id, days, sent_to: email });
      } else {
        results.push({ interview_id: iv.id, days, error: send.data });
      }
    }

    return new Response(JSON.stringify({ ok: true, processed: interviews.length, results }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("send-countdown-nudges error:", err);
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});