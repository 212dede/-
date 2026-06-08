import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { useDeleteConfirm } from "@/hooks/useDeleteConfirm";
import { notifyDiscord } from "@/lib/notify";
import { Plus, Trash2, Pencil } from "lucide-react";

type QType = "mcq" | "truefalse" | "written";

interface Question {
  id: string;
  exam_id: string;
  question_text: string;
  q_type: QType;
  options: string[] | null;
  correct_answer: string | null;
  points: number;
  order_index: number;
}

export const QuestionsEditor = ({ examId }: { examId: string }) => {
  const { confirmDelete } = useDeleteConfirm();
  const [items, setItems] = useState<Question[]>([]);
  const [text, setText] = useState("");
  const [qType, setQType] = useState<QType>("mcq");
  const [options, setOptions] = useState<string[]>(["", "", "", ""]);
  const [correct, setCorrect] = useState("");
  const [points, setPoints] = useState(1);

  // Edit dialog state
  const [editing, setEditing] = useState<Question | null>(null);
  const [eText, setEText] = useState("");
  const [eType, setEType] = useState<QType>("mcq");
  const [eOptions, setEOptions] = useState<string[]>(["", "", "", ""]);
  const [eCorrect, setECorrect] = useState("");
  const [ePoints, setEPoints] = useState(1);
  const [savingEdit, setSavingEdit] = useState(false);

  const load = async () => {
    const { data } = await supabase
      .from("questions")
      .select("*")
      .eq("exam_id", examId)
      .order("order_index", { ascending: true });
    setItems((data as any) ?? []);
  };
  useEffect(() => { load(); }, [examId]);

  const reset = () => {
    setText(""); setQType("mcq"); setOptions(["", "", "", ""]); setCorrect(""); setPoints(1);
  };

  const add = async () => {
    if (!text.trim()) return toast.error("نص السؤال مطلوب");
    let opts: string[] | null = null;
    let corr = correct.trim();
    if (qType === "mcq") {
      opts = options.map((o) => o.trim()).filter(Boolean);
      if (opts.length < 2) return toast.error("على الأقل خيارَين");
      if (!opts.includes(corr)) return toast.error("الإجابة الصحيحة يجب أن تطابق أحد الخيارات");
    } else if (qType === "truefalse") {
      if (!["صح", "خطأ"].includes(corr)) return toast.error("اختر: صح أو خطأ");
    }
    const { error } = await supabase.from("questions").insert({
      exam_id: examId,
      question_text: text,
      q_type: qType,
      options: opts as any,
      correct_answer: corr || null,
      points,
      order_index: items.length,
    });
    if (error) return toast.error(error.message);
    toast.success("تمت إضافة السؤال");
    notifyDiscord({
      event: "question_add",
      title: "➕ إضافة سؤال",
      description: `تمت إضافة سؤال جديد إلى الاختبار.`,
      fields: [
        { name: "النوع", value: qType === "mcq" ? "اختيار" : qType === "truefalse" ? "صح/خطأ" : "مكتوب", inline: true },
        { name: "الدرجة", value: String(points), inline: true },
        { name: "السؤال", value: text.slice(0, 200) },
      ],
    });
    reset(); load();
  };

  const updateField = async (id: string, field: Partial<Question>) => {
    const { error } = await supabase.from("questions").update(field).eq("id", id);
    if (error) return toast.error(error.message);
    load();
  };

  const openEdit = (q: Question) => {
    setEditing(q);
    setEText(q.question_text);
    setEType(q.q_type);
    const opts = Array.isArray(q.options) ? [...q.options] : [];
    while (opts.length < 4) opts.push("");
    setEOptions(opts);
    setECorrect(q.correct_answer ?? "");
    setEPoints(q.points);
  };

  const saveEdit = async () => {
    if (!editing) return;
    if (!eText.trim()) return toast.error("نص السؤال مطلوب");
    let opts: string[] | null = null;
    const corr = eCorrect.trim();
    if (eType === "mcq") {
      opts = eOptions.map((o) => o.trim()).filter(Boolean);
      if (opts.length < 2) return toast.error("على الأقل خيارَين");
      if (!opts.includes(corr)) return toast.error("الإجابة الصحيحة يجب أن تطابق أحد الخيارات");
    } else if (eType === "truefalse") {
      if (!["صح", "خطأ"].includes(corr)) return toast.error("اختر: صح أو خطأ");
    }
    setSavingEdit(true);
    const { error } = await supabase
      .from("questions")
      .update({
        question_text: eText,
        q_type: eType,
        options: opts as any,
        correct_answer: corr || null,
        points: ePoints,
      })
      .eq("id", editing.id);
    setSavingEdit(false);
    if (error) return toast.error(error.message);
    toast.success("تم تحديث السؤال");
    notifyDiscord({
      event: "question_update",
      title: "✏️ تعديل سؤال",
      description: `تم تعديل سؤال في الاختبار.`,
      fields: [
        { name: "النوع", value: eType === "mcq" ? "اختيار" : eType === "truefalse" ? "صح/خطأ" : "مكتوب", inline: true },
        { name: "الدرجة", value: String(ePoints), inline: true },
        { name: "السؤال", value: eText.slice(0, 200) },
      ],
    });
    setEditing(null);
    load();
  };

  const remove = async (id: string) => {
    const ok = await confirmDelete({
      title: "حذف السؤال",
      description: "أدخل كلمة السر للمتابعة.",
    });
    if (!ok) return;
    const q = items.find((x) => x.id === id);
    const { error } = await supabase.from("questions").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("تم الحذف");
    notifyDiscord({
      event: "question_delete",
      title: "🗑️ حذف سؤال",
      description: `تم حذف سؤال من الاختبار.`,
      fields: q ? [{ name: "السؤال", value: q.question_text.slice(0, 200) }] : [],
    });
    load();
  };

  return (
    <div className="space-y-6">
      <div className="rounded-md border border-border p-4 space-y-3 bg-muted/30">
        <h4 className="font-bold">إضافة سؤال جديد</h4>
        <div>
          <Label>نص السؤال</Label>
          <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>النوع</Label>
            <Select value={qType} onValueChange={(v: QType) => setQType(v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="mcq">اختيار من متعدد</SelectItem>
                <SelectItem value="truefalse">صح / خطأ</SelectItem>
                <SelectItem value="written">إجابة مكتوبة</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>الدرجة</Label>
            <Input type="number" min={1} value={points} onChange={(e) => setPoints(parseInt(e.target.value || "1"))} />
          </div>
        </div>

        {qType === "mcq" && (
          <div className="space-y-2">
            <Label>الخيارات</Label>
            {options.map((o, i) => (
              <Input key={i} placeholder={`خيار ${i + 1}`} value={o} onChange={(e) => {
                const c = [...options]; c[i] = e.target.value; setOptions(c);
              }} />
            ))}
            <div>
              <Label>الإجابة الصحيحة (مطابقة لنص أحد الخيارات)</Label>
              <Input value={correct} onChange={(e) => setCorrect(e.target.value)} />
            </div>
          </div>
        )}
        {qType === "truefalse" && (
          <div>
            <Label>الإجابة الصحيحة</Label>
            <Select value={correct} onValueChange={setCorrect}>
              <SelectTrigger><SelectValue placeholder="اختر" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="صح">صح</SelectItem>
                <SelectItem value="خطأ">خطأ</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}
        {qType === "written" && (
          <div className="space-y-2">
            <Label>الإجابة الصحيحة (نموذجية - للمرجع)</Label>
            <Textarea
              value={correct}
              onChange={(e) => setCorrect(e.target.value)}
              rows={2}
              placeholder="اكتب الإجابة النموذجية..."
            />
            <p className="text-xs text-muted-foreground">سيتم تصحيح السؤال يدوياً من قِبل المدرّب.</p>
          </div>
        )}

        <Button onClick={add} className="w-full bg-gradient-brass text-primary-foreground">
          <Plus className="ms-1 h-4 w-4" /> إضافة
        </Button>
      </div>

      <div className="space-y-2">
        <h4 className="font-bold">الأسئلة الحالية ({items.length})</h4>
        {items.map((q, i) => (
          <div key={q.id} className="rounded-md border border-border p-3 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1">
                <div className="text-xs text-muted-foreground">سؤال {i + 1} · {q.q_type === "mcq" ? "اختيار" : q.q_type === "truefalse" ? "صح/خطأ" : "مكتوب"}</div>
                <div className="font-medium mt-1">{q.question_text}</div>
                {q.options && (
                  <ul className="text-sm text-muted-foreground mt-1 list-disc pe-5">
                    {q.options.map((o, j) => <li key={j} className={o === q.correct_answer ? "text-success font-medium" : ""}>{o}</li>)}
                  </ul>
                )}
                {q.q_type === "truefalse" && (
                  <div className="text-sm text-success mt-1">الصحيح: {q.correct_answer}</div>
                )}
                {q.q_type === "written" && q.correct_answer && (
                  <div className="text-sm text-success mt-1">الإجابة الصحيحة: {q.correct_answer}</div>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Input type="number" className="w-16" value={q.points} min={1}
                  onChange={(e) => updateField(q.id, { points: parseInt(e.target.value || "1") })} />
                <Button size="icon" variant="ghost" onClick={() => openEdit(q)} title="تعديل">
                  <Pencil className="h-4 w-4 text-primary" />
                </Button>
                <Button size="icon" variant="ghost" onClick={() => remove(q.id)} title="حذف">
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>تعديل السؤال</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>نص السؤال</Label>
              <Textarea value={eText} onChange={(e) => setEText(e.target.value)} rows={3} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>النوع</Label>
                <Select value={eType} onValueChange={(v: QType) => { setEType(v); setECorrect(""); }}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mcq">اختيار من متعدد</SelectItem>
                    <SelectItem value="truefalse">صح / خطأ</SelectItem>
                    <SelectItem value="written">إجابة مكتوبة</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>الدرجة</Label>
                <Input type="number" min={1} value={ePoints}
                  onChange={(e) => setEPoints(parseInt(e.target.value || "1"))} />
              </div>
            </div>

            {eType === "mcq" && (
              <div className="space-y-2">
                <Label>الخيارات</Label>
                {eOptions.map((o, i) => (
                  <Input key={i} placeholder={`خيار ${i + 1}`} value={o} onChange={(e) => {
                    const c = [...eOptions]; c[i] = e.target.value; setEOptions(c);
                  }} />
                ))}
                <div>
                  <Label>الإجابة الصحيحة (مطابقة لنص أحد الخيارات)</Label>
                  <Input value={eCorrect} onChange={(e) => setECorrect(e.target.value)} />
                </div>
              </div>
            )}
            {eType === "truefalse" && (
              <div>
                <Label>الإجابة الصحيحة</Label>
                <Select value={eCorrect} onValueChange={setECorrect}>
                  <SelectTrigger><SelectValue placeholder="اختر" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="صح">صح</SelectItem>
                    <SelectItem value="خطأ">خطأ</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
            {eType === "written" && (
              <div className="space-y-2">
                <Label>الإجابة الصحيحة (نموذجية - للمرجع)</Label>
                <Textarea
                  value={eCorrect}
                  onChange={(e) => setECorrect(e.target.value)}
                  rows={2}
                  placeholder="اكتب الإجابة النموذجية..."
                />
                <p className="text-xs text-muted-foreground">سيتم تصحيح السؤال يدوياً من قِبل المدرّب.</p>
              </div>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setEditing(null)}>إلغاء</Button>
            <Button onClick={saveEdit} disabled={savingEdit} className="bg-gradient-brass text-primary-foreground">
              {savingEdit ? "جارٍ الحفظ..." : "حفظ التعديلات"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
