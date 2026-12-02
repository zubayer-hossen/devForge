# DevForge email inbox placement

The application already sends transactional messages through Brevo (or Resend). A successful API response only means the provider accepted the message; it does **not** guarantee Gmail Inbox or Primary placement. Spam filtering and the Primary/Promotions tabs are controlled by Gmail.

## Required one-time sender setup

1. Use a sender address on a domain you own, for example `notifications@your-domain.com`. Do not use a personal `@gmail.com` address as the From address.
2. In Brevo, open **Settings → Senders, Domains, IPs → Domains**, add your sending domain, and complete the domain authentication flow.
3. Publish the exact DNS records Brevo provides for domain verification, DKIM, and DMARC at your domain's DNS host. Do not copy sample values from tutorials; use the values generated for your account.
4. Ensure SPF authorizes all services that send mail for your domain. Do not create multiple SPF records; merge authorized senders into the existing SPF record with your DNS provider's help.
5. Start with a monitored DMARC policy such as `p=none` and a reporting address, then tighten it only after reviewing reports and confirming every legitimate sender is aligned.
6. Verify the domain in Brevo and send a test message to Gmail. In Gmail, open the message → More → Show original. Confirm `SPF: PASS`, `DKIM: PASS`, and `DMARC: PASS`.
7. Keep OTP and account emails expected, clearly branded, useful, and low-volume. Avoid sending repeated OTPs, misleading subjects, or bulk announcements to people who did not opt in.

Brevo domain authentication guide: https://help.brevo.com/hc/en-us/articles/12163873383186-Authenticate-your-domain-with-Brevo-Brevo-code-DKIM-DMARC

Google sender requirements: https://support.google.com/mail/answer/81126

## Configure DevForge

Set these in `server/.env`:

```env
EMAIL_PROVIDER=brevo
BREVO_API_KEY=your_brevo_api_key
BREVO_SENDER_EMAIL=notifications@your-domain.com
BREVO_SENDER_NAME=DevForge
```

The sender address must be verified/authenticated in Brevo and must match the authenticated domain. If the app is deployed on Render, set the same values in the Render service's Environment settings and redeploy.

## What code cannot guarantee

No application code can force Gmail to place every email in the Inbox or Primary tab. SPF/DKIM/DMARC, domain alignment, sending reputation, recipient engagement, content, complaint rates, and Gmail's own classification all affect placement. Even correctly authenticated mail may appear under Promotions or Spam. Ask recipients to mark a legitimate first message as **Not spam** and add the sender to Contacts; this helps their mailbox learn, but is not a universal override.

If `Show original` reports authentication failures after Brevo verifies the domain, inspect DNS records and sender alignment with your DNS host/Brevo support. If the provider API itself returns 401/403, fix the API key or provider IP allowlist separately; that is an API authorization issue, not a spam-placement issue.
