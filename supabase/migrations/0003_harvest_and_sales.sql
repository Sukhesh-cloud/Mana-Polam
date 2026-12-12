-- Mana Polam (మన పొలం) - Stage 4: Harvest & Revenue Management
-- Migration: 0003_harvest_and_sales.sql

-- 1. Harvest Records
CREATE TABLE IF NOT EXISTS public.harvest_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  crop_id uuid NOT NULL REFERENCES public.crops(id) ON DELETE RESTRICT,
  field_id uuid NOT NULL REFERENCES public.fields(id) ON DELETE RESTRICT,
  season_id uuid NOT NULL REFERENCES public.seasons(id) ON DELETE RESTRICT,
  harvest_date date NOT NULL,
  quantity numeric(12, 2) NOT NULL CHECK (quantity > 0),
  unit text NOT NULL CHECK (unit IN ('bags', 'kg', 'tonnes')),
  number_of_bags integer CHECK (number_of_bags IS NULL OR number_of_bags >= 0),
  avg_weight_per_bag_kg numeric(8, 2) CHECK (avg_weight_per_bag_kg IS NULL OR avg_weight_per_bag_kg > 0),
  notes text,
  client_tx_id uuid NOT NULL UNIQUE,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_harvest_crop
  ON public.harvest_records (user_id, crop_id, harvest_date DESC)
  WHERE archived_at IS NULL;

CREATE TRIGGER trg_harvest_updated_at
  BEFORE UPDATE ON public.harvest_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Sales Records
CREATE TABLE IF NOT EXISTS public.sales_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  crop_id uuid NOT NULL REFERENCES public.crops(id) ON DELETE RESTRICT,
  field_id uuid NOT NULL REFERENCES public.fields(id) ON DELETE RESTRICT,
  season_id uuid NOT NULL REFERENCES public.seasons(id) ON DELETE RESTRICT,
  harvest_id uuid REFERENCES public.harvest_records(id) ON DELETE SET NULL,
  sale_date date NOT NULL,
  quantity_sold numeric(12, 2) NOT NULL CHECK (quantity_sold > 0),
  unit text NOT NULL CHECK (unit IN ('bags', 'kg', 'tonnes')),
  price_per_unit numeric(12, 2) NOT NULL CHECK (price_per_unit >= 0),
  gross_revenue numeric(12, 2) NOT NULL CHECK (gross_revenue >= 0),
  transportation_charges numeric(10, 2) NOT NULL DEFAULT 0 CHECK (transportation_charges >= 0),
  net_revenue numeric(12, 2) NOT NULL,
  buyer_name text,
  buyer_phone text,
  notes text,
  client_tx_id uuid NOT NULL UNIQUE,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sales_crop
  ON public.sales_records (user_id, crop_id, sale_date DESC)
  WHERE archived_at IS NULL;

CREATE TRIGGER trg_sales_updated_at
  BEFORE UPDATE ON public.sales_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Crop Profit & Loss Summary View
CREATE OR REPLACE VIEW public.v_crop_pnl_summary AS
SELECT
  c.id AS crop_id,
  c.user_id,
  c.field_id,
  c.season_id,
  c.crop_name,
  c.cultivated_acreage,
  COALESCE(exp.total_expenditure, 0)::numeric(12, 2) AS total_expenditure_inr,
  COALESCE(sal.total_net_revenue, 0)::numeric(12, 2) AS total_revenue_inr,
  (COALESCE(sal.total_net_revenue, 0) - COALESCE(exp.total_expenditure, 0))::numeric(12, 2) AS net_profit_inr
FROM public.crops c
LEFT JOIN (
  SELECT crop_id, SUM(amount_inr) AS total_expenditure
  FROM public.expenses
  WHERE archived_at IS NULL
  GROUP BY crop_id
) exp ON exp.crop_id = c.id
LEFT JOIN (
  SELECT crop_id, SUM(net_revenue) AS total_net_revenue
  FROM public.sales_records
  WHERE archived_at IS NULL
  GROUP BY crop_id
) sal ON sal.crop_id = c.id
WHERE c.archived_at IS NULL;

-- RLS Policies
ALTER TABLE public.harvest_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY harvest_owner ON public.harvest_records
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY sales_owner ON public.sales_records
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
