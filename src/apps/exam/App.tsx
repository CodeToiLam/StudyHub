import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppView,
  AttemptHistoryItem,
  ExamConfig,
  Question,
  SectionGroup,
} from './types/exam';
import {
  SAMPLE_EXAM_COMBINED,
  SAMPLE_EXAM_TITLE,
} from './data/sampleExam';
import {
  inferExamTitle,
  parseAnswers,
  parseQuestions,
  splitExamAndAnswerKey,
} from './utils/examParser';
import { gradeExam, prepareExamSession } from './utils/grader';
import {
  clearHistory,
  deleteHistoryItem,
  loadDraft,
  loadHistory,
  saveDraft,
  saveHistoryItem,
  updateHistoryItemScore,
} from './utils/storage';
import type { StudyAppProps } from '../../core/types';
import { TopBar } from './components/TopBar';
import { InputView } from './components/InputView';
import { QuizView } from './components/QuizView';
import { ResultView } from './components/ResultView';
import { HistoryView } from './components/HistoryView';

interface ActiveSession {
  title: string;
  questions: Question[];
  sections: Record<string, SectionGroup>;
  answerKey: Record<number, string>;
  acceptedAlternatives: Record<number, string[]>;
  explanations: Record<number, string>;
  config: ExamConfig;
  rawQuestionsSnapshot: string;
  rawAnswersSnapshot: string;
  isRetryWrongSession: boolean;
}

const DEFAULT_CONFIG: ExamConfig = {
  studyMode: 'exam',
  timerMinutes: 0,
  shuffleQuestions: false,
  shuffleOptions: false,
};

export default function ExamApp({ isActive = true }: StudyAppProps) {
  const [activeView, setActiveView] = useState<AppView>('input');

  // Input form state
  const [examTitle, setExamTitle] = useState<string>(() => loadDraft()?.examTitle ?? '');
  const [rawQuestions, setRawQuestions] = useState<string>(
    () => loadDraft()?.rawQuestions ?? ''
  );
  const [rawAnswers, setRawAnswers] = useState<string>(
    () => loadDraft()?.rawAnswers ?? ''
  );
  const [config, setConfig] = useState<ExamConfig>(DEFAULT_CONFIG);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Active exam & result state
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [userAnswers, setUserAnswers] = useState<Record<number, string>>({});
  const [flaggedIds, setFlaggedIds] = useState<number[]>([]);
  const [manualOverrides, setManualOverrides] = useState<Record<number, boolean>>({});
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [hasSubmitted, setHasSubmitted] = useState<boolean>(false);
  const [timedOut, setTimedOut] = useState<boolean>(false);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState<boolean>(false);
  const [history, setHistory] = useState<AttemptHistoryItem[]>(() => loadHistory());

  const currentHistoryIdRef = useRef<string | null>(null);

  // Persist input draft cleanly
  useEffect(() => {
    saveDraft({ examTitle, rawQuestions, rawAnswers });
  }, [examTitle, rawQuestions, rawAnswers]);

  const startExamFromRaw = useCallback(
    (params: {
      rawQ: string;
      rawA: string;
      titleInput: string;
      runConfig: ExamConfig;
    }): boolean => {
      const { examText, answerText: autoAnswer } = splitExamAndAnswerKey(params.rawQ);
      const finalAnswerText = params.rawA.trim() ? params.rawA.trim() : autoAnswer;

      const qRes = parseQuestions(examText);
      if (qRes.error) {
        setValidationError(qRes.error);
        return false;
      }

      const aRes = parseAnswers(finalAnswerText, qRes.questions);
      if (aRes.error) {
        setValidationError(aRes.error);
        return false;
      }

      const prepared = prepareExamSession({
        questions: qRes.questions,
        answerKey: aRes.answerKey,
        acceptedAlternatives: aRes.acceptedAlternatives,
        explanations: aRes.explanations,
        shuffleQuestions: params.runConfig.shuffleQuestions,
        shuffleOptions: params.runConfig.shuffleOptions,
      });

      const resolvedTitle =
        params.titleInput.trim() || inferExamTitle(examText, prepared.questions.length);

      setValidationError(null);
      setSession({
        title: resolvedTitle,
        questions: prepared.questions,
        sections: qRes.sections,
        answerKey: prepared.answerKey,
        acceptedAlternatives: prepared.acceptedAlternatives,
        explanations: prepared.explanations,
        config: params.runConfig,
        rawQuestionsSnapshot: examText,
        rawAnswersSnapshot: finalAnswerText,
        isRetryWrongSession: false,
      });
      setUserAnswers({});
      setFlaggedIds([]);
      setManualOverrides({});
      setElapsedSeconds(0);
      setIsPaused(false);
      setHasSubmitted(false);
      setTimedOut(false);
      setShowSubmitConfirm(false);
      currentHistoryIdRef.current = null;
      setActiveView('quiz');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return true;
    },
    []
  );

  // Support ?autostart=1 for instant demo launch & testing
  useEffect(() => {
    if (!isActive) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      setExamTitle(SAMPLE_EXAM_TITLE);
      setRawQuestions(SAMPLE_EXAM_COMBINED);
      setRawAnswers('');
      startExamFromRaw({
        rawQ: SAMPLE_EXAM_COMBINED,
        rawA: '',
        titleInput: SAMPLE_EXAM_TITLE,
        runConfig: { ...DEFAULT_CONFIG, timerMinutes: 15 },
      });
    }
  }, [isActive, startExamFromRaw]);

  // Grade calculation (reactive to manual self-grade overrides on Result screen)
  const gradedResult = useMemo(() => {
    if (!session) return null;
    return gradeExam({
      questions: session.questions,
      userAnswers,
      answerKey: session.answerKey,
      acceptedAlternatives: session.acceptedAlternatives,
      explanations: session.explanations,
      manualOverrides,
    });
  }, [session, userAnswers, manualOverrides]);

  const finalizeSubmit = useCallback(
    (wasTimedOut = false) => {
      if (!session) return;
      const result = gradeExam({
        questions: session.questions,
        userAnswers,
        answerKey: session.answerKey,
        acceptedAlternatives: session.acceptedAlternatives,
        explanations: session.explanations,
        manualOverrides,
      });

      const recordId = `attempt-${Date.now()}`;
      currentHistoryIdRef.current = recordId;

      const updatedHistory = saveHistoryItem({
        id: recordId,
        title: session.isRetryWrongSession
          ? `${session.title} (Ôn câu sai)`
          : session.title,
        completedAt: new Date().toISOString(),
        durationSeconds: elapsedSeconds,
        studyMode: session.config.studyMode,
        score10: result.summary.score10,
        correct: result.summary.correct,
        total: result.summary.total,
        rawQuestions: session.rawQuestionsSnapshot,
        rawAnswers: session.rawAnswersSnapshot,
      });

      setHistory(updatedHistory);
      setTimedOut(wasTimedOut);
      setHasSubmitted(true);
      setShowSubmitConfirm(false);
      setIsPaused(false);
      setActiveView('result');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [session, userAnswers, manualOverrides, elapsedSeconds]
  );

  // Active exam timer tick
  useEffect(() => {
    if (!isActive || activeView !== 'quiz' || !session || isPaused || hasSubmitted) {
      return;
    }

    const interval = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    return () => window.clearInterval(interval);
  }, [isActive, activeView, session, isPaused, hasSubmitted]);

  // Auto-submit when countdown hits 0
  useEffect(() => {
    if (
      isActive &&
      activeView === 'quiz' &&
      session &&
      session.config.timerMinutes > 0 &&
      !hasSubmitted &&
      elapsedSeconds >= session.config.timerMinutes * 60
    ) {
      finalizeSubmit(true);
    }
  }, [isActive, activeView, session, hasSubmitted, elapsedSeconds, finalizeSubmit]);

  const handleLoadSample = () => {
    setExamTitle(SAMPLE_EXAM_TITLE);
    setRawQuestions(SAMPLE_EXAM_COMBINED);
    setRawAnswers('');
    setValidationError(null);
    setActiveView('input');
  };

  const handleClearInput = () => {
    setExamTitle('');
    setRawQuestions('');
    setRawAnswers('');
    setValidationError(null);
  };

  const handleStartExam = () => {
    startExamFromRaw({
      rawQ: rawQuestions,
      rawA: rawAnswers,
      titleInput: examTitle,
      runConfig: config,
    });
  };

  const handleSelectAnswer = (questionId: number, value: string) => {
    setUserAnswers((prev) => {
      if (!value) {
        const next = { ...prev };
        delete next[questionId];
        return next;
      }
      return { ...prev, [questionId]: value };
    });
  };

  const handleToggleFlag = (questionId: number) => {
    setFlaggedIds((prev) =>
      prev.includes(questionId)
        ? prev.filter((id) => id !== questionId)
        : [...prev, questionId]
    );
  };

  const handleRetryAll = () => {
    if (!session) return;
    startExamFromRaw({
      rawQ: session.rawQuestionsSnapshot,
      rawA: session.rawAnswersSnapshot,
      titleInput: session.title,
      runConfig: session.config,
    });
  };

  const handleRetryWrongOnly = () => {
    if (!session || !gradedResult) return;
    const wrongItems = gradedResult.graded.filter((g) => !g.isCorrect);
    if (wrongItems.length === 0) return;

    const newQuestions: Question[] = [];
    const newAnswerKey: Record<number, string> = {};
    const newAlternatives: Record<number, string[]> = {};
    const newExplanations: Record<number, string> = {};

    let lastSectionId: string | null = null;
    wrongItems.forEach((item, idx) => {
      const newId = idx + 1;
      const origQ = item.question;
      const shouldShowSection =
        Boolean(origQ.sectionId) && origQ.sectionId !== lastSectionId;
      const attachedIntro = shouldShowSection
        ? origQ.sectionIntro ||
          (origQ.sectionId && session.sections[origQ.sectionId]
            ? session.sections[origQ.sectionId].content
            : '')
        : '';
      lastSectionId = origQ.sectionId;

      newQuestions.push({
        ...origQ,
        id: newId,
        sectionIntro: attachedIntro,
      });
      newAnswerKey[newId] = item.correctAnswer;
      newAlternatives[newId] = item.acceptedAlternatives;
      if (item.explanation) {
        newExplanations[newId] = item.explanation;
      }
    });

    setSession({
      ...session,
      questions: newQuestions,
      answerKey: newAnswerKey,
      acceptedAlternatives: newAlternatives,
      explanations: newExplanations,
      isRetryWrongSession: true,
    });
    setUserAnswers({});
    setFlaggedIds([]);
    setManualOverrides({});
    setElapsedSeconds(0);
    setIsPaused(false);
    setHasSubmitted(false);
    setTimedOut(false);
    setShowSubmitConfirm(false);
    setActiveView('quiz');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRetakeFromHistory = (item: AttemptHistoryItem) => {
    setExamTitle(item.title);
    setRawQuestions(item.rawQuestions);
    setRawAnswers(item.rawAnswers);
    setValidationError(null);
    startExamFromRaw({
      rawQ: item.rawQuestions,
      rawA: item.rawAnswers,
      titleInput: item.title,
      runConfig: { ...config, studyMode: item.studyMode },
    });
  };

  const handleDeleteHistory = (id: string) => {
    setHistory(deleteHistoryItem(id));
  };

  const handleClearHistory = () => {
    setHistory(clearHistory());
  };

  const handleToggleManualOverride = (questionId: number, markAsCorrect: boolean) => {
    const nextOverrides = {
      ...manualOverrides,
      [questionId]: markAsCorrect,
    };
    setManualOverrides(nextOverrides);

    if (session && currentHistoryIdRef.current) {
      const updated = gradeExam({
        questions: session.questions,
        userAnswers,
        answerKey: session.answerKey,
        acceptedAlternatives: session.acceptedAlternatives,
        explanations: session.explanations,
        manualOverrides: nextOverrides,
      });
      setHistory(
        updateHistoryItemScore(
          currentHistoryIdRef.current,
          updated.summary.score10,
          updated.summary.correct
        )
      );
    }
  };

  // TopBar contextual single primary action
  const primaryActionLabel =
    activeView === 'quiz'
      ? 'Nộp bài'
      : activeView === 'result'
        ? 'Tạo đề mới'
        : 'Dùng đề mẫu';

  const handleTopBarPrimaryAction = () => {
    if (activeView === 'quiz') {
      setShowSubmitConfirm(true);
    } else if (activeView === 'result') {
      setActiveView('input');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      handleLoadSample();
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <TopBar
        activeView={activeView}
        hasActiveQuiz={Boolean(session)}
        hasResult={Boolean(session && hasSubmitted)}
        historyCount={history.length}
        onNavigate={(view) => {
          setActiveView(view);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onPrimaryAction={handleTopBarPrimaryAction}
        primaryActionLabel={primaryActionLabel}
      />

      <div className="flex-1">
        {activeView === 'input' && (
          <InputView
            examTitle={examTitle}
            rawQuestions={rawQuestions}
            rawAnswers={rawAnswers}
            config={config}
            validationError={validationError}
            onChangeTitle={setExamTitle}
            onChangeQuestions={(val) => {
              setRawQuestions(val);
              if (validationError) setValidationError(null);
            }}
            onChangeAnswers={(val) => {
              setRawAnswers(val);
              if (validationError) setValidationError(null);
            }}
            onChangeConfig={setConfig}
            onLoadSample={handleLoadSample}
            onClearAll={handleClearInput}
            onStartExam={handleStartExam}
          />
        )}

        {isActive && activeView === 'quiz' && session && (
          <QuizView
            examTitle={session.title}
            questions={session.questions}
            sections={session.sections}
            answerKey={session.answerKey}
            acceptedAlternatives={session.acceptedAlternatives}
            explanations={session.explanations}
            userAnswers={userAnswers}
            flaggedIds={flaggedIds}
            studyMode={session.config.studyMode}
            timerMinutes={session.config.timerMinutes}
            elapsedSeconds={elapsedSeconds}
            isPaused={isPaused}
            showSubmitConfirm={showSubmitConfirm}
            isRetryWrongSession={session.isRetryWrongSession}
            onSelectAnswer={handleSelectAnswer}
            onToggleFlag={handleToggleFlag}
            onTogglePause={() => setIsPaused((prev) => !prev)}
            onRequestSubmit={() => setShowSubmitConfirm(true)}
            onCancelSubmit={() => setShowSubmitConfirm(false)}
            onConfirmSubmit={() => finalizeSubmit(false)}
            onExitToInput={() => setActiveView('input')}
          />
        )}

        {activeView === 'result' && session && gradedResult && (
          <ResultView
            examTitle={session.title}
            graded={gradedResult.graded}
            summary={gradedResult.summary}
            durationSeconds={elapsedSeconds}
            timedOut={timedOut}
            onToggleManualOverride={handleToggleManualOverride}
            onRetryWrongOnly={handleRetryWrongOnly}
            onRetryAll={handleRetryAll}
            onCreateNew={() => {
              setActiveView('input');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {activeView === 'history' && (
          <HistoryView
            items={history}
            onRetake={handleRetakeFromHistory}
            onDelete={handleDeleteHistory}
            onClearAll={handleClearHistory}
            onGoToInput={() => setActiveView('input')}
          />
        )}
      </div>

      <footer className="border-t border-slate-200 dark:border-slate-800 py-5 px-4 sm:px-6 text-center text-xs text-slate-500 dark:text-slate-400 no-print">
        Luyện Đề — Hỗ trợ Trắc nghiệm, Đọc hiểu, Điền từ và Tự luận viết lại câu
      </footer>
    </div>
  );
}
