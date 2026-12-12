-- Mana Polam (మన పొలం) - Reference Catalog Seed Data
-- Run after 0001_initial_core_mvp.sql

-- Default Season Templates
INSERT INTO public.season_templates (id, user_id, code, name_key, default_label, default_start_month, default_end_month, sort_order)
VALUES
  ('11111111-1111-1111-1111-111111111101', NULL, 'tolakari', 'seasons.templates.tolakari', 'Tolakari (Kharif)', 6, 10, 1),
  ('11111111-1111-1111-1111-111111111102', NULL, 'dalava', 'seasons.templates.dalava', 'Dalava (Rabi)', 11, 4, 2),
  ('11111111-1111-1111-1111-111111111103', NULL, 'summer', 'seasons.templates.summer', 'Summer Crop', 3, 5, 3)
ON CONFLICT DO NOTHING;

-- Predefined Labour & Common Farming Activities (for suggestion chips / future dropdowns)
INSERT INTO public.activity_catalog (user_id, category_code, canonical_key, display_name, name_key, is_predefined)
VALUES
  (NULL, 'labour', 'land preparation', 'Land Preparation', 'activities.land_preparation', true),
  (NULL, 'labour', 'transplantation', 'Transplantation', 'activities.transplantation', true),
  (NULL, 'labour', 'weeding', 'Weeding', 'activities.weeding', true),
  (NULL, 'labour', 'fertilizer application', 'Fertilizer Application', 'activities.fertilizer_application', true),
  (NULL, 'labour', 'pesticide spraying', 'Pesticide Spraying', 'activities.pesticide_spraying', true),
  (NULL, 'labour', 'bund repair', 'Bund Repair', 'activities.bund_repair', true),
  (NULL, 'labour', 'harvesting', 'Harvesting', 'activities.harvesting', true),
  (NULL, 'labour', 'drying', 'Drying', 'activities.drying', true),
  (NULL, 'labour', 'seedbed preparation', 'Seedbed Preparation', 'activities.seedbed_preparation', true),
  (NULL, 'seeds', 'paddy seeds', 'Paddy Seeds', 'activities.paddy_seeds', true),
  (NULL, 'seeds', 'seedbed', 'Seedbed', 'activities.seedbed', true),
  (NULL, 'fertilizers', 'urea', 'Urea', 'activities.urea', true),
  (NULL, 'fertilizers', 'dap', 'DAP', 'activities.dap', true),
  (NULL, 'fertilizers', 'potash', 'Potash (MOP)', 'activities.potash', true),
  (NULL, 'machinery', 'tractor ploughing', 'Tractor Ploughing', 'activities.tractor_ploughing', true),
  (NULL, 'machinery', 'puddling', 'Puddling / Rotavator', 'activities.puddling', true),
  (NULL, 'machinery', 'transplanting', 'Transplanting (Machine)', 'activities.transplanting_machine', true),
  (NULL, 'harvesting', 'harvester machine', 'Combine Harvester', 'activities.combine_harvester', true),
  (NULL, 'post_harvesting', 'gunny bags & stitching', 'Gunny Bags & Stitching', 'activities.gunny_bags', true),
  (NULL, 'post_harvesting', 'drying paddy', 'Drying Paddy', 'activities.drying_paddy', true)
ON CONFLICT DO NOTHING;
