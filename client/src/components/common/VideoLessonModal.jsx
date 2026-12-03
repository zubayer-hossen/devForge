import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Clock3,
  Loader2,
  LockKeyhole,
  Plus,
  Trash2,
  X,
  ShieldCheck,
  AlertTriangle,
  Play,
  Pause,
  StickyNote,
} from 'lucide-react';
import { toast } from 'sonner';
import { useSelector } from 'react-redux';
import { libraryApi } from '../../api/libraryApi';
import { apiUrl } from '../../api/client';
import { getErrorSummary } from '../../utils/errors';

const youtubeId = (url = '') => {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be'))
      return u.pathname.slice(1).split('/')[0];
    return (
      u.searchParams.get('v') ||
      u.pathname.match(/\/embed\/([^/?]+)/)?.[1] ||
      ''
    );
  } catch {
    return '';
  }
};
const stamp = (seconds = 0) => {
  const raw = Number(seconds);
  const safe = Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
  return `${Math.floor(safe / 60)
    .toString()
    .padStart(2, '0')}:${(safe % 60).toString().padStart(2, '0')}`;
};

export default function VideoLessonModal({ resource, onClose }) {
  const videoRef = useRef(null);
  const noteInputRef = useRef(null);
  const user = useSelector((s) => s.auth.user);
  const [notes, setNotes] = useState([]);
  const [content, setContent] = useState('');
  const [time, setTime] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [noteError, setNoteError] = useState('');
  const ytId = youtubeId(resource.url);
  const isYoutube = Boolean(ytId);
  const streamSrc = apiUrl(`/resources/${resource._id}/content`);
  const displayName = user?.fullName || user?.username || 'DevForge Member';

  const refreshNotes = useCallback(async () => {
    setLoading(true);
    try {
      const items = await libraryApi.notes(resource._id);
      setNotes(Array.isArray(items) ? items : []);
      setNoteError('');
    } catch (error) {
      setNoteError(getErrorSummary(error));
      toast.error(getErrorSummary(error));
    } finally {
      setLoading(false);
    }
  }, [resource._id]);

  useEffect(() => {
    refreshNotes();
  }, [refreshNotes]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
      // Cmd/Ctrl + Enter saves a note without moving focus away from the editor.
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
        event.preventDefault();
        noteInputRef.current?.form?.requestSubmit();
      }
    };
    window.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  const pauseAndMark = () => {
    const video = videoRef.current;
    if (video) {
      video.pause();
      const now = Math.floor(video.currentTime || 0);
      setCurrentTime(now);
      setTime(now);
    }
    noteInputRef.current?.focus();
  };

  const addNote = async (event) => {
    event.preventDefault();
    const cleanContent = content.trim();
    const timestamp = Math.max(0, Math.floor(Number(time) || 0));
    if (!cleanContent) {
      toast.error('নোটের লেখা লিখুন');
      noteInputRef.current?.focus();
      return;
    }
    if (duration > 0 && timestamp > Math.floor(duration)) {
      toast.error('নোটের timestamp ভিডিওর দৈর্ঘ্যের চেয়ে বেশি হতে পারে না');
      return;
    }

    setSaving(true);
    try {
      // libraryApi.addNote unwraps the standard { success, data } API envelope.
      const created = await libraryApi.addNote(resource._id, {
        timestamp,
        content: cleanContent,
      });
      if (!created?._id)
        throw new Error(
          'সার্ভার থেকে সংরক্ষিত নোটের তথ্য পাওয়া যায়নি। আবার চেষ্টা করুন।'
        );
      setNotes((previous) =>
        [...previous, created].sort((a, b) => a.timestamp - b.timestamp)
      );
      setContent('');
      setTime(Math.floor(videoRef.current?.currentTime || timestamp));
      toast.success('নোট সফলভাবে সংরক্ষণ হয়েছে');
    } catch (error) {
      toast.error(getErrorSummary(error));
    } finally {
      setSaving(false);
    }
  };

  const removeNote = async (noteId) => {
    setDeletingId(noteId);
    try {
      await libraryApi.deleteNote(resource._id, noteId);
      setNotes((previous) => previous.filter((note) => note._id !== noteId));
      toast.success('নোট মুছে ফেলা হয়েছে');
    } catch (error) {
      toast.error(getErrorSummary(error));
    } finally {
      setDeletingId(null);
    }
  };

  const jump = (seconds) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = Math.min(
      Math.max(0, Number(seconds) || 0),
      duration || Number(seconds) || 0
    );
    setCurrentTime(video.currentTime);
    setTime(Math.floor(video.currentTime));
    video.play().catch(() => {});
  };

  const updateTime = (event) => {
    const value = event.currentTarget.currentTime || 0;
    setCurrentTime(value);
    setTime(Math.floor(value));
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/95 p-2 backdrop-blur-md sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`${resource.title} ভিডিও লেসন`}
    >
      <div className="flex max-h-[96vh] w-full max-w-[1500px] flex-col overflow-hidden rounded-3xl border border-white/10 bg-slate-950 text-white shadow-2xl">
        <header className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[.22em] text-violet-300">
              DEVFORGE • LEARNING STUDIO
            </p>
            <h2 className="truncate text-base font-bold sm:text-lg">
              {resource.title}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl border border-white/10 p-2 text-slate-300 hover:bg-white/10"
            aria-label="বন্ধ করুন"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_380px]">
          <section className="min-w-0 border-b border-white/10 p-3 sm:p-5 lg:border-b-0 lg:border-r">
            {isYoutube ? (
              <div className="flex aspect-video flex-col items-center justify-center rounded-2xl border border-amber-400/20 bg-gradient-to-br from-slate-900 to-black p-6 text-center">
                <ShieldCheck className="mb-4 h-12 w-12 text-amber-300" />
                <h3 className="text-lg font-extrabold">
                  Secure lesson player-এর জন্য YouTube source সমর্থিত নয়
                </h3>
                <p className="mt-2 max-w-xl text-sm leading-6 text-slate-300">
                  YouTube iframe-এর ভেতরের “Watch on YouTube” বা বাইরের share
                  control DevForge থেকে নির্ভরযোগ্যভাবে বন্ধ করা যায় না। এই
                  ক্লাসের ভিডিওটি MP4/WebM হিসেবে DevForge-এ upload করলে
                  attendance-verified player, watermark ও notes ব্যবহার করা
                  যাবে।
                </p>
              </div>
            ) : (
              <div
                className="relative overflow-hidden rounded-2xl bg-black shadow-xl"
                onContextMenu={(event) => event.preventDefault()}
                onDragStart={(event) => event.preventDefault()}
              >
                <video
                  ref={videoRef}
                  className="aspect-video w-full select-none"
                  src={streamSrc}
                  crossOrigin="use-credentials"
                  controls
                  controlsList="nodownload noremoteplayback"
                  disablePictureInPicture
                  disableRemotePlayback
                  playsInline
                  preload="metadata"
                  onLoadedMetadata={(event) =>
                    setDuration(event.currentTarget.duration || 0)
                  }
                  onTimeUpdate={updateTime}
                  onPlay={() => setPlaying(true)}
                  onPause={() => setPlaying(false)}
                  onEnded={() => setPlaying(false)}
                  onContextMenu={(event) => event.preventDefault()}
                  onError={() =>
                    toast.error(
                      'ভিডিও লোড করা যায়নি। Attendance ও Resource access যাচাই করুন।'
                    )
                  }
                />
                {/* Large, repeated, non-interactive visible watermark. It does not cover player controls. */}
                <div
                  className="pointer-events-none absolute inset-0 select-none overflow-hidden"
                  aria-hidden="true"
                >
                  <div className="absolute left-1/2 top-[43%] w-[125%] -translate-x-1/2 -translate-y-1/2 rotate-[-18deg] text-center text-[clamp(22px,4vw,54px)] font-black uppercase leading-tight tracking-[.18em] text-white/[.22] [text-shadow:0_2px_12px_rgba(0,0,0,.9)]">
                    DEVFORGE
                    <br />
                    <span className="text-[.43em] tracking-[.12em]">
                      CONFIDENTIAL • {displayName}
                    </span>
                  </div>
                  <div className="absolute left-[-8%] top-[12%] -rotate-[18deg] whitespace-nowrap text-[clamp(13px,2vw,22px)] font-extrabold tracking-[.2em] text-white/[.14]">
                    DEVFORGE • {displayName} • PRIVATE CLASS
                  </div>
                  <div className="absolute bottom-[17%] right-[-8%] -rotate-[18deg] whitespace-nowrap text-[clamp(13px,2vw,22px)] font-extrabold tracking-[.2em] text-white/[.14]">
                    DEVFORGE • {displayName} • PRIVATE CLASS
                  </div>
                </div>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <span className="inline-flex items-center gap-2">
                <LockKeyhole className="h-4 w-4 text-emerald-400" />{' '}
                Attendance-verified lesson access
              </span>
              <span className="tabular-nums">
                {stamp(currentTime)} / {stamp(duration)}
              </span>
            </div>
            {!isYoutube && (
              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    videoRef.current?.paused
                      ? videoRef.current?.play().catch(() => {})
                      : videoRef.current?.pause()
                  }
                  className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-white/10"
                >
                  {playing ? (
                    <Pause className="h-3.5 w-3.5" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                  {playing ? 'Pause video' : 'Play video'}
                </button>
                <button
                  type="button"
                  onClick={pauseAndMark}
                  className="inline-flex items-center gap-2 rounded-lg border border-violet-400/30 bg-violet-500/10 px-3 py-2 text-xs font-bold text-violet-200 hover:bg-violet-500/20"
                >
                  <StickyNote className="h-3.5 w-3.5" /> Pause & take note
                </button>
              </div>
            )}
            {resource.description && (
              <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-slate-300">
                {resource.description}
              </p>
            )}
            <div className="mt-5 flex items-start gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-3 text-xs leading-6 text-emerald-100/75">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
              {/* <p>Download ও Picture-in-Picture controls বন্ধ, account watermark দৃশ্যমান এবং stream access server-side attendance যাচাই করে। তবে browser/OS-এর বাইরের screen recording বা camera recording ১০০% বন্ধ করা সম্ভব নয়।</p> */}
            </div>
          </section>

          <aside className="flex min-h-[460px] flex-col bg-slate-900/70">
            <div className="border-b border-white/10 p-4">
              <div className="flex items-center gap-2 font-bold">
                <BookOpen className="h-4 w-4 text-violet-300" /> My class notes
              </div>
              <p className="mt-1 text-xs text-slate-400">
                ভিডিও থামিয়ে timestamp-সহ নিজের নোট লিখুন। নোট শুধু আপনার
                account-এ সংরক্ষিত থাকবে।
              </p>
            </div>
            <form
              onSubmit={addNote}
              className="space-y-3 border-b border-white/10 p-4"
            >
              <div className="flex gap-2">
                <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-white/10 bg-black/20 px-3">
                  <Clock3 className="h-4 w-4 shrink-0 text-violet-300" />
                  <input
                    type="number"
                    min="0"
                    max={Math.max(86400, Math.ceil(duration || 0))}
                    step="1"
                    value={time}
                    onChange={(event) => setTime(event.target.value)}
                    className="w-full min-w-0 bg-transparent py-2.5 text-sm outline-none"
                    aria-label="নোটের টাইমস্ট্যাম্প সেকেন্ডে"
                  />
                  <span className="text-xs text-slate-500">sec</span>
                </label>
                <button
                  type="button"
                  onClick={pauseAndMark}
                  disabled={isYoutube}
                  className="shrink-0 rounded-xl border border-violet-400/30 px-3 text-xs font-bold text-violet-200 hover:bg-violet-500/10 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Pause & mark
                </button>
              </div>
              <textarea
                ref={noteInputRef}
                rows="4"
                disabled={isYoutube}
                value={content}
                onChange={(event) => setContent(event.target.value)}
                onFocus={() => {
                  if (videoRef.current && !videoRef.current.paused)
                    videoRef.current.pause();
                }}
                maxLength={3000}
                placeholder="এখানে গুরুত্বপূর্ণ বিষয়, code snippet বা প্রশ্ন লিখুন..."
                className="w-full resize-y rounded-xl border border-white/10 bg-black/20 p-3 text-sm leading-6 outline-none transition focus:border-violet-400"
              />
              <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
                <span>Tip: Ctrl/Cmd + Enter to save</span>
                <span>{content.length}/3000</span>
              </div>
              <button
                type="submit"
                disabled={!content.trim() || saving || isYoutube}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2.5 text-sm font-bold shadow-lg shadow-violet-950/30 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}{' '}
                {saving ? 'সংরক্ষণ হচ্ছে...' : 'নোট সংরক্ষণ করুন'}
              </button>
            </form>

            <div className="flex items-center justify-between px-4 pt-3">
              <span className="text-xs font-bold text-slate-300">
                Saved notes
              </span>
              <span className="rounded-full bg-violet-500/15 px-2 py-0.5 text-[10px] font-bold text-violet-200">
                {notes.length}
              </span>
            </div>
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
              {loading ? (
                <p className="p-4 text-center text-sm text-slate-500">
                  <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
                  নোট লোড হচ্ছে...
                </p>
              ) : noteError ? (
                <div className="rounded-xl border border-rose-400/20 bg-rose-400/5 p-3 text-xs leading-5 text-rose-200">
                  <AlertTriangle className="mr-1 inline h-4 w-4" />
                  {noteError}
                  <button
                    type="button"
                    onClick={refreshNotes}
                    className="mt-2 block font-bold underline"
                  >
                    আবার চেষ্টা করুন
                  </button>
                </div>
              ) : notes.length === 0 ? (
                <p className="p-5 text-center text-sm leading-6 text-slate-500">
                  এখনো কোনো নোট নেই। ভিডিও থেকে গুরুত্বপূর্ণ বিষয় ধরে প্রথম
                  নোটটি লিখুন।
                </p>
              ) : (
                notes.map((note) => (
                  <article
                    key={note._id}
                    className="rounded-xl border border-white/10 bg-white/[.035] p-3"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => jump(note.timestamp)}
                        disabled={isYoutube}
                        className="rounded-lg bg-violet-500/15 px-2.5 py-1 text-xs font-bold text-violet-200 hover:bg-violet-500/25 disabled:opacity-40"
                      >
                        {stamp(note.timestamp)} ↗
                      </button>
                      <button
                        type="button"
                        onClick={() => removeNote(note._id)}
                        disabled={deletingId === note._id}
                        className="rounded-md p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-40"
                        aria-label="নোট মুছুন"
                      >
                        {deletingId === note._id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                    <p className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-200">
                      {note.content}
                    </p>
                    <p className="mt-2 text-[10px] text-slate-600">
                      {note.createdAt
                        ? new Date(note.createdAt).toLocaleString()
                        : ''}
                    </p>
                  </article>
                ))
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
