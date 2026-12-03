# DevForge — Cloudflare R2 setup

## 1. Create a private bucket

1. Open https://dash.cloudflare.com/ → R2 Object Storage.
2. Create a Standard bucket, for example `devforge-videos`.
3. Keep public access disabled. Do not enable the `r2.dev` public URL.
4. Create an R2 API token with Object Read & Write permission scoped to this bucket. Copy the Access Key ID and Secret Access Key once.

## 2. Configure Render environment variables

Add these to the **server** service (not Vercel and not `client/.env`):

```env
R2_ACCOUNT_ID=2033281416e428aa11c33ed902a18caf
R2_BUCKET_NAME=devforge-videos
R2_ACCESS_KEY_ID=YOUR_R2_ACCESS_KEY_ID
R2_SECRET_ACCESS_KEY=YOUR_R2_SECRET_ACCESS_KEY
```

Keep all R2 credentials secret. Never prefix them with `VITE_`. Redeploy the backend after adding them.

## 3. Configure bucket CORS

R2 → bucket → Settings → CORS Policy. Add the following policy and replace the origins with the exact deployed frontend domain(s):

```json
[
  {
    "AllowedOrigins": [
      "https://devforge-seven-nu.vercel.app",
      "http://localhost:5173"
    ],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["Content-Type"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

Only `PUT` is needed for browser uploads. Playback is proxied through the authenticated DevForge API, so students do not receive public R2 URLs.

## 4. Upload a lesson

Admin → Resources → New Resource → choose type `VIDEO` → choose MP4 or WebM (maximum 200 MiB) → select the class session if attendance should be required → Save. The browser uploads directly to R2 and displays upload progress. After R2 confirms the upload, DevForge verifies object size and MIME type and saves the metadata in MongoDB.

## 5. Playback and access control

- The R2 bucket remains private.
- A short-lived presigned PUT URL is created by the authenticated admin API.
- The API checks attendance before every video stream request.
- The API signs a short-lived R2 GET request server-side and proxies HTTP Range responses to the video player. R2 object keys and credentials are not returned to student clients.
- The proxy uses the existing DevForge authentication cookie and attendance gate.

## 6. Free-tier limits

R2 Standard currently includes 10 GB-month storage, 1 million Class A operations/month, 10 million Class B operations/month and free egress. The free allowance is shared at account level; use above the monthly allowance is billed. A 200 MiB per-video application limit does not mean unlimited storage. Monitor usage in Cloudflare Billing. See https://developers.cloudflare.com/r2/pricing/.

## 7. Notes

This implementation uses one presigned PUT request for each video; a single 200 MiB object is within R2's object size limits. For unstable networks or files larger than this limit, a multipart/resumable upload workflow would be a separate enhancement. Browser playback controls and watermarking cannot prevent operating-system screen recording.
