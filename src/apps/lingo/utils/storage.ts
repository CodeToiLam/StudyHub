import type { HardClauseRecord, LessonItem, SplitMode, StudyStats, VocabItem } from '../types';
import { STARTER_VOCAB } from '../data/lessons';

const KEYS = {
  prefs: 'lingodesk_prefs_v1',
  progressPrefix: 'lingodesk_prog_',
  customLessons: 'lingodesk_custom_lessons_v1',
  vocab: 'lingodesk_vocab_v1',
  hardClauses: 'lingodesk_hard_clauses_v1',
  stats: 'lingodesk_stats_v1',
  activeText: 'lingodesk_active_text_v1',
  activeTitle: 'lingodesk_active_title_v1',
  theme: 'lingodesk_theme_v1',
} as const;

export interface UserPreferences {
  rate: number;
  repeatCount: number;
  pauseSec: number;
  splitMode: SplitMode;
  voiceId: string;
  blurText: boolean;
  fontSize: number;
}

export const DEFAULT_PREFS: UserPreferences = {
  rate: 0.8,
  repeatCount: 2,
  pauseSec: 3,
  splitMode: 'clause',
  voiceId: 'gemini:Kore:US',
  blurText: false,
  fontSize: 18,
};

function safeGet<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeSet(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

export function loadPreferences(): UserPreferences {
  return { ...DEFAULT_PREFS, ...safeGet<Partial<UserPreferences>>(KEYS.prefs, {}) };
}

export function savePreferences(prefs: UserPreferences): void {
  safeSet(KEYS.prefs, prefs);
}

export interface PassageProgress {
  currentIndex: number;
  starred: number[];
}

export function loadPassageProgress(contentHash: string, maxSegments: number): PassageProgress {
  const data = safeGet<Partial<PassageProgress>>(`${KEYS.progressPrefix}${contentHash}`, {});
  const currentIndex =
    typeof data.currentIndex === 'number' && data.currentIndex >= 0 && data.currentIndex < maxSegments
      ? data.currentIndex
      : 0;
  const starred = Array.isArray(data.starred)
    ? data.starred.filter((n): n is number => typeof n === 'number' && n >= 0 && n < maxSegments)
    : [];
  return { currentIndex, starred };
}

export function savePassageProgress(contentHash: string, progress: PassageProgress): void {
  if (!contentHash) return;
  safeSet(`${KEYS.progressPrefix}${contentHash}`, progress);
}

export function loadCustomLessons(): LessonItem[] {
  return safeGet<LessonItem[]>(KEYS.customLessons, []);
}

export function saveCustomLessons(lessons: LessonItem[]): void {
  safeSet(KEYS.customLessons, lessons);
}

export function loadVocabList(): VocabItem[] {
  const raw = localStorage.getItem(KEYS.vocab);
  if (raw === null) return STARTER_VOCAB;
  return safeGet<VocabItem[]>(KEYS.vocab, STARTER_VOCAB);
}

export function saveVocabList(items: VocabItem[]): void {
  safeSet(KEYS.vocab, items);
}

export function loadHardClauses(): HardClauseRecord[] {
  return safeGet<HardClauseRecord[]>(KEYS.hardClauses, []);
}

export function saveHardClauses(records: HardClauseRecord[]): void {
  safeSet(KEYS.hardClauses, records);
}

export function loadStudyStats(): StudyStats {
  return safeGet<StudyStats>(KEYS.stats, {
    checkedSentences: 0,
    totalAccuracySum: 0,
    writingReviewsCount: 0,
    lastActiveDate: '',
    streakDays: 1,
  });
}

export function saveStudyStats(stats: StudyStats): void {
  safeSet(KEYS.stats, stats);
}

export function loadTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(KEYS.theme);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore
  }
  return 'light';
}

export function saveTheme(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(KEYS.theme, theme);
  } catch {
    // ignore
  }
}

export function loadActiveDraft(): { title: string; text: string } | null {
  try {
    const text = localStorage.getItem(KEYS.activeText);
    const title = localStorage.getItem(KEYS.activeTitle);
    if (text && text.trim()) {
      return { title: title || 'Bài luyện nghe của bạn', text };
    }
  } catch {
    // ignore
  }
  return null;
}

export function saveActiveDraft(title: string, text: string): void {
  try {
    localStorage.setItem(KEYS.activeTitle, title);
    localStorage.setItem(KEYS.activeText, text);
  } catch {
    // ignore
  }
}
