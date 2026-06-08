import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useDeleteConfirm } from "@/hooks/useDeleteConfirm";
import { notifyDiscord } from "@/lib/notify";
import { Plus, Trash2, BookOpen, Pencil } from "lucide-react";

interface Course { id: string; name: string; description: string | null; trainer_id: string | null; }

export const CoursesPanel = () => {
  const { user, role } = useAuth();
  const { confirmDelete } = useDeleteConfirm();
  const [items, setItems] = useState<Course[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Course | null>(null);
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");

  const actor = () => (user as any)?.email?.split("@")[0] ?? "مستخدم";

  const load = async () => {
    const { data } = await supabase.from("courses").select("*").order("created_at", { ascending: false });
    setItems(data ?? []);
  };
  useEffect(() => { load(); }, []);

  const openNew = () => { setEditing(null); setName(""); setDesc(""); setOpen(true); };
  const openEdit = (c: Course) => { setEditing(c); setName(c.name); setDesc(c.description ?? ""); setOpen(true); };

  const save = async () => {
    if (!name.trim()) return toast.error("اسم الدورة مطلوب");
    if (editing) {
      const { error } = await supabase.from("courses").update({ name, description: desc }).eq("id", editing.id);
      if (error) return toast.error(error.message);
      toast.success("تم التحديث");
      notifyDiscord({
        event: "course_update",
        title: "✏️ تعديل دورة",
        description: `قام **${actor()}** بتعديل الدورة **${name}**.`,
      });
    } else {
      const { error } = await supabase.from("courses").insert({ name, description: desc, trainer_id: user!.id });
      if (error) return toast.error(error.message);
      toast.success("تم إنشاء الدورة");
      notifyDiscord({
        event: "course_create",
        title: "🆕 دورة جديدة",
        description: `قام **${actor()}** بإنشاء دورة جديدة.`,
        fields: [{ name: "الاسم", value: name, inline: true }],
      });
    }
    setOpen(false); load();
  };

  const remove = async (c: Course) => {
    const ok = await confirmDelete({
      title: `حذف الدورة "${c.name}"`,
      description: "سيتم حذف الاختبارات المرتبطة. أدخل كلمة السر للمتابعة.",
    });
    if (!ok) return;
    const { error } = await supabase.from("courses").delete().eq("id", c.id);
    if (error) return toast.error(error.message);
    toast.success("تم الحذف");
    notifyDiscord({
      event: "course_delete",
      title: "🗑️ حذف دورة",
      description: `قام **${actor()}** بحذف الدورة **${c.name}**.`,
    });
    load();
  };

  return (
    <div className="panel">
      <div className="panel-header">
        <BookOpen className="h-5 w-5 text-primary" />
        <h2 className="font-display font-bold">الدورات</h2>
        <Button size="sm" className="ms-auto bg-gradient-brass text-primary-foreground" onClick={openNew}>
          <Plus className="ms-1 h-4 w-4" /> دورة جديدة
        </Button>
      </div>
      <div className="p-5">
        {items.length === 0 ? (
          <p className="text-muted-foreground text-sm">لا توجد دورات.</p>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3">
            {items.map((c) => {
              const canEdit = role === "admin" || c.trainer_id === user?.id;
              return (
                <div key={c.id} className="rounded-md border border-border p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display font-bold">{c.name}</h3>
                    {canEdit && (
                      <div className="flex gap-1">
                        <Button size="icon" variant="ghost" onClick={() => openEdit(c)}><Pencil className="h-4 w-4" /></Button>
                        <Button size="icon" variant="ghost" onClick={() => remove(c)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                      </div>
                    )}
                  </div>
                  {c.description && <p className="text-sm text-muted-foreground mt-1">{c.description}</p>}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editing ? "تعديل دورة" : "دورة جديدة"}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>الاسم</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
            <div><Label>الوصف</Label><Textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={4} /></div>
            <Button onClick={save} className="w-full bg-gradient-brass text-primary-foreground">حفظ</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};
