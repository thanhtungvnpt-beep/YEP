import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import type { UserRole } from '../src/types/index.ts';

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

export interface CredentialRecord {
  salt: string;
  hash: string;
}

export interface SessionPayload {
  role: UserRole;
  displayName: string;
  iat: number;
  exp: number;
}

export interface AuthenticatedRequest extends Request {
  user?: SessionPayload;
}

export function hashPassword(password: string): CredentialRecord {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

export function verifyPassword(password: string, record: CredentialRecord): boolean {
  const derived = crypto.scryptSync(password, record.salt, 64);
  const stored = Buffer.from(record.hash, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

export function verifyPlainPasscodeConstantTime(input: string, expected: string): boolean {
  const a = Buffer.from(crypto.createHash('sha256').update(input).digest());
  const b = Buffer.from(crypto.createHash('sha256').update(expected).digest());
  return crypto.timingSafeEqual(a, b);
}

export function signSessionToken(role: UserRole, displayName: string): string {
  const now = Date.now();
  const payload: SessionPayload = {
    role,
    displayName,
    iat: now,
    exp: now + 1000 * 60 * 60 * 12, // 12 hours
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    if (!['ADMIN', 'OPERATOR', 'DISPLAY'].includes(parsed.role)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function requireRoles(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Vui lòng đăng nhập để thực hiện thao tác này.' });
      return;
    }
    const token = authHeader.slice(7).trim();
    const session = verifySessionToken(token);
    if (!session) {
      res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
      return;
    }
    if (!allowedRoles.includes(session.role)) {
      res.status(403).json({
        error: `Tài khoản quyền ${session.role} không được phép thực hiện thao tác này.`,
      });
      return;
    }
    req.user = session;
    next();
  };
}
