-- Mana Polam (మన పొలం) - Stage 3: Labour Attendance & Wage Payment Management
-- Migration: 0002_labour_and_wages.sql
-- Accounting invariant:
--   1) Labour attendance automatically posts/updates one row in public.expenses (category_code = 'labour').
--   2) Wage payments & advances settle outstanding balances and MUST NOT create extra expense rows.

-- 1. Workers Directory
CREATE TABLE IF NOT EXISTS public.workers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  name text NOT NULL,
  phone text,
  worker_type text NOT NULL DEFAULT 'unspecified'
    CHECK (worker_type IN ('male', 'female', 'other', 'unspecified')),
  default_daily_wage numeric(10, 2) CHECK (default_daily_wage IS NULL OR default_daily_wage >= 0),
  notes text,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_workers_user_active
  ON public.workers (user_id) WHERE archived_at IS NULL;

CREATE TRIGGER trg_workers_updated_at
  BEFORE UPDATE ON public.workers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Labour Attendance Entries (Individual & Group-Based)
CREATE TABLE IF NOT EXISTS public.labour_attendance_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  attendance_date date NOT NULL,
  field_id uuid NOT NULL REFERENCES public.fields(id) ON DELETE RESTRICT,
  season_id uuid NOT NULL REFERENCES public.seasons(id) ON DELETE RESTRICT,
  crop_id uuid NOT NULL REFERENCES public.crops(id) ON DELETE RESTRICT,
  activity_description text NOT NULL,
  activity_normalized text NOT NULL,
  entry_mode text NOT NULL CHECK (entry_mode IN ('group', 'individual')),
  worker_id uuid REFERENCES public.workers(id) ON DELETE RESTRICT,
  worker_type text NOT NULL DEFAULT 'unspecified'
    CHECK (worker_type IN ('male', 'female', 'other', 'unspecified')),
  worker_count integer NOT NULL CHECK (worker_count >= 1),
  wage_per_worker numeric(10, 2) NOT NULL CHECK (wage_per_worker >= 0),
  total_wage_amount numeric(12, 2) NOT NULL CHECK (total_wage_amount >= 0),
  batch_group_id uuid,
  remarks text,
  client_tx_id uuid NOT NULL UNIQUE,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_attendance_crop_date
  ON public.labour_attendance_entries (user_id, crop_id, attendance_date DESC)
  WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_attendance_worker
  ON public.labour_attendance_entries (user_id, worker_id)
  WHERE archived_at IS NULL AND worker_id IS NOT NULL;

CREATE TRIGGER trg_attendance_updated_at
  BEFORE UPDATE ON public.labour_attendance_entries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Link expenses.source_attendance_id -> labour_attendance_entries(id)
ALTER TABLE public.expenses
  ADD CONSTRAINT fk_expenses_source_attendance
  FOREIGN KEY (source_attendance_id)
  REFERENCES public.labour_attendance_entries(id)
  ON DELETE RESTRICT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_expenses_unique_attendance
  ON public.expenses (source_attendance_id)
  WHERE source_attendance_id IS NOT NULL AND archived_at IS NULL;

-- Enforce hierarchy & automatic expense posting on attendance insert/update
CREATE OR REPLACE FUNCTION public.sync_attendance_to_expense()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_field_id uuid;
  v_season_id uuid;
  v_exp_code text;
BEGIN
  SELECT field_id, season_id INTO v_field_id, v_season_id
  FROM public.crops WHERE id = NEW.crop_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid crop_id: %', NEW.crop_id;
  END IF;

  NEW.field_id := v_field_id;
  NEW.season_id := v_season_id;
  NEW.total_wage_amount := ROUND((NEW.worker_count * NEW.wage_per_worker)::numeric, 2);
  NEW.activity_normalized := lower(regexp_replace(btrim(NEW.activity_description), '\s+', ' ', 'g'));

  IF NEW.archived_at IS NOT NULL THEN
    UPDATE public.expenses
       SET archived_at = NEW.archived_at
     WHERE source_attendance_id = NEW.id;
    RETURN NEW;
  END IF;

  IF NEW.total_wage_amount > 0 THEN
    v_exp_code := 'LAB-' || to_char(NEW.attendance_date, 'YYYYMMDD') || '-' || substr(NEW.id::text, 1, 6);

    INSERT INTO public.expenses (
      user_id, crop_id, field_id, season_id, expense_code, expense_date,
      category_code, activity_description, activity_normalized, amount_inr,
      quantity, unit, payment_method, notes, source_type, source_attendance_id, client_tx_id
    ) VALUES (
      NEW.user_id, NEW.crop_id, v_field_id, v_season_id, v_exp_code, NEW.attendance_date,
      'labour', NEW.activity_description, NEW.activity_normalized, NEW.total_wage_amount,
      NEW.worker_count, 'workers', 'credit', NEW.remarks, 'labour_attendance', NEW.id, NEW.client_tx_id
    )
    ON CONFLICT (source_attendance_id) WHERE source_attendance_id IS NOT NULL AND archived_at IS NULL
    DO UPDATE SET
      crop_id = EXCLUDED.crop_id,
      field_id = EXCLUDED.field_id,
      season_id = EXCLUDED.season_id,
      expense_date = EXCLUDED.expense_date,
      activity_description = EXCLUDED.activity_description,
      activity_normalized = EXCLUDED.activity_normalized,
      amount_inr = EXCLUDED.amount_inr,
      quantity = EXCLUDED.quantity,
      notes = EXCLUDED.notes;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_attendance_sync_expense
  BEFORE INSERT OR UPDATE ON public.labour_attendance_entries
  FOR EACH ROW EXECUTE FUNCTION public.sync_attendance_to_expense();

-- 3. Wage Payments & Advances (Never counted as additional expenses)
CREATE TABLE IF NOT EXISTS public.wage_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  payment_date date NOT NULL,
  payment_kind text NOT NULL DEFAULT 'wage_payment'
    CHECK (payment_kind IN ('wage_payment', 'advance', 'advance_settlement')),
  worker_id uuid REFERENCES public.workers(id) ON DELETE RESTRICT,
  attendance_entry_id uuid REFERENCES public.labour_attendance_entries(id) ON DELETE RESTRICT,
  batch_group_id uuid,
  amount_paid numeric(12, 2) NOT NULL CHECK (amount_paid > 0),
  payment_method text NOT NULL DEFAULT 'cash'
    CHECK (payment_method IN ('cash', 'upi', 'bank_transfer', 'credit', 'other')),
  notes text,
  client_tx_id uuid NOT NULL UNIQUE,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (worker_id IS NOT NULL OR attendance_entry_id IS NOT NULL OR batch_group_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_wage_payments_worker
  ON public.wage_payments (user_id, worker_id) WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_wage_payments_attendance
  ON public.wage_payments (user_id, attendance_entry_id, batch_group_id) WHERE archived_at IS NULL;

CREATE TRIGGER trg_wage_payments_updated_at
  BEFORE UPDATE ON public.wage_payments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- RLS Policies
ALTER TABLE public.workers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.labour_attendance_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wage_payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY workers_owner ON public.workers
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY attendance_owner ON public.labour_attendance_entries
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY wage_payments_owner ON public.wage_payments
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
