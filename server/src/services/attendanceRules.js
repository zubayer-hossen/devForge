import { sha256, safeEqualHex } from '../utils/crypto.js';

export function isWithinAttendanceWindow(startsAt, endsAt, now = Date.now()) {
  const start = new Date(startsAt).getTime();
  const end = new Date(endsAt).getTime();
  return Number.isFinite(start) && Number.isFinite(end) && end > start && now >= start - 15 * 60_000 && now <= end;
}

export function isAttendanceCodeValid(code, codeHash, expiresAt, now = Date.now()) {
  if (!/^\d{6}$/.test(String(code || '')) || !codeHash || !expiresAt) return false;
  if (new Date(expiresAt).getTime() <= now) return false;
  return safeEqualHex(sha256(code), codeHash);
}
