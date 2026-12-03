-- Charlie Rogers shop, where orders and enquiries come from.
-- Migration: 20261203090000_charlie-shop-attribution.sql
--
-- Brian has taken on monthly social media (December 2026). To show what it
-- sells, every order and enquiry now records how the customer found the site:
--
--   heard_about  their answer to "How did you hear about Charlie Rogers?"
--                (optional, one of a fixed list, see lib/shop/attribution.ts)
--   buy_reason   their answer to "What made you want to buy this?" (optional)
--   channel      the channel the visit is credited to, worked out from the
--                tagged link (utm_source) or the referring site
--   attribution  the first and latest tagged or referred visit, as recorded
--                by the browser: source, medium, campaign, content, referring
--                host, landing path, time. No personal data.
--
-- Written by the server through the service role after the order or enquiry
-- is saved, so nothing about placing an order changes, and a site deployed
-- before this migration runs simply records nothing. Read by admins through
-- the existing select policies. Adds columns only. Safe to run twice.

ALTER TABLE charlie_orders ADD COLUMN IF NOT EXISTS heard_about text;
ALTER TABLE charlie_orders ADD COLUMN IF NOT EXISTS buy_reason text;
ALTER TABLE charlie_orders ADD COLUMN IF NOT EXISTS channel text;
ALTER TABLE charlie_orders ADD COLUMN IF NOT EXISTS attribution jsonb;

ALTER TABLE charlie_enquiries ADD COLUMN IF NOT EXISTS heard_about text;
ALTER TABLE charlie_enquiries ADD COLUMN IF NOT EXISTS buy_reason text;
ALTER TABLE charlie_enquiries ADD COLUMN IF NOT EXISTS channel text;
ALTER TABLE charlie_enquiries ADD COLUMN IF NOT EXISTS attribution jsonb;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'charlie_orders_heard_about_check') THEN
    ALTER TABLE charlie_orders ADD CONSTRAINT charlie_orders_heard_about_check CHECK (
      heard_about IS NULL OR heard_about IN (
        'facebook', 'instagram', 'tiktok', 'linkedin', 'search',
        'word_of_mouth', 'gallery', 'book', 'press', 'other'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'charlie_orders_buy_reason_check') THEN
    ALTER TABLE charlie_orders ADD CONSTRAINT charlie_orders_buy_reason_check
      CHECK (buy_reason IS NULL OR char_length(buy_reason) <= 500);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'charlie_orders_channel_check') THEN
    ALTER TABLE charlie_orders ADD CONSTRAINT charlie_orders_channel_check CHECK (
      channel IS NULL OR channel IN (
        'facebook', 'instagram', 'tiktok', 'linkedin', 'social_other',
        'search', 'email', 'referral', 'direct'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'charlie_enquiries_heard_about_check') THEN
    ALTER TABLE charlie_enquiries ADD CONSTRAINT charlie_enquiries_heard_about_check CHECK (
      heard_about IS NULL OR heard_about IN (
        'facebook', 'instagram', 'tiktok', 'linkedin', 'search',
        'word_of_mouth', 'gallery', 'book', 'press', 'other'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'charlie_enquiries_buy_reason_check') THEN
    ALTER TABLE charlie_enquiries ADD CONSTRAINT charlie_enquiries_buy_reason_check
      CHECK (buy_reason IS NULL OR char_length(buy_reason) <= 500);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'charlie_enquiries_channel_check') THEN
    ALTER TABLE charlie_enquiries ADD CONSTRAINT charlie_enquiries_channel_check CHECK (
      channel IS NULL OR channel IN (
        'facebook', 'instagram', 'tiktok', 'linkedin', 'social_other',
        'search', 'email', 'referral', 'direct'));
  END IF;
END $$;

-- The insights page groups by month and channel.
CREATE INDEX IF NOT EXISTS idx_charlie_orders_channel_created ON charlie_orders (channel, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_charlie_enquiries_channel_created ON charlie_enquiries (channel, created_at DESC);
