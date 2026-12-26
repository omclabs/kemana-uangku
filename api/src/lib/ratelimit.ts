const LOGIN_WINDOW_SECONDS = 900;
const MAX_ATTEMPTS_PER_ADDRESS = 5;
// Higher than the per-address limit, so one address cannot lock a user out
// everywhere else.
const MAX_ATTEMPTS_PER_USERNAME = 30;

function attemptKeys(username: string, address: string): { addressKey: string; usernameKey: string } {
  return {
    addressKey: `address:${JSON.stringify([username, address])}`,
    usernameKey: `username:${username}`,
  };
}

async function countAttempt(db: D1Database, key: string): Promise<number> {
  const [, counted] = await db.batch<{ count: number }>([
    db.prepare('DELETE FROM login_attempts WHERE expires_at <= unixepoch()'),
    db.prepare(
      `INSERT INTO login_attempts (key, count, expires_at)
       VALUES (?, 1, unixepoch() + ?)
       ON CONFLICT (key) DO UPDATE SET count = count + 1
       RETURNING count`
    ).bind(key, LOGIN_WINDOW_SECONDS),
  ]);
  return counted.results[0].count;
}

// Counts the attempt before the password is checked, so parallel guesses
// cannot slip under the limit. A successful login clears the count.
export async function isLoginAllowed(db: D1Database, username: string, address: string): Promise<boolean> {
  const { addressKey, usernameKey } = attemptKeys(username, address);
  if (await countAttempt(db, addressKey) > MAX_ATTEMPTS_PER_ADDRESS) return false;
  return await countAttempt(db, usernameKey) <= MAX_ATTEMPTS_PER_USERNAME;
}

export async function clearLoginAttempts(db: D1Database, username: string, address: string): Promise<void> {
  const { addressKey, usernameKey } = attemptKeys(username, address);
  await db.prepare('DELETE FROM login_attempts WHERE key IN (?, ?)').bind(addressKey, usernameKey).run();
}
