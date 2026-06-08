import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ShieldAlert } from "lucide-react";
import { toast } from "sonner";

type Resolver = (ok: boolean) => void;

interface DeleteConfirmCtx {
  /** Opens the password dialog. Resolves true if password verified, false if cancelled. */
  confirmDelete: (opts?: { title?: string; description?: string }) => Promise<boolean>;
}

const Ctx = createContext<DeleteConfirmCtx | null>(null);

export const DeleteConfirmProvider = ({ children }: { children: ReactNode }) => {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("تأكيد الحذف");
  const [description, setDescription] = useState("هذا الإجراء يتطلب كلمة السر.");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const resolverRef = useRef<Resolver | null>(null);

  const confirmDelete = useCallback(
    (opts?: { title?: string; description?: string }) =>
      new Promise<boolean>((resolve) => {
        setTitle(opts?.title ?? "تأكيد الحذف");
        setDescription(opts?.description ?? "أدخل كلمة السر للسماح بالحذف.");
        setPw("");
        resolverRef.current = resolve;
        setOpen(true);
      }),
    [],
  );

  const finish = (ok: boolean) => {
    resolverRef.current?.(ok);
    resolverRef.current = null;
    setOpen(false);
    setPw("");
  };

  const submit = async () => {
    if (!pw.trim()) return toast.error("أدخل كلمة السر");
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("verify-delete-password", {
        body: { password: pw },
      });
      if (error || !data?.ok) {
        toast.error(data?.error ?? "كلمة السر غير صحيحة");
        return;
      }
      finish(true);
    } catch (e: any) {
      toast.error(e?.message ?? "تعذر التحقق");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Ctx.Provider value={{ confirmDelete }}>
      {children}
      <Dialog open={open} onOpenChange={(o) => { if (!o) finish(false); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-destructive" />
              {title}
            </DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>كلمة السر</Label>
              <Input
                type="password"
                dir="ltr"
                value={pw}
                onChange={(e) => setPw(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") submit(); }}
                autoFocus
              />
            </div>
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={() => finish(false)} disabled={busy}>
                إلغاء
              </Button>
              <Button className="flex-1 bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={submit} disabled={busy}>
                {busy ? "..." : "تأكيد الحذف"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Ctx.Provider>
  );
};

export const useDeleteConfirm = () => {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useDeleteConfirm must be used inside DeleteConfirmProvider");
  return ctx;
};
