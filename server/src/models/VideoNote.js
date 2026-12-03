import mongoose from 'mongoose';
const schema = new mongoose.Schema({
  resource: { type: mongoose.Schema.Types.ObjectId, ref: 'Resource', required: true, index: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  timestamp: { type: Number, min: 0, max: 86400, required: true },
  content: { type: String, trim: true, minlength: 1, maxlength: 3000, required: true },
}, { timestamps: true });
schema.index({ resource: 1, user: 1, timestamp: 1 });
export default mongoose.model('VideoNote', schema);
