-- quasar-dashboard 0.1.0 → optimistic locking: charts and dashboards count their writes.
-- Same statements as at the end of the library's schema.sql.
ALTER TABLE qd_chart ADD COLUMN IF NOT EXISTS version BIGINT DEFAULT 1 NOT NULL;
ALTER TABLE qd_dashboard ADD COLUMN IF NOT EXISTS version BIGINT DEFAULT 1 NOT NULL;
