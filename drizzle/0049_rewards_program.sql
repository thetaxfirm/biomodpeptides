-- Rewards program ledger. Existing manual entries stay as adjustments that are usable now.
-- No settings, orders or points are changed; the program stays off until rewardsEnabled is set.
ALTER TABLE rewards ADD COLUMN kind TEXT NOT NULL DEFAULT 'adjust' CHECK(kind IN ('adjust','earn','redeem','return'));
--> statement-breakpoint
ALTER TABLE rewards ADD COLUMN order_id TEXT;
--> statement-breakpoint
-- Points count toward the balance from this time. NULL means from the entry's creation.
ALTER TABLE rewards ADD COLUMN available_at INTEGER CHECK(available_at IS NULL OR (typeof(available_at)='integer' AND available_at>=0));
--> statement-breakpoint
-- One earn, one redemption and one return per order, so retries never double-count.
CREATE UNIQUE INDEX IF NOT EXISTS rewards_order_kind ON rewards(order_id,kind) WHERE order_id IS NOT NULL;
