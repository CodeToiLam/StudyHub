import { useMemo, useRef, type ChangeEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileUp,
  Play,
  Trash2,
} from 'lucide-react';
import type { ExamConfig } from '../types/exam';
import {
  parseAnswers,
  parseQuestions,
  splitExamAndAnswerKey,
} from '../utils/examParser';

interface InputViewProps {
  examTitle: string;
  rawQuestions: string;
  rawAnswers: string;
  config: ExamConfig;
  validationError: string | null;
  onChangeTitle: (value: string) => void;
  onChangeQuestions: (value: string) => void;
  onChangeAnswers: (value: string) => void;
  onChangeConfig: (next: ExamConfig) => void;
  onLoadSample: () => void;
  onClearAll: () => void;
  onStartExam: () => void;
}

const TIMER_OPTIONS = [
  { label: 'Không giới hạn', value: 0 },
  { label: '15 phút', value: 15 },
  { label: '30 phút', value: 30 },
  { label: '45 phút', value: 45 },
  { label: '60 phút', value: 60 },
  { label: '90 phút', value: 90 },
];

export function InputView({
  examTitle,
  rawQuestions,
  rawAnswers,
  config,
  validationError,
  onChangeTitle,
  onChangeQuestions,
  onChangeAnswers,
  onChangeConfig,
  onLoadSample,
  onClearAll,
  onStartExam,
}: InputViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const livePreview = useMemo(() => {
    if (!rawQuestions.trim()) {
      return null;
    }

    const { examText, answerText: autoAnswer, wasAutoSplit } =
      splitExamAndAnswerKey(rawQuestions);
    const finalAnswerText = rawAnswers.trim() ? rawAnswers : autoAnswer;

    const qRes = parseQuestions(examText);
    if (qRes.error) {
      return {
        wasAutoSplit,
        questionError: qRes.error,
        total: 0,
        mcqCount: 0,
        textCount: 0,
        sectionCount: 0,
        answeredKeyCount: 0,
        explanationCount: 0,
        missingIds: [] as number[],
        answerError: null as string | null,
      };
    }

    const aRes = parseAnswers(finalAnswerText, qRes.questions);
    const mcqCount = qRes.questions.filter((q) => q.type === 'mcq').length;
    const textCount = qRes.questions.length - mcqCount;

    return {
      wasAutoSplit,
      questionError: null as string | null,
      total: qRes.questions.length,
      mcqCount,
      textCount,
      sectionCount: Object.keys(qRes.sections).length,
      answeredKeyCount: Object.keys(aRes.answerKey).length,
      explanationCount: Object.keys(aRes.explanations).length,
      missingIds: aRes.missingIds,
      answerError: aRes.error,
    };
  }, [rawQuestions, rawAnswers]);

  const handleFileUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      if (content) {
        onChangeQuestions(content);
        if (!examTitle.trim()) {
          onChangeTitle(file.name.replace(/\.[^.]+$/, ''));
        }
      }
    };
    reader.readAsText(file, 'utf-8');
    event.target.value = '';
  };

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Editorial workspace heading + utility controls */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 text-balance">
            Soạn đề &amp; Tách đáp án tự động
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-2xl">
            Dán đề trắc nghiệm, bài đọc hiểu, điền từ hoặc viết lại câu. Hệ thống tự động tách câu hỏi, đáp án và lời giải thích.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.md,text/plain"
            onChange={handleFileUpload}
            className="hidden"
            aria-label="Tải tệp đề bài định dạng văn bản"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileUp className="w-4 h-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            Tải tệp .txt
          </button>
        </div>
      </div>

      {/* Exam title input row */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="flex-1">
          <label htmlFor="exam-title-input" className="sr-only">
            Tên đề thi (tùy chọn)
          </label>
          <input
            id="exam-title-input"
            type="text"
            value={examTitle}
            onChange={(e) => onChangeTitle(e.target.value)}
            placeholder="Tên đề thi (tùy chọn, ví dụ: Đề ôn tập Tiếng Anh giữa kỳ)..."
            className="w-full px-4 py-2.5 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500"
          />
        </div>
        {(rawQuestions.trim() || rawAnswers.trim()) && (
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            Xóa trắng
          </button>
        )}
      </div>

      {/* Dual-Pane Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <label
              htmlFor="raw-questions-textarea"
              className="text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              Nội dung đề bài
            </label>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Có thể dán gộp cả đề + ANSWER KEY
            </span>
          </div>
          <textarea
            id="raw-questions-textarea"
            value={rawQuestions}
            onChange={(e) => onChangeQuestions(e.target.value)}
            rows={16}
            spellCheck={false}
            placeholder="Dán đề bài vào đây (Hỗ trợ Reading, Cloze Test, Trắc nghiệm A, B, C, D và Tự luận Writing)...&#10;&#10;Ví dụ:&#10;Câu 1: By the time we arrived, the train ______ already.&#10;A. leaves&#10;B. left&#10;C. had left&#10;D. has left"
            className="flex-1 w-full min-h-[340px] p-4 text-sm leading-relaxed font-sans bg-transparent text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-y focus:outline-none"
          />
        </section>

        <section className="lg:col-span-5 flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <label
              htmlFor="raw-answers-textarea"
              className="text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              Đáp án &amp; Giải thích
            </label>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {livePreview?.wasAutoSplit && !rawAnswers.trim()
                ? 'Đã tự tách từ đề bài'
                : 'Để trống nếu đã dán gộp'}
            </span>
          </div>
          <textarea
            id="raw-answers-textarea"
            value={rawAnswers}
            onChange={(e) => onChangeAnswers(e.target.value)}
            rows={16}
            spellCheck={false}
            placeholder="VD: 1A 2B 3C hoặc dán bảng ANSWER KEY & EXPLANATIONS vào đây...&#10;&#10;Ví dụ:&#10;1. C — Thì quá khứ hoàn thành.&#10;2. A — turn down nghĩa là từ chối."
            className="flex-1 w-full min-h-[340px] p-4 text-sm leading-relaxed font-sans bg-transparent text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-y focus:outline-none"
          />
        </section>
      </div>

      {/* Live parser diagnostics */}
      {livePreview ? (
        <div
          data-testid="parser-preview"
          className="px-5 py-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          {livePreview.questionError ? (
            <div className="flex items-start gap-2.5 text-sm text-amber-700 dark:text-amber-400">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
              <span>{livePreview.questionError}</span>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-700 dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  <span className="font-mono tabular-nums">{livePreview.total}</span> câu hỏi
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                <span>
                  <span className="font-mono tabular-nums">{livePreview.mcqCount}</span> Trắc nghiệm
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                <span>
                  <span className="font-mono tabular-nums">{livePreview.textCount}</span> Tự luận
                </span>
                {livePreview.explanationCount > 0 && (
                  <>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                    <span>
                      <span className="font-mono tabular-nums">{livePreview.explanationCount}</span> giải thích
                    </span>
                  </>
                )}
              </div>

              {livePreview.answerError ? (
                <div className="flex items-center gap-2 text-sm font-medium text-amber-700 dark:text-amber-400">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{livePreview.answerError}</span>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    Đủ {livePreview.answeredKeyCount}/{livePreview.total} đáp án — Sẵn sàng
                  </span>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="px-5 py-4 rounded-xl bg-slate-100/70 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Chưa có đề bài? Bạn có thể thử ngay với đề mẫu có sẵn Trắc nghiệm, Đọc hiểu và Tự luận viết lại câu.
          </p>
          <button
            type="button"
            onClick={onLoadSample}
            className="text-sm font-semibold text-sky-600 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
          >
            Nạp đề mẫu ngay
          </button>
        </div>
      )}

      {/* Validation error alert (explicit, never bypassed) */}
      {validationError && (
        <div
          role="alert"
          className="px-4 py-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-sm text-rose-800 dark:text-rose-200 flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
          <span>{validationError}</span>
        </div>
      )}

      {/* Exam Settings & Start Action */}
      <section
        aria-label="Tùy chọn bài làm"
        className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
      >
        <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
          {/* Study Mode Segmented Control */}
          <div className="flex items-center gap-2.5">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Chế độ
            </span>
            <div
              role="group"
              aria-label="Chọn chế độ làm bài"
              className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg"
            >
              <button
                type="button"
                aria-pressed={config.studyMode === 'exam'}
                onClick={() => onChangeConfig({ ...config, studyMode: 'exam' })}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  config.studyMode === 'exam'
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-50 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Thi thử
              </button>
              <button
                type="button"
                aria-pressed={config.studyMode === 'practice'}
                onClick={() => onChangeConfig({ ...config, studyMode: 'practice' })}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  config.studyMode === 'practice'
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-50 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Luyện tập
              </button>
            </div>
          </div>

          {/* Timer Select */}
          <div className="flex items-center gap-2.5">
            <label
              htmlFor="timer-select"
              className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap"
            >
              Thời gian
            </label>
            <select
              id="timer-select"
              value={config.timerMinutes}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  timerMinutes: Number.parseInt(e.target.value, 10),
                })
              }
              className="px-3 py-1.5 text-xs font-medium bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/40 cursor-pointer"
            >
              {TIMER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Shuffle toggles */}
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={config.shuffleQuestions}
              onChange={(e) =>
                onChangeConfig({ ...config, shuffleQuestions: e.target.checked })
              }
              className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-sky-600"
            />
            Trộn câu hỏi
          </label>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={config.shuffleOptions}
              onChange={(e) =>
                onChangeConfig({ ...config, shuffleOptions: e.target.checked })
              }
              className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-sky-600"
            />
            Trộn đáp án A–D
          </label>
        </div>

        <button
          type="button"
          onClick={onStartExam}
          className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400 dark:text-slate-950 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
        >
          <Play className="w-4 h-4" aria-hidden="true" />
          Bắt đầu làm bài
        </button>
      </section>
    </main>
  );
}
