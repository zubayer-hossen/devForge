import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 160 },
  description: { type: String, trim: true, maxlength: 1000, default: '' },
  dateKey: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/, index: true },
  startsAt: { type: Date, required: true },
  endsAt: { type: Date, required: true },
  status: { type: String, enum: ['SCHEDULED', 'OPEN', 'CLOSED'], default: 'SCHEDULED', index: true },
  attendanceCodeHash: { type: String, select: false },
  attendanceCodeExpiresAt: Date,
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });
schema.index({ dateKey: -1, startsAt: -1 });
export default mongoose.model('ClassSession', schema);
