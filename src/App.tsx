import { Suspense, useCallback, useEffect, useState } from 'react';
import { GraduationCap, LayoutGrid, Loader2, Moon, Sun } from 'lucide-react';
import { AppLauncher } from './core/AppLauncher';
import { ErrorBoundary } from './core/ErrorBoundary';
import { DEFAULT_APP_ID, STUDY_APPS } from './core/registry';
import { readStorage, writeStorage } from './core/storage';
import { useSharedTheme } from './core/theme';

const ACTIVE_APP_KEY = 'studyhub_active_app_v1';
const LEGACY_WORKSPACE_KEY = 'studyhub_workspace_v1';
const HOME_ID = 'home';

function isValidAppId(id: string | null | undefined): id is string {
  return Boolean(id && STUDY_APPS.some((app) => app.id === id));
}

function getHashTarget(): string | null {
  const hash = window.location.hash.replace(/^#/, '').trim();
  if (hash === HOME_ID) return HOME_ID;
  return isValidAppId(hash) ? hash : null;
}

function getInitialRoute(): string {
  const fromHash = getHashTarget();
  if (fromHash) return fromHash;
  const saved = readStorage(ACTIVE_APP_KEY) ?? readStorage(LEGACY_WORKSPACE_KEY);
  if (saved === HOME_ID || isValidAppId(saved)) return saved;
  return DEFAULT_APP_ID;
}

function AppLoadingFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center gap-2 text-sm text-slate-500 dark:text-slate-400">
      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
      Đang tải ứng dụng...
    </div>
  );
}

export default function App() {
  const { theme, toggleTheme } = useSharedTheme();
  const [activeId, setActiveId] = useState<string>(getInitialRoute);
  const [visitedIds, setVisitedIds] = useState<string[]>(() =>
    isValidAppId(activeId) ? [activeId] : [],
  );

  const navigate = useCallback((nextId: string) => {
    setActiveId(nextId);
    if (isValidAppId(nextId)) {
      setVisitedIds((prev) => (prev.includes(nextId) ? prev : [...prev, nextId]));
    }
    writeStorage(ACTIVE_APP_KEY, nextId);
    window.history.replaceState(null, '', `#${nextId}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const target = getHashTarget();
      if (!target) return;
      setActiveId(target);
      if (isValidAppId(target)) {
        setVisitedIds((prev) => (prev.includes(target) ? prev : [...prev, target]));
      }
      writeStorage(ACTIVE_APP_KEY, target);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="no-print sticky top-0 z-[60] h-[var(--hub-header-h)] border-b border-slate-200 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/95">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6">
          <button
            type="button"
            onClick={() => navigate(HOME_ID)}
            title="Xem tất cả ứng dụng học tập"
            className="flex min-w-0 shrink-0 items-center gap-2.5 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <GraduationCap className="size-5" aria-hidden="true" />
            </span>
            <div className="hidden min-w-0 sm:block">
              <div className="truncate text-base font-bold tracking-tight">StudyHub</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Học tập tập trung
              </div>
            </div>
          </button>

          <nav
            aria-label="Chọn ứng dụng học tập"
            className="flex min-w-0 flex-1 items-center justify-end gap-1 overflow-x-auto [scrollbar-width:none] sm:flex-initial"
          >
            <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
              {STUDY_APPS.map((app) => {
                const Icon = app.icon;
                const active = activeId === app.id;
                return (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => navigate(app.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold whitespace-nowrap transition-all sm:px-3.5 sm:text-sm ${
                      active
                        ? 'bg-white text-indigo-600 shadow-sm dark:bg-slate-800 dark:text-indigo-400'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    <Icon className="size-4" aria-hidden="true" />
                    {app.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => navigate(HOME_ID)}
              aria-label="Tất cả ứng dụng"
              aria-current={activeId === HOME_ID ? 'page' : undefined}
              title="Tất cả ứng dụng"
              className={`ml-1 inline-flex size-9 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                activeId === HOME_ID
                  ? 'border-indigo-200 bg-indigo-50 text-indigo-600 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-400'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <LayoutGrid className="size-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
              title={theme === 'dark' ? 'Giao diện sáng' : 'Giao diện tối'}
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? (
                <Sun className="size-4 text-amber-400" aria-hidden="true" />
              ) : (
                <Moon className="size-4" aria-hidden="true" />
              )}
            </button>
          </nav>
        </div>
      </header>

      {activeId === HOME_ID && <AppLauncher apps={STUDY_APPS} onSelect={navigate} />}

      {/* Lazy-load each app on first visit, then keep it mounted so drafts and progress survive tab switches. */}
      {STUDY_APPS.map((app) => {
        if (!visitedIds.includes(app.id)) return null;
        const AppComponent = app.component;
        const isActive = activeId === app.id;
        return (
          <div key={app.id} hidden={!isActive}>
            <ErrorBoundary appLabel={app.label}>
              <Suspense fallback={<AppLoadingFallback />}>
                <AppComponent isActive={isActive} theme={theme} onToggleTheme={toggleTheme} />
              </Suspense>
            </ErrorBoundary>
          </div>
        );
      })}
    </div>
  );
}
