-- Audit and event logs are append-only. Corrections are made by writing NEW rows.
CREATE OR REPLACE FUNCTION raahi_forbid_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION '% on % is not allowed: table is append-only', TG_OP, TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_log_append_only
  BEFORE UPDATE OR DELETE ON "AuditLog"
  FOR EACH ROW EXECUTE FUNCTION raahi_forbid_mutation();

CREATE TRIGGER domain_event_append_only
  BEFORE UPDATE OR DELETE ON "DomainEvent"
  FOR EACH ROW EXECUTE FUNCTION raahi_forbid_mutation();
