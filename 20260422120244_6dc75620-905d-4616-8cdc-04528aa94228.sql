ALTER TABLE public.exams
ADD COLUMN IF NOT EXISTS passing_score integer NOT NULL DEFAULT 60;