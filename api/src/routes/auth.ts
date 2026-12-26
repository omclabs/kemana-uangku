import { Hono } from 'hono';
import bcrypt from 'bcryptjs';
import type { Bindings } from '../middleware/auth';
import { authLogin } from '../lib/validation';
import { assertRequiredBindings, isDefaultAdminPasswordHash } from '../lib/security';
import { hashToken, newSessionToken, SESSION_TTL_SECONDS } from '../lib/session';
import { clearLoginAttempts, isLoginAllowed } from '../lib/ratelimit';

const app = new Hono<{ Bindings: Bindings }>();

type UserAuthRow = {
  id: string;
  username: string;
  role: 'admin' | 'user' | 'reimbursement';
  password_hash: string;
  is_active: number;
};

app.post('/login', async (c) => {
  assertRequiredBindings(c.env);

  const body = authLogin.parse(await c.req.json());

  const address = c.req.header('CF-Connecting-IP') ?? 'unknown';
  if (!(await isLoginAllowed(c.env.DB, body.username, address))) {
    return c.json({ error: 'Too many login attempts, try again later' }, 429);
  }

  const row = await c.env.DB.prepare(
    'SELECT id, username, role, password_hash, is_active FROM users WHERE username = ?'
  )
    .bind(body.username)
    .first<UserAuthRow>();

  if (!row || row.is_active === 0) {
    return c.json({ error: 'Invalid credentials' }, 401);
  }

  const valid = await bcrypt.compare(body.password, row.password_hash);

  if (!valid) {
    return c.json({ error: 'Invalid credentials' }, 401);
  }

  await clearLoginAttempts(c.env.DB, body.username, address);

  const mustChangePassword =
    row.role === 'admin' && row.id === 'user-admin' && isDefaultAdminPasswordHash(row.password_hash);

  const token = newSessionToken();
  const tokenHash = await hashToken(token);
  const sessionId = crypto.randomUUID();
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const { results: accessRows } = await c.env.DB.prepare(
    `SELECT ua.account_id
     FROM user_account_access ua
     JOIN accounts a ON a.id = ua.account_id
     WHERE ua.user_id = ?
       AND a.type = 'credit_card'
       AND a.is_active = 1
     ORDER BY a.name COLLATE NOCASE ASC`
  )
    .bind(row.id)
    .all<{ account_id: string }>();

  await c.env.DB.prepare(
    `INSERT INTO sessions (id, user_id, token_hash, expires_at)
     VALUES (?, ?, ?, ?)`
  )
    .bind(sessionId, row.id, tokenHash, expiresAt)
    .run();

  return c.json({
    token,
    must_change_password: mustChangePassword,
    user: {
      id: row.id,
      username: row.username,
      role: row.role,
      assigned_account_ids: row.role === 'reimbursement'
        ? (accessRows ?? []).map((access) => access.account_id)
        : [],
    },
  }, 200);
});

app.post('/logout', async (c) => {
  assertRequiredBindings(c.env);

  const authHeader = c.req.header('Authorization');
  const [scheme, token] = authHeader?.split(' ') ?? [];

  if (scheme !== 'Bearer' || !token) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  const tokenHash = await hashToken(token);

  await c.env.DB.prepare('UPDATE sessions SET is_active = 0 WHERE token_hash = ?')
    .bind(tokenHash)
    .run();

  return c.json({ success: true }, 200);
});

export default app;
