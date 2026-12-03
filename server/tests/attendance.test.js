import test from 'node:test';
import assert from 'node:assert/strict';
import { sha256 } from '../src/utils/crypto.js';
import { isWithinAttendanceWindow, isAttendanceCodeValid } from '../src/services/attendanceRules.js';

test('Attendance check-in only opens 15 minutes before start and closes at class end', () => {
  const start = new Date('2026-12-03T10:00:00+06:00');
  const end = new Date('2026-12-03T11:00:00+06:00');
  assert.equal(isWithinAttendanceWindow(start, end, start.getTime() - 15 * 60_000), true);
  assert.equal(isWithinAttendanceWindow(start, end, start.getTime() - 15 * 60_000 - 1), false);
  assert.equal(isWithinAttendanceWindow(start, end, end.getTime()), true);
  assert.equal(isWithinAttendanceWindow(start, end, end.getTime() + 1), false);
});

test('Attendance code must be six digits, hash-matched and unexpired', () => {
  const code = '042891';
  const hash = sha256(code);
  assert.equal(isAttendanceCodeValid(code, hash, Date.now() + 1000), true);
  assert.equal(isAttendanceCodeValid('042890', hash, Date.now() + 1000), false);
  assert.equal(isAttendanceCodeValid('42891', hash, Date.now() + 1000), false);
  assert.equal(isAttendanceCodeValid(code, hash, Date.now() - 1), false);
});
