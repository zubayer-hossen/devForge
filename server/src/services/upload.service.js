import cloudinary from '../config/cloudinary.js';
import { services } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

export function assertUploadsConfigured() {
  if (!services.cloudinary()) {
    throw new AppError('ফাইল আপলোড এখনো কনফিগার করা হয়নি (Cloudinary-র তথ্য .env-এ দিন)', 503, 'UPLOAD_NOT_CONFIGURED');
  }
}

export function uploadBuffer(buffer, { folder, publicId, image = true, resourceType, authenticated = false, transformation } = {}) {
  assertUploadsConfigured();
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder, public_id: publicId, overwrite: true, invalidate: true,
        resource_type: resourceType || (image ? 'image' : 'raw'),
        ...(authenticated ? { type: 'authenticated' } : {}), ...(transformation ? { transformation } : {}),
      },
      (err, res) => {
        if (err || !res) {
          console.error('Cloudinary আপলোড ত্রুটি:', err?.message);
          return reject(new AppError('ফাইল আপলোড ব্যর্থ হয়েছে, আবার চেষ্টা করুন', 502, 'UPLOAD_FAILED'));
        }
        const url = authenticated
          ? cloudinary.url(res.public_id, { resource_type: resourceType || (image ? 'image' : 'raw'), type: 'authenticated', sign_url: true, secure: true, format: res.format })
          : res.secure_url;
        resolve({ url, publicId: res.public_id, size: res.bytes });
      }
    );
    stream.end(buffer);
  });
}

// মুছতে ব্যর্থ হলে মূল কাজ আটকায় না
export async function deleteAsset(publicId, image = true, resourceType, authenticated = false) {
  if (!publicId || !services.cloudinary()) return;
  try {
    await cloudinary.uploader.destroy(publicId, { resource_type: resourceType || (image ? 'image' : 'raw'), ...(authenticated ? { type: 'authenticated' } : {}), invalidate: true });
  } catch (e) {
    console.error('Cloudinary মুছতে ব্যর্থ:', e.message);
  }
}
