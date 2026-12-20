import type { AppView } from '../types/exam';

interface TopBarProps {
  activeView: AppView;
  hasActiveQuiz: boolean;
  hasResult: boolean;
  historyCount: number;
  onNavigate: (view: AppView) => void;
  onPrimaryAction: () => void;
  primaryActionLabel: string;
}

export function TopBar({
  activeView,
  hasActiveQuiz,
  hasResult,
  historyCount,
  onNavigate,
  onPrimaryAction,
  primaryActionLabel,
}: TopBarProps) {
  const navItems: Array<{
    id: AppView;
    label: string;
    count?: number;
    disabled?: boolean;
  }> = [
    { id: 'input', label: 'Soạn đề' },
    { id: 'quiz', label: 'Làm bài', disabled: !hasActiveQuiz },
    { id: 'result', label: 'Kết quả', disabled: !hasResult },
    {
      id: 'history',
      label: 'Lịch sử',
      count: historyCount > 0 ? historyCount : undefined,
    },
  ];

  return (
    <header className="sticky top-16 z-30 bg-white/95 dark:bg-slate-950/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 no-print">
      <div className="max-w-6xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-8">
        {/* Zone 1: Brand wordmark (single text element) */}
        <button
          type="button"
          onClick={() => onNavigate('input')}
          className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 hover:text-sky-600 dark:hover:text-sky-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-600 rounded"
        >
          Luyện Đề
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label="Điều hướng chính"
          className="flex items-center gap-2.5 sm:gap-7"
        >
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={item.disabled}
                onClick={() => onNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
                  isActive
                    ? 'text-slate-900 dark:text-slate-50'
                    : item.disabled
                      ? 'text-slate-300 dark:text-slate-700 cursor-not-allowed'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer'
                }`}
              >
                {item.label}
                {item.count !== undefined && (
                  <span className="hidden sm:inline font-mono tabular-nums">
                    {' '}
                    ({item.count})
                  </span>
                )}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-sky-600 dark:bg-sky-400"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary contextual action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={onPrimaryAction}
            className="px-3 py-1.5 sm:px-4 sm:py-2 text-xs sm:text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400 dark:text-slate-950 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
          >
            {primaryActionLabel}
          </button>
        </div>
      </div>
    </header>
  );
}
