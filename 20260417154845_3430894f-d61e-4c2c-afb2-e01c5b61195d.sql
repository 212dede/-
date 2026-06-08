-- Roles enum and table
CREATE TYPE public.app_role AS ENUM ('admin', 'trainer');

CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Security definer role checker
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role
  )
$$;

CREATE OR REPLACE FUNCTION public.is_staff(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id
  )
$$;

-- Policies for user_roles
CREATE POLICY "Users see their own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Admins manage roles" ON public.user_roles FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Profiles table
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Profiles viewable by staff" ON public.profiles FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "Admins manage profiles" ON public.profiles FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Timestamp trigger func
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

-- Courses
CREATE TABLE public.courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  trainer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can view courses" ON public.courses FOR SELECT USING (true);
CREATE POLICY "Staff can insert courses" ON public.courses FOR INSERT TO authenticated WITH CHECK (public.is_staff(auth.uid()));
CREATE POLICY "Owner trainer or admin update" ON public.courses FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin') OR trainer_id = auth.uid());
CREATE POLICY "Owner trainer or admin delete" ON public.courses FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin') OR trainer_id = auth.uid());
CREATE TRIGGER trg_courses_updated BEFORE UPDATE ON public.courses FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Exams
CREATE TABLE public.exams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID REFERENCES public.courses(id) ON DELETE CASCADE,
  trainer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  duration_minutes INTEGER NOT NULL DEFAULT 30,
  is_open BOOLEAN NOT NULL DEFAULT false,
  scheduled_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can view open non-deleted exams" ON public.exams FOR SELECT
  USING (deleted_at IS NULL AND is_open = true);
CREATE POLICY "Staff view all exams" ON public.exams FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "Staff insert exams" ON public.exams FOR INSERT TO authenticated WITH CHECK (public.is_staff(auth.uid()));
CREATE POLICY "Owner trainer or admin update exam" ON public.exams FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin') OR trainer_id = auth.uid());
CREATE POLICY "Owner trainer or admin delete exam" ON public.exams FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin') OR trainer_id = auth.uid());
CREATE TRIGGER trg_exams_updated BEFORE UPDATE ON public.exams FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Question type
CREATE TYPE public.question_type AS ENUM ('mcq', 'truefalse', 'written');

CREATE TABLE public.questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID REFERENCES public.exams(id) ON DELETE CASCADE NOT NULL,
  question_text TEXT NOT NULL,
  q_type public.question_type NOT NULL,
  options JSONB,
  correct_answer TEXT,
  points INTEGER NOT NULL DEFAULT 1,
  order_index INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
-- Public sees questions only for open non-deleted exams (without correct_answer? we'll handle hiding in client)
CREATE POLICY "Public view questions of open exams" ON public.questions FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.exams e WHERE e.id = exam_id AND e.is_open = true AND e.deleted_at IS NULL)
);
CREATE POLICY "Staff view all questions" ON public.questions FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "Owner trainer or admin manage questions" ON public.questions FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR EXISTS (SELECT 1 FROM public.exams e WHERE e.id = exam_id AND e.trainer_id = auth.uid()))
  WITH CHECK (public.has_role(auth.uid(), 'admin') OR EXISTS (SELECT 1 FROM public.exams e WHERE e.id = exam_id AND e.trainer_id = auth.uid()));

-- Attempts
CREATE TABLE public.attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID REFERENCES public.exams(id) ON DELETE CASCADE NOT NULL,
  full_name TEXT NOT NULL,
  discord_id TEXT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  submitted_at TIMESTAMPTZ,
  auto_score NUMERIC DEFAULT 0,
  manual_score NUMERIC,
  total_points NUMERIC DEFAULT 0,
  feedback TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.attempts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can create attempts on open exams" ON public.attempts FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM public.exams e WHERE e.id = exam_id AND e.is_open = true AND e.deleted_at IS NULL)
);
CREATE POLICY "Public can update own attempt while in progress" ON public.attempts FOR UPDATE USING (submitted_at IS NULL) WITH CHECK (true);
CREATE POLICY "Staff view attempts" ON public.attempts FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "Staff manage attempts" ON public.attempts FOR ALL TO authenticated USING (public.is_staff(auth.uid())) WITH CHECK (public.is_staff(auth.uid()));

-- Answers
CREATE TABLE public.answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID REFERENCES public.attempts(id) ON DELETE CASCADE NOT NULL,
  question_id UUID REFERENCES public.questions(id) ON DELETE CASCADE NOT NULL,
  answer_text TEXT,
  is_correct BOOLEAN,
  awarded_points NUMERIC DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (attempt_id, question_id)
);
ALTER TABLE public.answers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public insert answers for own attempt in progress" ON public.answers FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM public.attempts a WHERE a.id = attempt_id AND a.submitted_at IS NULL)
);
CREATE POLICY "Public update answers for own attempt in progress" ON public.answers FOR UPDATE USING (
  EXISTS (SELECT 1 FROM public.attempts a WHERE a.id = attempt_id AND a.submitted_at IS NULL)
);
CREATE POLICY "Staff view all answers" ON public.answers FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "Staff manage answers" ON public.answers FOR ALL TO authenticated USING (public.is_staff(auth.uid())) WITH CHECK (public.is_staff(auth.uid()));

CREATE INDEX idx_questions_exam ON public.questions(exam_id);
CREATE INDEX idx_attempts_exam ON public.attempts(exam_id);
CREATE INDEX idx_answers_attempt ON public.answers(attempt_id);