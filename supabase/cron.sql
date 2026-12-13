-- Daily digest scheduler (reminders phase 3). Run once per project in the SQL
-- Editor, replacing <project-ref>. Not part of schema.sql: it depends on the
-- project URL and creates a Vault secret.

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Random token generated inside the database; never leaves Postgres/Vault.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'digest_cron_token') THEN
    PERFORM vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'digest_cron_token');
  END IF;
END $$;

-- Every 15 minutes; the function sends only to users whose local digest time is due.
SELECT cron.schedule(
  'medflow-daily-digest',
  '*/15 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://<project-ref>.supabase.co/functions/v1/send-daily-digest',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-token', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'digest_cron_token')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);
