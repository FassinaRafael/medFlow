-- MedFlow — PostgreSQL / Supabase Migration Schema
-- Mirrors the local-first Dexie schema with strict RLS and FK indexes.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Semesters (Academic Periods)
CREATE TABLE IF NOT EXISTS public.semesters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  code TEXT NOT NULL,
  subgroup TEXT NOT NULL DEFAULT 'Subgrupo 3',
  week_a_start_date DATE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT false,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Practice Locations (Reusable across semesters)
CREATE TABLE IF NOT EXISTS public.practice_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  address TEXT NOT NULL DEFAULT '',
  maps_url TEXT NOT NULL DEFAULT '',
  default_checklist JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Subjects (Linked to a semester)
CREATE TABLE IF NOT EXISTS public.subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  semester_id UUID NOT NULL REFERENCES public.semesters(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  professor TEXT NOT NULL DEFAULT '',
  color_token TEXT NOT NULL DEFAULT 'theory' CHECK (color_token IN ('theory', 'practice')),
  target_topics_count INT NOT NULL DEFAULT 10,
  max_absences INT NOT NULL DEFAULT 6 CHECK (max_absences >= 1)
);

ALTER TABLE public.subjects
  ADD COLUMN IF NOT EXISTS max_absences INT NOT NULL DEFAULT 6 CHECK (max_absences >= 1);

-- 4. Classes / Weekly Schedule
CREATE TABLE IF NOT EXISTS public.classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  semester_id UUID NOT NULL REFERENCES public.semesters(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  location_id UUID REFERENCES public.practice_locations(id) ON DELETE SET NULL,
  day_of_week INT NOT NULL CHECK (day_of_week BETWEEN 1 AND 5),
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  class_type TEXT NOT NULL CHECK (class_type IN ('theory', 'practice')),
  group_label TEXT NOT NULL DEFAULT 'TODOS',
  frequency TEXT NOT NULL CHECK (frequency IN ('weekly', 'week_a', 'week_b')),
  room_or_obs TEXT NOT NULL DEFAULT '',
  professor_override TEXT
);

-- 5. Checklist States per Class Session & Date
CREATE TABLE IF NOT EXISTS public.class_checklist_states (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  date_key DATE NOT NULL,
  checked_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  UNIQUE (user_id, class_id, date_key)
);

-- 6. Exams & Deadlines
CREATE TABLE IF NOT EXISTS public.exams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  semester_id UUID NOT NULL REFERENCES public.semesters(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  exam_date DATE NOT NULL,
  exam_time TEXT NOT NULL DEFAULT '08:00',
  room TEXT NOT NULL DEFAULT 'Sala a definir'
);

-- 7. Study Topics & Spaced Repetition Reviews
CREATE TABLE IF NOT EXISTS public.study_topics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  semester_id UUID NOT NULL REFERENCES public.semesters(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  studied_at DATE NOT NULL DEFAULT CURRENT_DATE
);

CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  semester_id UUID NOT NULL REFERENCES public.semesters(id) ON DELETE CASCADE,
  topic_id UUID NOT NULL REFERENCES public.study_topics(id) ON DELETE CASCADE,
  interval_days INT NOT NULL CHECK (interval_days IN (1, 7, 15)),
  due_date DATE NOT NULL,
  completed_at TIMESTAMPTZ
);

-- 8. Field Notes (Multi-semester Clinical Practice Notebook)
CREATE TABLE IF NOT EXISTS public.field_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  semester_id UUID REFERENCES public.semesters(id) ON DELETE SET NULL,
  subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
  location_id UUID REFERENCES public.practice_locations(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  tags TEXT[] NOT NULL DEFAULT '{}',
  research_later BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 9. Free Window Planned Blocks
CREATE TABLE IF NOT EXISTS public.free_window_blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  semester_id UUID NOT NULL REFERENCES public.semesters(id) ON DELETE CASCADE,
  day_of_week INT NOT NULL CHECK (day_of_week BETWEEN 1 AND 5),
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL CHECK (end_time > start_time),
  category TEXT NOT NULL CHECK (category IN ('study', 'review', 'workout', 'personal', 'custom')),
  title TEXT NOT NULL,
  recurrence TEXT NOT NULL DEFAULT 'once' CHECK (recurrence IN ('once', 'week_a', 'week_b', 'weekly')),
  date_key DATE,
  subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
  study_format TEXT CHECK (study_format IS NULL OR study_format IN ('theory', 'questions', 'summary', 'flashcards')),
  exam_id UUID REFERENCES public.exams(id) ON DELETE SET NULL,
  review_id UUID REFERENCES public.reviews(id) ON DELETE SET NULL,
  subtype_label TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  completed_dates TEXT[] NOT NULL DEFAULT '{}',
  logged_minutes INT NOT NULL DEFAULT 0 CHECK (logged_minutes >= 0),
  focus_logs JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.free_window_blocks
  ADD COLUMN IF NOT EXISTS focus_logs JSONB NOT NULL DEFAULT '{}'::jsonb;

-- 10. Class Attendance per Class Session & Date
CREATE TABLE IF NOT EXISTS public.class_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  semester_id UUID NOT NULL REFERENCES public.semesters(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  date_key DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('present', 'absent')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, class_id, date_key)
);

-- Indexes on user_id and all foreign keys
CREATE INDEX IF NOT EXISTS idx_semesters_user ON public.semesters(user_id);
CREATE INDEX IF NOT EXISTS idx_practice_locations_user ON public.practice_locations(user_id);
CREATE INDEX IF NOT EXISTS idx_subjects_user ON public.subjects(user_id);
CREATE INDEX IF NOT EXISTS idx_subjects_semester ON public.subjects(semester_id);
CREATE INDEX IF NOT EXISTS idx_classes_user ON public.classes(user_id);
CREATE INDEX IF NOT EXISTS idx_classes_semester_day ON public.classes(semester_id, day_of_week);
CREATE INDEX IF NOT EXISTS idx_classes_subject ON public.classes(subject_id);
CREATE INDEX IF NOT EXISTS idx_classes_location ON public.classes(location_id);
CREATE INDEX IF NOT EXISTS idx_checklist_states_user ON public.class_checklist_states(user_id);
CREATE INDEX IF NOT EXISTS idx_checklist_states_class ON public.class_checklist_states(class_id);
CREATE INDEX IF NOT EXISTS idx_exams_user ON public.exams(user_id);
CREATE INDEX IF NOT EXISTS idx_exams_semester_date ON public.exams(semester_id, exam_date);
CREATE INDEX IF NOT EXISTS idx_exams_subject ON public.exams(subject_id);
CREATE INDEX IF NOT EXISTS idx_study_topics_user ON public.study_topics(user_id);
CREATE INDEX IF NOT EXISTS idx_study_topics_semester ON public.study_topics(semester_id);
CREATE INDEX IF NOT EXISTS idx_study_topics_subject ON public.study_topics(subject_id);
CREATE INDEX IF NOT EXISTS idx_reviews_user ON public.reviews(user_id);
CREATE INDEX IF NOT EXISTS idx_reviews_semester_due ON public.reviews(semester_id, due_date);
CREATE INDEX IF NOT EXISTS idx_reviews_topic ON public.reviews(topic_id);
CREATE INDEX IF NOT EXISTS idx_field_notes_user_created ON public.field_notes(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_field_notes_semester ON public.field_notes(semester_id);
CREATE INDEX IF NOT EXISTS idx_field_notes_subject ON public.field_notes(subject_id);
CREATE INDEX IF NOT EXISTS idx_field_notes_location ON public.field_notes(location_id);
CREATE INDEX IF NOT EXISTS idx_free_window_blocks_user_sem_day ON public.free_window_blocks(user_id, semester_id, day_of_week);
CREATE INDEX IF NOT EXISTS idx_free_window_blocks_semester ON public.free_window_blocks(semester_id);
CREATE INDEX IF NOT EXISTS idx_free_window_blocks_subject ON public.free_window_blocks(subject_id);
CREATE INDEX IF NOT EXISTS idx_free_window_blocks_exam ON public.free_window_blocks(exam_id);
CREATE INDEX IF NOT EXISTS idx_free_window_blocks_review ON public.free_window_blocks(review_id);
CREATE INDEX IF NOT EXISTS idx_class_attendance_user ON public.class_attendance(user_id);
CREATE INDEX IF NOT EXISTS idx_class_attendance_semester ON public.class_attendance(semester_id);
CREATE INDEX IF NOT EXISTS idx_class_attendance_user_subject ON public.class_attendance(user_id, subject_id);
CREATE INDEX IF NOT EXISTS idx_class_attendance_user_class ON public.class_attendance(user_id, class_id);

-- Enable Row Level Security on all tables
ALTER TABLE public.semesters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.practice_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_checklist_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.field_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.free_window_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_attendance ENABLE ROW LEVEL SECURITY;

-- Policies (strict owner-only access with TO authenticated and select auth.uid())
CREATE POLICY "Users manage own semesters" ON public.semesters
  FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Users manage own locations" ON public.practice_locations
  FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Users manage own subjects" ON public.subjects
  FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Users manage own classes" ON public.classes
  FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Users manage own checklists" ON public.class_checklist_states
  FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Users manage own exams" ON public.exams
  FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Users manage own topics" ON public.study_topics
  FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Users manage own reviews" ON public.reviews
  FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Users manage own field notes" ON public.field_notes
  FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Users manage own free window blocks" ON public.free_window_blocks
  FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Users manage own class attendance" ON public.class_attendance
  FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

-- Silent client telemetry (append-only, never readable from client)
CREATE TABLE IF NOT EXISTS public.app_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  level text NOT NULL CHECK (level IN ('info', 'warn', 'error')),
  event text NOT NULL CHECK (char_length(event) BETWEEN 1 AND 80),
  message text NOT NULL DEFAULT '' CHECK (char_length(message) <= 500),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (pg_column_size(metadata) <= 4096),
  app_version text NOT NULL DEFAULT '1.0.0' CHECK (char_length(app_version) <= 32),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_app_logs_created_at ON public.app_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_app_logs_level_created ON public.app_logs(level, created_at DESC);

ALTER TABLE public.app_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users insert own logs" ON public.app_logs
  FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Anon users insert anonymous logs" ON public.app_logs
  FOR INSERT TO anon
  WITH CHECK (user_id IS NULL);

-- Web Push subscriptions (one row per device/browser; reminders phase 2)
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE CHECK (char_length(endpoint) <= 1000),
  p256dh text NOT NULL CHECK (char_length(p256dh) <= 200),
  auth text NOT NULL CHECK (char_length(auth) <= 100),
  platform text NOT NULL DEFAULT 'desktop' CHECK (platform IN ('ios', 'android', 'desktop')),
  timezone text NOT NULL DEFAULT 'America/Sao_Paulo' CHECK (char_length(timezone) <= 64),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_success_at timestamptz NULL
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON public.push_subscriptions(user_id);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Users manage own push subscriptions" ON public.push_subscriptions
  FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

-- Daily digest preferences (reminders phase 3), one row per user
CREATE TABLE IF NOT EXISTS public.notification_prefs (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  digest_enabled boolean NOT NULL DEFAULT true,
  digest_time text NOT NULL DEFAULT '07:00' CHECK (digest_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  include_exams boolean NOT NULL DEFAULT true,
  include_absences boolean NOT NULL DEFAULT true,
  include_reviews boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.notification_prefs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own notification prefs" ON public.notification_prefs;
CREATE POLICY "Users manage own notification prefs" ON public.notification_prefs
  FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

-- One digest per user per local day; the unique key is the send claim (server-only, no client policy)
CREATE TABLE IF NOT EXISTS public.notification_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('daily_digest')),
  date_key date NOT NULL,
  status text NOT NULL DEFAULT 'claimed' CHECK (status IN ('claimed', 'sent', 'empty', 'failed')),
  sent_count int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, kind, date_key)
);

CREATE INDEX IF NOT EXISTS idx_notification_log_created ON public.notification_log(created_at DESC);

ALTER TABLE public.notification_log ENABLE ROW LEVEL SECURITY;

-- Checks the token pg_cron sends to send-daily-digest against the Vault secret.
-- Only the service role (the Edge Function) may call it.
CREATE OR REPLACE FUNCTION public.verify_digest_cron_token(token text)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM vault.decrypted_secrets
    WHERE name = 'digest_cron_token' AND decrypted_secret = token
  );
$$;

REVOKE ALL ON FUNCTION public.verify_digest_cron_token(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_digest_cron_token(text) TO service_role;

-- Practice capture (2026-12): practice day + quick-capture flag on field notes.
ALTER TABLE public.field_notes ADD COLUMN IF NOT EXISTS practice_date date;
ALTER TABLE public.field_notes ADD COLUMN IF NOT EXISTS needs_review boolean NOT NULL DEFAULT false;

-- Study topics linked to a specific exam (2026-12).
ALTER TABLE public.study_topics
  ADD COLUMN IF NOT EXISTS exam_id UUID REFERENCES public.exams(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_study_topics_exam ON public.study_topics(exam_id) WHERE exam_id IS NOT NULL;
