import mongoose from 'mongoose';
const schema = new mongoose.Schema({
  session: { type: mongoose.Schema.Types.ObjectId, ref: 'ClassSession', required: true, index: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  checkedInAt: { type: Date, default: Date.now },
  method: { type: String, enum: ['CODE', 'ADMIN'], default: 'CODE' },
  ip: { type: String, maxlength: 80 },
  userAgent: { type: String, maxlength: 300 },
}, { timestamps: true });
schema.index({ session: 1, user: 1 }, { unique: true });
export default mongoose.model('AttendanceRecord', schema);
