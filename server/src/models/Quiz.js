import mongoose from 'mongoose';

const optionSchema = new mongoose.Schema({ text: { type: String, required: true, trim: true, maxlength: 500 } }, { _id: true });
const questionSchema = new mongoose.Schema({
  prompt: { type: String, required: true, trim: true, maxlength: 3000 },
  type: { type: String, enum: ['MCQ', 'SHORT'], default: 'MCQ' },
  options: { type: [optionSchema], default: [] },
  correctOption: { type: mongoose.Schema.Types.ObjectId },
  acceptedAnswers: { type: [String], default: [] },
  points: { type: Number, min: 1, max: 100, default: 1 },
  explanation: { type: String, maxlength: 1500, default: '' },
}, { _id: true });
const schema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 180 },
  description: { type: String, maxlength: 3000, default: '' },
  instructions: { type: String, maxlength: 5000, default: '' },
  category: { type: String, maxlength: 80, default: 'General' },
  durationMinutes: { type: Number, min: 1, max: 240, default: 20 },
  maxAttempts: { type: Number, min: 1, max: 10, default: 1 },
  points: { type: Number, min: 0, max: 1000, default: 20 },
  shuffleQuestions: { type: Boolean, default: true },
  shuffleOptions: { type: Boolean, default: true },
  showAnswers: { type: Boolean, default: true },
  startsAt: Date,
  endsAt: Date,
  status: { type: String, enum: ['DRAFT', 'PUBLISHED', 'CLOSED'], default: 'DRAFT', index: true },
  questions: { type: [questionSchema], default: [] },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  publishedAt: Date,
}, { timestamps: true });
schema.index({ status: 1, startsAt: 1, endsAt: 1 });
export default mongoose.model('Quiz', schema);
