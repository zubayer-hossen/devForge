import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import * as c from '../controllers/attendance.controller.js';
import { authenticate, requireApproved, requireAdmin } from '../middlewares/auth.js';
import { z } from 'zod';
import { validate } from '../middlewares/validate.js';
import { objectId } from '../utils/validators.js';
const r = Router();
const checkinLimiter = rateLimit({ windowMs: 10 * 60_000, max: 8, standardHeaders: true, legacyHeaders: false, message: { success: false, code: 'TOO_MANY_ATTEMPTS', message: 'অনেকবার ভুল কোড দিয়েছেন। কিছুক্ষণ পরে চেষ্টা করুন।' } });
const idSchema = z.object({ id: objectId });
const markSchema = z.object({ id: objectId, userId: objectId });
const createSchema = z.object({
  title: z.string().trim().min(3).max(160), description: z.string().trim().max(1000).default(''),
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), startsAt: z.coerce.date(), endsAt: z.coerce.date(),
});
const checkSchema = z.object({ code: z.string().regex(/^\d{6}$/) });
r.use(authenticate, requireApproved);
r.get('/sessions', c.memberList);
r.post('/sessions/:id/check-in', checkinLimiter, validate(idSchema, 'params'), validate(checkSchema), c.checkIn);
export const adminAttendanceRouter = Router();
adminAttendanceRouter.use(authenticate, requireApproved, requireAdmin);
adminAttendanceRouter.get('/sessions', c.adminList);
adminAttendanceRouter.post('/sessions', validate(createSchema), c.create);
adminAttendanceRouter.post('/sessions/:id/open', validate(idSchema, 'params'), c.open);
adminAttendanceRouter.post('/sessions/:id/close', validate(idSchema, 'params'), c.close);
adminAttendanceRouter.get('/sessions/:id/roster', validate(idSchema, 'params'), c.roster);
adminAttendanceRouter.post('/sessions/:id/members/:userId/present', validate(markSchema, 'params'), c.markPresent);
export default r;
