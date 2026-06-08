
DROP POLICY IF EXISTS "Owner trainer or admin update exam" ON public.exams;
DROP POLICY IF EXISTS "Owner trainer or admin delete exam" ON public.exams;
DROP POLICY IF EXISTS "Owner trainer or admin manage questions" ON public.questions;

CREATE POLICY "Staff update exams" ON public.exams
  FOR UPDATE TO authenticated
  USING (is_staff(auth.uid())) WITH CHECK (is_staff(auth.uid()));

CREATE POLICY "Staff delete exams" ON public.exams
  FOR DELETE TO authenticated
  USING (is_staff(auth.uid()));

CREATE POLICY "Staff manage questions" ON public.questions
  FOR ALL TO authenticated
  USING (is_staff(auth.uid())) WITH CHECK (is_staff(auth.uid()));
