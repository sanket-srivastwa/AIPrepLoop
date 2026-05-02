const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

interface Body {
  email: string;
  name?: string;
  daysRemaining?: number;
  weakestArea?: string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
    if (!RESEND_API_KEY) {
      return new Response(JSON.stringify({ error: "RESEND_API_KEY not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { email, name, daysRemaining, weakestArea } = (await req.json()) as Body;
    if (!email || typeof email !== "string") {
      return new Response(JSON.stringify({ error: "email is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const displayName = (name && name.trim()) || "there";
    const daysLine =
      typeof daysRemaining === "number"
        ? `You have <strong>${daysRemaining} day${daysRemaining === 1 ? "" : "s"}</strong> until your interview.`
        : "Your interview is coming up.";
    const focusLine = weakestArea
      ? `Your weakest area right now is <strong>${weakestArea}</strong> — let's tighten that up today.`
      : "Pick one question today and run a full practice loop.";

    const html = `
      <div style="font-family: Inter, system-ui, sans-serif; color: #1a1a1a; max-width: 560px; margin: 0 auto; padding: 24px;">
        <div style="color: #534AB7; font-size: 18px; font-weight: 500; margin-bottom: 24px;">AIPrepLoop</div>
        <h1 style="font-size: 22px; font-weight: 600; margin: 0 0 12px;">Hey ${displayName}, time for a quick practice rep</h1>
        <p style="font-size: 14px; line-height: 1.6; color: #333;">${daysLine}</p>
        <p style="font-size: 14px; line-height: 1.6; color: #333;">${focusLine}</p>
        <p style="font-size: 14px; line-height: 1.6; color: #333;">
          Even 10 focused minutes today will compound into a sharper answer on interview day.
        </p>
        <p style="font-size: 13px; color: #666; margin-top: 32px;">— The AIPrepLoop Team</p>
      </div>
    `;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: "AIPrepLoop <welcome@aipreploop.com>",
        to: [email],
        subject: "Quick nudge: keep your interview prep on track",
        html,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      console.error("Resend error:", data);
      return new Response(JSON.stringify({ error: "send failed", details: data }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ ok: true, id: data?.id }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error(err);
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});