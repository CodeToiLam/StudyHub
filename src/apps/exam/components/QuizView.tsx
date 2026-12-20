import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Flag,
  Pause,
  Play,
  Send,
  XCircle,
} from 'lucide-react';
import type { Question, SectionGroup, StudyMode } from '../types/exam';
import { checkQuestionAnswer, formatDuration } from '../utils/grader';

interface QuizViewProps {
  examTitle: string;
  questions: Question[];
  sections: Record<string, SectionGroup>;
  answerKey: Record<number, string>;
  acceptedAlternatives: Record<number, string[]>;
  explanations: Record<number, string>;
  userAnswers: Record<number, string>;
  flaggedIds: number[];
  studyMode: StudyMode;
  timerMinutes: number;
  elapsedSeconds: number;
  isPaused: boolean;
  showSubmitConfirm: boolean;
  isRetryWrongSession: boolean;
  onSelectAnswer: (questionId: number, value: string) => void;
  onToggleFlag: (questionId: number) => void;
  onTogglePause: () => void;
  onRequestSubmit: () => void;
  onCancelSubmit: () => void;
  onConfirmSubmit: () => void;
  onExitToInput: () => void;
}

type QuizFilter = 'all' | 'unanswered' | 'flagged';

export function QuizView({
  examTitle,
  questions,
  sections,
  answerKey,
  acceptedAlternatives,
  explanations,
  userAnswers,
  flaggedIds,
  studyMode,
  timerMinutes,
  elapsedSeconds,
  isPaused,
  showSubmitConfirm,
  isRetryWrongSession,
  onSelectAnswer,
  onToggleFlag,
  onTogglePause,
  onRequestSubmit,
  onCancelSubmit,
  onConfirmSubmit,
  onExitToInput,
}: QuizViewProps) {
  const [filter, setFilter] = useState<QuizFilter>('all');
  const [checkedPracticeIds, setCheckedPracticeIds] = useState<Record<number, boolean>>({});
  const [openPassageForQ, setOpenPassageForQ] = useState<Record<number, boolean>>({});
  const [mobileMapOpen, setMobileMapOpen] = useState(false);

  const flaggedSet = useMemo(() => new Set(flaggedIds), [flaggedIds]);

  const answeredCount = useMemo(
    () => questions.filter((q) => Boolean(userAnswers[q.id]?.trim())).length,
    [questions, userAnswers]
  );
  const unansweredCount = questions.length - answeredCount;
  const progressPercent =
    questions.length > 0 ? Math.round((answeredCount / questions.length) * 100) : 0;

  const remainingSeconds =
    timerMinutes > 0 ? Math.max(0, timerMinutes * 60 - elapsedSeconds) : null;
  const isLowTime = remainingSeconds !== null && remainingSeconds <= 120;

  const visibleQuestions = useMemo(() => {
    if (filter === 'unanswered') {
      return questions.filter((q) => !userAnswers[q.id]?.trim());
    }
    if (filter === 'flagged') {
      return questions.filter((q) => flaggedSet.has(q.id));
    }
    return questions;
  }, [filter, questions, userAnswers, flaggedSet]);

  useEffect(() => {
    if (!showSubmitConfirm) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancelSubmit();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showSubmitConfirm, onCancelSubmit]);

  const jumpToQuestion = (id: number) => {
    if (filter !== 'all') {
      setFilter('all');
    }
    setMobileMapOpen(false);
    window.requestAnimationFrame(() => {
      const target = document.getElementById(`question-${id}`);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  };

  const togglePracticeCheck = (qid: number) => {
    setCheckedPracticeIds((prev) => ({ ...prev, [qid]: !prev[qid] }));
  };

  const toggleInlinePassage = (qid: number) => {
    setOpenPassageForQ((prev) => ({ ...prev, [qid]: !prev[qid] }));
  };

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      {/* Compact exam title & mode line */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 text-balance">
            {examTitle}
          </h1>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            <span>{studyMode === 'practice' ? 'Chế độ luyện tập' : 'Chế độ thi thử'}</span>
            {isRetryWrongSession && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-sky-700 dark:text-sky-400">
                  Ôn lại câu làm sai
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>
              <span className="font-mono tabular-nums">{questions.length}</span> câu hỏi
            </span>
          </div>
        </div>

        {/* Mobile quick map toggle (not fixed, avoids mobile sticky bloat) */}
        <div className="lg:hidden flex items-center justify-between gap-3 p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="flex items-center gap-3 text-sm font-mono tabular-nums">
            <span
              className={`inline-flex items-center gap-1.5 font-semibold ${
                isLowTime
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              <Clock className="w-4 h-4" aria-hidden="true" />
              {remainingSeconds !== null
                ? formatDuration(remainingSeconds)
                : formatDuration(elapsedSeconds)}
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
            <span className="text-slate-700 dark:text-slate-300">
              {answeredCount}/{questions.length}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileMapOpen((prev) => !prev)}
            aria-expanded={mobileMapOpen}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg cursor-pointer"
          >
            Danh sách câu
            {mobileMapOpen ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Collapsible mobile navigator */}
      {mobileMapOpen && (
        <div className="lg:hidden mb-6 p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4">
          <div className="grid grid-cols-6 sm:grid-cols-8 gap-2">
            {questions.map((q) => {
              const isDone = Boolean(userAnswers[q.id]?.trim());
              const isFlagged = flaggedSet.has(q.id);
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => jumpToQuestion(q.id)}
                  aria-label={`Đi tới câu ${q.id} — ${isDone ? 'Đã làm' : 'Chưa làm'}${isFlagged ? ', Đánh dấu' : ''}`}
                  className={`h-10 rounded-lg text-xs font-mono font-semibold tabular-nums border transition-colors cursor-pointer ${
                    isFlagged
                      ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-400 dark:border-amber-600 text-amber-800 dark:text-amber-200'
                      : isDone
                        ? 'bg-sky-600 dark:bg-sky-500 border-sky-600 dark:border-sky-500 text-white dark:text-slate-950'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {q.id}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Two-zone Desktop Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Main Stage: Exam Paper */}
        <div className="lg:col-span-8 space-y-6">
          {isPaused ? (
            <div className="p-10 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4">
              <p className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                Đang tạm dừng đồng hồ
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Nội dung câu hỏi được tạm ẩn trong lúc nghỉ. Nhấn tiếp tục để làm bài tiếp.
              </p>
              <button
                type="button"
                onClick={onTogglePause}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4" aria-hidden="true" />
                Tiếp tục làm bài
              </button>
            </div>
          ) : visibleQuestions.length === 0 ? (
            <div className="p-8 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
              <p className="text-base font-medium text-slate-900 dark:text-slate-100">
                {filter === 'unanswered'
                  ? 'Bạn đã hoàn thành tất cả các câu hỏi.'
                  : 'Chưa có câu hỏi nào được đánh dấu xem lại.'}
              </p>
              <button
                type="button"
                onClick={() => setFilter('all')}
                className="text-sm font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
              >
                Hiển thị tất cả câu hỏi
              </button>
            </div>
          ) : (
            visibleQuestions.map((q) => {
              const savedVal = userAnswers[q.id] ?? '';
              const isFlagged = flaggedSet.has(q.id);
              const sectionGroup = q.sectionId ? sections[q.sectionId] : undefined;
              const canPeekPassage =
                Boolean(sectionGroup) &&
                !q.sectionIntro &&
                (sectionGroup?.content.length ?? 0) > 120;
              const isPassagePeeking = Boolean(openPassageForQ[q.id]);

              const showPracticeFeedback =
                studyMode === 'practice' && Boolean(checkedPracticeIds[q.id]);
              const practiceCorrect = showPracticeFeedback
                ? checkQuestionAnswer(
                    q,
                    savedVal,
                    answerKey[q.id],
                    acceptedAlternatives[q.id]
                  )
                : false;

              return (
                <div key={q.id} className="space-y-4">
                  {/* Section header or Reading Passage */}
                  {q.sectionIntro && (
                    <section
                      aria-label={`Phần hướng dẫn trước câu ${q.id}`}
                      className="p-5 sm:p-6 rounded-xl bg-slate-100/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                    >
                      <div className="flex items-center gap-2 text-xs font-semibold text-sky-700 dark:text-sky-400 mb-2.5">
                        <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Phần nội dung / Hướng dẫn</span>
                      </div>
                      <div className="text-sm sm:text-[15px] leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words">
                        {q.sectionIntro}
                      </div>
                    </section>
                  )}

                  {/* Question Card */}
                  <article
                    id={`question-${q.id}`}
                    className="scroll-mt-24 p-5 sm:p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span className="text-sm font-bold text-sky-700 dark:text-sky-400">
                          Câu <span className="font-mono tabular-nums">{q.id}</span>
                        </span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {q.type === 'mcq' ? 'Trắc nghiệm' : 'Tự luận'}
                        </span>
                        {canPeekPassage && (
                          <>
                            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                            <button
                              type="button"
                              onClick={() => toggleInlinePassage(q.id)}
                              aria-expanded={isPassagePeeking}
                              className="inline-flex items-center gap-1 text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                            >
                              <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                              {isPassagePeeking ? 'Ẩn đoạn văn' : 'Xem lại đoạn văn'}
                            </button>
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => onToggleFlag(q.id)}
                        aria-pressed={isFlagged}
                        aria-label={
                          isFlagged
                            ? `Bỏ đánh dấu câu ${q.id}`
                            : `Đánh dấu xem lại câu ${q.id}`
                        }
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isFlagged
                            ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200'
                            : 'bg-transparent border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isFlagged ? 'Đã đánh dấu' : 'Đánh dấu'}</span>
                      </button>
                    </div>

                    {/* Inline collapsible passage reference for reading questions 2+ */}
                    {canPeekPassage && isPassagePeeking && sectionGroup && (
                      <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-sm leading-relaxed text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                        {sectionGroup.content}
                      </div>
                    )}

                    {/* Question Stem */}
                    <h2 className="text-[15px] sm:text-base font-semibold leading-relaxed text-slate-900 dark:text-slate-100 whitespace-pre-wrap break-words">
                      {q.stem}
                    </h2>

                    {/* Answer Controls */}
                    {q.type === 'mcq' ? (
                      <fieldset className="space-y-2.5">
                        <legend className="sr-only">Các lựa chọn cho câu {q.id}</legend>
                        {Object.entries(q.options).map(([letter, text]) => {
                          const isSelected = savedVal === letter;
                          const isCorrectOption =
                            showPracticeFeedback && answerKey[q.id] === letter;
                          const isWrongSelected =
                            showPracticeFeedback && isSelected && !isCorrectOption;

                          let rowStyle =
                            'bg-slate-50/60 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-slate-800 dark:text-slate-200';
                          if (isCorrectOption) {
                            rowStyle =
                              'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 dark:border-emerald-600 text-emerald-950 dark:text-emerald-100';
                          } else if (isWrongSelected) {
                            rowStyle =
                              'bg-rose-50 dark:bg-rose-950/50 border-rose-500 dark:border-rose-600 text-rose-950 dark:text-rose-100';
                          } else if (isSelected) {
                            rowStyle =
                              'bg-sky-50 dark:bg-sky-950/50 border-sky-500 dark:border-sky-500 text-slate-900 dark:text-slate-50';
                          }

                          return (
                            <label
                              key={letter}
                              className={`flex items-start gap-3 p-3.5 min-h-[46px] rounded-xl border transition-colors cursor-pointer focus-within:ring-2 focus-within:ring-sky-500/40 ${rowStyle}`}
                            >
                              <input
                                type="radio"
                                name={`question-radio-${q.id}`}
                                value={letter}
                                checked={isSelected}
                                onChange={() => onSelectAnswer(q.id, letter)}
                                className="sr-only"
                              />
                              <span
                                className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-mono font-bold shrink-0 mt-0.5 border ${
                                  isCorrectOption
                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                    : isWrongSelected
                                      ? 'bg-rose-600 border-rose-600 text-white'
                                      : isSelected
                                        ? 'bg-sky-600 dark:bg-sky-500 border-sky-600 dark:border-sky-500 text-white dark:text-slate-950'
                                        : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                                }`}
                              >
                                {letter}
                              </span>
                              <span className="text-sm sm:text-[15px] leading-relaxed pt-0.5 flex-1 whitespace-pre-wrap break-words">
                                {text}
                              </span>
                            </label>
                          );
                        })}
                      </fieldset>
                    ) : (
                      <div className="space-y-2">
                        {q.prefixHint && (
                          <p className="text-xs text-slate-600 dark:text-slate-400">
                            Gợi ý đầu câu:{' '}
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              {q.prefixHint} ...
                            </span>{' '}
                            (chỉ cần nhập phần còn thiếu hoặc viết nguyên câu)
                          </p>
                        )}
                        <label htmlFor={`text-answer-${q.id}`} className="sr-only">
                          Câu trả lời tự luận cho câu {q.id}
                        </label>
                        <input
                          id={`text-answer-${q.id}`}
                          type="text"
                          value={savedVal}
                          onChange={(e) => onSelectAnswer(q.id, e.target.value)}
                          placeholder="Nhập câu trả lời của bạn vào đây..."
                          className="w-full px-4 py-3 text-sm sm:text-[15px] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500"
                        />
                      </div>
                    )}

                    {/* Practice Mode Immediate Check */}
                    {studyMode === 'practice' && (
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-3">
                        <div className="flex items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => togglePracticeCheck(q.id)}
                            className="text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
                          >
                            {showPracticeFeedback ? 'Ẩn đáp án' : 'Kiểm tra câu này'}
                          </button>
                          {showPracticeFeedback && (
                            <span
                              className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                                practiceCorrect
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-rose-700 dark:text-rose-400'
                              }`}
                            >
                              {practiceCorrect ? (
                                <>
                                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                                  Chính xác
                                </>
                              ) : (
                                <>
                                  <XCircle className="w-4 h-4" aria-hidden="true" />
                                  Chưa đúng
                                </>
                              )}
                            </span>
                          )}
                        </div>

                        {showPracticeFeedback && (
                          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-sm space-y-1.5">
                            <p className="text-slate-900 dark:text-slate-100">
                              <span className="font-semibold">Đáp án đúng: </span>
                              <span>{answerKey[q.id]}</span>
                            </p>
                            {explanations[q.id] && (
                              <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                                <span className="font-semibold">Giải thích: </span>
                                {explanations[q.id]}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                </div>
              );
            })
          )}

          {/* Bottom submit CTA for convenience after scrolling through exam */}
          {!isPaused && (
            <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <p className="text-sm text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                Tiến độ: {answeredCount}/{questions.length} câu ({progressPercent}%)
              </p>
              <button
                type="button"
                onClick={onRequestSubmit}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400 dark:text-slate-950 rounded-xl transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                Nộp bài &amp; Chấm điểm
              </button>
            </div>
          )}
        </div>

        {/* Right Sticky Navigator Deck */}
        <aside
          aria-label="Bảng điều hướng câu hỏi"
          className="hidden lg:block lg:col-span-4 lg:sticky lg:top-36 space-y-4"
        >
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
            {/* Timer + Pause */}
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {remainingSeconds !== null ? 'Thời gian còn lại' : 'Thời gian làm bài'}
                </p>
                <p
                  data-testid="quiz-timer"
                  className={`text-2xl font-mono font-bold tabular-nums mt-0.5 ${
                    isLowTime
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-900 dark:text-slate-50'
                  }`}
                >
                  {remainingSeconds !== null
                    ? formatDuration(remainingSeconds)
                    : formatDuration(elapsedSeconds)}
                </p>
              </div>
              <button
                type="button"
                onClick={onTogglePause}
                aria-label={isPaused ? 'Tiếp tục đồng hồ' : 'Tạm dừng đồng hồ'}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isPaused ? (
                  <>
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    Tiếp tục
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                    Tạm dừng
                  </>
                )}
              </button>
            </div>

            {/* Progress Bar */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-medium">
                <span className="text-slate-600 dark:text-slate-400">Đã trả lời</span>
                <span
                  data-testid="quiz-progress-count"
                  className="font-mono tabular-nums text-slate-900 dark:text-slate-100 font-semibold"
                >
                  {answeredCount}/{questions.length} ({progressPercent}%)
                </span>
              </div>
              <div
                role="progressbar"
                aria-valuenow={progressPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Tiến độ hoàn thành bài thi"
                className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
              >
                <div
                  className="h-full bg-sky-600 dark:bg-sky-400 transition-transform duration-200 origin-left"
                  style={{ transform: `scaleX(${progressPercent / 100})` }}
                />
              </div>
            </div>

            {/* Filter Segmented Control */}
            <div
              role="group"
              aria-label="Lọc câu hỏi"
              className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg"
            >
              {(
                [
                  { id: 'all', label: `Tất cả (${questions.length})` },
                  { id: 'unanswered', label: `Chưa làm (${unansweredCount})` },
                  { id: 'flagged', label: `Đánh dấu (${flaggedIds.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={filter === tab.id}
                  onClick={() => setFilter(tab.id)}
                  className={`px-2 py-1.5 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap truncate cursor-pointer ${
                    filter === tab.id
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-50 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Question Map Grid */}
            <div className="space-y-2.5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Bản đồ câu hỏi
              </p>
              <div className="grid grid-cols-5 gap-2 max-h-64 overflow-y-auto pr-1">
                {questions.map((q) => {
                  const isDone = Boolean(userAnswers[q.id]?.trim());
                  const isFlagged = flaggedSet.has(q.id);
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => jumpToQuestion(q.id)}
                      aria-label={`Đi tới câu ${q.id} — ${isDone ? 'Đã làm' : 'Chưa làm'}${isFlagged ? ', Đánh dấu' : ''}`}
                      className={`h-10 rounded-lg text-xs font-mono font-semibold tabular-nums border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sky-600 ${
                        isFlagged
                          ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-400 dark:border-amber-600 text-amber-900 dark:text-amber-200'
                          : isDone
                            ? 'bg-sky-600 dark:bg-sky-500 border-sky-600 dark:border-sky-500 text-white dark:text-slate-950'
                            : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-500'
                      }`}
                    >
                      {q.id}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                <span>Ô xanh: Đã làm</span>
                <span>Ô vàng: Đánh dấu</span>
                <span>Ô xám: Chưa làm</span>
              </div>
            </div>

            {/* Primary Submit + Back */}
            <div className="pt-2 space-y-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={onRequestSubmit}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400 dark:text-slate-950 rounded-xl transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                Nộp bài
              </button>
              <button
                type="button"
                onClick={onExitToInput}
                className="w-full px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                Quay lại soạn đề
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* Confirmation Dialog for Unanswered Questions */}
      {showSubmitConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="submit-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
        >
          <div className="w-full max-w-md p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle
                className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-1.5">
                <h2
                  id="submit-dialog-title"
                  className="text-base font-bold text-slate-900 dark:text-slate-50"
                >
                  Xác nhận nộp bài
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {unansweredCount > 0
                    ? `Bạn còn ${unansweredCount} câu chưa trả lời trên tổng số ${questions.length} câu. Bạn có chắc chắn muốn nộp bài ngay bây giờ không?`
                    : `Bạn đã trả lời đủ ${questions.length}/${questions.length} câu. Nộp bài để xem điểm và giải thích chi tiết?`}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onCancelSubmit}
                className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
              >
                Tiếp tục làm bài
              </button>
              <button
                type="button"
                onClick={onConfirmSubmit}
                className="px-4 py-2 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400 dark:text-slate-950 rounded-lg transition-colors cursor-pointer"
              >
                Xác nhận nộp bài
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
