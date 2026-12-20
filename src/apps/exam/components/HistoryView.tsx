import { Clock, RotateCcw, Trash2 } from 'lucide-react';
import type { AttemptHistoryItem } from '../types/exam';
import { formatDuration } from '../utils/grader';

interface HistoryViewProps {
  items: AttemptHistoryItem[];
  onRetake: (item: AttemptHistoryItem) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
  onGoToInput: () => void;
}

function formatDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return iso;
  }
}

export function HistoryView({
  items,
  onRetake,
  onDelete,
  onClearAll,
  onGoToInput,
}: HistoryViewProps) {
  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Lịch sử làm bài
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Các bài thi đã hoàn thành được lưu cục bộ trên trình duyệt để bạn ôn lại bất cứ lúc nào.
          </p>
        </div>

        {items.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            Xóa toàn bộ lịch sử
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="p-10 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4">
          <p className="text-base font-medium text-slate-900 dark:text-slate-100">
            Chưa có bài làm nào được lưu
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Sau khi nộp bài thi hoặc bài luyện tập, kết quả và nội dung đề sẽ tự động hiển thị tại đây.
          </p>
          <button
            type="button"
            onClick={onGoToInput}
            className="inline-flex items-center justify-center px-4 py-2 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors cursor-pointer"
          >
            Bắt đầu tạo đề mới
          </button>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          {items.map((item) => {
            const scoreTone =
              item.score10 >= 8
                ? 'text-emerald-700 dark:text-emerald-400'
                : item.score10 >= 5
                  ? 'text-sky-700 dark:text-sky-400'
                  : 'text-rose-700 dark:text-rose-400';

            return (
              <article
                key={item.id}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
              >
                <div className="space-y-1.5 min-w-0">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {item.title}
                  </h2>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span>{formatDateTime(item.completedAt)}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {item.studyMode === 'practice' ? 'Luyện tập' : 'Thi thử'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      {formatDuration(item.durationSeconds)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-5 shrink-0">
                  <div className="text-left sm:text-right font-mono tabular-nums">
                    <div className={`text-xl font-bold ${scoreTone}`}>
                      {item.score10.toFixed(2).replace(/\.00$/, '')}/10
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Đúng {item.correct}/{item.total} câu
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onRetake(item)}
                      aria-label={`Làm lại đề "${item.title}"`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      Làm lại
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(item.id)}
                      aria-label={`Xóa bản ghi "${item.title}"`}
                      className="p-2 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
