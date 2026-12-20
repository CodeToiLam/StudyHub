import { ArrowRight, PlusCircle } from 'lucide-react';
import type { StudyAppDefinition } from './types';

interface AppLauncherProps {
  apps: readonly StudyAppDefinition[];
  onSelect: (appId: string) => void;
}

export function AppLauncher({ apps, onSelect }: AppLauncherProps) {
  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:py-14">
      <div className="mb-8">
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-50">
          Không gian học tập
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-600 sm:text-base dark:text-slate-400">
          Chọn một công cụ để bắt đầu. Các công cụ mới sẽ tự động xuất hiện tại đây khi bạn đăng ký trong{' '}
          <code className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-xs text-slate-800 dark:bg-slate-800 dark:text-slate-200">
            src/core/registry.ts
          </code>
          .
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {apps.map((app) => {
          const Icon = app.icon;
          return (
            <button
              key={app.id}
              type="button"
              onClick={() => onSelect(app.id)}
              className="group flex flex-col items-start rounded-2xl border border-slate-200 bg-white p-6 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-500/60"
            >
              <span className={`mb-4 flex size-11 items-center justify-center rounded-xl ${app.accentClass}`}>
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {app.label}
              </h2>
              <p className="mt-1.5 flex-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {app.description}
              </p>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                Mở ứng dụng
                <ArrowRight
                  className="size-3.5 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </button>
          );
        })}

        <div className="flex flex-col items-start justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-left dark:border-slate-700 dark:bg-slate-900/40">
          <span className="mb-3 flex size-10 items-center justify-center rounded-xl bg-slate-200/70 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
            <PlusCircle className="size-5" aria-hidden="true" />
          </span>
          <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            Sẵn sàng mở rộng
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Thêm thư mục mới trong{' '}
            <code className="font-mono text-[11px]">src/apps/&lt;ten-app&gt;</code> và khai báo 1 dòng trong registry.
          </p>
        </div>
      </div>
    </main>
  );
}
