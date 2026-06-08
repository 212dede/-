import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { ClipboardCheck, Pencil } from "lucide-react";
import { notifyDiscord } from "@/lib/notify";
import { useAuth } from "@/hooks/useAuth";

interface Attempt {
  id: string; exam_id: string; full_name: string; discord_id: string;
  submitted_at: string | null; auto_score: number; manual_score: number | null;
  total_points: number; feedback: string | null; created_at: string;
  exam?: { title: string };
}
interface Question { id: string; question_text: string; q_type: string; correct_answer: string | null; points: number; }
interface Answer { id: string; question_id: string; answer_text: string | null; awarded_points: number; is_correct: boolean | null; }

export const AttemptsPanel = () => {
  const [items, setItems] = useState<Attempt[]>([]);
  const [openAttempt, setOpenAttempt] = useState<Attempt | null>(null);

  const load = async () => {
    const { data } = await supabase
      .from("attempts")
      .select("*, exam:exams(title)")
      .order("created_at", { ascending: false });
    setItems((data as any) ?? []);
  };
  useEffect(() => { load(); }, []);

  return (
    <div className="panel">
      <div className="panel-header">
        <ClipboardCheck className="h-5 w-5 text-primary" />
        <h2 className="font-display font-bold">المحاولات والنتائج</h2>
      </div>
      <div className="p-5">
        {items.length === 0 ? (
          <p className="text-muted-foreground text-sm">لا توجد محاولات بعد.</p>
        ) : (
          <div className="space-y-2">
            {items.map((a) => {
              const score = a.manual_score ?? a.auto_score;
              return (
                <div key={a.id} className="rounded-md border border-border p-3 flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <div className="font-bold">{a.full_name} <span className="text-muted-foreground" dir="ltr">· {a.discord_id}</span></div>
                    <div className="text-xs text-muted-foreground">{a.exam?.title} · {new Date(a.created_at).toLocaleString("ar")}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    {a.submitted_at ? (
                      <Badge className="bg-success text-success-foreground">مُسلَّم — {score}/{a.total_points}</Badge>
                    ) : (
                      <Badge variant="outline">قيد الإجراء</Badge>
                    )}
                    <Button size="sm" variant="outline" onClick={() => setOpenAttempt(a)}>
                      <Pencil className="ms-1 h-4 w-4" /> تقييم
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={!!openAttempt} onOpenChange={(o) => !o && setOpenAttempt(null)}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>تقييم المحاولة</DialogTitle></DialogHeader>
          {openAttempt && <AttemptGrader attempt={openAttempt} onSaved={() => { setOpenAttempt(null); load(); }} />}
        </DialogContent>
      </Dialog>
    </div>
  );
};

const AttemptGrader = ({ attempt, onSaved }: { attempt: Attempt; onSaved: () => void }) => {
  const { user, profile, role } = useAuth();
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [feedback, setFeedback] = useState(attempt.feedback ?? "");
  const [manualScore, setManualScore] = useState<string>(attempt.manual_score?.toString() ?? "");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: qs } = await supabase
        .from("questions")
        .select("id, question_text, q_type, correct_answer, points")
        .eq("exam_id", attempt.exam_id)
        .order("order_index");
      const { data: ans } = await supabase
        .from("answers")
        .select("id, question_id, answer_text, awarded_points, is_correct")
        .eq("attempt_id", attempt.id);
      setQuestions((qs as any) ?? []);
      setAnswers((ans as any) ?? []);
    })();
  }, [attempt.id, attempt.exam_id]);

  const updateAnswer = (id: string, patch: Partial<Answer>) => {
    setAnswers((p) => p.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  };

  const autoTotal = answers.reduce((s, a) => s + (Number(a.awarded_points) || 0), 0);

  const save = async () => {
    setBusy(true);
    try {
      // Upsert each answer's awarded_points and is_correct
      for (const a of answers) {
        await supabase
          .from("answers")
          .update({ awarded_points: a.awarded_points, is_correct: a.is_correct })
          .eq("id", a.id);
      }
      const ms = manualScore.trim() === "" ? null : Number(manualScore);
      await supabase
        .from("attempts")
        .update({
          feedback,
          auto_score: autoTotal,
          manual_score: ms,
        })
        .eq("id", attempt.id);
      toast.success("تم حفظ التقييم");
      const finalScore = ms ?? autoTotal;
      const grader = profile?.username ?? (user as any)?.email?.split("@")[0] ?? "مستخدم";
      const isUpdate = attempt.manual_score !== null || (attempt.feedback ?? "") !== "";
      notifyDiscord({
        event: "attempt_grade",
        title: isUpdate ? "✏️ تعديل تقييم" : "✅ تقييم محاولة",
        description: `قام **${grader}** (${role === "admin" ? "أدمن" : "مدرّب"}) ${isUpdate ? "بتعديل" : "بحفظ"} تقييم محاولة **${attempt.full_name}**.`,
        fields: [
          { name: "Discord", value: attempt.discord_id, inline: true },
          { name: "الدرجة النهائية", value: `${finalScore}/${attempt.total_points}`, inline: true },
          { name: "نوع الدرجة", value: ms !== null ? "يدوية" : "تلقائية", inline: true },
          ...(feedback.trim() ? [{ name: "الملاحظات", value: feedback.slice(0, 500) }] : []),
        ],
      });
      onSaved();
    } catch (e: any) {
      toast.error(e.message ?? "خطأ");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="text-sm text-muted-foreground">
        {attempt.full_name} · <span dir="ltr">{attempt.discord_id}</span> · المجموع الكلي: {attempt.total_points}
      </div>
      {questions.map((q, i) => {
        const ans = answers.find((a) => a.question_id === q.id);
        return (
          <div key={q.id} className="rounded-md border border-border p-3">
            <div className="font-medium">{i + 1}. {q.question_text} <span className="text-xs text-muted-foreground">({q.points} درجة)</span></div>
            {q.correct_answer && <div className="text-xs text-success mt-1">الإجابة الصحيحة: {q.correct_answer}</div>}
            <div className="mt-2 text-sm">إجابة الطالب: <span className="font-medium">{ans?.answer_text || <em className="text-muted-foreground">— لا شيء —</em>}</span></div>
            {ans && (
              <div className="mt-2 flex items-center gap-2">
                <Label className="text-xs">الدرجة الممنوحة</Label>
                <Input type="number" className="w-20" min={0} max={q.points}
                  value={ans.awarded_points} onChange={(e) => updateAnswer(ans.id, { awarded_points: Number(e.target.value || 0), is_correct: Number(e.target.value || 0) >= q.points })} />
                <span className="text-xs text-muted-foreground">/ {q.points}</span>
              </div>
            )}
          </div>
        );
      })}

      <div className="rounded-md border border-primary/30 p-3 bg-primary/5">
        <div className="flex items-center justify-between">
          <span>المجموع التلقائي:</span><span className="font-bold">{autoTotal} / {attempt.total_points}</span>
        </div>
        <div className="mt-3">
          <Label>درجة نهائية يدوية (اختياري — تتجاوز التلقائي)</Label>
          <Input type="number" value={manualScore} onChange={(e) => setManualScore(e.target.value)} placeholder="فارغ = استخدام التلقائي" />
        </div>
        <div className="mt-3">
          <Label>تقييم / ملاحظات</Label>
          <Textarea value={feedback} onChange={(e) => setFeedback(e.target.value)} rows={3} />
        </div>
      </div>

      <Button onClick={save} disabled={busy} className="w-full bg-gradient-brass text-primary-foreground">
        {busy ? "..." : "حفظ التقييم"}
      </Button>
    </div>
  );
};
