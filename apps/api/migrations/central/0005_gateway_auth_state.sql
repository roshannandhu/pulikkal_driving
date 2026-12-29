-- Central migration 0005: the gateway's WhatsApp login keys, mirrored for a host with no
-- lasting disk (D-128). `value` is ciphertext made in the gateway; the Worker never has the key.

CREATE TABLE gateway_auth_state (
  sender_id  INTEGER NOT NULL REFERENCES wa_senders(id) ON DELETE CASCADE,
  type       TEXT    NOT NULL,
  id         TEXT    NOT NULL,
  value      TEXT    NOT NULL,
  updated_at TEXT    NOT NULL,
  PRIMARY KEY (sender_id, type, id)
);
