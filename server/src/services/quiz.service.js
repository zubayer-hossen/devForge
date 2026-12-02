import { Quiz, QuizAttempt } from '../models/index.js';
import { awardPoints } from './points.service.js';
import { AppError } from '../utils/AppError.js';

const fail = (message, status = 400, code = 'QUIZ_ERROR') => new AppError(message, status, code);
const plainQuestion = (q, optionOrders = {}) => {
  const options = [...(q.options || [])];
  const ordered = optionOrders[String(q._id)] || options.map(o => String(o._id));
  return { _id: String(q._id), prompt: q.prompt, type: q.type, points: q.points,
    options: ordered.map(id => options.find(o => String(o._id) === id)).filter(Boolean).map(o => ({ _id: String(o._id), text: o.text })) };
};
const shuffled = (arr) => [...arr].sort(() => Math.random() - 0.5);
const active = (q) => q.status === 'PUBLISHED' && (!q.startsAt || q.startsAt <= new Date()) && (!q.endsAt || q.endsAt > new Date());

export async function adminList() {
  const items = await Quiz.find().sort({ createdAt: -1 }).lean();
  const ids = items.map(x => x._id);
  const stats = await QuizAttempt.aggregate([{ $match: { quiz: { $in: ids }, status: { $in: ['SUBMITTED','EXPIRED'] } } }, { $group: { _id: '$quiz', attempts: { $sum: 1 }, avg: { $avg: '$score' } } }]);
  const map = new Map(stats.map(s => [String(s._id), s]));
  return items.map(q => ({ ...q, stats: map.get(String(q._id)) || { attempts: 0, avg: 0 } }));
}
export async function createQuiz(data, user) {
  if (!Array.isArray(data.questions) || !data.questions.length) throw fail('কমপক্ষে একটি প্রশ্ন যোগ করুন');
  if (data.startsAt && data.endsAt && new Date(data.endsAt) <= new Date(data.startsAt)) throw fail('শেষের সময় শুরুর সময়ের পরে হতে হবে');
  for (const q of data.questions) {
    if (q.type === 'MCQ' && (q.options?.length < 2 || (!Number.isInteger(q.correctIndex) || q.correctIndex < 0 || q.correctIndex >= q.options.length))) throw fail('প্রতিটি MCQ প্রশ্নে কমপক্ষে ২টি অপশন এবং সঠিক উত্তর নির্বাচন করুন');
    if (q.type === 'SHORT' && !q.acceptedAnswers?.length) throw fail('Short answer প্রশ্নে অন্তত একটি গ্রহণযোগ্য উত্তর দিন');
  }
  const payload = { ...data, createdBy: user._id, questions: data.questions };
  const quiz = new Quiz(payload);
  quiz.questions.forEach((q, i) => { if (data.questions[i].type === 'MCQ') q.correctOption = q.options[data.questions[i].correctIndex]?._id; });
  return quiz.save();
}
export async function updateQuiz(id, data) {
  const quiz = await Quiz.findById(id);
  if (!quiz) throw AppError.notFound('কুইজ পাওয়া যায়নি');
  if (await QuizAttempt.exists({ quiz: id, status: 'IN_PROGRESS' })) throw fail('কেউ পরীক্ষা দিচ্ছে; এই মুহূর্তে সম্পাদনা করা যাবে না', 409);
  if (data.startsAt && data.endsAt && new Date(data.endsAt) <= new Date(data.startsAt)) throw fail('শেষের সময় শুরুর সময়ের পরে হতে হবে');
  Object.assign(quiz, data);
  if (data.questions) quiz.questions.forEach((q, i) => { if (data.questions[i]?.type === 'MCQ') q.correctOption = q.options[data.questions[i].correctIndex]?._id; });
  await quiz.save();
  return quiz;
}
export async function publishQuiz(id, status) {
  if (!['DRAFT','PUBLISHED','CLOSED'].includes(status)) throw fail('সঠিক status দিন');
  const quiz = await Quiz.findById(id);
  if (!quiz) throw AppError.notFound('কুইজ পাওয়া যায়নি');
  if (status === 'PUBLISHED' && !quiz.questions.length) throw fail('প্রশ্ন ছাড়া কুইজ প্রকাশ করা যাবে না');
  quiz.status = status;
  quiz.publishedAt = status === 'PUBLISHED' ? new Date() : quiz.publishedAt;
  await quiz.save();
  return quiz;
}
export async function memberList(user) {
  const quizzes = await Quiz.find({ status: 'PUBLISHED' }).select('title description category durationMinutes points startsAt endsAt questions maxAttempts').sort({ startsAt: 1 }).lean();
  const ids = quizzes.map(q => q._id);
  const attempts = await QuizAttempt.find({ quiz: { $in: ids }, user: user._id }).sort({ createdAt: -1 }).lean();
  return quizzes.map(q => {
    const mine = attempts.filter(a => String(a.quiz) === String(q._id));
    const inProgress = mine.some(a => a.status === 'IN_PROGRESS');
    return { _id: q._id, title: q.title, description: q.description, category: q.category, durationMinutes: q.durationMinutes, points: q.points, startsAt: q.startsAt, endsAt: q.endsAt, totalQuestions: q.questions.length, attemptsUsed: mine.length, maxAttempts: q.maxAttempts, bestScore: Math.max(0, ...mine.map(a => a.score)), canStart: active(q) && (inProgress || mine.length < q.maxAttempts) };
  });
}
export async function startAttempt(id, user) {
  const quiz = await Quiz.findById(id);
  if (!quiz || !active(quiz)) throw fail('এই কুইজটি এখন অংশগ্রহণের জন্য উপলভ্য নয়', 404);
  const existing = await QuizAttempt.findOne({ quiz: id, user: user._id, status: 'IN_PROGRESS' });
  if (existing) return attemptPayload(existing, quiz);
  const used = await QuizAttempt.countDocuments({ quiz: id, user: user._id });
  if (used >= quiz.maxAttempts) throw fail('আপনার সর্বোচ্চ attempt শেষ');
  const qs = quiz.shuffleQuestions ? shuffled(quiz.questions) : [...quiz.questions];
  const optionOrders = {};
  for (const q of qs) optionOrders[String(q._id)] = (quiz.shuffleOptions && q.type === 'MCQ') ? shuffled(q.options).map(o => String(o._id)) : q.options.map(o => String(o._id));
  const startedAt = new Date();
  const attempt = await QuizAttempt.create({ quiz: id, user: user._id, questionOrder: qs.map(q => q._id), optionOrders, startedAt, expiresAt: new Date(startedAt.getTime() + quiz.durationMinutes * 60000), maxScore: quiz.questions.reduce((s,q)=>s+q.points,0), totalQuestions: quiz.questions.length });
  return attemptPayload(attempt, quiz);
}
function attemptPayload(attempt, quiz) {
  return { attemptId: attempt._id, quiz: { _id: quiz._id, title: quiz.title, instructions: quiz.instructions, durationMinutes: quiz.durationMinutes }, startedAt: attempt.startedAt, expiresAt: attempt.expiresAt, serverNow: new Date(), questions: attempt.questionOrder.map(id => plainQuestion(quiz.questions.id(id), attempt.optionOrders)).filter(Boolean), answers: attempt.answers || {} };
}
export async function logIntegrity(id, user, event = {}) {
  const attempt = await QuizAttempt.findOne({ _id: id, user: user._id, status: 'IN_PROGRESS' });
  if (!attempt) return null;
  const allowed = ['TAB_HIDDEN','COPY_ATTEMPT','PASTE_ATTEMPT','CONTEXT_MENU','FULLSCREEN_EXIT','WINDOW_BLUR'];
  if (!allowed.includes(event.type)) return null;
  if (attempt.integrityEvents.length < 100) {
    attempt.integrityEvents.push({ type: event.type, at: new Date(), detail: String(event.detail || '').slice(0,200) });
    await attempt.save();
  }
  return { events: attempt.integrityEvents.length };
}
export async function submitAttempt(id, user, answers = {}) {
  const attempt = await QuizAttempt.findOne({ _id: id, user: user._id, status: 'IN_PROGRESS' });
  if (!attempt) throw fail('চলমান attempt পাওয়া যায়নি', 404);
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) answers = {};
  const quiz = await Quiz.findById(attempt.quiz);
  if (!quiz) throw AppError.notFound('কুইজ পাওয়া যায়নি');
  const expired = Date.now() > attempt.expiresAt.getTime();
  const safeAnswers = {};
  let score = 0, correctCount = 0;
  for (const qid of attempt.questionOrder) {
    const q = quiz.questions.id(qid);
    if (!q) continue;
    const raw = answers[String(qid)];
    let correct = false;
    if (!expired && q.type === 'MCQ') correct = String(raw || '') === String(q.correctOption);
    if (!expired && q.type === 'SHORT') correct = q.acceptedAnswers.some(a => a.trim().toLowerCase() === String(raw || '').trim().toLowerCase());
    if (raw !== undefined && raw !== null) safeAnswers[String(qid)] = String(raw).slice(0, 2000);
    if (correct) { score += q.points; correctCount++; }
  }
  const points = attempt.maxScore ? Math.floor((score / attempt.maxScore) * quiz.points) : 0;
  attempt.answers = safeAnswers;
  attempt.score = score;
  attempt.awardedPoints = points;
  attempt.correctCount = correctCount;
  attempt.submittedAt = new Date();
  attempt.status = expired ? 'EXPIRED' : 'SUBMITTED';
  await attempt.save();
  if (points > 0) await awardPoints({ userId: user._id, amount: points, reason: 'QUIZ_COMPLETION', sourceKey: `quiz:${attempt._id}`, note: `Quiz: ${quiz.title}` });
  const integrityWarnings = attempt.integrityEvents.length;
  return { score, maxScore: attempt.maxScore, correctCount, totalQuestions: attempt.totalQuestions, awardedPoints: points, expired, integrityWarnings, showAnswers: quiz.showAnswers, review: quiz.showAnswers ? quiz.questions.filter(q => attempt.questionOrder.some(id => String(id) === String(q._id))).map(q => ({ prompt: q.prompt, type: q.type, correctOption: q.correctOption, acceptedAnswers: q.acceptedAnswers, explanation: q.explanation })) : [] };
}
export async function quizLeaderboard(id) {
  const quiz = await Quiz.findById(id).select('title');
  if (!quiz) throw AppError.notFound('কুইজ পাওয়া যায়নি');
  const rows = await QuizAttempt.aggregate([
    { $match: { quiz: quiz._id, status: { $in: ['SUBMITTED','EXPIRED'] } } },
    { $sort: { score: -1, submittedAt: 1 } },
    { $group: { _id: '$user', score: { $first: '$score' }, maxScore: { $first: '$maxScore' }, submittedAt: { $first: '$submittedAt' }, awardedPoints: { $first: '$awardedPoints' } } },
    { $sort: { score: -1, submittedAt: 1 } }, { $limit: 100 },
  ]);
  const { User } = await import('../models/index.js');
  const users = await User.find({ _id: { $in: rows.map(r => r._id) } }).select('fullName username avatar').lean();
  const map = new Map(users.map(u => [String(u._id), u]));
  return { title: quiz.title, entries: rows.filter(r => map.has(String(r._id))).map((r,i) => ({ rank: i+1, user: map.get(String(r._id)), ...r, _id: undefined })) };
}
export async function myAttempts(user) {
  const rows = await QuizAttempt.find({ user: user._id, status: { $ne: 'IN_PROGRESS' } }).populate('quiz','title category').sort({ submittedAt: -1 }).limit(50).lean();
  return rows.map(a => ({ _id: a._id, quiz: a.quiz, score: a.score, maxScore: a.maxScore, awardedPoints: a.awardedPoints, correctCount: a.correctCount, totalQuestions: a.totalQuestions, submittedAt: a.submittedAt, integrityEvents: a.integrityEvents.length }));
}
