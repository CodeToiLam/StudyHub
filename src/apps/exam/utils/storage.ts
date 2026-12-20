import type { AttemptHistoryItem } from '../types/exam';

const HISTORY_KEY = 'luyende_attempt_history_v1';
const DRAFT_KEY = 'luyende_draft_input_v1';
const THEME_KEY = 'luyende_theme_v1';

export interface InputDraft {
  rawQuestions: string;
  rawAnswers: string;
  examTitle: string;
}

export function loadHistory(): AttemptHistoryItem[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHistoryItem(item: AttemptHistoryItem): AttemptHistoryItem[] {
  const current = loadHistory();
  const next = [item, ...current].slice(0, 30);
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors cleanly
  }
  return next;
}

export function deleteHistoryItem(id: string): AttemptHistoryItem[] {
  const next = loadHistory().filter((item) => item.id !== id);
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function updateHistoryItemScore(
  id: string,
  score10: number,
  correct: number
): AttemptHistoryItem[] {
  const next = loadHistory().map((item) =>
    item.id === id ? { ...item, score10, correct } : item
  );
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function clearHistory(): AttemptHistoryItem[] {
  try {
    window.localStorage.removeItem(HISTORY_KEY);
  } catch {
    // Ignore
  }
  return [];
}

export function loadDraft(): InputDraft | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      typeof parsed?.rawQuestions === 'string' &&
      typeof parsed?.rawAnswers === 'string'
    ) {
      return {
        rawQuestions: parsed.rawQuestions,
        rawAnswers: parsed.rawAnswers,
        examTitle: typeof parsed.examTitle === 'string' ? parsed.examTitle : '',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveDraft(draft: InputDraft): void {
  try {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Ignore
  }
}

export function loadTheme(): 'light' | 'dark' {
  try {
    const stored = window.localStorage.getItem(THEME_KEY);
    if (stored === 'dark' || stored === 'light') return stored;
  } catch {
    // Ignore
  }
  return 'light';
}

export function saveTheme(theme: 'light' | 'dark'): void {
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore
  }
}
