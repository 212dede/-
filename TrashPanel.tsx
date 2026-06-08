import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Trash, Trash2, RotateCcw } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useDeleteConfirm } from "@/hooks/useDeleteConfirm";
import { notifyDiscord } from "@/lib/notify";

interface Exam {
  id: string; title: string; trainer_id: string | null; deleted_at: string;
}

export const TrashPanel = () => {
  const { user, role } = useAuth();
  const { confirmDelete } = useDeleteConfirm();
  const [items, setItems] = useState<Exam[]>([]);
  const actor = () => (user as any)?.email?.split("@")[0] ?? "مستخدم";

  const load = async () => {
    const { data } = await supabase
      .from("exams")
      .select("id, title, trainer_id, deleted_at")
      .not("deleted_at", "is", null)
      .order("deleted_at", { ascending: false });
    setItems((data as any) ?? []);
  };
  useEffect(() => { load(); }, []);

  const restore = async (e: Exam) => {
    const { error } = await supabase.from("exams").update({ deleted_at: null }).eq("id", e.id);
    if (error) return toast.error(error.message);
    toast.success("تم الاسترجاع");
    notifyDiscord({
      event: "exam_restore",
      title: "♻️ استرجاع اختبار",
      description: `قام **${actor()}** باسترجاع الاختبار **${e.title}** من السلة.`,
    });
    load();
  };

  const purge = async (e: Exam) => {
    const ok = await confirmDelete({
      title: `حذف نهائي للاختبار "${e.title}"`,
      description: "لا يمكن التراجع. أدخل كلمة السر للمتابعة.",
    });
    if (!ok) return;
    const { error } = await supabase.from("exams").delete().eq("id", e.id);
    if (error) return toast.error(error.message);
    toast.success("تم الحذف نهائياً");
    notifyDiscord({
      event: "exam_purge",
      title: "💥 حذف نهائي لاختبار",
      description: `قام **${actor()}** بحذف الاختبار **${e.title}** نهائياً (لا يمكن التراجع).`,
    });
    load();
  };

  return (
    <div className="panel">
      <div className="panel-header">
        <Trash className="h-5 w-5 text-primary" />
        <h2 className="font-display font-bold">سلة المحذوفات</h2>
      </div>
      <div className="p-5">
        {items.length === 0 ? (
          <p className="text-muted-foreground text-sm">السلة فارغة.</p>
        ) : (
          <div className="space-y-2">
            {items.map((e) => {
              const canManage = role === "admin" || e.trainer_id === user?.id;
              return (
                <div key={e.id} className="flex items-center justify-between rounded-md border border-border p-3">
                  <div>
                    <div className="font-bold">{e.title}</div>
                    <div className="text-xs text-muted-foreground">حُذف: {new Date(e.deleted_at).toLocaleString("ar")}</div>
                  </div>
                  {canManage && (
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" onClick={() => restore(e)}>
                        <RotateCcw className="ms-1 h-4 w-4" /> استرجاع
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => purge(e)}>
                        <Trash2 className="ms-1 h-4 w-4 text-destructive" /> حذف نهائي
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
