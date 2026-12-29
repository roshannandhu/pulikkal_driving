-- D-134 (docs/03 section 3.9, docs/06 BR-WA-65): a `payment_received` message carries the receipt PDF.
-- The PDF is not stored: these two columns only say which payment's receipt the gateway fetches through
-- EP-GW-05 when it sends the row. Both are set together by enqueue(), or both are NULL. No row changes.
ALTER TABLE wa_outbox ADD COLUMN attachment_kind TEXT CHECK (attachment_kind IN ('receipt'));
ALTER TABLE wa_outbox ADD COLUMN payment_uid TEXT;
