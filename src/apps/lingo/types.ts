export type SplitMode = 'clause' | 'sentence' | 'line';

export type AppSection = 'dictation' | 'writing' | 'library' | 'vocab';

export type CefrLevel = 'A2' | 'B1' | 'B2' | 'C1';

export interface TextSegment {
  index: number;
  lineIndex: number;
  text: string;
  startChar: number;
  endChar: number;
  wordCount: number;
  baseDuration: number;
  baseStart: number;
  baseEnd: number;
}

export interface TextLine {
  lineIndex: number;
  rawText: string;
  segmentIndices: number[];
}

export interface ParsedPassage {
  segments: TextSegment[];
  lines: TextLine[];
  totalWords: number;
  totalBaseDuration: number;
  contentHash: string;
}

export type DiffTokenType = 'ok' | 'typo' | 'wrong' | 'miss' | 'extra';

export interface DiffToken {
  type: DiffTokenType;
  expected?: string;
  typed?: string;
  cleanWord?: string;
  matchKind?: 'exact' | 'contraction' | 'typo';
  rejectReason?: 'real_word' | 'distance';
}

export interface DictationCheckResult {
  tokens: DiffToken[];
  correctCount: number;
  totalCount: number;
  typoCount: number;
  wrongCount: number;
  missingCount: number;
  extraCount: number;
  isPassed: boolean;
  accuracyPct: number;
  missedWords: string[];
  autoStarred: boolean;
}

export interface LessonItem {
  id: string;
  title: string;
  topic: string;
  level: CefrLevel;
  accentHint: 'US' | 'UK' | 'AU';
  description: string;
  content: string;
  isCustom?: boolean;
  createdAt?: string;
}

export interface VocabItem {
  id: string;
  word: string;
  phonetic?: string;
  meaningVi: string;
  example?: string;
  sourceLesson?: string;
  mastered: boolean;
  addedAt: string;
}

export interface HardClauseRecord {
  id: string;
  lessonTitle: string;
  text: string;
  accuracyPct?: number;
  savedAt: string;
}

export interface WritingPrompt {
  id: string;
  title: string;
  category: 'IELTS Task 2' | 'Email công việc' | 'Nhật ký hằng ngày' | 'Diễn đạt lại' | 'Kể chuyện';
  level: CefrLevel;
  targetWords: number;
  promptEn: string;
  guidanceVi: string;
  usefulPhrases: string[];
}

export interface WritingMetrics {
  wordCount: number;
  sentenceCount: number;
  paragraphCount: number;
  avgWordsPerSentence: number;
  uniqueWordRatio: number;
  estimatedReadSec: number;
  transitionWords: string[];
}

export interface WritingCorrection {
  original: string;
  corrected: string;
  reasonVi: string;
  category: 'Ngữ pháp' | 'Chính tả' | 'Từ vựng' | 'Tự nhiên hơn';
}

export interface WritingReviewResult {
  overallBand: string;
  summaryVi: string;
  scores: {
    grammar: number;
    vocabulary: number;
    coherence: number;
    taskResponse: number;
  };
  strengthsVi: string[];
  corrections: WritingCorrection[];
  upgradedVersion: string;
}

export interface VoiceChoice {
  id: string;
  label: string;
  engine: 'gemini' | 'google' | 'webspeech' | 'voicestudio';
  accent: string;
  voiceParam: string;
  style?: string;
}

export interface StudyStats {
  checkedSentences: number;
  totalAccuracySum: number;
  writingReviewsCount: number;
  lastActiveDate: string;
  streakDays: number;
}
