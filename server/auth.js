import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getDb } from './db.js';

let cachedSecret = null;

function getSecret() {
  if (cachedSecret) return cachedSecret;
  if (process.env.APP_SECRET) {
    cachedSecret = process.env.APP_SECRET;
    return cachedSecret;
  }
  const dataDir = process.env.DATA_DIR || path.resolve(process.cwd(), 'data');
  const secretFile = path.join(dataDir, '.app_secret');
  try {
    if (fs.existsSync(secretFile)) {
      cachedSecret = fs.readFileSync(secretFile, 'utf8').trim();
      if (cachedSecret) return cachedSecret;
    }
    fs.mkdirSync(dataDir, { recursive: true });
    cachedSecret = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretFile, cachedSecret, { mode: 0o600 });
  } catch {
    cachedSecret = 'strikebusters-ephemeral-dev-secret';
  }
  return cachedSecret;
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function signToken(payload, ttlSeconds = 60 * 60 * 24 * 30) {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const body = Buffer.from(JSON.stringify({ ...payload, exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', getSecret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  const expectedSig = crypto.createHmac('sha256', getSecret()).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function sanitizeUser(row) {
  if (!row) return null;
  const { password_hash: _ignored, ...safe } = row;
  return safe;
}

export async function authenticateUserFromToken(token) {
  const decoded = verifyToken(token);
  if (!decoded || !decoded.userId) return null;
  const db = getDb();
  const user = await db.get('SELECT * FROM users WHERE id = ? AND is_active = 1', decoded.userId);
  if (!user) return null;
  return sanitizeUser(user);
}

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const user = await authenticateUserFromToken(token);
  if (!user) {
    return res.status(401).json({ error: 'Unauthorized. Please sign in.' });
  }
  req.user = user;
  next();
}

export function requireLead(req, res, next) {
  if (!req.user || !['captain', 'admin'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Captain or Admin permission required.' });
  }
  next();
}

export function requireCaptain(req, res, next) {
  if (!req.user || req.user.role !== 'captain') {
    return res.status(403).json({ error: 'Only the Team Captain can set or modify the field.' });
  }
  next();
}
