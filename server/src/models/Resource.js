import mongoose from 'mongoose';
import { RESOURCE_TYPES } from '../constants/index.js';

const schema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 150 },
    description: { type: String, maxlength: 1000, default: '' },
    type: { type: String, enum: RESOURCE_TYPES, default: 'OTHER', index: true },
    category: { type: String, trim: true, maxlength: 60, index: true },
    url: { type: String, trim: true, maxlength: 500 },
    file: { name: String, url: String, publicId: String, objectKey: String, storageProvider: { type: String, enum: ['cloudinary', 'r2'], default: 'cloudinary' }, size: Number, mimeType: String, resourceType: { type: String, enum: ['image', 'raw', 'video'] }, authenticated: { type: Boolean, default: false } },
    tags: [{ type: String, trim: true, lowercase: true, maxlength: 30 }],
    pinned: { type: Boolean, default: false, index: true },
    // নির্দিষ্ট ক্লাসের Resource হলে ওই ক্লাসে উপস্থিতি ছাড়া API থেকেও কনটেন্ট পাওয়া যাবে না।
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'ClassSession', default: null, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

schema.index({ title: 'text', description: 'text', tags: 'text' });
schema.index({ pinned: -1, createdAt: -1 });

export default mongoose.model('Resource', schema);
