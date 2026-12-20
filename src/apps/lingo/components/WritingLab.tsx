import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Headphones,
  Loader2,
  PenLine,
  Plus,
  RotateCcw,
} from 'lucide-react';
import type { CefrLevel, WritingReviewResult } from '../types';
import { WRITING_PROMPTS } from '../data/lessons';
import { analyzeWritingMetrics, formatTime } from '../utils/dictationEngine';

interface WritingLabProps {
  onSendToDictation: (title: string, text: string) => void;
  onRecordReview: () => void;
  onToast: (msg: string) => void;
}

export const WritingLab: React.FC<WritingLabProps> = ({
  onSendToDictation,
  onRecordReview,
  onToast,
}) => {
  const [selectedPromptId, setSelectedPromptId] = useState<string>(WRITING_PROMPTS[0].id);
  const [customTopic, setCustomTopic] = useState('');
  const [targetLevel, setTargetLevel] = useState<CefrLevel>('B2');
  const [draft, setDraft] = useState('');
  const [isReviewing, setIsReviewing] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [review, setReview] = useState<WritingReviewResult | null>(null);

  const selectedPrompt = useMemo(
    () => WRITING_PROMPTS.find((p) => p.id === selectedPromptId) || null,
    [selectedPromptId],
  );

  const metrics = useMemo(() => analyzeWritingMetrics(draft), [draft]);

  const effectiveTargetWords = selectedPrompt ? selectedPrompt.targetWords : 120;
  const wordProgressPct = Math.min(100, Math.round((metrics.wordCount / effectiveTargetWords) * 100));

  const handleInsertPhrase = (phrase: string) => {
    setDraft((prev) => {
      const trimmedEnd = prev.trimEnd();
      if (!trimmedEnd) return `${phrase} `;
      const needsSpace = !trimmedEnd.endsWith('\n');
      return `${trimmedEnd}${needsSpace ? ' ' : ''}${phrase} `;
    });
  };

  const handleReviewSubmit = async () => {
    const cleanDraft = draft.trim();
    if (cleanDraft.length < 20) {
      setReviewError('Vui lòng viết ít nhất 2-3 câu Tiếng Anh (tối thiểu 20 ký tự) trước khi gửi chấm bài.');
      return;
    }

    setIsReviewing(true);
    setReviewError(null);
    try {
      const promptText =
        selectedPromptId === 'custom'
          ? customTopic.trim() || 'Free English writing practice'
          : selectedPrompt?.promptEn || '';

      const res = await fetch('/api/writing/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: promptText,
          draft: cleanDraft,
          targetLevel: selectedPrompt ? selectedPrompt.level : targetLevel,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || `Máy chủ trả về mã lỗi ${res.status}`);
      }
      setReview(data as WritingReviewResult);
      onRecordReview();
      onToast('Đã chấm bài viết xong!');
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Không thể chấm bài viết lúc này.');
    } finally {
      setIsReviewing(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      {/* LEFT: PROMPT + WRITING EDITOR */}
      <section className="space-y-5 lg:col-span-7 xl:col-span-8">
        <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Phòng luyện viết Tiếng Anh
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Chọn đề bài mẫu hoặc viết tự do, theo dõi chỉ số câu chữ trực tiếp và nhận góp ý sửa lỗi chi tiết.
          </p>
        </div>

        {/* Prompt Picker Strip */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex flex-wrap items-center gap-1.5">
            {WRITING_PROMPTS.map((p) => {
              const active = selectedPromptId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSelectedPromptId(p.id);
                    setTargetLevel(p.level);
                    setReviewError(null);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  {p.category}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setSelectedPromptId('custom');
                setReviewError(null);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                selectedPromptId === 'custom'
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              Đề tự do
            </button>
          </div>

          {selectedPrompt ? (
            <div className="space-y-2.5 border-t border-slate-100 pt-3 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-800 dark:text-slate-200">{selectedPrompt.title}</span>
                <span aria-hidden="true">·</span>
                <span>Trình độ {selectedPrompt.level}</span>
                <span aria-hidden="true">·</span>
                <span>Mục tiêu ~{selectedPrompt.targetWords} từ</span>
              </div>
              <p className="text-sm font-medium leading-relaxed text-slate-900 dark:text-slate-100">
                {selectedPrompt.promptEn}
              </p>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Gợi ý cách triển khai: {selectedPrompt.guidanceVi}
              </p>

              <div className="pt-1">
                <span className="mb-1.5 block text-xs font-medium text-slate-500 dark:text-slate-400">
                  Cụm từ gợi ý (bấm để chèn vào bài viết):
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {selectedPrompt.usefulPhrases.map((phrase) => (
                    <button
                      key={phrase}
                      type="button"
                      onClick={() => handleInsertPhrase(phrase)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:border-blue-700 dark:hover:text-blue-300"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                      {phrase}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-4 dark:border-slate-800">
              <div className="sm:col-span-3">
                <label
                  htmlFor="custom-writing-topic"
                  className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Đề bài hoặc chủ đề bạn muốn viết
                </label>
                <input
                  id="custom-writing-topic"
                  type="text"
                  value={customTopic}
                  onChange={(e) => setCustomTopic(e.target.value)}
                  placeholder="Ví dụ: Write an email asking for feedback on my English presentation..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label
                  htmlFor="custom-level-select"
                  className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Trình độ mục tiêu
                </label>
                <select
                  id="custom-level-select"
                  value={targetLevel}
                  onChange={(e) => setTargetLevel(e.target.value as CefrLevel)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="A2">A2 · Cơ bản</option>
                  <option value="B1">B1 · Trung cấp</option>
                  <option value="B2">B2 · Khá tốt</option>
                  <option value="C1">C1 · Nâng cao</option>
                </select>
              </div>
            </div>
          )}
        </div>

        {/* Main Editor Box */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-2 flex items-center justify-between">
            <label
              htmlFor="writing-draft-textarea"
              className="text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              Bài viết của bạn
            </label>
            <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {metrics.wordCount} / {effectiveTargetWords} từ ({wordProgressPct}%)
            </span>
          </div>

          <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-blue-600 transition-[width] duration-200"
              style={{ width: `${wordProgressPct}%` }}
            />
          </div>

          <textarea
            id="writing-draft-textarea"
            rows={8}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Bắt đầu viết bài Tiếng Anh của bạn tại đây..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 p-4 text-[15px] leading-relaxed text-slate-900 outline-none transition-colors focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />

          {/* Live Inline Metrics Strip (Zero-pill clean typography) */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500 tabular-nums dark:border-slate-800 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-2">
              <span>{metrics.sentenceCount} câu</span>
              <span aria-hidden="true">·</span>
              <span>TB {metrics.avgWordsPerSentence} từ/câu</span>
              <span aria-hidden="true">·</span>
              <span>Từ vựng đa dạng {metrics.uniqueWordRatio}%</span>
              <span aria-hidden="true">·</span>
              <span>Đọc ~{formatTime(metrics.estimatedReadSec)}</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setDraft('');
                  setReview(null);
                  setReviewError(null);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Viết lại
              </button>

              <button
                type="button"
                disabled={isReviewing}
                onClick={handleReviewSubmit}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isReviewing ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    Đang chấm bài...
                  </>
                ) : (
                  <>
                    <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
                    Chấm bài & Góp ý
                  </>
                )}
              </button>
            </div>
          </div>

          {metrics.transitionWords.length > 0 && (
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Từ nối mạch lạc đã phát hiện:{' '}
              <span className="font-medium text-emerald-700 dark:text-emerald-400">
                {metrics.transitionWords.join(', ')}
              </span>
            </p>
          )}

          {reviewError && (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{reviewError}</span>
            </div>
          )}
        </div>
      </section>

      {/* RIGHT: EVALUATION & UPGRADED SAMPLE DECK */}
      <aside className="space-y-4 lg:col-span-5 xl:col-span-4">
        {!review ? (
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Đánh giá & Sửa lỗi chi tiết
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Sau khi hoàn thành đoạn viết, nhấn <strong className="text-slate-700 dark:text-slate-200">Chấm bài & Góp ý</strong> để nhận:
            </p>
            <ul className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-300">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                <span>Chấm điểm 4 tiêu chí: Ngữ pháp, Từ vựng, Mạch lạc và Đáp ứng đề.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                <span>Chỉ rõ từng lỗi sai ngữ pháp/chính tả và giải thích bằng tiếng Việt.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                <span>Bản viết nâng cấp tự nhiên hơn — chuyển thẳng sang chế độ Nghe & Chép chỉ với 1 bấm.</span>
              </li>
            </ul>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Summary & Rubric */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Kết quả chấm bài
                </h2>
                <span className="font-mono text-sm font-semibold text-blue-700 tabular-nums dark:text-blue-400">
                  {review.overallBand}
                </span>
              </div>

              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {review.summaryVi}
              </p>

              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                {[
                  { label: 'Ngữ pháp', val: review.scores.grammar },
                  { label: 'Từ vựng', val: review.scores.vocabulary },
                  { label: 'Mạch lạc', val: review.scores.coherence },
                  { label: 'Đáp ứng đề', val: review.scores.taskResponse },
                ].map((item) => (
                  <div key={item.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500 dark:text-slate-400">{item.label}</span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                        {item.val.toFixed(1)}/9
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-blue-600"
                        style={{ width: `${Math.min(100, (item.val / 9) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {review.strengthsVi.length > 0 && (
                <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">Điểm làm tốt</h3>
                  <ul className="mt-1.5 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    {review.strengthsVi.map((s, idx) => (
                      <li key={idx}>• {s}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Concrete Corrections */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Các điểm cần sửa ({review.corrections.length})
              </h3>
              {review.corrections.length === 0 ? (
                <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-400">
                  Bài viết sạch lỗi ngữ pháp và chính tả cơ bản!
                </p>
              ) : (
                <div className="mt-3 space-y-3 divide-y divide-slate-100 dark:divide-slate-800">
                  {review.corrections.map((c, idx) => (
                    <div key={idx} className={idx > 0 ? 'pt-3' : ''}>
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {c.category}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="text-rose-700 line-through dark:text-rose-400">{c.original}</span>
                        <ArrowRight className="h-3 w-3 text-slate-400" aria-hidden="true" />
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                          {c.corrected}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {c.reasonVi}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Upgraded Natural Version -> Send to Dictation */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Bản diễn đạt tự nhiên hơn
                </h3>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                {review.upgradedVersion}
              </p>
              <button
                type="button"
                onClick={() =>
                  onSendToDictation(
                    selectedPrompt ? `Bài mẫu: ${selectedPrompt.title}` : 'Bài mẫu luyện viết',
                    review.upgradedVersion,
                  )
                }
                className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
              >
                <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                Chuyển bản mẫu sang Nghe & Chép
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
};
