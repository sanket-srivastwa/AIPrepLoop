const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

interface Body {
  email: string;
  name?: string;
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

    const { email, name } = (await req.json()) as Body;
    if (!email || typeof email !== "string") {
      return new Response(JSON.stringify({ error: "email is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const displayName = (name && name.trim()) || "there";

    const html = `
      <div style="font-family: Inter, system-ui, sans-serif; color: #1a1a1a; max-width: 560px; margin: 0 auto; padding: 24px;">
        <div style="color: #534AB7; font-size: 18px; font-weight: 500; margin-bottom: 24px;">AIPrepLoop</div>
        <h1 style="font-size: 22px; font-weight: 600; margin: 0 0 12px;">Welcome to AIPrepLoop, ${displayName}!</h1>
        <p style="font-size: 14px; line-height: 1.6; color: #333;">
          You're all set to start practicing PM interview questions. We'll help you build sharp answers, track your readiness, and focus on the areas that matter most for your interview.
        </p>
        <p style="font-size: 14px; line-height: 1.6; color: #333;">
          Jump in, pick a question, and start your first practice loop. Good luck on your prep — we're rooting for you!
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
        subject: "Welcome to AIPrepLoop — let's get you ready for your interview",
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