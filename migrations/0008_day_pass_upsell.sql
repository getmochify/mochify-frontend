-- Day Pass to Seller upsell: one email per buyer, ever, the day their first
-- pass runs out, with what they paid for the pass taken off their first month.
-- See src/lib/server/dayPassUpsell.ts.
--
-- Apply with:
--   wrangler d1 execute mochify-auth --local  --file=migrations/0008_day_pass_upsell.sql
--   wrangler d1 execute mochify-auth --remote --file=migrations/0008_day_pass_upsell.sql
--
-- Apply BEFORE deploying the code that uses it. Every caller swallows its own
-- errors, so a missing table costs the upsell, never a Day Pass grant.

-- Keyed by lowercased email rather than user id: the row is written by the
-- order webhook, and a first-time buyer has no account yet at that point (the
-- pass is parked in pending_day_pass until the activation link creates one).
-- A natural key is also what makes it once per person: a second pass bought
-- later hits INSERT OR IGNORE and changes nothing.
CREATE TABLE IF NOT EXISTS day_pass_upsell (
  email          TEXT PRIMARY KEY,
  order_id       TEXT NOT NULL,
  -- What the pass cost, minor units, before tax (Polar's netAmount), and in
  -- which currency. The discount is sized from these.
  amount         INTEGER NOT NULL,
  currency       TEXT NOT NULL,
  -- Set when the pass is granted to an account. The conditional UPDATE that
  -- sets it is the claim: a second grant for the same buyer finds it set and
  -- does not mint a second code or send a second email.
  user_id        TEXT,
  claimed_at     INTEGER,
  -- Why nothing was sent, when nothing was (opted_out, ever_subscribed, ...).
  skip_reason    TEXT,
  basis_points   INTEGER,
  discount_id    TEXT,
  discount_code  TEXT,
  email_id       TEXT,
  send_at        INTEGER,
  converted_at   INTEGER,
  created_at     INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_day_pass_upsell_user ON day_pass_upsell(user_id);
CREATE INDEX IF NOT EXISTS idx_day_pass_upsell_code ON day_pass_upsell(discount_code);
