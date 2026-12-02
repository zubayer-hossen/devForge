import mongoose from 'mongoose';
const schema = new mongoose.Schema({
  quiz: { type: mongoose.Schema.Types.ObjectId, ref: 'Quiz', required: true, index: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  questionOrder: [{ type: mongoose.Schema.Types.ObjectId }],
  optionOrders: { type: mongoose.Schema.Types.Mixed, default: {} },
  answers: { type: mongoose.Schema.Types.Mixed, default: {} },
  startedAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true },
  submittedAt: Date,
  status: { type: String, enum: ['IN_PROGRESS', 'SUBMITTED', 'EXPIRED'], default: 'IN_PROGRESS', index: true },
  score: { type: Number, default: 0 },
  maxScore: { type: Number, default: 0 },
  awardedPoints: { type: Number, default: 0 },
  correctCount: { type: Number, default: 0 },
  totalQuestions: { type: Number, default: 0 },
  integrityEvents: [{ type: { type: String, maxlength: 40 }, at: Date, detail: { type: String, maxlength: 200 } }],
  ipHash: String,
}, { timestamps: true });
schema.index({ quiz: 1, user: 1, createdAt: -1 });
schema.index({ quiz: 1, user: 1, status: 1 });
schema.index({ quiz: 1, user: 1 }, { unique: true, partialFilterExpression: { status: 'IN_PROGRESS' } });
export default mongoose.model('QuizAttempt', schema);
