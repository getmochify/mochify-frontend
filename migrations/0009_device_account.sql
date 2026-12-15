-- One free allowance per browser: which accounts have been used on which
-- device. See src/lib/server/deviceAccounts.ts.
--
-- Apply with:
--   wrangler d1 execute mochify-auth --local  --file=migrations/0009_device_account.sql
--   wrangler d1 execute mochify-auth --remote --file=migrations/0009_device_account.sql
--
-- Apply BEFORE deploying the code that uses it. Every caller swallows its own
-- errors, so a missing table costs the check, never a signup or a sign-in.

-- device_id is the random `mochi_did` cookie, not a fingerprint. Rows are
-- written at signup and at every sign-in, so accounts made before this
-- shipped are linked the next time they sign in.
CREATE TABLE IF NOT EXISTS device_account (
  device_id  TEXT NOT NULL,
  user_id    TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (device_id, user_id)
);
