import { Link } from 'react-router-dom';
import { Brain, Clock3, Trophy, Play, History } from 'lucide-react';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Alert from '../../components/ui/Alert';
import EmptyState from '../../components/common/EmptyState';
import PageLoader from '../../components/ui/PageLoader';
import { memberApi } from '../../api/memberApi';
import { useFetch } from '../../hooks/useFetch';
import { usePageTitle } from '../../hooks/usePageTitle';
export default function Quizzes() {
  usePageTitle('স্মার্ট কুইজ');
  const { data, loading, error } = useFetch(() => memberApi.quizzes(), []);
  return <div className="space-y-5"><header><h1 className="text-2xl font-bold sm:text-3xl">Smart Quiz Arena</h1><p className="mt-1 text-sm text-slate-500">সময়সীমার মধ্যে পরীক্ষা দিন, পয়েন্ট অর্জন করুন এবং লিডারবোর্ডে এগিয়ে যান।</p></header>
    {error&&<Alert variant="error">{error}</Alert>}{loading&&!data?<PageLoader/>:!data?.length?<EmptyState icon={Brain} title="এখনো কোনো কুইজ প্রকাশিত হয়নি" text="অ্যাডমিন নতুন কুইজ প্রকাশ করলে এখানে দেখতে পাবেন।"/>:
    <div className="grid gap-4 md:grid-cols-2">{data.map(q=><Card key={q._id} className="space-y-4 p-5"><div className="flex items-start justify-between gap-2"><div><Badge>{q.category}</Badge><h2 className="mt-2 text-lg font-bold">{q.title}</h2><p className="mt-1 text-sm text-slate-500">{q.description}</p></div><Brain className="h-7 w-7 shrink-0 text-brand-500"/></div>
      <div className="flex flex-wrap gap-4 text-sm text-slate-500"><span className="flex items-center gap-1"><Clock3 className="h-4 w-4"/>{q.durationMinutes} মিনিট</span><span>{q.totalQuestions} প্রশ্ন</span><span>{q.points} পয়েন্ট</span><span>Attempt {q.attemptsUsed}/{q.maxAttempts}</span></div>
      {q.attemptsUsed>0&&<p className="text-sm">সেরা স্কোর: <b>{q.bestScore}</b></p>}
      <div className="flex flex-wrap gap-2"><Button to={`/dashboard/quizzes/${q._id}`} disabled={!q.canStart}><Play className="h-4 w-4"/>{q.canStart?'পরীক্ষা শুরু':'এখন শুরু করা যাবে না'}</Button><Button to={`/dashboard/quizzes/${q._id}?view=leaderboard`} variant="secondary"><Trophy className="h-4 w-4"/>র‍্যাঙ্কিং</Button></div>
    </Card>)}</div>}
    <div className="flex justify-end"><Link to="/dashboard/leaderboard" className="flex items-center gap-2 text-sm text-brand-600 hover:underline"><Trophy className="h-4 w-4"/>সামগ্রিক লিডারবোর্ড</Link></div>
  </div>;
}
