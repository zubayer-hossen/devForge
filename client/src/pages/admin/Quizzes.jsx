import { useState } from 'react';
import { Brain, Plus, Save, Eye, EyeOff } from 'lucide-react';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Alert from '../../components/ui/Alert';
import PageLoader from '../../components/ui/PageLoader';
import { Input, Textarea } from '../../components/ui/Field';
import { adminApi } from '../../api/adminApi';
import { useFetch } from '../../hooks/useFetch';
import { usePageTitle } from '../../hooks/usePageTitle';
import { formatDateTime } from '../../utils/format';

const blank = () => ({ prompt: '', type: 'MCQ', points: 1, options: ['', '', '', ''], correctIndex: 0, acceptedAnswers: [] });
export default function AdminQuizzes() {
  usePageTitle('স্মার্ট কুইজ');
  const { data, loading, error, reload } = useFetch(() => adminApi.quizzes(), []);
  const [form, setForm] = useState({ title: '', description: '', instructions: '', category: 'JavaScript', durationMinutes: 20, maxAttempts: 1, points: 20, shuffleQuestions: true, shuffleOptions: true, showAnswers: true, questions: [blank()] });
  const [saving, setSaving] = useState(false); const [message, setMessage] = useState('');
  const patch = (key, value) => setForm(s => ({ ...s, [key]: value }));
  const patchQ = (i, key, value) => setForm(s => ({ ...s, questions: s.questions.map((q,n) => n === i ? { ...q, [key]: value } : q) }));
  const save = async (e) => {
    e.preventDefault(); setSaving(true); setMessage('');
    try {
      const body = { ...form, durationMinutes: Number(form.durationMinutes), maxAttempts: Number(form.maxAttempts), points: Number(form.points), questions: form.questions.map(q => ({ ...q, points: Number(q.points), options: q.options.filter(Boolean).map(text => ({ text })) })) };
      await adminApi.createQuiz(body); setMessage('কুইজ তৈরি হয়েছে। এখন Publish করতে পারবেন।'); setForm({ title: '', description: '', instructions: '', category: 'JavaScript', durationMinutes: 20, maxAttempts: 1, points: 20, shuffleQuestions: true, shuffleOptions: true, showAnswers: true, questions: [blank()] }); reload();
    } catch (err) { setMessage(err?.response?.data?.message || 'কুইজ তৈরি করা যায়নি। প্রশ্ন ও সঠিক উত্তর পরীক্ষা করুন।'); }
    finally { setSaving(false); }
  };
  const changeStatus = async (q, status) => { try { await adminApi.setQuizStatus(q._id, status); reload(); } catch(e) { setMessage(e?.response?.data?.message || 'Status পরিবর্তন হয়নি'); } };
  return <div className="space-y-5">
    <header><h1 className="text-2xl font-bold sm:text-3xl">Smart Examination</h1><p className="mt-1 text-sm text-slate-500">কুইজ তৈরি, প্রকাশ, সময় ও ফলাফল পরিচালনা করুন।</p></header>
    {message && <Alert variant="info">{message}</Alert>}{error && <Alert variant="error">{error}</Alert>}
    <Card className="space-y-4 p-4 sm:p-6">
      <h2 className="flex items-center gap-2 text-lg font-bold"><Plus className="h-5 w-5"/> নতুন কুইজ তৈরি</h2>
      <form onSubmit={save} className="space-y-4">
        <div className="grid gap-3 md:grid-cols-2">
          <Input label="কুইজের নাম" required value={form.title} onChange={e=>patch('title',e.target.value)} minLength={3}/>
          <Input label="ক্যাটাগরি" value={form.category} onChange={e=>patch('category',e.target.value)}/>
          <Input label="সময় (মিনিট)" type="number" min="1" max="240" value={form.durationMinutes} onChange={e=>patch('durationMinutes',e.target.value)}/>
          <Input label="সর্বোচ্চ Attempt" type="number" min="1" max="10" value={form.maxAttempts} onChange={e=>patch('maxAttempts',e.target.value)}/>
          <Input label="সর্বোচ্চ অর্জনযোগ্য পয়েন্ট" type="number" min="0" max="1000" value={form.points} onChange={e=>patch('points',e.target.value)}/>
        </div>
        <Textarea label="সংক্ষিপ্ত বিবরণ" value={form.description} onChange={e=>patch('description',e.target.value)}/>
        <Textarea label="পরীক্ষার নির্দেশনা" value={form.instructions} onChange={e=>patch('instructions',e.target.value)}/>
        <div className="flex flex-wrap gap-4 text-sm">
          {[['shuffleQuestions','প্রশ্ন Randomize'],['shuffleOptions','অপশন Randomize'],['showAnswers','শেষে সঠিক উত্তর দেখাবে']].map(([k,l])=><label key={k} className="flex items-center gap-2"><input type="checkbox" checked={form[k]} onChange={e=>patch(k,e.target.checked)}/>{l}</label>)}
        </div>
        <div className="space-y-4">
          {form.questions.map((q,i)=><div key={i} className="space-y-3 rounded-2xl border border-slate-200 p-4 dark:border-white/10">
            <div className="flex items-center justify-between"><h3 className="font-semibold">প্রশ্ন {i+1}</h3>{form.questions.length>1 && <button type="button" className="text-sm text-red-500" onClick={()=>patch('questions',form.questions.filter((_,n)=>n!==i))}>মুছুন</button>}</div>
            <Textarea label="প্রশ্ন" required value={q.prompt} onChange={e=>patchQ(i,'prompt',e.target.value)}/>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm">প্রশ্নের ধরন<select className="mt-1 block w-full rounded-xl border bg-transparent p-2.5 dark:border-white/20" value={q.type} onChange={e=>patchQ(i,'type',e.target.value)}><option value="MCQ">MCQ</option><option value="SHORT">Short answer</option></select></label>
              <Input label="প্রশ্নের পয়েন্ট" type="number" min="1" max="100" value={q.points} onChange={e=>patchQ(i,'points',e.target.value)}/>
            </div>
            {q.type==='MCQ' ? <div className="grid gap-2 sm:grid-cols-2">{q.options.map((o,j)=><div key={j} className="flex items-center gap-2"><input aria-label={`সঠিক উত্তর ${j+1}`} type="radio" checked={q.correctIndex===j} onChange={()=>patchQ(i,'correctIndex',j)}/><Input aria-label={`অপশন ${j+1}`} placeholder={`Option ${j+1}`} value={o} onChange={e=>patchQ(i,'options',q.options.map((v,n)=>n===j?e.target.value:v))}/></div>)}</div> : <Input label="গ্রহণযোগ্য উত্তর (কমা দিয়ে আলাদা করুন)" value={q.acceptedAnswers.join(', ')} onChange={e=>patchQ(i,'acceptedAnswers',e.target.value.split(',').map(v=>v.trim()).filter(Boolean))}/>}
          </div>)}
        </div>
        <div className="flex flex-wrap gap-2"><Button type="button" variant="secondary" onClick={()=>patch('questions',[...form.questions,blank()])}><Plus className="h-4 w-4"/> প্রশ্ন যোগ</Button><Button type="submit" disabled={saving}><Save className="h-4 w-4"/>{saving?'সংরক্ষণ হচ্ছে…':'কুইজ সংরক্ষণ'}</Button></div>
      </form>
    </Card>
    <section className="space-y-3"><h2 className="text-lg font-bold">সকল কুইজ</h2>{loading&&!data?<PageLoader/>:data?.map(q=><Card key={q._id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div><h3 className="font-semibold">{q.title}</h3><p className="text-sm text-slate-500">{q.category} • {q.durationMinutes} মিনিট • {q.questions.length} প্রশ্ন • {q.stats?.attempts||0} attempts</p><p className="text-xs text-slate-500">{q.status} {q.publishedAt?`• ${formatDateTime(q.publishedAt)}`:''}</p></div><div className="flex gap-2"><Button size="sm" variant="secondary" onClick={()=>changeStatus(q,q.status==='PUBLISHED'?'CLOSED':'PUBLISHED')}>{q.status==='PUBLISHED'?<><EyeOff className="h-4 w-4"/> বন্ধ</>:<><Eye className="h-4 w-4"/> Publish</>}</Button></div></Card>)}</section>
  </div>;
}
