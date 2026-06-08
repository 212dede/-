DROP POLICY IF EXISTS "Public can update own attempt while in progress" ON public.attempts;
CREATE POLICY "Public can update own attempt while in progress" ON public.attempts
FOR UPDATE
USING (submitted_at IS NULL)
WITH CHECK (submitted_at IS NOT NULL OR submitted_at IS NULL);

DROP POLICY IF EXISTS "Public update answers for own attempt in progress" ON public.answers;
CREATE POLICY "Public update answers for own attempt in progress" ON public.answers
FOR UPDATE
USING (EXISTS (SELECT 1 FROM public.attempts a WHERE a.id = attempt_id AND a.submitted_at IS NULL))
WITH CHECK (EXISTS (SELECT 1 FROM public.attempts a WHERE a.id = attempt_id AND a.submitted_at IS NULL));