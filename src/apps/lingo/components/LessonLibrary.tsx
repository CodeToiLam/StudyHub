import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Loader2,
  PlusCircle,
  Search,
  Trash2,
} from 'lucide-react';
import type { CefrLevel, LessonItem } from '../types';
import { countWords } from '../utils/dictationEngine';

interface LessonLibraryProps {
  curatedLessons: LessonItem[];
  customLessons: LessonItem[];
  onSelectLesson: (lesson: LessonItem) => void;
  onAddCustomLesson: (lesson: LessonItem) => void;
  onDeleteCustomLesson: (id: string) => void;
  onToast: (msg: string) => void;
}

type FilterKey = 'all' | CefrLevel | 'custom';

export const LessonLibrary: React.FC<LessonLibraryProps> = ({
  curatedLessons,
  customLessons,
  onSelectLesson,
  onAddCustomLesson,
  onDeleteCustomLesson,
  onToast,
}) => {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [query, setQuery] = useState('');

  const [genTopic, setGenTopic] = useState('');
  const [genLevel, setGenLevel] = useState<CefrLevel>('B1');
  const [genLength, setGenLength] = useState<'medium' | 'long'>('medium');
  const [isGenerating, setIsGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  const allLessons = useMemo(
    () => [...customLessons, ...curatedLessons],
    [customLessons, curatedLessons],
  );

  const filteredLessons = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allLessons.filter((lesson) => {
      if (filter === 'custom' && !lesson.isCustom) return false;
      if (filter !== 'all' && filter !== 'custom' && lesson.level !== filter) return false;
      if (!q) return true;
      return (
        lesson.title.toLowerCase().includes(q) ||
        lesson.topic.toLowerCase().includes(q) ||
        lesson.description.toLowerCase().includes(q)
      );
    });
  }, [allLessons, filter, query]);

  const handleGenerateLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTopic = genTopic.trim();
    if (cleanTopic.length < 2) {
      setGenError('Hãy nhập chủ đề tiếng Anh hoặc tiếng Việt bạn muốn tạo bài nghe.');
      return;
    }

    setIsGenerating(true);
    setGenError(null);
    try {
      const res = await fetch('/api/lessons/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: cleanTopic,
          level: genLevel,
          length: genLength,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || `Lỗi máy chủ (${res.status})`);
      }
      const created: LessonItem = {
        id: `custom-${Date.now()}`,
        title: data.title || cleanTopic,
        topic: cleanTopic,
        level: genLevel,
        accentHint: 'US',
        description: data.description || `Bài nghe tạo theo chủ đề ${cleanTopic}.`,
        content: data.content,
        isCustom: true,
        createdAt: new Date().toISOString().slice(0, 10),
      };
      onAddCustomLesson(created);
      onSelectLesson(created);
      setGenTopic('');
      onToast(`Đã tạo bài nghe "${created.title}"`);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Không thể tạo bài nghe mới lúc này.');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Search */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Thư viện bài nghe & chép chính tả
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Chọn bài luyện từ A2 đến C1 theo chủ đề thực tế, hoặc tạo nhanh một bài nghe đúng chủ đề bạn đang cần.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Tìm kiếm bài nghe"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm theo chủ đề, tiêu đề..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>
      </div>

      {/* Topic Generator Panel */}
      <form
        onSubmit={handleGenerateLesson}
        className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Tạo bài nghe mới theo chủ đề của bạn
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Tự động viết đoạn văn chuẩn nhịp nói và mở ngay trong Phòng nghe
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-6">
            <label htmlFor="gen-topic-input" className="sr-only">
              Chủ đề bài nghe
            </label>
            <input
              id="gen-topic-input"
              type="text"
              value={genTopic}
              onChange={(e) => setGenTopic(e.target.value)}
              placeholder="Ví dụ: Phỏng vấn xin việc IT, Đặt phòng khách sạn, IELTS Environment..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="gen-level-select" className="sr-only">
              Trình độ
            </label>
            <select
              id="gen-level-select"
              value={genLevel}
              onChange={(e) => setGenLevel(e.target.value as CefrLevel)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="A2">Trình độ A2</option>
              <option value="B1">Trình độ B1</option>
              <option value="B2">Trình độ B2</option>
              <option value="C1">Trình độ C1</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="gen-length-select" className="sr-only">
              Độ dài
            </label>
            <select
              id="gen-length-select"
              value={genLength}
              onChange={(e) => setGenLength(e.target.value as 'medium' | 'long')}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="medium">Vừa (~5 câu)</option>
              <option value="long">Dài (~8 câu)</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={isGenerating}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold whitespace-nowrap text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Đang tạo...
                </>
              ) : (
                <>
                  <PlusCircle className="h-4 w-4" aria-hidden="true" />
                  Tạo bài nghe
                </>
              )}
            </button>
          </div>
        </div>

        {genError && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{genError}</span>
          </div>
        )}
      </form>

      {/* Segmented Level Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Lọc bài nghe theo trình độ"
          className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-900"
        >
          {(
            [
              { key: 'all', label: `Tất cả (${allLessons.length})` },
              { key: 'A2', label: 'A2' },
              { key: 'B1', label: 'B1' },
              { key: 'B2', label: 'B2' },
              { key: 'C1', label: 'C1' },
              { key: 'custom', label: `Bài của tôi (${customLessons.length})` },
            ] as { key: FilterKey; label: string }[]
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={filter === tab.key}
              onClick={() => setFilter(tab.key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                filter === tab.key
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
          Hiển thị {filteredLessons.length} bài học
        </span>
      </div>

      {/* Lessons Grid */}
      {filteredLessons.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            Chưa tìm thấy bài nghe phù hợp với bộ lọc hiện tại.
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Hãy đổi bộ lọc trình độ hoặc tạo nhanh một bài nghe theo chủ đề bạn muốn ở phía trên.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredLessons.map((lesson) => {
            const words = countWords(lesson.content);
            return (
              <article
                key={lesson.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-blue-700 dark:text-blue-400">{lesson.level}</span>
                      <span aria-hidden="true">·</span>
                      <span>{lesson.topic}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{words} từ</span>
                      {lesson.isCustom && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Bài đã lưu</span>
                        </>
                      )}
                    </div>

                    {lesson.isCustom && (
                      <button
                        type="button"
                        aria-label={`Xóa bài ${lesson.title}`}
                        onClick={() => onDeleteCustomLesson(lesson.id)}
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <h3 className="mt-2 font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                    {lesson.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {lesson.description}
                  </p>
                  <p className="mt-3 line-clamp-2 border-t border-slate-100 pt-2.5 text-xs italic text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    “{lesson.content.replace(/\n+/g, ' ')}”
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => onSelectLesson(lesson)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold whitespace-nowrap text-white transition-colors hover:bg-blue-600 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-blue-500 dark:hover:text-white"
                  >
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    Mở trong Phòng nghe
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
