import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { User, Session } from "@supabase/supabase-js";

export type AppRole = "admin" | "trainer" | null;

export interface Profile {
  user_id: string;
  username: string;
  display_name: string | null;
  discord_id?: string | null;
}

const EMAIL_DOMAIN = "borderguard.local";

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [role, setRole] = useState<AppRole>(null);
  const [loading, setLoading] = useState(true);

  const loadProfileAndRole = useCallback(async (uid: string) => {
    const [{ data: prof }, { data: roles }] = await Promise.all([
      supabase.from("profiles").select("user_id, username, display_name, discord_id").eq("user_id", uid).maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", uid),
    ]);
    setProfile(prof ?? null);
    if (roles?.some((r) => r.role === "admin")) setRole("admin");
    else if (roles?.some((r) => r.role === "trainer")) setRole("trainer");
    else setRole(null);
  }, []);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setUser(s?.user ?? null);
      if (s?.user) {
        setTimeout(() => loadProfileAndRole(s.user.id), 0);
      } else {
        setProfile(null);
        setRole(null);
      }
    });

    supabase.auth.getSession().then(({ data: { session: s } }) => {
      setSession(s);
      setUser(s?.user ?? null);
      if (s?.user) loadProfileAndRole(s.user.id).finally(() => setLoading(false));
      else setLoading(false);
    });

    return () => sub.subscription.unsubscribe();
  }, [loadProfileAndRole]);

  const signIn = async (username: string, password: string, discordId?: string) => {
    const uname = username.trim().toLowerCase();
    const email = `${uname}@${EMAIL_DOMAIN}`;
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (!error) {
      const uid = (await supabase.auth.getUser()).data.user?.id ?? "";
      const [{ data: roles }, { data: prof }] = await Promise.all([
        supabase.from("user_roles").select("role").eq("user_id", uid),
        supabase.from("profiles").select("discord_id").eq("user_id", uid).maybeSingle(),
      ]);
      const did = (prof as any)?.discord_id as string | null | undefined;

      // Enforce Discord ID match
      const provided = (discordId ?? "").trim();
      if (!did) {
        await supabase.auth.signOut();
        return { error: { message: "لا يوجد Discord ID مسجل لهذا الحساب. تواصل مع الأدمن." } as any };
      }
      if (provided !== did) {
        await supabase.auth.signOut();
        return { error: { message: "Discord ID غير مطابق للمحفوظ في حسابك." } as any };
      }

      const r = roles?.some((x) => x.role === "admin")
        ? "أدمن"
        : roles?.some((x) => x.role === "trainer")
        ? "مدرّب"
        : "مستخدم";
      const mention = did ? `<@${did}>` : "";
      const { notifyDiscord } = await import("@/lib/notify");
      notifyDiscord({
        event: "login",
        title: "🔐 تسجيل دخول",
        description: `${mention ? mention + " — " : ""}قام **${uname}** (${r}) بتسجيل الدخول إلى لوحة التحكم.`,
        fields: [
          { name: "الحساب", value: uname, inline: true },
          { name: "الصلاحية", value: r, inline: true },
          ...(did ? [{ name: "Discord", value: `<@${did}>`, inline: true }] : []),
        ],
      });
    }
    return { error };
  };

  const signOut = async () => {
    const uname = profile?.username ?? (user as any)?.email?.split("@")[0] ?? "مستخدم";
    const did = profile?.discord_id ?? null;
    const r = role === "admin" ? "أدمن" : role === "trainer" ? "مدرّب" : "مستخدم";
    try {
      const { notifyDiscord } = await import("@/lib/notify");
      await notifyDiscord({
        event: "logout",
        title: "🚪 تسجيل خروج",
        description: `${did ? `<@${did}> — ` : ""}قام **${uname}** (${r}) بتسجيل الخروج.`,
        fields: [
          { name: "الحساب", value: uname, inline: true },
          ...(did ? [{ name: "Discord", value: `<@${did}>`, inline: true }] : []),
        ],
      });
    } catch {}
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
    setProfile(null);
    setRole(null);
  };

  return { user, session, profile, role, loading, signIn, signOut };
}
