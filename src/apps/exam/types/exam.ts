export type QuestionType = 'mcq' | 'text';

export interface Question {
  /** 1-based display and lookup index within the exam */
  id: number;
  /** Original question number as written in the raw text (e.g., 1, 2, 15) */
  sourceNumber: number;
  type: QuestionType;
  stem: string;
  options: Record<string, string>;
  /** Detected starter prefix for sentence rewriting, e.g., "If I were you," */
  prefixHint: string;
  /** Section header or reading passage appearing immediately before this question */
  sectionIntro: string;
  /** Shared identifier for all questions under the same section/reading passage */
  sectionId: string | null;
}

export interface SectionGroup {
  id: string;
  content: string;
  questionIds: number[];
}

export interface ParseQuestionsResult {
  questions: Question[];
  sections: Record<string, SectionGroup>;
  error: string | null;
}

export interface ParseAnswersResult {
  answerKey: Record<number, string>;
  /** All acceptable answers for text questions (including (hoặc: ...) and / variants) */
  acceptedAlternatives: Record<number, string[]>;
  explanations: Record<number, string>;
  missingIds: number[];
  error: string | null;
}

export type StudyMode = 'exam' | 'practice';

export interface ExamConfig {
  studyMode: StudyMode;
  /** Duration in minutes; 0 means unlimited */
  timerMinutes: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
}

export type AppView = 'input' | 'quiz' | 'result' | 'history';

export interface GradedQuestion {
  question: Question;
  userAnswer: string;
  correctAnswer: string;
  acceptedAlternatives: string[];
  explanation: string;
  isAnswered: boolean;
  isAutoCorrect: boolean;
  /** Optional manual override by user for essay/writing questions */
  manualOverride?: boolean;
  isCorrect: boolean;
}

export interface ExamSummary {
  total: number;
  answered: number;
  correct: number;
  wrong: number;
  unanswered: number;
  score10: number;
  accuracyPercent: number;
  mcqTotal: number;
  mcqCorrect: number;
  textTotal: number;
  textCorrect: number;
}

export interface AttemptHistoryItem {
  id: string;
  title: string;
  completedAt: string;
  durationSeconds: number;
  studyMode: StudyMode;
  score10: number;
  correct: number;
  total: number;
  rawQuestions: string;
  rawAnswers: string;
}
