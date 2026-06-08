import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useDeleteConfirm } from "@/hooks/useDeleteConfirm";
import { Plus, Trash2, Pencil, FileText, Lock, Unlock, ListChecks } from "lucide-react";
import { QuestionsEditor } from "./QuestionsEditor";
import { notifyDiscord } from "@/lib/notify";

interface Exam {
  id: string;
  course_id: string | null;
  trainer_id: string | null;
  title: string;
  description: string | null;
  duration_minutes: number;
  is_open: boolean;
  scheduled_at: string | null;
  passing_score: number;
}
interface Course { id: string; name: string; }

export const ExamsPanel = () => {
  const { user, role } = useAuth();
  const { confirmDelete } = useDeleteConfirm();
  const [items, setItems] = useState<Exam[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Exam | null>(null);
  const [questionsFor, setQuestionsFor] = useState<Exam | null>(null);

  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [duration, setDuration] = useState(30);
  const [courseId, setCourseId] = useState<string>("none");
  const [passingScore, setPassingScore] = useState(60);

  const load = async () => {
    const { data: e } = await supabase
      .from("exams")
      .select("*")
      .is("deleted_at", null)
      .order("created_at", { ascending: false });
    const { data: c } = await supabase.from("courses").select("id, name").order("name");
    setItems(e ?? []);
    setCourses(c ?? []);
  };
  useEffect(() => { load(); }, []);

  const openNew = () => { setEditing(null); setTitle(""); setDesc(""); setDuration(30); setCourseId("none"); setPassingScore(60); setOpen(true); };
  const openEdit = (e: Exam) => {
    setEditing(e); setTitle(e.title); setDesc(e.description ?? ""); setDuration(e.duration_minutes);
    setCourseId(e.course_id ?? "none"); setPassingScore(e.passing_score ?? 60); setOpen(true);
  };

  const actorName = () => profileName();
  function profileName() {
    return (user as any)?.email?.split("@")[0] ?? "مستخدم";
  }

  const save = async () => {
    if (!title.trim()) return toast.error("العنوان مطلوب");
    const payload = {
      title, description: desc, duration_minutes: duration,
      course_id: courseId === "none" ? null : courseId,
      passing_score: passingScore,
    };
    if (editing) {
      const { error } = await supabase.from("exams").update(payload).eq("id", editing.id);
      if (error) return toast.error(error.message);
      toast.success("تم التحديث");
      notifyDiscord({
        event: "exam_update",
        title: "✏️ تعديل اختبار",
        description: `قام **${actorName()}** بتعديل الاختبار **${title}**.`,
        fields: [
          { name: "المدة", value: `${duration} د`, inline: true },
          { name: "حد النجاح", value: `${passingScore}%`, inline: true },
        ],
      });
    } else {
      const { error } = await supabase.from("exams").insert({ ...payload, trainer_id: user!.id, is_open: false });
      if (error) return toast.error(error.message);
      toast.success("تم إنشاء الاختبار");
      notifyDiscord({
        event: "exam_create",
        title: "🆕 اختبار جديد",
        description: `قام **${actorName()}** بإنشاء اختبار جديد.`,
        fields: [
          { name: "العنوان", value: title, inline: true },
          { name: "المدة", value: `${duration} دقيقة`, inline: true },
        ],
      });
    }
    setOpen(false); load();
  };

  const toggleOpen = async (e: Exam) => {
    const { error } = await supabase.from("exams").update({ is_open: !e.is_open }).eq("id", e.id);
    if (error) return toast.error(error.message);
    const opening = !e.is_open;
    toast.success(opening ? "تم فتح الاختبار" : "تم قفل الاختبار");
    notifyDiscord({
      event: opening ? "exam_open" : "exam_close",
      title: opening ? "🔓 فتح اختبار" : "🔒 قفل اختبار",
      description: `قام **${actorName()}** بـ${opening ? "فتح" : "قفل"} الاختبار **${e.title}**.`,
    });
    load();
  };

  const moveToTrash = async (e: Exam) => {
    const ok = await confirmDelete({
      title: `نقل "${e.title}" إلى السلة`,
      description: "أدخل كلمة السر للمتابعة.",
    });
    if (!ok) return;
    const { error } = await supabase.from("exams").update({ deleted_at: new Date().toISOString(), is_open: false }).eq("id", e.id);
    if (error) return toast.error(error.message);
    toast.success("تم النقل إلى سلة المحذوفات");
    notifyDiscord({
      event: "exam_delete",
      title: "🗑️ حذف اختبار",
      description: `قام **${actorName()}** بنقل الاختبار **${e.title}** إلى سلة المحذوفات.`,
    });
    load();
  };

  return (
    <div className="panel">
      <div className="panel-header">
        <FileText className="h-5 w-5 text-primary" />
        <h2 className="font-display font-bold">الاختبارات</h2>
        <Button size="sm" className="ms-auto bg-gradient-brass text-primary-foreground" onClick={openNew}>
          <Plus className="ms-1 h-4 w-4" /> اختبار جديد
        </Button>
      </div>

      <div className="p-5">
        {items.length === 0 ? (
          <p className="text-muted-foreground text-sm">لا توجد اختبارات.</p>
        ) : (
          <div className="space-y-3">
            {items.map((e) => {
              const canEdit = true;
              const courseName = courses.find((c) => c.id === e.course_id)?.name;
              return (
                <div key={e.id} className="rounded-md border border-border p-4">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-display font-bold">{e.title}</h3>
                        <Badge className={e.is_open ? "bg-success text-success-foreground" : "bg-muted text-muted-foreground"}>
                          {e.is_open ? "مفتوح" : "مقفل"}
                        </Badge>
                        {courseName && <Badge variant="outline">{courseName}</Badge>}
                        <Badge variant="outline">{e.duration_minutes} د</Badge>
                      </div>
                      {e.description && <p className="text-sm text-muted-foreground mt-1">{e.description}</p>}
                    </div>
                    {canEdit && (
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1.5">
                          <Switch checked={e.is_open} onCheckedChange={() => toggleOpen(e)} />
                          {e.is_open ? <Unlock className="h-3.5 w-3.5 text-success" /> : <Lock className="h-3.5 w-3.5 text-muted-foreground" />}
                        </div>
                        <Button size="sm" variant="outline" onClick={() => setQuestionsFor(e)}>
                          <ListChecks className="ms-1 h-4 w-4" /> الأسئلة
                        </Button>
                        <Button size="icon" variant="ghost" onClick={() => openEdit(e)}><Pencil className="h-4 w-4" /></Button>
                        <Button size="icon" variant="ghost" onClick={() => moveToTrash(e)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editing ? "تعديل اختبار" : "اختبار جديد"}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>العنوان</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} /></div>
            <div><Label>الوصف</Label><Textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={3} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>المدة (دقيقة)</Label>
                <Input type="number" min={1} max={300} value={duration} onChange={(e) => setDuration(parseInt(e.target.value || "1"))} />
              </div>
              <div>
                <Label>الدورة</Label>
                <Select value={courseId} onValueChange={setCourseId}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">بدون دورة</SelectItem>
                    {courses.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label>درجة النجاح (%)</Label>
              <Input type="number" min={1} max={100} value={passingScore}
                onChange={(e) => setPassingScore(Math.min(100, Math.max(1, parseInt(e.target.value || "60"))))} />
              <p className="text-xs text-muted-foreground mt-1">النسبة المطلوبة من إجمالي الدرجات لاجتياز الاختبار.</p>
            </div>
            <Button onClick={save} className="w-full bg-gradient-brass text-primary-foreground">حفظ</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!questionsFor} onOpenChange={(o) => !o && setQuestionsFor(null)}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>أسئلة — {questionsFor?.title}</DialogTitle></DialogHeader>
          {questionsFor && <QuestionsEditor examId={questionsFor.id} />}
        </DialogContent>
      </Dialog>
    </div>
  );
};
