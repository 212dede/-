// Verifies a shared "delete confirmation" password against a server-side secret.
// Only staff (admin/trainer) may call it. Returns { ok: true } on success.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.replace("Bearer ", "");
    if (!token) return json({ error: "Unauthorized" }, 401);

    const adminClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } },
    );

    // Verify the JWT signature server-side
    const { data: userData, error: userErr } = await adminClient.auth.getUser(token);
    if (userErr || !userData?.user) return json({ error: "Unauthorized" }, 401);
    const uid = userData.user.id;

    // Must be staff (admin or trainer)
    const { data: isStaff } = await adminClient.rpc("is_staff", { _user_id: uid });
    if (!isStaff) return json({ error: "Forbidden" }, 403);

    const body = await req.json().catch(() => ({}));
    const provided = (body?.password ?? "").toString();
    const expected = Deno.env.get("DELETE_CONFIRMATION_PASSWORD") ?? "";

    if (!expected) return json({ error: "Server misconfigured" }, 500);
    if (!provided) return json({ error: "كلمة السر مطلوبة" }, 400);

    // Constant-time comparison — wrong password is expected user input, return 200 with ok:false
    if (!safeEqual(provided, expected)) {
      return json({ ok: false, error: "كلمة السر غير صحيحة" }, 200);
    }

    return json({ ok: true });
  } catch (e) {
    return json({ error: String((e as any)?.message ?? e) }, 500);
  }

  function json(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

function safeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const aB = enc.encode(a);
  const bB = enc.encode(b);
  if (aB.length !== bB.length) return false;
  let out = 0;
  for (let i = 0; i < aB.length; i++) out |= aB[i] ^ bB[i];
  return out === 0;
}
