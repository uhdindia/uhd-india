-- ================================================================
-- UHD DESIGN — SINGLE-TENANT SUPABASE SCHEMA
-- Run ONCE in Supabase SQL Editor → New Query → Run
-- ================================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ================================================================
-- USERS  (mirrors auth.users — stores role + profile)
-- ================================================================
CREATE TABLE IF NOT EXISTS users (
  id          UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email       TEXT NOT NULL,
  name        TEXT,
  phone       TEXT,
  role        TEXT NOT NULL DEFAULT 'customer', -- 'superadmin' | 'admin' | 'customer'
  tenant_id   UUID,
  last_login  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_users_email     ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_tenant_id ON users(tenant_id);

-- ================================================================
-- TENANT  (single row — the studio)
-- UUID is fixed and matches NEXT_PUBLIC_COMPANY_ID in .env.local
-- ================================================================
CREATE TABLE IF NOT EXISTS tenants (
  id             UUID PRIMARY KEY DEFAULT '00000000-0000-0000-0000-000000000001',
  name           TEXT NOT NULL,
  email          TEXT NOT NULL,
  phone          TEXT,
  business_name  TEXT NOT NULL,
  store_id       TEXT NOT NULL UNIQUE DEFAULT 'uhd-design',
  status         TEXT NOT NULL DEFAULT 'active',
  plan           TEXT NOT NULL DEFAULT 'pro',
  settings       JSONB DEFAULT '{}',
  created_at     TIMESTAMPTZ DEFAULT NOW(),
  updated_at     TIMESTAMPTZ DEFAULT NOW()
);

-- Pre-seed the single tenant
INSERT INTO tenants (id, name, email, business_name, store_id, status, plan)
VALUES (
  '00000000-0000-0000-0000-000000000001',
  'UHD Design',
  'admin@uhddesign.in',
  'UHD Design Studio',
  'uhd-design',
  'active',
  'pro'
) ON CONFLICT (id) DO NOTHING;

-- FK: users → tenants
ALTER TABLE users ADD CONSTRAINT fk_users_tenant
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE SET NULL
  NOT VALID;

-- ================================================================
-- WEBSITE CONFIG  (website builder — single row id:"main")
-- brand, theme, pages all stored as JSONB columns
-- ================================================================
CREATE TABLE IF NOT EXISTS website_config (
  id         TEXT PRIMARY KEY DEFAULT 'main',
  brand      JSONB DEFAULT '{}',
  theme      JSONB DEFAULT '{}',
  pages      JSONB DEFAULT '{}',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Pre-seed so selects don't 404
INSERT INTO website_config (id) VALUES ('main') ON CONFLICT (id) DO NOTHING;

-- ================================================================
-- PRICING CONFIG  (estimate calculator — single row id:"main")
-- ================================================================
CREATE TABLE IF NOT EXISTS pricing_config (
  id         TEXT PRIMARY KEY DEFAULT 'main',
  config     JSONB DEFAULT '{}',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Pre-seed
INSERT INTO pricing_config (id) VALUES ('main') ON CONFLICT (id) DO NOTHING;

-- ================================================================
-- PORTFOLIO  (website builder — portfolio projects)
-- ================================================================
CREATE TABLE IF NOT EXISTS portfolio (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title            TEXT NOT NULL,
  category         TEXT NOT NULL DEFAULT 'residential',
  description      TEXT,
  before_image_url TEXT,
  after_image_url  TEXT,
  image_style      TEXT DEFAULT 'single',
  location         TEXT,
  completion_date  TEXT,
  show_on_homepage BOOLEAN DEFAULT FALSE,
  sort_order       INTEGER DEFAULT 0,
  created_at       TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_portfolio_homepage ON portfolio(show_on_homepage);

-- ================================================================
-- TESTIMONIALS  (website builder — client reviews)
-- ================================================================
CREATE TABLE IF NOT EXISTS testimonials (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  client_name      TEXT NOT NULL,
  client_title     TEXT,
  location         TEXT,
  client_image_url TEXT,
  review_text      TEXT,
  rating           SMALLINT DEFAULT 5 CHECK (rating >= 1 AND rating <= 5),
  show_on_homepage BOOLEAN DEFAULT FALSE,
  sort_order       INTEGER DEFAULT 0,
  created_at       TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_testimonials_homepage ON testimonials(show_on_homepage);

-- ================================================================
-- CUSTOM PAGES  (website builder — extra storefront pages)
-- ================================================================
CREATE TABLE IF NOT EXISTS custom_pages (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title        TEXT NOT NULL,
  slug         TEXT NOT NULL UNIQUE,
  heading      TEXT,
  description  TEXT,
  image_url    TEXT,
  show_in_nav  BOOLEAN DEFAULT FALSE,
  is_published BOOLEAN DEFAULT FALSE,
  sort_order   INTEGER DEFAULT 0,
  created_at   TIMESTAMPTZ DEFAULT NOW(),
  updated_at   TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_custom_pages_slug      ON custom_pages(slug);
CREATE INDEX IF NOT EXISTS idx_custom_pages_published ON custom_pages(is_published);

-- ================================================================
-- TEAM MEMBERS  (website builder — about page team)
-- ================================================================
CREATE TABLE IF NOT EXISTS team_members (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name         TEXT NOT NULL,
  role         TEXT,
  bio          TEXT,
  image_url    TEXT,
  social_links JSONB DEFAULT '{}',
  sort_order   INTEGER DEFAULT 0,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- ================================================================
-- EMPLOYEES  (admin dashboard — staff accounts)
-- ================================================================
CREATE TABLE IF NOT EXISTS employees (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE
                  DEFAULT '00000000-0000-0000-0000-000000000001',
  auth_uid        UUID REFERENCES auth.users(id),
  name            TEXT NOT NULL,
  email           TEXT NOT NULL,
  phone           TEXT,
  area            TEXT,
  role            TEXT NOT NULL DEFAULT 'designer',
  roles           TEXT[] DEFAULT '{}',
  total_work      INTEGER DEFAULT 0,
  current_work    TEXT,
  is_active       BOOLEAN DEFAULT TRUE,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_employees_tenant  ON employees(tenant_id);
CREATE INDEX IF NOT EXISTS idx_employees_email   ON employees(email);
CREATE INDEX IF NOT EXISTS idx_employees_auth    ON employees(auth_uid);
CREATE INDEX IF NOT EXISTS idx_employees_active  ON employees(tenant_id, is_active);

-- ================================================================
-- CITIES  (service areas)
-- ================================================================
CREATE TABLE IF NOT EXISTS cities (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id  UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE
             DEFAULT '00000000-0000-0000-0000-000000000001',
  name       TEXT NOT NULL,
  is_enabled BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_cities_tenant ON cities(tenant_id);

-- ================================================================
-- LEADS
-- ================================================================
CREATE TABLE IF NOT EXISTS leads (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id           UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE
                      DEFAULT '00000000-0000-0000-0000-000000000001',
  name                TEXT NOT NULL,
  email               TEXT,
  phone               TEXT,
  city                TEXT,
  message             TEXT,
  project_type        TEXT,
  basics              JSONB DEFAULT '{}',
  items               JSONB DEFAULT '[]',
  total_amount        NUMERIC(12,2) DEFAULT 0,
  stage               TEXT NOT NULL DEFAULT 'new',
  temperature         TEXT NOT NULL DEFAULT 'warm',
  score               INTEGER DEFAULT 0,
  lost_reason         TEXT,
  assigned_to         UUID REFERENCES employees(id) ON DELETE SET NULL,
  assigned_to_name    TEXT,
  next_follow_up      TIMESTAMPTZ,
  follow_up_count     INTEGER DEFAULT 0,
  last_contacted_at   TIMESTAMPTZ,
  project_id          UUID,
  source              TEXT NOT NULL DEFAULT 'website_estimate',
  email_sent          BOOLEAN DEFAULT FALSE,
  created_at          TIMESTAMPTZ DEFAULT NOW(),
  updated_at          TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_leads_tenant     ON leads(tenant_id);
CREATE INDEX IF NOT EXISTS idx_leads_stage      ON leads(tenant_id, stage);
CREATE INDEX IF NOT EXISTS idx_leads_created_at ON leads(tenant_id, created_at DESC);

-- ================================================================
-- CONSULTATIONS
-- ================================================================
CREATE TABLE IF NOT EXISTS consultations (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id        UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE
                   DEFAULT '00000000-0000-0000-0000-000000000001',
  client_name      TEXT NOT NULL,
  phone            TEXT,
  email            TEXT,
  source           TEXT DEFAULT 'website',
  requirement      TEXT,
  status           TEXT NOT NULL DEFAULT 'new',
  assigned_to      UUID REFERENCES employees(id) ON DELETE SET NULL,
  assigned_to_name TEXT,
  created_at       TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_consultations_tenant     ON consultations(tenant_id);
CREATE INDEX IF NOT EXISTS idx_consultations_status     ON consultations(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_consultations_created_at ON consultations(tenant_id, created_at DESC);

-- ================================================================
-- ESTIMATES
-- ================================================================
CREATE TABLE IF NOT EXISTS estimates (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id        UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE
                   DEFAULT '00000000-0000-0000-0000-000000000001',
  customer_info    JSONB DEFAULT '{}',
  segment          TEXT,
  plan             TEXT,
  carpet_area      NUMERIC(10,2),
  bedrooms         INTEGER,
  bathrooms        INTEGER,
  configuration    JSONB DEFAULT '{}',
  total_amount     NUMERIC(12,2) DEFAULT 0,
  status           TEXT DEFAULT 'pending',
  pdf_url          TEXT,
  assigned_to      UUID REFERENCES employees(id) ON DELETE SET NULL,
  assigned_to_name TEXT,
  assignment_status TEXT,
  lead_id          UUID REFERENCES leads(id) ON DELETE SET NULL,
  project_id       UUID,
  project_summary  JSONB,
  created_at       TIMESTAMPTZ DEFAULT NOW(),
  updated_at       TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_estimates_tenant     ON estimates(tenant_id);
CREATE INDEX IF NOT EXISTS idx_estimates_created_at ON estimates(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_estimates_status     ON estimates(tenant_id, status);

-- ================================================================
-- PROJECTS
-- ================================================================
CREATE TABLE IF NOT EXISTS projects (
  id                     UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id              UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE
                         DEFAULT '00000000-0000-0000-0000-000000000001',
  lead_id                UUID REFERENCES leads(id) ON DELETE SET NULL,
  estimate_id            UUID REFERENCES estimates(id) ON DELETE SET NULL,
  customer_id            TEXT,
  client_name            TEXT NOT NULL,
  client_email           TEXT,
  client_phone           TEXT,
  client_city            TEXT,
  project_type           TEXT,
  plan                   TEXT,
  carpet_area            NUMERIC(10,2) DEFAULT 0,
  total_amount           NUMERIC(12,2) DEFAULT 0,
  status                 TEXT NOT NULL DEFAULT 'planning',
  project_name           TEXT,
  assigned_to            UUID REFERENCES employees(id) ON DELETE SET NULL,
  assigned_to_name       TEXT,
  assigned_designer      UUID REFERENCES employees(id) ON DELETE SET NULL,
  assigned_designer_name TEXT,
  start_date             TIMESTAMPTZ,
  expected_end_date      TIMESTAMPTZ,
  completed_date         TIMESTAMPTZ,
  project_progress       INTEGER DEFAULT 0,
  health_status          TEXT DEFAULT 'on_track',
  created_at             TIMESTAMPTZ DEFAULT NOW(),
  updated_at             TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_projects_tenant     ON projects(tenant_id);
CREATE INDEX IF NOT EXISTS idx_projects_status     ON projects(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_projects_created_at ON projects(tenant_id, created_at DESC);

-- FK: leads / estimates → projects
ALTER TABLE leads     ADD CONSTRAINT fk_leads_project     FOREIGN KEY (project_id)
  REFERENCES projects(id) ON DELETE SET NULL NOT VALID;
ALTER TABLE estimates ADD CONSTRAINT fk_estimates_project FOREIGN KEY (project_id)
  REFERENCES projects(id) ON DELETE SET NULL NOT VALID;

-- ================================================================
-- PROJECT PHASES
-- ================================================================
CREATE TABLE IF NOT EXISTS project_phases (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id          UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  tenant_id           UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE
                      DEFAULT '00000000-0000-0000-0000-000000000001',
  name                TEXT NOT NULL,
  sort_order          INTEGER NOT NULL DEFAULT 0,
  status              TEXT NOT NULL DEFAULT 'pending',
  progress_percentage INTEGER DEFAULT 0,
  is_delayed          BOOLEAN DEFAULT FALSE,
  start_date          TIMESTAMPTZ,
  end_date            TIMESTAMPTZ,
  created_at          TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_phases_project ON project_phases(project_id);

-- ================================================================
-- PROJECT TASKS
-- ================================================================
CREATE TABLE IF NOT EXISTS project_tasks (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  phase_id         UUID NOT NULL REFERENCES project_phases(id) ON DELETE CASCADE,
  project_id       UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  tenant_id        UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE
                   DEFAULT '00000000-0000-0000-0000-000000000001',
  name             TEXT NOT NULL,
  status           TEXT NOT NULL DEFAULT 'pending',
  progress         INTEGER DEFAULT 0,
  assigned_to      UUID REFERENCES employees(id) ON DELETE SET NULL,
  assigned_to_name TEXT,
  due_date         TIMESTAMPTZ,
  completed_at     TIMESTAMPTZ,
  notes            TEXT,
  created_at       TIMESTAMPTZ DEFAULT NOW(),
  updated_at       TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_tasks_phase   ON project_tasks(phase_id);
CREATE INDEX IF NOT EXISTS idx_tasks_project ON project_tasks(project_id);

-- ================================================================
-- TASK ATTACHMENTS
-- ================================================================
CREATE TABLE IF NOT EXISTS task_attachments (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  task_id     UUID NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
  tenant_id   UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE
              DEFAULT '00000000-0000-0000-0000-000000000001',
  name        TEXT NOT NULL,
  url         TEXT NOT NULL,
  uploaded_by TEXT,
  uploaded_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_attachments_task ON task_attachments(task_id);

-- ================================================================
-- TASK COMMENTS
-- ================================================================
CREATE TABLE IF NOT EXISTS task_comments (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  task_id     UUID NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
  tenant_id   UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE
              DEFAULT '00000000-0000-0000-0000-000000000001',
  text        TEXT NOT NULL,
  author_id   TEXT NOT NULL,
  author_name TEXT NOT NULL,
  is_internal BOOLEAN DEFAULT FALSE,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_comments_task ON task_comments(task_id);

-- ================================================================
-- PROJECT ACTIVITY LOG
-- ================================================================
CREATE TABLE IF NOT EXISTS project_activity_log (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id       UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  tenant_id        UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE
                   DEFAULT '00000000-0000-0000-0000-000000000001',
  action           TEXT NOT NULL,
  entity_type      TEXT NOT NULL,
  entity_id        TEXT NOT NULL,
  performed_by     TEXT,
  performed_by_name TEXT,
  metadata         JSONB DEFAULT '{}',
  created_at       TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_activity_log_project ON project_activity_log(project_id);

-- ================================================================
-- INVOICES
-- ================================================================
CREATE TABLE IF NOT EXISTS invoices (
  id                   UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id            UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE
                       DEFAULT '00000000-0000-0000-0000-000000000001',
  project_id           UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  client_id            TEXT NOT NULL,
  client_name          TEXT NOT NULL,
  invoice_number       TEXT NOT NULL,
  amount               NUMERIC(12,2) NOT NULL,
  due_date             TIMESTAMPTZ NOT NULL,
  status               TEXT NOT NULL DEFAULT 'draft',
  paid_amount          NUMERIC(12,2) DEFAULT 0,
  aging_bucket         TEXT DEFAULT 'current',
  description          TEXT,
  paid_at              TIMESTAMPTZ,
  last_reminder_sent_at TIMESTAMPTZ,
  created_at           TIMESTAMPTZ DEFAULT NOW(),
  updated_at           TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_invoices_tenant     ON invoices(tenant_id);
CREATE INDEX IF NOT EXISTS idx_invoices_project    ON invoices(project_id);
CREATE INDEX IF NOT EXISTS idx_invoices_status     ON invoices(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_invoices_created_at ON invoices(tenant_id, created_at DESC);

-- ================================================================
-- INVOICE PAYMENTS
-- ================================================================
CREATE TABLE IF NOT EXISTS invoice_payments (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  invoice_id  UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  tenant_id   UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE
              DEFAULT '00000000-0000-0000-0000-000000000001',
  amount      NUMERIC(12,2) NOT NULL,
  paid_on     TIMESTAMPTZ NOT NULL,
  method      TEXT NOT NULL,
  reference   TEXT,
  created_by  TEXT,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_inv_payments_invoice ON invoice_payments(invoice_id);

-- ================================================================
-- VENDORS
-- ================================================================
CREATE TABLE IF NOT EXISTS vendors (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id   UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE
              DEFAULT '00000000-0000-0000-0000-000000000001',
  name        TEXT NOT NULL,
  category    TEXT NOT NULL DEFAULT 'Other',
  phone       TEXT,
  email       TEXT,
  status      TEXT NOT NULL DEFAULT 'active',
  gst_number  TEXT,
  address     TEXT,
  credit_days INTEGER DEFAULT 30,
  notes       TEXT,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_vendors_tenant ON vendors(tenant_id);

-- ================================================================
-- VENDOR BILLS
-- ================================================================
CREATE TABLE IF NOT EXISTS vendor_bills (
  id                   UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id            UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE
                       DEFAULT '00000000-0000-0000-0000-000000000001',
  project_id           UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  vendor_name          TEXT NOT NULL,
  vendor_id            UUID REFERENCES vendors(id) ON DELETE SET NULL,
  amount               NUMERIC(12,2) NOT NULL,
  due_date             TIMESTAMPTZ NOT NULL,
  status               TEXT NOT NULL DEFAULT 'pending',
  paid_amount          NUMERIC(12,2) DEFAULT 0,
  aging_bucket         TEXT DEFAULT 'current',
  description          TEXT,
  category             TEXT,
  project_phase_id     UUID REFERENCES project_phases(id) ON DELETE SET NULL,
  paid_at              TIMESTAMPTZ,
  last_reminder_sent_at TIMESTAMPTZ,
  created_at           TIMESTAMPTZ DEFAULT NOW(),
  updated_at           TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_vendor_bills_tenant  ON vendor_bills(tenant_id);
CREATE INDEX IF NOT EXISTS idx_vendor_bills_project ON vendor_bills(project_id);
CREATE INDEX IF NOT EXISTS idx_vendor_bills_status  ON vendor_bills(tenant_id, status);

-- ================================================================
-- VENDOR BILL PAYMENTS
-- ================================================================
CREATE TABLE IF NOT EXISTS vendor_bill_payments (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  bill_id    UUID NOT NULL REFERENCES vendor_bills(id) ON DELETE CASCADE,
  tenant_id  UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE
             DEFAULT '00000000-0000-0000-0000-000000000001',
  amount     NUMERIC(12,2) NOT NULL,
  paid_on    TIMESTAMPTZ NOT NULL,
  method     TEXT NOT NULL,
  reference  TEXT,
  created_by TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_vbill_payments_bill ON vendor_bill_payments(bill_id);

-- ================================================================
-- FOLLOW UPS
-- ================================================================
CREATE TABLE IF NOT EXISTS follow_ups (
  id                   UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id            UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE
                       DEFAULT '00000000-0000-0000-0000-000000000001',
  lead_id              UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  assigned_to          UUID REFERENCES employees(id) ON DELETE SET NULL,
  type                 TEXT NOT NULL,
  scheduled_at         TIMESTAMPTZ NOT NULL,
  status               TEXT NOT NULL DEFAULT 'pending',
  notes                TEXT,
  outcome              TEXT,
  last_reminder_sent_at TIMESTAMPTZ,
  created_at           TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_follow_ups_tenant    ON follow_ups(tenant_id);
CREATE INDEX IF NOT EXISTS idx_follow_ups_status    ON follow_ups(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_follow_ups_scheduled ON follow_ups(scheduled_at);

-- ================================================================
-- TIMELINE EVENTS
-- ================================================================
CREATE TABLE IF NOT EXISTS timeline_events (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id   UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE
              DEFAULT '00000000-0000-0000-0000-000000000001',
  entity_type TEXT NOT NULL,
  entity_id   UUID NOT NULL,
  action      TEXT NOT NULL,
  note        TEXT,
  updated_by  TEXT,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_timeline_entity ON timeline_events(entity_type, entity_id);

-- ================================================================
-- CONTRACTS
-- ================================================================
CREATE TABLE IF NOT EXISTS contracts (
  id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id          UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE
                     DEFAULT '00000000-0000-0000-0000-000000000001',
  project_id         UUID REFERENCES projects(id) ON DELETE SET NULL,
  lead_id            UUID REFERENCES leads(id) ON DELETE SET NULL,
  customer_id        TEXT,
  title              TEXT NOT NULL,
  contract_number    TEXT,
  type               TEXT NOT NULL DEFAULT 'client',
  status             TEXT NOT NULL DEFAULT 'draft',
  amount             NUMERIC(12,2) DEFAULT 0,
  content            TEXT,           -- JSON blob: clauses + extra fields
  sign_token         TEXT,
  sign_token_expiry  TIMESTAMPTZ,
  signed_at          TIMESTAMPTZ,
  sent_at            TIMESTAMPTZ,
  viewed_at          TIMESTAMPTZ,
  pdf_url            TEXT,
  end_date           TIMESTAMPTZ,
  created_at         TIMESTAMPTZ DEFAULT NOW(),
  updated_at         TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_contracts_tenant     ON contracts(tenant_id);
CREATE INDEX IF NOT EXISTS idx_contracts_status     ON contracts(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_contracts_sign_token ON contracts(sign_token);

-- ================================================================
-- CUSTOMERS  (client portal users)
-- ================================================================
CREATE TABLE IF NOT EXISTS customers (
  id           UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email        TEXT NOT NULL,
  display_name TEXT,
  phone_number TEXT,
  city         TEXT,
  last_login   TIMESTAMPTZ,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- ================================================================
-- AUTO-UPDATE TRIGGER
-- ================================================================
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_users_updated_at        BEFORE UPDATE ON users           FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_tenants_updated_at      BEFORE UPDATE ON tenants         FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_employees_updated_at    BEFORE UPDATE ON employees       FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_leads_updated_at        BEFORE UPDATE ON leads           FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_estimates_updated_at    BEFORE UPDATE ON estimates       FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_projects_updated_at     BEFORE UPDATE ON projects        FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_tasks_updated_at        BEFORE UPDATE ON project_tasks   FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_invoices_updated_at     BEFORE UPDATE ON invoices        FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_vbills_updated_at       BEFORE UPDATE ON vendor_bills    FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_contracts_updated_at    BEFORE UPDATE ON contracts       FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_vendors_updated_at      BEFORE UPDATE ON vendors         FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_website_config_updated  BEFORE UPDATE ON website_config  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_pricing_config_updated  BEFORE UPDATE ON pricing_config  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_custom_pages_updated    BEFORE UPDATE ON custom_pages    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ================================================================
-- ROW LEVEL SECURITY
-- All mutations go through Next.js API routes using SERVICE ROLE KEY
-- which bypasses RLS. We only need policies for anon/browser reads.
-- ================================================================
ALTER TABLE users              ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenants            ENABLE ROW LEVEL SECURITY;
ALTER TABLE employees          ENABLE ROW LEVEL SECURITY;
ALTER TABLE leads              ENABLE ROW LEVEL SECURITY;
ALTER TABLE consultations      ENABLE ROW LEVEL SECURITY;
ALTER TABLE estimates          ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects           ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_phases     ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_tasks      ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_attachments   ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_comments      ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_activity_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices           ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoice_payments   ENABLE ROW LEVEL SECURITY;
ALTER TABLE vendors            ENABLE ROW LEVEL SECURITY;
ALTER TABLE vendor_bills       ENABLE ROW LEVEL SECURITY;
ALTER TABLE vendor_bill_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE follow_ups         ENABLE ROW LEVEL SECURITY;
ALTER TABLE timeline_events    ENABLE ROW LEVEL SECURITY;
ALTER TABLE contracts          ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers          ENABLE ROW LEVEL SECURITY;
ALTER TABLE cities             ENABLE ROW LEVEL SECURITY;
ALTER TABLE website_config     ENABLE ROW LEVEL SECURITY;
ALTER TABLE pricing_config     ENABLE ROW LEVEL SECURITY;
ALTER TABLE portfolio          ENABLE ROW LEVEL SECURITY;
ALTER TABLE testimonials       ENABLE ROW LEVEL SECURITY;
ALTER TABLE custom_pages       ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_members       ENABLE ROW LEVEL SECURITY;

-- PUBLIC READ (storefront + estimate calculator use anon key)
CREATE POLICY "public_read" ON website_config   FOR SELECT USING (TRUE);
CREATE POLICY "public_read" ON pricing_config   FOR SELECT USING (TRUE);
CREATE POLICY "public_read" ON portfolio        FOR SELECT USING (TRUE);
CREATE POLICY "public_read" ON testimonials     FOR SELECT USING (TRUE);
CREATE POLICY "public_read" ON custom_pages     FOR SELECT USING (TRUE);
CREATE POLICY "public_read" ON team_members     FOR SELECT USING (TRUE);
CREATE POLICY "public_read" ON tenants          FOR SELECT USING (TRUE);
CREATE POLICY "public_read" ON employees        FOR SELECT USING (TRUE);
CREATE POLICY "public_read" ON cities           FOR SELECT USING (TRUE);

-- PUBLIC WRITE (storefront forms use anon key)
CREATE POLICY "public_insert" ON consultations FOR INSERT WITH CHECK (TRUE);
CREATE POLICY "public_insert" ON estimates     FOR INSERT WITH CHECK (TRUE);
CREATE POLICY "public_insert" ON leads         FOR INSERT WITH CHECK (TRUE);

-- USERS: own row
CREATE POLICY "own_row_select" ON users FOR SELECT USING (id = auth.uid());
CREATE POLICY "own_row_insert" ON users FOR INSERT WITH CHECK (id = auth.uid());
CREATE POLICY "own_row_update" ON users FOR UPDATE USING (id = auth.uid());

-- CUSTOMERS: own row
CREATE POLICY "own_row_select" ON customers FOR SELECT USING (id = auth.uid());
CREATE POLICY "own_row_insert" ON customers FOR INSERT WITH CHECK (id = auth.uid());
CREATE POLICY "own_row_update" ON customers FOR UPDATE USING (id = auth.uid());

-- Contracts: public read via sign token (for signing page)
CREATE POLICY "public_sign_read" ON contracts FOR SELECT USING (
  sign_token IS NOT NULL OR auth.uid() IS NOT NULL
);

-- ================================================================
-- REALTIME (optional — enables live updates)
-- ================================================================
ALTER PUBLICATION supabase_realtime ADD TABLE leads;
ALTER PUBLICATION supabase_realtime ADD TABLE estimates;
ALTER PUBLICATION supabase_realtime ADD TABLE projects;
ALTER PUBLICATION supabase_realtime ADD TABLE project_phases;
ALTER PUBLICATION supabase_realtime ADD TABLE project_tasks;
ALTER PUBLICATION supabase_realtime ADD TABLE consultations;
ALTER PUBLICATION supabase_realtime ADD TABLE pricing_config;
ALTER PUBLICATION supabase_realtime ADD TABLE website_config;
ALTER PUBLICATION supabase_realtime ADD TABLE portfolio;
ALTER PUBLICATION supabase_realtime ADD TABLE testimonials;

-- ================================================================
-- STORAGE BUCKETS
-- Create these manually in Supabase Dashboard → Storage:
--   "estimates"  (public)  ← estimate PDFs
--   "contracts"  (public)  ← contract PDFs + signatures
--   "portfolio"  (public)  ← portfolio images
--   "avatars"    (public)  ← profile photos
--   "documents"  (private) ← internal docs
-- ================================================================
