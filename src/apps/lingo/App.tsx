import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AppSection, HardClauseRecord, LessonItem, StudyStats, VocabItem } from './types';
import { CURATED_LESSONS } from './data/lessons';
import { DictationStudio } from './components/DictationStudio';
import { WritingLab } from './components/WritingLab';
import { LessonLibrary } from './components/LessonLibrary';
import { VocabNotebook } from './components/VocabNotebook';
import { getBrowserEnglishVoices, resolveVoiceChoice } from './utils/audioEngine';
import {
  type UserPreferences,
  loadActiveDraft,
  loadCustomLessons,
  loadHardClauses,
  loadPreferences,
  loadStudyStats,
  loadVocabList,
  saveActiveDraft,
  saveCustomLessons,
  saveHardClauses,
  savePreferences,
  saveStudyStats,
  saveVocabList,
} from './utils/storage';
import type { StudyAppProps } from '../../core/types';

const NAV_ITEMS: { id: AppSection; label: string }[] = [
  { id: 'dictation', label: 'Nghe & Chép' },
  { id: 'writing', label: 'Luyện Viết' },
  { id: 'library', label: 'Thư Viện' },
  { id: 'vocab', label: 'Từ Vựng' },
];

export default function LingoApp({ isActive = true }: StudyAppProps) {
  const [section, setSection] = useState<AppSection>('dictation');
  const [prefs, setPrefs] = useState<UserPreferences>(() => loadPreferences());

  const initialPassage = useMemo(() => {
    const saved = loadActiveDraft();
    if (saved) return saved;
    return {
      title: CURATED_LESSONS[0].title,
      text: CURATED_LESSONS[0].content,
    };
  }, []);

  const [lessonTitle, setLessonTitle] = useState(initialPassage.title);
  const [rawText, setRawText] = useState(initialPassage.text);
  const [editRequestTick, setEditRequestTick] = useState(0);

  const [customLessons, setCustomLessons] = useState<LessonItem[]>(() => loadCustomLessons());
  const [vocabList, setVocabList] = useState<VocabItem[]>(() => loadVocabList());
  const [hardClauses, setHardClauses] = useState<HardClauseRecord[]>(() => loadHardClauses());
  const [stats, setStats] = useState<StudyStats>(() => loadStudyStats());

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2200);
  }, []);

  const handleUpdatePrefs = useCallback((patch: Partial<UserPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePreferences(next);
      return next;
    });
  }, []);

  const handleChangePassage = useCallback((title: string, text: string) => {
    setLessonTitle(title);
    setRawText(text);
    saveActiveDraft(title, text);
  }, []);

  const handleSaveAsCustomLesson = useCallback(
    (title: string, text: string) => {
      const item: LessonItem = {
        id: `custom-${Date.now()}`,
        title,
        topic: 'Bài tự thêm',
        level: 'B1',
        accentHint: 'US',
        description: 'Văn bản Tiếng Anh bạn đã dán và lưu để luyện nghe chép chính tả.',
        content: text,
        isCustom: true,
        createdAt: new Date().toISOString().slice(0, 10),
      };
      setCustomLessons((prev) => {
        const next = [item, ...prev.filter((l) => l.title !== title)];
        saveCustomLessons(next);
        return next;
      });
      showToast(`Đã lưu "${title}" vào Thư viện`);
    },
    [showToast],
  );

  const handleAddCustomLesson = useCallback((lesson: LessonItem) => {
    setCustomLessons((prev) => {
      const next = [lesson, ...prev];
      saveCustomLessons(next);
      return next;
    });
  }, []);

  const handleDeleteCustomLesson = useCallback(
    (id: string) => {
      setCustomLessons((prev) => {
        const next = prev.filter((l) => l.id !== id);
        saveCustomLessons(next);
        return next;
      });
      showToast('Đã xóa bài học khỏi Thư viện');
    },
    [showToast],
  );

  const handleSelectLesson = useCallback(
    (lesson: LessonItem) => {
      handleChangePassage(lesson.title, lesson.content);
      setSection('dictation');
      showToast(`Đã mở bài: ${lesson.title}`);
    },
    [handleChangePassage, showToast],
  );

  const handleAddVocabFromDictation = useCallback(
    (word: string, contextSentence: string, sourceLesson: string) => {
      const clean = word.trim();
      if (!clean) return;
      const alreadyExists = vocabList.some((v) => v.word.toLowerCase() === clean.toLowerCase());
      if (alreadyExists) {
        showToast(`"${clean}" đã có sẵn trong Sổ từ vựng`);
        return;
      }
      const entry: VocabItem = {
        id: `vocab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        word: clean,
        meaningVi: 'Từ cần ôn (vào Sổ từ vựng để tra nghĩa nhanh)',
        example: contextSentence,
        sourceLesson,
        mastered: false,
        addedAt: new Date().toISOString().slice(0, 10),
      };
      setVocabList((prev) => {
        const next = [entry, ...prev];
        saveVocabList(next);
        return next;
      });
      showToast(`Đã lưu "${clean}" vào Sổ từ vựng`);
    },
    [showToast, vocabList],
  );

  const handleAddVocabManual = useCallback(
    (item: Omit<VocabItem, 'id' | 'addedAt' | 'mastered'>) => {
      setVocabList((prev) => {
        const entry: VocabItem = {
          ...item,
          id: `vocab-${Date.now()}`,
          mastered: false,
          addedAt: new Date().toISOString().slice(0, 10),
        };
        const next = [entry, ...prev];
        saveVocabList(next);
        return next;
      });
      showToast(`Đã thêm "${item.word}" vào Sổ từ vựng`);
    },
    [showToast],
  );

  const handleToggleVocabMastered = useCallback((id: string) => {
    setVocabList((prev) => {
      const next = prev.map((v) => (v.id === id ? { ...v, mastered: !v.mastered } : v));
      saveVocabList(next);
      return next;
    });
  }, []);

  const handleDeleteVocab = useCallback(
    (id: string) => {
      setVocabList((prev) => {
        const next = prev.filter((v) => v.id !== id);
        saveVocabList(next);
        return next;
      });
      showToast('Đã xóa từ khỏi Sổ từ vựng');
    },
    [showToast],
  );

  const handleToggleHardClauseGlobal = useCallback(
    (text: string, sourceTitle: string, isNowStarred: boolean, accuracyPct?: number) => {
      setHardClauses((prev) => {
        let next: HardClauseRecord[];
        if (isNowStarred) {
          const exists = prev.find((c) => c.text === text);
          if (exists) {
            next = prev.map((c) =>
              c.text === text ? { ...c, accuracyPct: accuracyPct ?? c.accuracyPct } : c,
            );
          } else {
            next = [
              {
                id: `hc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                lessonTitle: sourceTitle,
                text,
                accuracyPct,
                savedAt: new Date().toISOString().slice(0, 10),
              },
              ...prev,
            ];
          }
        } else {
          next = prev.filter((c) => c.text !== text);
        }
        saveHardClauses(next);
        return next;
      });
    },
    [],
  );

  const handleDeleteHardClause = useCallback(
    (id: string) => {
      setHardClauses((prev) => {
        const next = prev.filter((c) => c.id !== id);
        saveHardClauses(next);
        return next;
      });
      showToast('Đã xóa câu khỏi danh sách câu khó');
    },
    [showToast],
  );

  const handlePracticeHardClauses = useCallback(
    (clauses: HardClauseRecord[]) => {
      if (!clauses.length) return;
      const combined = clauses.map((c) => c.text).join('\n');
      handleChangePassage(`Ôn tập ${clauses.length} câu khó`, combined);
      setSection('dictation');
      showToast(`Đã nạp ${clauses.length} câu khó vào Phòng nghe`);
    },
    [handleChangePassage, showToast],
  );

  const handleRecordDictationCheck = useCallback((accuracyPct: number) => {
    const today = new Date().toISOString().slice(0, 10);
    setStats((prev) => {
      const next: StudyStats = {
        ...prev,
        checkedSentences: prev.checkedSentences + 1,
        totalAccuracySum: prev.totalAccuracySum + accuracyPct,
        lastActiveDate: today,
      };
      saveStudyStats(next);
      return next;
    });
  }, []);

  const handleRecordWritingReview = useCallback(() => {
    const today = new Date().toISOString().slice(0, 10);
    setStats((prev) => {
      const next: StudyStats = {
        ...prev,
        writingReviewsCount: prev.writingReviewsCount + 1,
        lastActiveDate: today,
      };
      saveStudyStats(next);
      return next;
    });
  }, []);

  const handleSendWritingSampleToDictation = useCallback(
    (title: string, text: string) => {
      handleChangePassage(title, text);
      setSection('dictation');
      showToast('Đã chuyển bản mẫu sang Phòng nghe & chép!');
    },
    [handleChangePassage, showToast],
  );

  const activeVoice = useMemo(
    () => resolveVoiceChoice(prefs.voiceId, getBrowserEnglishVoices()),
    [prefs.voiceId],
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-16 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-[#0B1120]/95">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Single text element wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setSection('dictation');
            }}
            className="font-display text-lg font-bold tracking-tight whitespace-nowrap shrink-0 text-slate-900 dark:text-white"
          >
            LingoDesk
          </a>

          {/* Zone 2: 4 concise single-line text navigation links */}
          <nav
            aria-label="Điều hướng chính"
            className="hidden items-center gap-7 md:flex"
          >
            {NAV_ITEMS.map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`relative py-4 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'text-blue-600 dark:text-blue-400'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-0.5 bg-blue-600 dark:bg-blue-400"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => {
                setSection('dictation');
                setEditRequestTick((n) => n + 1);
              }}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 text-white transition-colors hover:bg-blue-600 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              Dán bài mới
            </button>
          </div>
        </div>

        {/* Mobile navigation row */}
        <nav
          aria-label="Điều hướng di động"
          className="flex items-center justify-around border-t border-slate-100 px-2 md:hidden dark:border-slate-800/80"
        >
          {NAV_ITEMS.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`py-2.5 text-xs font-medium whitespace-nowrap ${
                  active
                    ? 'border-b-2 border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content Container */}
      <main id="top" className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
        {section === 'dictation' && (
          <DictationStudio
            isActive={isActive}
            lessonTitle={lessonTitle}
            rawText={rawText}
            onChangePassage={handleChangePassage}
            onSaveAsCustomLesson={handleSaveAsCustomLesson}
            prefs={prefs}
            onUpdatePrefs={handleUpdatePrefs}
            onAddVocabWord={handleAddVocabFromDictation}
            onToggleHardClauseGlobal={handleToggleHardClauseGlobal}
            onRecordDictationCheck={handleRecordDictationCheck}
            editRequestTick={editRequestTick}
            onToast={showToast}
          />
        )}

        {section === 'writing' && (
          <WritingLab
            onSendToDictation={handleSendWritingSampleToDictation}
            onRecordReview={handleRecordWritingReview}
            onToast={showToast}
          />
        )}

        {section === 'library' && (
          <LessonLibrary
            curatedLessons={CURATED_LESSONS}
            customLessons={customLessons}
            onSelectLesson={handleSelectLesson}
            onAddCustomLesson={handleAddCustomLesson}
            onDeleteCustomLesson={handleDeleteCustomLesson}
            onToast={showToast}
          />
        )}

        {section === 'vocab' && (
          <VocabNotebook
            vocabList={vocabList}
            hardClauses={hardClauses}
            activeVoice={activeVoice}
            stats={stats}
            onAddVocabItem={handleAddVocabManual}
            onToggleMastered={handleToggleVocabMastered}
            onDeleteVocab={handleDeleteVocab}
            onDeleteHardClause={handleDeleteHardClause}
            onPracticeHardClauses={handlePracticeHardClauses}
            onToast={showToast}
          />
        )}
      </main>

      {/* Quiet Toast Feedback */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg dark:bg-slate-100 dark:text-slate-900"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
