-- Mana Polam (మన పొలం) - MVP Core Relational Schema (PostgreSQL / Supabase)
-- Migration: 0001_initial_core_mvp.sql
-- Preserves historical cultivation records across fields, seasons, and crops.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Shared updated_at trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 1. Profiles (Farmers / Users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  phone text,
  farm_name text NOT NULL DEFAULT 'Mana Polam',
  preferred_language text NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'te')),
  preferred_theme text NOT NULL DEFAULT 'light' CHECK (preferred_theme IN ('light', 'dark')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Fields (Agricultural Lands)
CREATE TABLE IF NOT EXISTS public.fields (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  field_code text NOT NULL,
  name text NOT NULL,
  village text NOT NULL,
  total_acreage numeric(8, 2) NOT NULL CHECK (total_acreage > 0),
  survey_number text,
  latitude numeric(9, 6),
  longitude numeric(9, 6),
  notes text,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, field_code)
);

CREATE INDEX IF NOT EXISTS idx_fields_user_active
  ON public.fields (user_id) WHERE archived_at IS NULL;

CREATE TRIGGER trg_fields_updated_at
  BEFORE UPDATE ON public.fields
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Season Templates (Tolakari, Dalava, Summer - configurable per farmer)
CREATE TABLE IF NOT EXISTS public.season_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  code text NOT NULL,
  name_key text NOT NULL,
  default_label text NOT NULL,
  default_start_month smallint NOT NULL CHECK (default_start_month BETWEEN 1 AND 12),
  default_end_month smallint NOT NULL CHECK (default_end_month BETWEEN 1 AND 12),
  is_active boolean NOT NULL DEFAULT true,
  sort_order smallint NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Seasons (Field-specific & Year-specific Cultivation Seasons)
CREATE TABLE IF NOT EXISTS public.seasons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  field_id uuid NOT NULL REFERENCES public.fields(id) ON DELETE RESTRICT,
  template_code text NOT NULL,
  season_name text NOT NULL,
  calendar_year smallint NOT NULL CHECK (calendar_year >= 2000 AND calendar_year <= 2100),
  year_label text NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL CHECK (end_date >= start_date),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('planned', 'active', 'completed')),
  notes text,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_seasons_field_year
  ON public.seasons (user_id, field_id, calendar_year DESC);

CREATE TRIGGER trg_seasons_updated_at
  BEFORE UPDATE ON public.seasons
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Crops (Cultivated crops within a Field & Season)
CREATE TABLE IF NOT EXISTS public.crops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  field_id uuid NOT NULL REFERENCES public.fields(id) ON DELETE RESTRICT,
  season_id uuid NOT NULL REFERENCES public.seasons(id) ON DELETE RESTRICT,
  crop_name text NOT NULL DEFAULT 'Paddy',
  crop_variety text,
  cultivated_acreage numeric(8, 2) NOT NULL CHECK (cultivated_acreage > 0),
  cultivation_start_date date NOT NULL,
  sowing_date date,
  expected_harvest_date date,
  actual_harvest_date date,
  status text NOT NULL DEFAULT 'in_progress'
    CHECK (status IN ('planned', 'in_progress', 'harvested', 'completed')),
  remarks text,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_crops_field_season
  ON public.crops (user_id, field_id, season_id);

CREATE TRIGGER trg_crops_updated_at
  BEFORE UPDATE ON public.crops
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. Expense Categories (10 Initial Categories, extensible)
CREATE TABLE IF NOT EXISTS public.expense_categories (
  code text PRIMARY KEY,
  name_key text NOT NULL,
  default_label text NOT NULL,
  sort_order smallint NOT NULL,
  is_system boolean NOT NULL DEFAULT true
);

INSERT INTO public.expense_categories (code, name_key, default_label, sort_order, is_system)
VALUES
  ('seeds', 'categories.seeds', 'Seeds', 1, true),
  ('labour', 'categories.labour', 'Labour', 2, true),
  ('fertilizers', 'categories.fertilizers', 'Fertilizers', 3, true),
  ('pesticides', 'categories.pesticides', 'Pesticides', 4, true),
  ('machinery', 'categories.machinery', 'Machinery', 5, true),
  ('irrigation', 'categories.irrigation', 'Irrigation', 6, true),
  ('harvesting', 'categories.harvesting', 'Harvesting', 7, true),
  ('post_harvesting', 'categories.post_harvesting', 'Post-harvesting', 8, true),
  ('transportation', 'categories.transportation', 'Transportation', 9, true),
  ('miscellaneous', 'categories.miscellaneous', 'Miscellaneous', 10, true)
ON CONFLICT (code) DO NOTHING;

-- 7. Activity Catalog (Supports dynamic normalization + future predefined dropdowns)
CREATE TABLE IF NOT EXISTS public.activity_catalog (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  category_code text NOT NULL REFERENCES public.expense_categories(code) ON DELETE RESTRICT,
  canonical_key text NOT NULL,
  display_name text NOT NULL,
  name_key text,
  is_predefined boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_activity_catalog_unique
  ON public.activity_catalog (
    COALESCE(user_id, '00000000-0000-0000-0000-000000000000'::uuid),
    category_code,
    canonical_key
  );

-- 8. Expenses (Single Source of Truth Ledger)
CREATE TABLE IF NOT EXISTS public.expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  crop_id uuid NOT NULL REFERENCES public.crops(id) ON DELETE RESTRICT,
  field_id uuid NOT NULL REFERENCES public.fields(id) ON DELETE RESTRICT,
  season_id uuid NOT NULL REFERENCES public.seasons(id) ON DELETE RESTRICT,
  expense_code text NOT NULL,
  expense_date date NOT NULL,
  category_code text NOT NULL REFERENCES public.expense_categories(code) ON DELETE RESTRICT,
  activity_catalog_id uuid REFERENCES public.activity_catalog(id) ON DELETE SET NULL,
  activity_description text NOT NULL,
  activity_normalized text NOT NULL,
  amount_inr numeric(12, 2) NOT NULL CHECK (amount_inr > 0),
  quantity numeric(10, 2) CHECK (quantity IS NULL OR quantity > 0),
  unit text,
  vendor_or_person text,
  payment_method text NOT NULL DEFAULT 'cash'
    CHECK (payment_method IN ('cash', 'upi', 'bank_transfer', 'credit', 'other')),
  notes text,
  receipt_url text,
  source_type text NOT NULL DEFAULT 'manual'
    CHECK (source_type IN ('manual', 'labour_attendance')),
  source_attendance_id uuid,
  client_tx_id uuid NOT NULL UNIQUE,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_expenses_crop_date
  ON public.expenses (user_id, crop_id, expense_date DESC) WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_expenses_category_activity
  ON public.expenses (user_id, category_code, activity_normalized) WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_expenses_field_season
  ON public.expenses (user_id, field_id, season_id) WHERE archived_at IS NULL;

CREATE TRIGGER trg_expenses_updated_at
  BEFORE UPDATE ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Enforce hierarchy consistency: expense field_id & season_id must match parent crop
CREATE OR REPLACE FUNCTION public.validate_expense_hierarchy()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_field_id uuid;
  v_season_id uuid;
BEGIN
  SELECT field_id, season_id
    INTO v_field_id, v_season_id
    FROM public.crops
   WHERE id = NEW.crop_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid crop_id: %', NEW.crop_id;
  END IF;

  NEW.field_id := v_field_id;
  NEW.season_id := v_season_id;
  NEW.activity_normalized := lower(regexp_replace(btrim(NEW.activity_description), '\s+', ' ', 'g'));
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_expenses_hierarchy
  BEFORE INSERT OR UPDATE OF crop_id, activity_description ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.validate_expense_hierarchy();

-- Derived Views for Dynamic Reporting
CREATE OR REPLACE VIEW public.v_crop_expense_summary AS
SELECT
  c.id AS crop_id,
  c.user_id,
  c.field_id,
  c.season_id,
  c.crop_name,
  c.crop_variety,
  c.cultivated_acreage,
  COALESCE(SUM(e.amount_inr), 0)::numeric(12, 2) AS total_expense_inr,
  CASE
    WHEN c.cultivated_acreage > 0 THEN ROUND(COALESCE(SUM(e.amount_inr), 0) / c.cultivated_acreage, 2)
    ELSE 0
  END AS cost_per_acre_inr,
  COUNT(e.id) AS transaction_count
FROM public.crops c
LEFT JOIN public.expenses e
  ON e.crop_id = c.id AND e.archived_at IS NULL
WHERE c.archived_at IS NULL
GROUP BY c.id;

CREATE OR REPLACE VIEW public.v_activity_expense_summary AS
SELECT
  e.user_id,
  e.category_code,
  e.activity_normalized,
  MIN(e.activity_description) AS display_activity,
  SUM(e.amount_inr)::numeric(12, 2) AS total_amount_inr,
  COUNT(e.id) AS entry_count,
  COUNT(DISTINCT e.field_id) AS field_count,
  COUNT(DISTINCT e.crop_id) AS crop_count
FROM public.expenses e
WHERE e.archived_at IS NULL
GROUP BY e.user_id, e.category_code, e.activity_normalized;

-- Row-Level Security (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fields ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.season_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

CREATE POLICY profiles_self ON public.profiles
  FOR ALL USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE POLICY fields_owner ON public.fields
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY season_templates_access ON public.season_templates
  FOR ALL USING (user_id IS NULL OR auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY seasons_owner ON public.seasons
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY crops_owner ON public.crops
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY activity_catalog_access ON public.activity_catalog
  FOR ALL USING (user_id IS NULL OR auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY expenses_owner ON public.expenses
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
