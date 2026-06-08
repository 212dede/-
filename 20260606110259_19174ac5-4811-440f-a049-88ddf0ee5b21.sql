-- Remove unnecessary public write access; submissions go through the service-role edge function only.
DROP POLICY IF EXISTS "Public can update own attempt while in progress" ON public.attempts;
DROP POLICY IF EXISTS "Public insert answers for own attempt in progress" ON public.answers;
DROP POLICY IF EXISTS "Public update answers for own attempt in progress" ON public.answers;

-- Ensure the correct answer is never exposed to anonymous exam-takers.
REVOKE SELECT (correct_answer) ON public.questions FROM anon;