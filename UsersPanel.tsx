import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Plus, Trash2, KeyRound, UserCog, Hash, Pencil } from "lucide-react";
import { usernameSchema, passwordSchema } from "@/lib/validation";
import { notifyDiscord } from "@/lib/notify";
import { useAuth } from "@/hooks/useAuth";
import { useDeleteConfirm } from "@/hooks/useDeleteConfirm";

interface AdminUser {
  user_id: string;
  username: string;
  display_name: string | null;
  discord_id: string | null;
  roles: string[];
}

export const UsersPanel = () => {
  const { profile } = useAuth();
  const { confirmDelete } = useDeleteConfirm();
  const actor = () => profile?.username ?? "أدمن";

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState<AdminUser | null>(null);
  const [discordOpen, setDiscordOpen] = useState<AdminUser | null>(null);
  const [renameOpen, setRenameOpen] = useState<AdminUser | null>(null);

  // form
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"admin" | "trainer">("trainer");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase.functions.invoke("admin-users", { body: { action: "list" } });
    if (error) toast.error("فشل تحميل المستخدمين");
    setUsers(data?.users ?? []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const create = async () => {
    const u = usernameSchema.safeParse(username);
    const p = passwordSchema.safeParse(password);
    if (!u.success) return toast.error(u.error.errors[0].message);
    if (!p.success) return toast.error(p.error.errors[0].message);
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("admin-users", {
      body: { action: "create", username: u.data, password: p.data, role },
    });
    setBusy(false);
    if (error || data?.error) return toast.error(data?.error ?? "فشل الإنشاء");
    toast.success("تم إنشاء المستخدم");
    notifyDiscord({
      event: "user_create",
      title: "👤 إضافة مستخدم",
      description: `قام **${actor()}** بإضافة مستخدم جديد.`,
      fields: [
        { name: "اسم المستخدم", value: u.data, inline: true },
        { name: "الصلاحية", value: role === "admin" ? "أدمن" : "مدرّب", inline: true },
      ],
    });
    setOpen(false);
    setUsername(""); setPassword(""); setRole("trainer");
    load();
  };

  const remove = async (u: AdminUser) => {
    const ok = await confirmDelete({
      title: `حذف المستخدم ${u.username}`,
      description: "أدخل كلمة السر للمتابعة.",
    });
    if (!ok) return;
    const { data, error } = await supabase.functions.invoke("admin-users", {
      body: { action: "delete", user_id: u.user_id },
    });
    if (error || data?.error) return toast.error(data?.error ?? "فشل الحذف");
    toast.success("تم الحذف");
    notifyDiscord({
      event: "user_delete",
      title: "🗑️ حذف مستخدم",
      description: `قام **${actor()}** بحذف المستخدم **${u.username}**.`,
      fields: [
        { name: "الصلاحيات", value: u.roles.join(", ") || "—", inline: true },
        ...(u.discord_id ? [{ name: "Discord", value: `<@${u.discord_id}>`, inline: true }] : []),
      ],
    });
    load();
  };

  const changePw = async (newPw: string) => {
    if (!pwOpen) return;
    const p = passwordSchema.safeParse(newPw);
    if (!p.success) return toast.error(p.error.errors[0].message);
    const target = pwOpen;
    const { data, error } = await supabase.functions.invoke("admin-users", {
      body: { action: "update_password", user_id: target.user_id, password: p.data },
    });
    if (error || data?.error) return toast.error(data?.error ?? "فشل التحديث");
    toast.success("تم تحديث كلمة المرور");
    notifyDiscord({
      event: "user_password",
      title: "🔑 تغيير كلمة مرور",
      description: `قام **${actor()}** بتغيير كلمة مرور **${target.username}**.`,
      fields: [
        ...(target.discord_id ? [{ name: "Discord", value: `<@${target.discord_id}>`, inline: true }] : []),
      ],
    });
    setPwOpen(null);
  };

  const setDiscord = async (did: string) => {
    if (!discordOpen) return;
    const cleaned = did.trim();
    if (cleaned && !/^\d{5,32}$/.test(cleaned)) {
      return toast.error("Discord ID يجب أن يكون أرقام فقط");
    }
    const target = discordOpen;
    const { data, error } = await supabase.functions.invoke("admin-users", {
      body: { action: "set_discord", user_id: target.user_id, discord_id: cleaned },
    });
    if (error || data?.error) return toast.error(data?.error ?? "فشل التحديث");
    toast.success("تم حفظ Discord ID");
    notifyDiscord({
      event: "user_discord",
      title: "🔗 تحديث Discord ID",
      description: `قام **${actor()}** بتحديث Discord ID للمستخدم **${target.username}**.`,
      fields: [
        { name: "القيمة الجديدة", value: cleaned ? `<@${cleaned}>` : "— (محذوف)", inline: true },
      ],
    });
    setDiscordOpen(null);
    load();
  };

  const renameUser = async (newUsername: string) => {
    if (!renameOpen) return;
    const u = usernameSchema.safeParse(newUsername);
    if (!u.success) return toast.error(u.error.errors[0].message);
    const target = renameOpen;
    const { data, error } = await supabase.functions.invoke("admin-users", {
      body: { action: "update_username", user_id: target.user_id, username: u.data },
    });
    if (error || data?.error) return toast.error(data?.error ?? "فشل تغيير الاسم");
    toast.success("تم تغيير اسم المستخدم");
    notifyDiscord({
      event: "user_rename",
      title: "✏️ تغيير اسم مستخدم",
      description: `قام **${actor()}** بتغيير اسم المستخدم من **${target.username}** إلى **${u.data}**.`,
      fields: [
        ...(target.discord_id ? [{ name: "Discord", value: `<@${target.discord_id}>`, inline: true }] : []),
      ],
    });
    setRenameOpen(null);
    load();
  };

  return (
    <div className="panel">
      <div className="panel-header">
        <UserCog className="h-5 w-5 text-primary" />
        <h2 className="font-display font-bold">إدارة المستخدمين</h2>
        <div className="ms-auto">
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="bg-gradient-brass text-primary-foreground">
                <Plus className="ms-1 h-4 w-4" /> إضافة مستخدم
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>إنشاء مستخدم جديد</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div>
                  <Label>اسم المستخدم (English)</Label>
                  <Input dir="ltr" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="trainer1" />
                </div>
                <div>
                  <Label>كلمة المرور</Label>
                  <Input dir="ltr" type="text" value={password} onChange={(e) => setPassword(e.target.value)} />
                </div>
                <div>
                  <Label>الصلاحية</Label>
                  <Select value={role} onValueChange={(v: any) => setRole(v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="trainer">مدرّب (Trainer)</SelectItem>
                      <SelectItem value="admin">أدمن (Admin)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Button onClick={create} disabled={busy} className="w-full bg-gradient-brass text-primary-foreground">
                  {busy ? "..." : "إنشاء"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="p-5">
        {loading ? (
          <p className="text-muted-foreground">جارٍ التحميل...</p>
        ) : users.length === 0 ? (
          <p className="text-muted-foreground text-sm">لا يوجد مستخدمون.</p>
        ) : (
          <div className="space-y-2">
            {users.map((u) => (
              <div key={u.user_id} className="flex items-center justify-between gap-3 rounded-md border border-border p-3 hover:bg-muted/40">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-full bg-gradient-brass grid place-items-center text-primary-foreground font-bold">
                    {u.username[0]?.toUpperCase()}
                  </div>
                  <div>
                    <div className="font-bold" dir="ltr">{u.username}</div>
                    <div className="flex gap-1 mt-0.5 items-center flex-wrap">
                      {u.roles.map((r) => (
                        <Badge key={r} variant={r === "admin" ? "default" : "secondary"} className={r === "admin" ? "bg-primary text-primary-foreground" : ""}>
                          {r === "admin" ? "أدمن" : "مدرّب"}
                        </Badge>
                      ))}
                      {u.discord_id ? (
                        <Badge variant="outline" className="text-xs" dir="ltr">
                          <Hash className="h-3 w-3 ms-0.5" />{u.discord_id}
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-xs text-muted-foreground">بدون Discord</Badge>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => setRenameOpen(u)} title="تغيير الاسم">
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setDiscordOpen(u)} title="Discord ID">
                    <Hash className="h-4 w-4" />
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setPwOpen(u)} title="كلمة المرور">
                    <KeyRound className="h-4 w-4" />
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => remove(u)} title="حذف">
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Dialog open={!!pwOpen} onOpenChange={(o) => !o && setPwOpen(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>تغيير كلمة المرور — {pwOpen?.username}</DialogTitle></DialogHeader>
          <PwForm onSubmit={changePw} />
        </DialogContent>
      </Dialog>

      <Dialog open={!!discordOpen} onOpenChange={(o) => !o && setDiscordOpen(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Discord ID — {discordOpen?.username}</DialogTitle></DialogHeader>
          <DiscordForm initial={discordOpen?.discord_id ?? ""} onSubmit={setDiscord} />
        </DialogContent>
      </Dialog>

      <Dialog open={!!renameOpen} onOpenChange={(o) => !o && setRenameOpen(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>تغيير اسم المستخدم — {renameOpen?.username}</DialogTitle></DialogHeader>
          <RenameForm initial={renameOpen?.username ?? ""} onSubmit={renameUser} />
        </DialogContent>
      </Dialog>
    </div>
  );
};

const RenameForm = ({ initial, onSubmit }: { initial: string; onSubmit: (v: string) => void }) => {
  const [v, setV] = useState(initial);
  return (
    <div className="space-y-3">
      <Label>اسم المستخدم الجديد (English)</Label>
      <Input dir="ltr" value={v} onChange={(e) => setV(e.target.value)} placeholder="trainer1" />
      <p className="text-xs text-muted-foreground">
        سيتم تحديث البريد المرتبط بالحساب تلقائياً (يستخدم اسم المستخدم).
      </p>
      <Button onClick={() => onSubmit(v)} className="w-full bg-gradient-brass text-primary-foreground">حفظ</Button>
    </div>
  );
};

const DiscordForm = ({ initial, onSubmit }: { initial: string; onSubmit: (v: string) => void }) => {
  const [v, setV] = useState(initial);
  return (
    <div className="space-y-3">
      <Label>Discord User ID (أرقام فقط)</Label>
      <Input dir="ltr" value={v} onChange={(e) => setV(e.target.value)} placeholder="123456789012345678" />
      <p className="text-xs text-muted-foreground">
        لاستخراج الـ ID: فعّل وضع المطوّر في Discord (Settings → Advanced → Developer Mode) ثم انقر على اسمك → Copy User ID.
      </p>
      <Button onClick={() => onSubmit(v)} className="w-full bg-gradient-brass text-primary-foreground">حفظ</Button>
    </div>
  );
};

const PwForm = ({ onSubmit }: { onSubmit: (pw: string) => void }) => {
  const [v, setV] = useState("");
  return (
    <div className="space-y-3">
      <Label>كلمة المرور الجديدة</Label>
      <Input dir="ltr" value={v} onChange={(e) => setV(e.target.value)} />
      <Button onClick={() => onSubmit(v)} className="w-full bg-gradient-brass text-primary-foreground">تحديث</Button>
    </div>
  );
};
