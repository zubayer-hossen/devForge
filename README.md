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
