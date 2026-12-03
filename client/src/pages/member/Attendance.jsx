import { useState } from 'react';
import { CalendarCheck, CheckCircle2, Clock3, LockKeyhole } from 'lucide-react';
import { toast } from 'sonner';
import Button from '../../components/ui/Button';
import { attendanceApi } from '../../api/attendanceApi';
import { useFetch } from '../../hooks/useFetch';
import { usePageTitle } from '../../hooks/usePageTitle';
import { getErrorSummary } from '../../utils/errors';
export default function MemberAttendance() {
  usePageTitle('ক্লাস Attendance');
  const sessions = useFetch(() => attendanceApi.sessions(), []);
  const [codes, setCodes] = useState({});
  const [busy, setBusy] = useState('');
  const submit = async (id) => {
    setBusy(id);
    try { const res = await attendanceApi.checkIn(id, codes[id] || ''); toast.success(res.message || 'Attendance সফল হয়েছে'); setCodes((s) => ({ ...s, [id]: '' })); sessions.reload(); }
    catch (e) { toast.error(getErrorSummary(e)); } finally { setBusy(''); }
  };
  return <div className="space-y-6"><div><p className="text-xs font-bold uppercase tracking-[.2em] text-violet-500">YOUR CLASSROOM</p><h1 className="mt-1 text-2xl font-extrabold sm:text-3xl">ক্লাস Attendance</h1><p className="mt-1 text-sm text-slate-500">শিক্ষকের দেওয়া ৬ সংখ্যার কোড দিয়ে ক্লাসে উপস্থিতি নিশ্চিত করুন। উপস্থিত থাকলেই ওই ক্লাসের Resource unlock হবে।</p></div><div className="rounded-2xl border border-violet-300/30 bg-violet-50/60 p-4 text-sm leading-6 text-violet-900 dark:border-violet-400/20 dark:bg-violet-500/10 dark:text-violet-100"><div className="flex items-center gap-2 font-bold"><LockKeyhole className="h-4 w-4" /> Attendance-gated learning</div><p className="mt-1 text-xs opacity-80">প্রতিটি কোড স্বল্প সময়ের জন্য কার্যকর এবং একজন সদস্য একবারই check-in করতে পারবেন।</p></div>{sessions.loading && !sessions.data ? <p className="py-10 text-center text-slate-500">ক্লাস সেশন লোড হচ্ছে...</p> : (sessions.data || []).length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 p-10 text-center text-slate-500 dark:border-white/15">এখন কোনো Attendance session খোলা নেই।</div> : <div className="grid gap-4 md:grid-cols-2">{sessions.data.map((s) => <article key={s._id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-900"><div className="flex items-start justify-between gap-3"><div><h2 className="font-bold">{s.title}</h2><p className="mt-1 text-xs text-slate-500">{s.dateKey} • {new Date(s.startsAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} – {new Date(s.endsAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p></div>{s.attended ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"><CheckCircle2 className="h-3.5 w-3.5" /> Present</span> : <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"><Clock3 className="h-3.5 w-3.5" /> Open</span>}</div>{s.description && <p className="mt-3 text-sm text-slate-500">{s.description}</p>}{s.attended ? <p className="mt-4 text-xs text-emerald-600">আপনি উপস্থিত ছিলেন। এই ক্লাসের Resource এখন আপনার লাইব্রেরিতে আছে।</p> : <div className="mt-4 flex gap-2"><input value={codes[s._id] || ''} onChange={(e) => setCodes((old) => ({ ...old, [s._id]: e.target.value.replace(/\D/g, '').slice(0, 6) }))} inputMode="numeric" maxLength={6} placeholder="৬ সংখ্যার কোড" className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-center font-mono tracking-[.3em] outline-none focus:border-violet-500 dark:border-white/10 dark:bg-white/5" /><Button size="sm" disabled={(codes[s._id] || '').length !== 6} loading={busy === s._id} onClick={() => submit(s._id)}>Check in</Button></div>}</article>)}</div>}</div>;
}
