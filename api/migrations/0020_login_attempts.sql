-- Login attempts per username and per username + address, so the login limit
-- works without extra Cloudflare setup.
CREATE TABLE login_attempts (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX idx_login_attempts_expires_at ON login_attempts(expires_at);
