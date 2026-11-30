-- Tai san nhan su: ma may la khoa nghiep vu; lich su chi duoc ghi them.
CREATE TABLE hr_assets (
  code TEXT PRIMARY KEY CHECK (code = upper(btrim(code)) AND length(code) BETWEEN 1 AND 64 AND code !~ '[[:cntrl:]]'),
  kind TEXT NOT NULL DEFAULT 'computer' CHECK (kind IN ('computer', 'phone', 'sim', 'other')),
  name TEXT NOT NULL DEFAULT '',
  serial_number TEXT NOT NULL DEFAULT '',
  branch TEXT NOT NULL CHECK (branch IN ('hanoi', 'saigon')),
  condition_note TEXT NOT NULL DEFAULT '',
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'stock' CHECK (status IN ('stock', 'assigned', 'repair', 'lost', 'retired')),
  holder_employee_id BIGINT REFERENCES hr_employees(id) ON DELETE RESTRICT,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT hr_assets_holder_status CHECK ((status = 'assigned') = (holder_employee_id IS NOT NULL))
);
CREATE INDEX hr_assets_branch_status_code_idx ON hr_assets(branch, status, code);
CREATE INDEX hr_assets_holder_idx ON hr_assets(holder_employee_id) WHERE holder_employee_id IS NOT NULL;

-- Account ownership follows the employee, independently of any phone or computer.
CREATE TABLE hr_person_accounts (
  employee_id BIGINT NOT NULL REFERENCES hr_employees(id) ON DELETE RESTRICT,
  kind TEXT NOT NULL CHECK (kind IN ('icloud', 'telegram', 'zalo', 'email', 'facebook')),
  login TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  encrypted_password TEXT,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  updated_by UUID NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (employee_id, kind)
);
CREATE TABLE hr_person_account_events (
  id BIGSERIAL PRIMARY KEY,
  employee_id BIGINT NOT NULL REFERENCES hr_employees(id) ON DELETE RESTRICT,
  kind TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('saved', 'cleared', 'password_changed', 'revealed')),
  actor_user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  old_login TEXT NOT NULL DEFAULT '',
  new_login TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX hr_person_account_events_employee_idx ON hr_person_account_events(employee_id, id DESC);

CREATE TABLE hr_asset_events (
  id BIGSERIAL PRIMARY KEY,
  asset_code TEXT NOT NULL REFERENCES hr_assets(code) ON DELETE RESTRICT,
  action TEXT NOT NULL CHECK (action IN ('created', 'edited', 'assigned', 'transferred', 'returned', 'status_changed', 'archived', 'restored')),
  actor_user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  from_employee_id BIGINT REFERENCES hr_employees(id) ON DELETE RESTRICT,
  to_employee_id BIGINT REFERENCES hr_employees(id) ON DELETE RESTRICT,
  from_status TEXT,
  to_status TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  before_data JSONB,
  after_data JSONB NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX hr_asset_events_asset_idx ON hr_asset_events(asset_code, id DESC);

CREATE FUNCTION hr_asset_events_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Asset event history is append-only';
END;
$$;
CREATE TRIGGER hr_asset_events_guard BEFORE UPDATE OR DELETE ON hr_asset_events
  FOR EACH ROW EXECUTE FUNCTION hr_asset_events_append_only();
CREATE TRIGGER hr_person_account_events_guard BEFORE UPDATE OR DELETE ON hr_person_account_events
  FOR EACH ROW EXECUTE FUNCTION hr_asset_events_append_only();

CREATE FUNCTION hr_assets_immutable_code() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.code <> OLD.code THEN RAISE EXCEPTION 'Asset code cannot be changed'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER hr_assets_code_guard BEFORE UPDATE ON hr_assets
  FOR EACH ROW EXECUTE FUNCTION hr_assets_immutable_code();
