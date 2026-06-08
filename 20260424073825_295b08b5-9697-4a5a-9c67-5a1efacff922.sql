-- Prevent anonymous/public users from reading the answer key column
-- on the questions table. Staff (authenticated) still have access via
-- the "Staff view all questions" policy.
REVOKE SELECT (correct_answer) ON public.questions FROM anon;
REVOKE SELECT (correct_answer) ON public.questions FROM public;

-- Also restrict the options column from anon since pre-exam scraping
-- of options is not necessary; client fetches them when allowed via
-- the existing public policy on non-sensitive columns.
-- Keep options accessible since the exam UI needs them to render MCQs.
-- (Intentionally not revoking options.)

-- Explicit grants for non-sensitive columns to keep public exam-taking working
GRANT SELECT (id, exam_id, created_at, order_index, points, options, q_type, question_text)
  ON public.questions TO anon, authenticated;