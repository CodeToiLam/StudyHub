import { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Printer,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import type { ExamSummary, GradedQuestion } from '../types/exam';
import { formatDuration } from '../utils/grader';

interface ResultViewProps {
  examTitle: string;
  graded: GradedQuestion[];
  summary: ExamSummary;
  durationSeconds: number;
  timedOut: boolean;
  onToggleManualOverride: (questionId: number, markAsCorrect: boolean) => void;
  onRetryWrongOnly: () => void;
  onRetryAll: () => void;
  onCreateNew: () => void;
}

type ResultFilter = 'all' | 'wrong' | 'correct' | 'unanswered';

export function ResultView({
  examTitle,
  graded,
  summary,
  durationSeconds,
  timedOut,
  onToggleManualOverride,
  onRetryWrongOnly,
  onRetryAll,
  onCreateNew,
}: ResultViewProps) {
  const [filter, setFilter] = useState<ResultFilter>('all');

  const filteredItems = useMemo(() => {
    if (filter === 'wrong') return graded.filter((g) => !g.isCorrect);
    if (filter === 'correct') return graded.filter((g) => g.isCorrect);
    if (filter === 'unanswered') return graded.filter((g) => !g.isAnswered);
    return graded;
  }, [filter, graded]);

  const scoreTone =
    summary.score10 >= 8
      ? 'text-emerald-700 dark:text-emerald-400'
      : summary.score10 >= 5
        ? 'text-sky-700 dark:text-sky-400'
        : 'text-rose-700 dark:text-rose-400';

  const scoreLabel =
    summary.score10 >= 8.5
      ? 'Xuất sắc'
      : summary.score10 >= 7
        ? 'Khá tốt'
        : summary.score10 >= 5
          ? 'Đạt yêu cầu'
          : 'Cần ôn tập thêm';

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Result Score Header */}
      <section
        aria-label="Tổng quan kết quả bài thi"
        className="p-6 sm:p-7 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-6"
      >
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Kết quả bài làm{timedOut ? ' · Đã tự động nộp khi hết giờ' : ''}
            </p>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 text-balance">
              {examTitle}
            </h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600 dark:text-slate-400">
              <span className="font-medium text-slate-900 dark:text-slate-100">
                {scoreLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                <Clock className="w-4 h-4" aria-hidden="true" />
                {formatDuration(durationSeconds)}
              </span>
              {summary.mcqTotal > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Trắc nghiệm:{' '}
                    <span className="font-mono tabular-nums">
                      {summary.mcqCorrect}/{summary.mcqTotal}
                    </span>
                  </span>
                </>
              )}
              {summary.textTotal > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Tự luận:{' '}
                    <span className="font-mono tabular-nums">
                      {summary.textCorrect}/{summary.textTotal}
                    </span>
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-baseline gap-4 md:text-right shrink-0">
            <div className="font-mono tabular-nums">
              <div
                data-testid="result-score"
                className={`text-4xl sm:text-5xl font-bold tracking-tight ${scoreTone}`}
              >
                {summary.score10.toFixed(2).replace(/\.00$/, '')}
                <span className="text-xl sm:text-2xl text-slate-400 dark:text-slate-500">
                  /10
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
                Đúng {summary.correct}/{summary.total} câu ({summary.accuracyPercent}%)
              </p>
            </div>
          </div>
        </div>

        {/* Action Row */}
        <div className="pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2.5 no-print">
          {summary.wrong > 0 && (
            <button
              type="button"
              onClick={onRetryWrongOnly}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400 dark:text-slate-950 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Làm lại câu sai ({summary.wrong})
            </button>
          )}
          <button
            type="button"
            onClick={onRetryAll}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            Làm lại toàn bộ
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            In / Lưu PDF
          </button>
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Tạo đề mới
          </button>
        </div>
      </section>

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div
          role="group"
          aria-label="Lọc kết quả câu hỏi"
          className="inline-flex items-center flex-wrap gap-1 p-1 bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl"
        >
          {(
            [
              { id: 'all', label: `Tất cả (${summary.total})` },
              { id: 'wrong', label: `Làm sai (${summary.wrong})` },
              { id: 'correct', label: `Làm đúng (${summary.correct})` },
              { id: 'unanswered', label: `Chưa làm (${summary.unanswered})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={filter === tab.id}
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === tab.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          Với câu tự luận, bạn có thể bấm “Chấm đúng” nếu diễn đạt khác đáp án mẫu nhưng đúng ý.
        </p>
      </div>

      {/* Detailed Question Review List */}
      <div className="space-y-5">
        {filteredItems.length === 0 ? (
          <div className="p-8 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm text-slate-600 dark:text-slate-400">
            Không có câu hỏi nào trong mục lọc này.
          </div>
        ) : (
          filteredItems.map((item) => {
            const { question: q } = item;
            const statusText = item.isCorrect
              ? item.manualOverride
                ? 'Đúng (Tự chấm)'
                : 'Đúng'
              : item.isAnswered
                ? 'Sai'
                : 'Chưa làm';

            return (
              <div key={q.id} className="space-y-4">
                {q.sectionIntro && filter === 'all' && (
                  <section className="p-5 rounded-xl bg-slate-100/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <div className="flex items-center gap-2 text-xs font-semibold text-sky-700 dark:text-sky-400 mb-2">
                      <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Phần nội dung / Hướng dẫn</span>
                    </div>
                    <div className="text-sm leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words">
                      {q.sectionIntro}
                    </div>
                  </section>
                )}

                <article
                  className={`p-5 sm:p-6 rounded-xl border space-y-4 ${
                    item.isCorrect
                      ? 'bg-white dark:bg-slate-900 border-emerald-300 dark:border-emerald-800'
                      : 'bg-white dark:bg-slate-900 border-rose-300 dark:border-rose-800'
                  }`}
                >
                  {/* Card Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="text-sm font-bold text-sky-700 dark:text-sky-400">
                        Câu <span className="font-mono tabular-nums">{q.id}</span>
                      </span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {q.type === 'mcq' ? 'Trắc nghiệm' : 'Tự luận'}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                          item.isCorrect
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {item.isCorrect ? (
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <XCircle className="w-4 h-4" aria-hidden="true" />
                        )}
                        {statusText}
                      </span>

                      {q.type === 'text' && item.isAnswered && !item.isAutoCorrect && (
                        <button
                          type="button"
                          onClick={() =>
                            onToggleManualOverride(q.id, !item.isCorrect)
                          }
                          aria-label={
                            item.isCorrect
                              ? `Hoàn tác chấm đúng câu ${q.id}`
                              : `Chấm đúng câu tự luận ${q.id}`
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer no-print"
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          {item.isCorrect ? 'Hoàn tác' : 'Chấm đúng'}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Stem */}
                  <h2 className="text-[15px] sm:text-base font-semibold leading-relaxed text-slate-900 dark:text-slate-100 whitespace-pre-wrap break-words">
                    {q.stem}
                  </h2>

                  {/* MCQ Option Review */}
                  {q.type === 'mcq' && (
                    <div className="space-y-2">
                      {Object.entries(q.options).map(([letter, text]) => {
                        const isCorrectOpt = letter === item.correctAnswer;
                        const isWrongPick =
                          letter === item.userAnswer && !item.isCorrect;

                        let boxClass =
                          'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300';
                        if (isCorrectOpt) {
                          boxClass =
                            'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400 dark:border-emerald-700 text-emerald-950 dark:text-emerald-100 font-medium';
                        } else if (isWrongPick) {
                          boxClass =
                            'bg-rose-50 dark:bg-rose-950/50 border-rose-400 dark:border-rose-700 text-rose-950 dark:text-rose-100';
                        }

                        return (
                          <div
                            key={letter}
                            className={`flex items-start justify-between gap-3 px-3.5 py-2.5 rounded-lg border text-sm ${boxClass}`}
                          >
                            <div className="flex items-start gap-2.5">
                              <span className="font-mono font-bold shrink-0">
                                {letter}.
                              </span>
                              <span
                                className={
                                  isWrongPick
                                    ? 'line-through decoration-rose-500/70'
                                    : ''
                                }
                              >
                                {text}
                              </span>
                            </div>
                            {isCorrectOpt && (
                              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
                                Đáp án đúng
                              </span>
                            )}
                            {isWrongPick && (
                              <span className="text-xs font-semibold text-rose-700 dark:text-rose-400 whitespace-nowrap shrink-0">
                                Bạn chọn
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* User Answer vs Correct Answer Summary */}
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                      <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
                        Bạn trả lời
                      </p>
                      <p
                        className={`font-medium break-words ${
                          item.isAnswered
                            ? 'text-slate-900 dark:text-slate-100'
                            : 'text-slate-400 dark:text-slate-500 italic'
                        }`}
                      >
                        {item.isAnswered ? item.userAnswer : 'Chưa trả lời'}
                      </p>
                    </div>
                    <div className="p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30">
                      <p className="text-xs text-emerald-800 dark:text-emerald-400 mb-1">
                        Đáp án chuẩn
                      </p>
                      <p className="font-semibold text-emerald-950 dark:text-emerald-100 break-words">
                        {item.correctAnswer}
                      </p>
                      {q.type === 'text' &&
                        item.acceptedAlternatives.length > 1 && (
                          <p className="text-xs text-emerald-800/80 dark:text-emerald-300/80 mt-1">
                            Chấp nhận thêm:{' '}
                            {item.acceptedAlternatives.slice(1).join(' / ')}
                          </p>
                        )}
                    </div>
                  </div>

                  {/* Explanation */}
                  {item.explanation && (
                    <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                      <span className="font-semibold text-slate-900 dark:text-slate-50">
                        Giải thích:{' '}
                      </span>
                      <span className="whitespace-pre-wrap">{item.explanation}</span>
                    </div>
                  )}
                </article>
              </div>
            );
          })
        )}
      </div>
    </main>
  );
}
