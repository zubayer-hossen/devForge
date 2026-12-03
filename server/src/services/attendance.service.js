import { ClassSession, AttendanceRecord, User } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { generateOtp, sha256 } from '../utils/crypto.js';
import { logActivity } from './activity.service.js';
import { isWithinAttendanceWindow, isAttendanceCodeValid } from './attendanceRules.js';

const CODE_TTL_MS = 5 * 60_000;
const presentRoles = ['SUPER_ADMIN', 'ADMIN', 'MODERATOR'];
const plain = (session) => {
  const value = session.toObject ? session.toObject() : session;
  delete value.attendanceCodeHash;
  delete value.__v;
  return value;
};

export async function adminList() {
  const sessions = await ClassSession.find().sort({ dateKey: -1, startsAt: -1 }).lean();
  const counts = await AttendanceRecord.aggregate([
    { $match: { session: { $in: sessions.map((s) => s._id) } } },
    { $group: { _id: '$session', present: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((x) => [String(x._id), x.present]));
  return sessions.map((s) => ({ ...s, presentCount: countMap.get(String(s._id)) || 0 }));
}

export async function createSession(data, user, req) {
  const startsAt = new Date(data.startsAt);
  const endsAt = new Date(data.endsAt);
  if (!Number.isFinite(startsAt.getTime()) || !Number.isFinite(endsAt.getTime()) || endsAt <= startsAt) {
    throw AppError.badRequest('ক্লাসের শেষ সময় শুরুর সময়ের পরে হতে হবে');
  }
  const session = await ClassSession.create({ ...data, startsAt, endsAt, createdBy: user._id });
  await logActivity({ actor: user._id, action: 'CLASS_SESSION_CREATED', targetType: 'ClassSession', targetId: session._id, metadata: { title: session.title }, req, isAudit: true });
  return plain(session);
}

export async function openSession(id, user, req) {
  const session = await ClassSession.findById(id);
  if (!session) throw AppError.notFound('ক্লাস সেশন পাওয়া যায়নি');
  if (session.status === 'CLOSED') throw AppError.conflict('বন্ধ করা সেশন আবার খোলা যাবে না');
  const code = generateOtp();
  const now = Date.now();
  const hardEnd = session.endsAt.getTime();
  if (hardEnd <= now) throw AppError.badRequest('ক্লাসের সময় শেষ হয়ে গেছে');
  const expiresAt = new Date(Math.min(now + CODE_TTL_MS, hardEnd));
  session.status = 'OPEN';
  session.attendanceCodeHash = sha256(code);
  session.attendanceCodeExpiresAt = expiresAt;
  await session.save();
  await logActivity({ actor: user._id, action: 'ATTENDANCE_CODE_ISSUED', targetType: 'ClassSession', targetId: session._id, req, isAudit: true });
  return { session: plain(session), code, expiresAt };
}

export async function closeSession(id, user, req) {
  const session = await ClassSession.findById(id);
  if (!session) throw AppError.notFound('ক্লাস সেশন পাওয়া যায়নি');
  session.status = 'CLOSED';
  session.attendanceCodeHash = undefined;
  session.attendanceCodeExpiresAt = undefined;
  await session.save();
  await logActivity({ actor: user._id, action: 'CLASS_SESSION_CLOSED', targetType: 'ClassSession', targetId: session._id, req, isAudit: true });
  return plain(session);
}

export async function attendanceRoster(id) {
  const session = await ClassSession.findById(id).lean();
  if (!session) throw AppError.notFound('ক্লাস সেশন পাওয়া যায়নি');
  const records = await AttendanceRecord.find({ session: id }).populate('user', 'fullName username email avatar').sort({ checkedInAt: 1 }).lean();
  return { session, records };
}

export async function memberSessions(user) {
  const records = await AttendanceRecord.find({ user: user._id }).select('session checkedInAt').lean();
  const recordMap = new Map(records.map((r) => [String(r.session), r]));
  const sessions = await ClassSession.find({ $or: [{ status: 'OPEN' }, { _id: { $in: records.map((r) => r.session) } }] })
    .select('title description dateKey startsAt endsAt status').sort({ dateKey: -1, startsAt: -1 }).limit(100).lean();
  return sessions.map((s) => ({ ...s, attended: recordMap.has(String(s._id)), checkedInAt: recordMap.get(String(s._id))?.checkedInAt || null }));
}

export async function checkIn(id, code, user, req) {
  const session = await ClassSession.findById(id).select('+attendanceCodeHash');
  if (!session || session.status !== 'OPEN') throw AppError.forbidden('এই ক্লাসে Attendance এখন খোলা নেই');
  const now = Date.now();
  if (!isWithinAttendanceWindow(session.startsAt, session.endsAt, now)) {
    throw AppError.forbidden('নির্ধারিত ক্লাস সময়ের বাইরে Attendance দেওয়া যাবে না');
  }
  if (!isAttendanceCodeValid(code, session.attendanceCodeHash, session.attendanceCodeExpiresAt, now)) {
    throw AppError.forbidden('Attendance code ভুল অথবা মেয়াদ শেষ। শিক্ষককে নতুন কোড দিতে বলুন।');
  }
  const existing = await AttendanceRecord.findOne({ session: id, user: user._id });
  if (existing) return { alreadyPresent: true, checkedInAt: existing.checkedInAt };
  let record;
  try {
    record = await AttendanceRecord.create({ session: id, user: user._id, method: 'CODE', ip: req.ip, userAgent: req.get('user-agent')?.slice(0, 300) });
  } catch (error) {
    if (error?.code === 11000) {
      const duplicate = await AttendanceRecord.findOne({ session: id, user: user._id });
      return { alreadyPresent: true, checkedInAt: duplicate?.checkedInAt };
    }
    throw error;
  }
  await logActivity({ actor: user._id, action: 'CLASS_ATTENDANCE_CHECKED_IN', targetType: 'ClassSession', targetId: id, metadata: { method: 'CODE' }, req, isAudit: true });
  return { alreadyPresent: false, checkedInAt: record.checkedInAt };
}

export async function markPresent(sessionId, userId, actor, req) {
  const session = await ClassSession.findById(sessionId);
  if (!session) throw AppError.notFound('ক্লাস সেশন পাওয়া যায়নি');
  const member = await User.findById(userId);
  if (!member || member.status !== 'APPROVED') throw AppError.notFound('অনুমোদিত সদস্য পাওয়া যায়নি');
  const record = await AttendanceRecord.findOneAndUpdate(
    { session: sessionId, user: userId },
    { $setOnInsert: { method: 'ADMIN', checkedInAt: new Date(), ip: req.ip, userAgent: req.get('user-agent')?.slice(0, 300) } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  await logActivity({ actor: actor._id, action: 'CLASS_ATTENDANCE_MARKED_BY_ADMIN', targetType: 'ClassSession', targetId: sessionId, metadata: { memberId: String(userId) }, req, isAudit: true });
  return record;
}

export const isStaff = (user) => presentRoles.includes(user?.role);
