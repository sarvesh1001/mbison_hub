CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE IF NOT EXISTS modules (
    slug          TEXT PRIMARY KEY,
    name          TEXT NOT NULL,
    tagline       TEXT NOT NULL,
    description   TEXT NOT NULL,
    status        TEXT NOT NULL DEFAULT 'coming_soon'
                  CHECK (status IN ('live', 'beta', 'coming_soon', 'hidden')),
    app_url       TEXT,
    display_order INT NOT NULL DEFAULT 100,
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS hub_admins (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username      TEXT NOT NULL UNIQUE,
    full_name     TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    is_active     BOOLEAN NOT NULL DEFAULT true,
    last_login    TIMESTAMPTZ,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS inquiries (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name                TEXT NOT NULL,
    phone               TEXT NOT NULL,
    email               TEXT,
    company_name        TEXT,
    module_slug         TEXT NOT NULL DEFAULT 'custom',
    request_type        TEXT NOT NULL DEFAULT 'demo'
                        CHECK (request_type IN ('demo', 'custom_software', 'pricing', 'callback', 'support')),
    requirements        TEXT NOT NULL DEFAULT '',
    preferred_call_time TEXT,
    status              TEXT NOT NULL DEFAULT 'new'
                        CHECK (status IN ('new', 'contacted', 'in_progress', 'converted', 'closed')),
    admin_notes         TEXT NOT NULL DEFAULT '',
    contacted_at        TIMESTAMPTZ,
    source_url          TEXT,
    ip_address          INET,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inquiries_status_created
    ON inquiries (status, created_at DESC);

CREATE TRIGGER trg_modules_updated_at
    BEFORE UPDATE ON modules
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_inquiries_updated_at
    BEFORE UPDATE ON inquiries
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

INSERT INTO modules (slug, name, tagline, description, status, app_url, display_order)
VALUES
  (
    'mr-store-manager',
    'MR Store Manager',
    'Factory Store, Godown, QR & CA MIS',
    'Track godown stock, issue items by QR to workers & machines, manage approvals, and get 10-report CA MIS + offline PWA sync.',
    'live',
    'https://store.mbisontechologies.com',
    10
  ),
  (
    'hr-payroll',
    'HR & Attendance',
    'Shifts, Attendance & Factory Payroll',
    'Manage worker shifts, attendance, advances, and monthly salary sheets tailored for factories & SMEs.',
    'coming_soon',
    NULL,
    20
  ),
  (
    'proforma-invoice',
    'Proforma & Billing',
    'Quotations, Proforma Invoices & GST',
    'Create proforma invoices, convert quotations to bills, and track customer payments cleanly.',
    'coming_soon',
    NULL,
    30
  ),
  (
    'custom-software',
    'Custom Build / Tailored Module',
    'Need a workflow built for your business?',
    'Tell us your exact requirement — custom ERP screens, integrations, reports, or industry workflows — and our team will call you.',
    'live',
    NULL,
    40
  )
ON CONFLICT (slug) DO NOTHING;