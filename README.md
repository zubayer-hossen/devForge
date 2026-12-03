# DevForge
Learn Together. Build Together. Grow Together.

Project is being built in phases. Completed: Phase 1 (architecture), Phase 2 (backend foundation and models), Phase 3 (authentication and email), Phase 4 (Tailwind design system and public pages), Phase 5 (admin dashboard), Phase 6 (member dashboard and uploads), Phase 7 (tasks and groups), Phase 8 (submissions and review), Phase 9 (resources and announcements), Phase 10 (forum), Phase 11 (leaderboard, gamification, notifications).


## Smart Examination & Email Deliverability

- Admin panel: **Smart Quiz** (`/admin/quizzes`) to create, publish, and close exams.
- Member dashboard: **Smart Quiz Arena** (`/dashboard/quizzes`) for timed attempts, result points, and quiz ranking.
- Quiz completion points are recorded through the existing point ledger and contribute to the existing overall leaderboard.
- Anti-cheat controls include server-authoritative expiry, shuffled questions/options, and client-side tab/copy/paste/context-menu event logging. They deter and record suspicious activity; they cannot prevent AI use on a separate device or another browser.
- Email Inbox/Spam setup: follow [`EMAIL_DELIVERABILITY.md`](./EMAIL_DELIVERABILITY.md). DNS authentication must be completed in your domain provider and Brevo; application code alone cannot force Gmail Primary placement.

Install dependencies with `npm run install:all`, configure `server/.env` from `server/.env.example`, then start with `npm run dev`.

## API URL ও Quiz route

- Frontend-এর Axios base URL-এ `/api` একবারই থাকে। API methods-এ শুধু `/admin/quizzes`, `/resources` ইত্যাদি লিখতে হবে; `/api/admin/quizzes` লিখে prefix দ্বিগুণ করা যাবে না।
- Vercel rewrite ব্যবহার করলে `client/.env`-এ `VITE_API_URL` ফাঁকা রাখুন। এতে same-origin `/api` ব্যবহার হবে। Direct backend origin ব্যবহার করলে `VITE_API_URL=https://your-api-domain` অথবা `https://your-api-domain/api` দিন; client config প্রয়োজনমতো `/api` যোগ করে।
- Quiz admin route এখন `/api/admin` router-এর ভেতরেও নিবন্ধিত এবং direct compatibility mount-ও আছে। নতুন backend code deploy না হলে পুরোনো Render instance-এ route পাওয়া যাবে না।

## Class Attendance ও Attendance-locked Resources

1. Admin panel → **ক্লাস Attendance** → নতুন ক্লাস সেশন তৈরি করুন।
2. ক্লাস শুরু হলে **Attendance Open** চাপুন। ৬ সংখ্যার code ৫ মিনিটের জন্য তৈরি হবে; দরকার হলে **কোড Refresh** করে নতুন code দিন।
3. সদস্য Dashboard → **ক্লাস Attendance**-এ code দিয়ে check-in করবে। ক্লাস শুরুর ১৫ মিনিট আগে থেকে শেষ সময় পর্যন্ত check-in করা যায়; একজন সদস্য একই session-এ একবারই উপস্থিত হতে পারে।
4. Admin panel → **রিসোর্স**-এ Resource তৈরি/সম্পাদনার সময় নির্দিষ্ট ক্লাস নির্বাচন করুন। Attendance-locked Resource-এর ক্ষেত্রে নিরাপত্তার জন্য বাইরের URL নয়, ফাইল DevForge-এ upload করতে হবে। উপস্থিত না থাকা সদস্য resource list, file stream ও video notes API—কোনোটিই access করতে পারবে না।
5. Video lesson-এর জন্য Resource type **VIDEO** নির্বাচন করে MP4/WebM upload করুন। Upload size Settings থেকে সর্বোচ্চ ২৫ MB পর্যন্ত বাড়ানো যায়। নতুন Resource file Cloudinary-তে authenticated delivery হিসেবে রাখা হয়; browser-এ raw Cloudinary URL বা public ID পাঠানো হয় না। Video app-এর ভেতরের player-এ চলবে; Download/Picture-in-Picture controls বন্ধ, account watermark এবং attendance-checked streaming চালু আছে।
6. Video player-এর পাশের My class notes-এ timestamp-সহ ব্যক্তিগত নোট যোগ, seek ও delete করা যায়। নোট শুধু নিজ নিজ সদস্য দেখতে/পরিবর্তন করতে পারে।

**সুরক্ষা সীমা:** Browser-based playback দিয়ে OS-level screen recording বা external camera-তে ধারণ ১০০% বন্ধ করা সম্ভব নয়। Player controls লুকানো, authenticated attendance-gated streaming, private API proxy, watermark এবং audit logs অননুমোদিত শেয়ারিং কঠিন করে—কিন্তু DRM-grade screen capture prevention নয়। Attendance-gated lesson-এ public YouTube/Drive URL ব্যবহার করবেন না; self-hosted uploaded file ব্যবহার করুন।

## Secure video lessons and class notes

- Use an MP4/WebM file uploaded directly to DevForge for secure lesson playback. YouTube iframe embeds are intentionally not played in the secure lesson modal because YouTube controls and outbound links are cross-origin and cannot be reliably blocked by an overlay.
- The lesson player requests the authenticated `/resources/:id/content` endpoint with credentialed media requests. The server checks class attendance before streaming each request.
- Visible account watermarking, disabled download/Picture-in-Picture controls, context-menu suppression, and private timestamped notes are deterrents; they cannot prevent OS-level screen recording or external-camera capture.
- Notes are private to the signed-in member and are stored with the resource ID and video timestamp.


## Cloudflare R2 video storage (direct browser upload)

DevForge sends video bytes directly from the admin browser to a **private** Cloudflare R2 bucket. The Render API only creates short-lived signed URLs and verifies the uploaded object; MongoDB stores metadata and the private object key. Videos are streamed through the authenticated `/api/resources/:id/content` endpoint, which checks attendance and proxies HTTP Range requests to R2.

### Server environment

Add these variables to `server/.env` (never add them to `client/.env` or `VITE_*` variables):

```env
R2_ACCOUNT_ID=your_cloudflare_account_id
R2_BUCKET_NAME=devforge-videos
R2_ACCESS_KEY_ID=your_r2_access_key_id
R2_SECRET_ACCESS_KEY=your_r2_secret_access_key
```

Create an R2 bucket and an R2 API token limited to **Object Read & Write** for this bucket. Keep the bucket private; do not enable public `r2.dev` access.

### Bucket CORS

In Cloudflare Dashboard → R2 → your bucket → Settings → CORS, add a policy. Replace the origins with your actual production frontend origin and local development origin:

```json
[
  {
    "AllowedOrigins": ["https://devforge-seven-nu.vercel.app", "http://localhost:5173"],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["Content-Type"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

### Upload behavior

- VIDEO resources accept MP4/WebM up to 200 MiB.
- The browser requests a 15-minute, content-type-bound presigned PUT URL and uploads directly to R2 (no 200 MB request passes through Render).
- The API verifies object size and MIME type with a signed HEAD request before saving the Resource record.
- Playback uses an authenticated API proxy with Range support; attendance is rechecked on every playback request. R2 credentials and object keys are never returned to students.
- Other resource files continue using the existing Cloudinary upload flow.

### Free tier note

R2's Standard storage free allowance is 10 GB-month, 1 million Class A operations and 10 million Class B operations per month; egress is free. Usage above the monthly allowances is billed. A 200 MiB file limit is an application-level limit, not a promise of unlimited free storage. Monitor usage in Cloudflare Billing.


Cloudflare R2 setup instructions: see [`R2_SETUP.md`](./R2_SETUP.md).
