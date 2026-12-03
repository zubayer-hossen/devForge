import path from 'node:path';
import { Resource, ClassSession, AttendanceRecord, VideoNote } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { escapeRegex, paginate, parsePagination } from '../utils/pagination.js';
import { randomToken } from '../utils/crypto.js';
import { Readable } from 'node:stream';
import { logActivity } from './activity.service.js';
import { uploadBuffer, deleteAsset } from './upload.service.js';
import { createVideoUploadUrl as createR2VideoUploadUrl, verifyR2VideoUpload, fetchR2Video, deleteR2Object } from './r2.service.js';

const isImage = (m) => Boolean(m?.startsWith('image/'));
const isVideo = (file) => Boolean(file?.mimeType?.startsWith('video/')) || /\.(mp4|webm|mov|m4v)$/i.test(file?.name || '');
const isStaff = (user) => ['SUPER_ADMIN', 'ADMIN'].includes(user?.role);

export async function createVideoUploadUrl(data) { return createR2VideoUploadUrl(data); }

async function storeFile(file) {
  const image = isImage(file.mimetype);
  const video = file.mimetype?.startsWith('video/');
  const resourceType = image ? 'image' : video ? 'video' : 'raw';
  const ext = path.extname(file.originalname).toLowerCase();
  const up = await uploadBuffer(file.buffer, {
    folder: 'devforge/resources', publicId: `${randomToken(8)}${image || video ? '' : ext}`, image, resourceType, authenticated: true,
  });
  return {
    name: file.originalname.replace(/[\u0000-\u001f]/g, '').slice(0, 120),
    url: up.url, publicId: up.publicId, storageProvider: 'cloudinary', size: file.size, mimeType: file.mimetype, resourceType, authenticated: true,
  };
}

export async function listResources(q, user) {
  const filter = {};
  const clauses = [];
  if (!isStaff(user)) {
    const attended = await AttendanceRecord.find({ user: user._id }).distinct('session');
    clauses.push({ $or: [{ session: null }, { session: { $in: attended } }] });
  }
  if (q.type) filter.type = q.type;
  if (q.category) filter.category = q.category;
  if (q.tag) filter.tags = q.tag;
  if (q.search) {
    const rx = new RegExp(escapeRegex(q.search), 'i');
    clauses.push({ $or: [{ title: rx }, { description: rx }, { tags: rx }] });
  }
  if (clauses.length) filter.$and = clauses;
  const result = await paginate(Resource, filter, parsePagination(q, { defaultLimit: 12 }), { sort: '-pinned -createdAt' });
  result.items = result.items.map((item) => {
    if (item.file?.url) {
      const video = isVideo(item.file);
      const safeFile = { ...item.file };
      delete safeFile.publicId;
      delete safeFile.resourceType;
      delete safeFile.authenticated; // never expose storage credentials or object keys to members
      delete safeFile.objectKey;
      delete safeFile.storageProvider;
      item.file = { ...safeFile, url: `/api/resources/${item._id}/content` };
      if (video) item.streamUrl = `/api/resources/${item._id}/content`;
    }
    return item;
  });
  return result;
}

export async function resourceMeta() {
  const [categories, tags] = await Promise.all([
    Resource.distinct('category', { category: { $ne: '' } }),
    Resource.aggregate([{ $unwind: '$tags' }, { $group: { _id: '$tags', n: { $sum: 1 } } }, { $sort: { n: -1, _id: 1 } }, { $limit: 30 }]),
  ]);
  return { categories: categories.sort((a, b) => a.localeCompare(b)), tags: tags.map((t) => t._id) };
}

export async function createResource(data, file, actor, req) {
  const isR2Video = Boolean(data.r2Upload);
  if (data.type === 'VIDEO' && !isR2Video && (!file || !file.mimetype?.startsWith('video/'))) throw AppError.badRequest('ভিডিও লেসনের জন্য R2-তে MP4/WebM upload করুন');
  if (!data.url && !file && !isR2Video) throw AppError.badRequest('একটি লিংক দিন অথবা ফাইল আপলোড করুন');
  const { removeFile, r2Upload, ...fields } = data;
  if (fields.session && !(await ClassSession.exists({ _id: fields.session }))) throw AppError.badRequest('নির্বাচিত ক্লাস সেশন পাওয়া যায়নি');
  if (fields.session && (!file && !isR2Video || fields.url)) throw AppError.badRequest('Attendance-locked Resource-এর জন্য ফাইল upload করুন; বাইরের link নিরাপদভাবে gate করা যায় না');
  const stored = isR2Video ? await verifyR2VideoUpload(r2Upload) : file ? await storeFile(file) : undefined;
  let resource;
  try {
    resource = await Resource.create({ ...fields, url: fields.url || undefined, file: stored, createdBy: actor._id });
  } catch (error) {
    if (stored?.storageProvider === 'r2') await deleteR2Object(stored.objectKey);
    throw error;
  }
  await logActivity({ actor: actor._id, action: 'RESOURCE_CREATED', targetType: 'Resource', targetId: resource._id, metadata: { title: resource.title }, req, isAudit: true });
  return resource.toObject();
}

export async function updateResource(id, data, file, actor, req) {
  const resource = await Resource.findById(id);
  if (!resource) throw AppError.notFound('রিসোর্স পাওয়া যায়নি');
  const { removeFile, r2Upload, ...fields } = data;
  if (fields.session && !(await ClassSession.exists({ _id: fields.session }))) throw AppError.badRequest('নির্বাচিত ক্লাস সেশন পাওয়া যায়নি');
  const willHaveFile = file || r2Upload || (resource.file?.url && !removeFile);
  if (fields.session && (fields.url || !willHaveFile)) throw AppError.badRequest('Attendance-locked Resource-এর জন্য ফাইল upload করুন; বাইরের link নিরাপদভাবে gate করা যায় না');
  if (fields.type === 'VIDEO' && !(r2Upload || file?.mimetype?.startsWith('video/') || (!removeFile && isVideo(resource.file)))) throw AppError.badRequest('ভিডিও লেসনের জন্য MP4/WebM ভিডিও ফাইল দিন');
  if (fields.type === 'VIDEO' && file && !file.mimetype?.startsWith('video/')) throw AppError.badRequest('শুধু ভিডিও ফাইল upload করুন');
  if (!fields.url && !willHaveFile) throw AppError.badRequest('একটি লিংক দিন অথবা ফাইল রাখুন');

  const oldFile = resource.file ? { ...(resource.file.toObject?.() || resource.file) } : null;
  let newR2File = null;
  if (r2Upload) { newR2File = await verifyR2VideoUpload(r2Upload); resource.file = newR2File; }
  else if (file) resource.file = await storeFile(file);
  else if (removeFile) resource.file = undefined;

  resource.set({ ...fields, url: fields.url || undefined });
  try { await resource.save(); }
  catch (error) { if (newR2File?.objectKey) await deleteR2Object(newR2File.objectKey); throw error; }
  if (oldFile && (r2Upload || file || removeFile)) {
    if (oldFile.storageProvider === 'r2' && oldFile.objectKey) await deleteR2Object(oldFile.objectKey);
    else if (oldFile.publicId) await deleteAsset(oldFile.publicId, isImage(oldFile.mimeType), oldFile.resourceType, oldFile.authenticated);
  }
  await logActivity({ actor: actor._id, action: 'RESOURCE_UPDATED', targetType: 'Resource', targetId: resource._id, metadata: { title: resource.title }, req, isAudit: true });
  return resource.toObject();
}

export async function deleteResource(id, actor, req) {
  const resource = await Resource.findById(id);
  if (!resource) throw AppError.notFound('রিসোর্স পাওয়া যায়নি');
  if (resource.file?.storageProvider === 'r2' && resource.file.objectKey) await deleteR2Object(resource.file.objectKey);
  else if (resource.file?.publicId) await deleteAsset(resource.file.publicId, isImage(resource.file.mimeType), resource.file.resourceType, resource.file.authenticated);
  await Resource.deleteOne({ _id: id });
  await logActivity({ actor: actor._id, action: 'RESOURCE_DELETED', metadata: { title: resource.title }, req, isAudit: true });
}


export async function assertResourceAccess(resource, user) {
  if (!resource) throw AppError.notFound('রিসোর্স পাওয়া যায়নি');
  if (!resource.session || isStaff(user)) return;
  const present = await AttendanceRecord.exists({ session: resource.session, user: user._id });
  if (!present) throw AppError.forbidden('এই ক্লাসের Resource দেখতে হলে Attendance-এ উপস্থিত থাকতে হবে');
}

export async function streamResource(id, user, req, res) {
  const resource = await Resource.findById(id).lean();
  await assertResourceAccess(resource, user);
  if (!resource.file?.url) throw AppError.notFound('এই রিসোর্সে কোনো ফাইল নেই');
  const headers = {};
  if (req.headers.range) headers.Range = req.headers.range;
  const upstream = resource.file.storageProvider === 'r2' && resource.file.objectKey
    ? await fetchR2Video(resource.file.objectKey, req.headers.range)
    : await fetch(resource.file.url, { headers, redirect: 'follow' });
  if (!upstream.ok && upstream.status !== 206) throw new AppError('ভিডিও/ফাইল সার্ভার থেকে আনা যাচ্ছে না', 502, 'RESOURCE_STREAM_FAILED');
  res.status(upstream.status);
  for (const key of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
    const value = upstream.headers.get(key);
    if (value) res.setHeader(key, value);
  }
  const video = isVideo(resource.file);
  res.setHeader('Content-Disposition', `${video ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(resource.file.name || 'devforge-resource')}`);
  res.setHeader('Cache-Control', 'private, no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  if (!upstream.body) return res.end();
  Readable.fromWeb(upstream.body).pipe(res);
}


export async function listVideoNotes(resourceId, user) {
  const resource = await Resource.findById(resourceId).lean();
  await assertResourceAccess(resource, user);
  return VideoNote.find({ resource: resourceId, user: user._id }).sort({ timestamp: 1, createdAt: 1 }).lean();
}

export async function createVideoNote(resourceId, data, user) {
  const resource = await Resource.findById(resourceId).lean();
  await assertResourceAccess(resource, user);
  return VideoNote.create({ resource: resourceId, user: user._id, timestamp: data.timestamp, content: data.content });
}

export async function deleteVideoNote(resourceId, noteId, user) {
  const result = await VideoNote.deleteOne({ _id: noteId, resource: resourceId, user: user._id });
  if (!result.deletedCount) throw AppError.notFound('নোট পাওয়া যায়নি');
}
