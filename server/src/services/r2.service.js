import crypto from 'node:crypto';
import { env, services } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

const MAX_VIDEO_BYTES = 200 * 1024 * 1024;
const ALLOWED_VIDEO_TYPES = new Set(['video/mp4', 'video/webm']);
const safeEncode = (value) => encodeURIComponent(value).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');
const hmac = (key, value, encoding) => crypto.createHmac('sha256', key).update(value).digest(encoding);

export function assertR2Configured() {
  if (!services.r2()) throw new AppError('Cloudflare R2 কনফিগার করা নেই। Server .env-এ R2 credentials দিন।', 503, 'R2_NOT_CONFIGURED');
}

function r2Host() {
  return `${env.r2.bucket}.${env.r2.accountId}.r2.cloudflarestorage.com`;
}
function canonicalPath(key) {
  return `/${String(key).split('/').map(safeEncode).join('/')}`;
}
function signKey(date) {
  const dateKey = hmac(`AWS4${env.r2.secretAccessKey}`, date);
  const regionKey = hmac(dateKey, 'auto');
  const serviceKey = hmac(regionKey, 's3');
  return hmac(serviceKey, 'aws4_request');
}

export function createR2PresignedUrl(method, key, { expiresIn = 300, contentType } = {}) {
  assertR2Configured();
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const date = amzDate.slice(0, 8);
  const scope = `${date}/auto/s3/aws4_request`;
  const host = r2Host();
  const signedHeaders = contentType ? 'content-type;host' : 'host';
  const params = {
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${env.r2.accessKeyId}/${scope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(expiresIn),
    'X-Amz-SignedHeaders': signedHeaders,
  };
  const canonicalQuery = Object.entries(params).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => `${safeEncode(k)}=${safeEncode(v)}`).join('&');
  const canonicalHeaders = contentType ? `content-type:${contentType.trim()}\nhost:${host}\n` : `host:${host}\n`;
  const canonicalRequest = [method.toUpperCase(), canonicalPath(key), canonicalQuery, canonicalHeaders, signedHeaders, 'UNSIGNED-PAYLOAD'].join('\n');
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256(canonicalRequest)].join('\n');
  const signature = hmac(signKey(date), stringToSign, 'hex');
  return `https://${host}${canonicalPath(key)}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

export function createVideoUploadUrl({ filename, contentType, size }) {
  assertR2Configured();
  if (!ALLOWED_VIDEO_TYPES.has(contentType)) throw AppError.badRequest('শুধু MP4 অথবা WebM ভিডিও অনুমোদিত');
  if (!Number.isInteger(size) || size < 1 || size > MAX_VIDEO_BYTES) throw AppError.badRequest('ভিডিওর সর্বোচ্চ সাইজ ২০০ MB');
  const cleanName = String(filename || 'lesson-video').replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100) || 'lesson-video';
  const key = `resources/videos/${crypto.randomUUID()}-${cleanName}`;
  return {
    objectKey: key,
    contentType,
    uploadUrl: createR2PresignedUrl('PUT', key, { expiresIn: 900, contentType }),
    expiresIn: 900,
    maxBytes: MAX_VIDEO_BYTES,
  };
}

export async function verifyR2VideoUpload({ objectKey, filename, contentType, size }) {
  assertR2Configured();
  if (typeof objectKey !== 'string' || !objectKey.startsWith('resources/videos/') || objectKey.includes('..')) throw AppError.badRequest('R2 object key সঠিক নয়');
  if (!ALLOWED_VIDEO_TYPES.has(contentType) || !Number.isInteger(size) || size < 1 || size > MAX_VIDEO_BYTES) throw AppError.badRequest('ভিডিওর তথ্য সঠিক নয় অথবা ২০০ MB সীমা অতিক্রম করেছে');
  const url = createR2PresignedUrl('HEAD', objectKey, { expiresIn: 60 });
  const response = await fetch(url, { method: 'HEAD' });
  if (!response.ok) throw AppError.badRequest('R2-তে ভিডিও upload সম্পন্ন হয়নি; আবার upload করুন');
  const actualSize = Number(response.headers.get('content-length') || 0);
  const actualType = (response.headers.get('content-type') || '').split(';')[0].trim();
  if (actualSize !== size || actualType !== contentType) throw AppError.badRequest('R2 upload-এর size বা content type মিলছে না');

  // Check the actual container signature, not only the browser-supplied MIME type.
  const sampleUrl = createR2PresignedUrl('GET', objectKey, { expiresIn: 60 });
  const sampleResponse = await fetch(sampleUrl, { headers: { Range: 'bytes=0-31' } });
  if (!sampleResponse.ok && sampleResponse.status !== 206) throw AppError.badRequest('ভিডিও ফাইল যাচাই করা যায়নি');
  const sample = Buffer.from(await sampleResponse.arrayBuffer());
  const isMp4 = contentType === 'video/mp4' && sample.length >= 8 && sample.toString('ascii', 4, 8) === 'ftyp';
  const isWebm = contentType === 'video/webm' && sample.length >= 4 && sample.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  if (!isMp4 && !isWebm) throw AppError.badRequest('ফাইলটি সঠিক MP4 অথবা WebM ভিডিও নয়');
  return {
    name: String(filename || 'lesson-video').replace(/[\u0000-\u001f]/g, '').slice(0, 120),
    url: `r2://${objectKey}`,
    objectKey,
    storageProvider: 'r2',
    size: actualSize,
    mimeType: actualType,
    resourceType: 'video',
    authenticated: true,
  };
}

export async function fetchR2Video(objectKey, rangeHeader) {
  const url = createR2PresignedUrl('GET', objectKey, { expiresIn: 300 });
  const headers = rangeHeader ? { Range: rangeHeader } : {};
  const response = await fetch(url, { headers, redirect: 'error' });
  if (!response.ok && response.status !== 206) throw new AppError('Cloudflare R2 থেকে ভিডিও আনা যাচ্ছে না', 502, 'R2_STREAM_FAILED');
  return response;
}

export async function deleteR2Object(objectKey) {
  if (!objectKey || !services.r2()) return;
  try {
    const url = createR2PresignedUrl('DELETE', objectKey, { expiresIn: 60 });
    const response = await fetch(url, { method: 'DELETE' });
    if (!response.ok && response.status !== 404) console.error('R2 object delete failed:', response.status);
  } catch (error) {
    console.error('R2 object delete failed:', error.message);
  }
}
