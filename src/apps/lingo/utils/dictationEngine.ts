import type {
  DictationCheckResult,
  DiffToken,
  ParsedPassage,
  SplitMode,
  TextLine,
  TextSegment,
  WritingMetrics,
} from '../types';
import { isRealEnglishWord } from './englishWords';

export const SPEED_STEPS = [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.25, 1.5] as const;

export const DICTATION_CONFIG = {
  defaultRate: 0.8,
  defaultRepeatCount: 2,
  defaultPauseSec: 3,
  autoStarBelowPct: 85,
  wordsPerMinuteBase: 145,
  sentencePauseSec: 0.35,
  googleMaxChars: 175,
  geminiMaxChars: 340,
  prefetchCount: 4,
};

const COMMON_TRANSITIONS = [
  'however',
  'moreover',
  'furthermore',
  'therefore',
  'consequently',
  'meanwhile',
  'nevertheless',
  'although',
  'though',
  'whereas',
  'in addition',
  'for example',
  'for instance',
  'on the other hand',
  'as a result',
  'in conclusion',
  'in contrast',
  'specifically',
  'overall',
  'finally',
  'firstly',
  'secondly',
];

export function hashContent(str: string): string {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function countWords(str: string): number {
  const cleaned = str.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).length;
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
  const totalSec = Math.round(seconds);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function splitEnglishSentences(lineStr: string): string[] {
  const protectedStr = lineStr
    .replace(
      /\b(Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc|Inc|Ltd|Co|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|a\.m|p\.m)\./gi,
      (m) => m.replace(/\./g, '\uE000'),
    )
    .replace(/(?:\b[A-Za-z]\.){2,}/g, (m, offset, full) => {
      const after = String(full).slice(Number(offset) + m.length);
      if (/^\s+[A-Z]/.test(after)) {
        return m.slice(0, -1).replace(/\./g, '\uE000') + '.';
      }
      return m.replace(/\./g, '\uE000');
    })
    .replace(/(\d)\.(\d)/g, '$1\uE000$2');

  const matches = protectedStr.match(/[^.?!;…]+[.?!;…]*["”’')\]]*\s*/g);
  if (!matches) return [lineStr.trim()].filter(Boolean);
  return matches.map((s) => s.replace(/\uE000/g, '.').trim()).filter(Boolean);
}

export function splitEnglishClauses(lineStr: string): string[] {
  const sentences = splitEnglishSentences(lineStr);
  const result: string[] = [];

  for (const sent of sentences) {
    if (countWords(sent) <= 9) {
      result.push(sent);
      continue;
    }

    const tokens = sent.split(/([,;:]\s+|\s+[–—-]\s+)/);
    const rawPieces: string[] = [];
    let buf = '';
    for (let t = 0; t < tokens.length; t++) {
      buf += tokens[t];
      if (t % 2 === 1) {
        if (buf.trim()) rawPieces.push(buf);
        buf = '';
      }
    }
    if (buf.trim()) rawPieces.push(buf);

    const merged: string[] = [];
    for (const piece of rawPieces) {
      if (
        merged.length > 0 &&
        (countWords(piece) < 4 || countWords(merged[merged.length - 1]) < 4)
      ) {
        merged[merged.length - 1] = merged[merged.length - 1] + piece;
      } else {
        merged.push(piece);
      }
    }

    for (const item of merged) {
      const cleaned = item.trim();
      if (cleaned) result.push(cleaned);
    }
  }

  return result.length ? result : [lineStr.trim()].filter(Boolean);
}

export function parsePassage(rawText: string, splitMode: SplitMode): ParsedPassage {
  const normalized = rawText.replace(/\r\n/g, '\n');
  const rawLines = normalized.split('\n');
  const segments: TextSegment[] = [];
  const lines: TextLine[] = [];

  let charCursor = 0;
  let segIdx = 0;
  let cumulativeBaseSec = 0;
  let totalWords = 0;
  const secPerWord = 60 / DICTATION_CONFIG.wordsPerMinuteBase;

  for (let lineIdx = 0; lineIdx < rawLines.length; lineIdx++) {
    const lineStr = rawLines[lineIdx];
    const lineRecord: TextLine = {
      lineIndex: lineIdx,
      rawText: lineStr,
      segmentIndices: [],
    };

    if (lineStr.trim().length > 0) {
      const parts =
        splitMode === 'line'
          ? [lineStr.trim()]
          : splitMode === 'sentence'
            ? splitEnglishSentences(lineStr)
            : splitEnglishClauses(lineStr);

      let localOffset = 0;
      for (const part of parts) {
        const trimmed = part.trim();
        if (!trimmed) continue;

        const posInLine = lineStr.indexOf(trimmed, localOffset);
        const startChar = charCursor + (posInLine >= 0 ? posInLine : localOffset);
        const endChar = startChar + trimmed.length;
        if (posInLine >= 0) localOffset = posInLine + trimmed.length;

        const words = countWords(trimmed);
        const baseDuration = Math.max(0.8, words * secPerWord + DICTATION_CONFIG.sentencePauseSec);

        segments.push({
          index: segIdx,
          lineIndex: lineIdx,
          text: trimmed,
          startChar,
          endChar,
          wordCount: words,
          baseDuration,
          baseStart: cumulativeBaseSec,
          baseEnd: cumulativeBaseSec + baseDuration,
        });

        cumulativeBaseSec += baseDuration;
        totalWords += words;
        lineRecord.segmentIndices.push(segIdx);
        segIdx++;
      }
    }

    lines.push(lineRecord);
    charCursor += lineStr.length + 1;
  }

  return {
    segments,
    lines,
    totalWords,
    totalBaseDuration: cumulativeBaseSec,
    contentHash: hashContent(normalized),
  };
}

export function recalculateTimings(segments: TextSegment[]): {
  segments: TextSegment[];
  totalBaseDuration: number;
} {
  let cum = 0;
  const updated = segments.map((seg) => {
    const next: TextSegment = {
      ...seg,
      baseStart: cum,
      baseEnd: cum + seg.baseDuration,
    };
    cum = next.baseEnd;
    return next;
  });
  return { segments: updated, totalBaseDuration: cum };
}

export function buildProgressiveHint(sentence: string, revealedWords: number): string {
  const words = sentence.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '';
  const clamped = Math.max(0, Math.min(revealedWords, words.length));
  return words
    .map((word, idx) => {
      if (idx < clamped) return word;
      const m = word.match(/^([^A-Za-z0-9]*)([A-Za-z0-9']+)([^A-Za-z0-9]*)$/);
      if (!m) return word;
      if (m[2].length <= 1) return `${m[1]}_${m[3]}`;
      return `${m[1]}${m[2][0]}${'_'.repeat(Math.min(m[2].length - 1, 6))}${m[3]}`;
    })
    .join(' ');
}

export function splitTextIntoSubChunks(text: string, maxLen = 175): string[] {
  if (text.length <= maxLen) return [text];

  const clauses = text.split(/([,:;–-]\s+)/);
  const chunks: string[] = [];
  let current = '';

  for (const part of clauses) {
    if ((current + part).trim().length <= maxLen) {
      current += part;
    } else {
      if (current.trim()) chunks.push(current.trim());
      current = part;
      if (current.trim().length > maxLen) {
        const words = current.trim().split(/\s+/);
        current = '';
        for (const word of words) {
          const cand = current ? `${current} ${word}` : word;
          if (cand.length <= maxLen) {
            current = cand;
          } else {
            if (current) chunks.push(current);
            current = word.slice(0, maxLen);
          }
        }
      }
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks.length ? chunks : [text.slice(0, maxLen)];
}

export function normalizeWord(w: string): string {
  return w
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[^a-z0-9']/g, '')
    .replace(/^'+|'+$/g, '');
}

const CONTRACTION_EXPANSIONS: Record<string, ReadonlyArray<readonly [string, string]>> = {
  "i'm": [['i', 'am']],
  "you're": [['you', 'are']],
  "we're": [['we', 'are']],
  "they're": [['they', 'are']],
  "he's": [['he', 'is'], ['he', 'has']],
  "she's": [['she', 'is'], ['she', 'has']],
  "it's": [['it', 'is'], ['it', 'has']],
  "that's": [['that', 'is'], ['that', 'has']],
  "there's": [['there', 'is'], ['there', 'has']],
  "here's": [['here', 'is']],
  "what's": [['what', 'is'], ['what', 'has']],
  "who's": [['who', 'is'], ['who', 'has']],
  "where's": [['where', 'is'], ['where', 'has']],
  "when's": [['when', 'is'], ['when', 'has']],
  "why's": [['why', 'is'], ['why', 'has']],
  "how's": [['how', 'is'], ['how', 'has']],
  "let's": [['let', 'us']],
  "i've": [['i', 'have']],
  "you've": [['you', 'have']],
  "we've": [['we', 'have']],
  "they've": [['they', 'have']],
  "i'll": [['i', 'will']],
  "you'll": [['you', 'will']],
  "we'll": [['we', 'will']],
  "they'll": [['they', 'will']],
  "he'll": [['he', 'will']],
  "she'll": [['she', 'will']],
  "it'll": [['it', 'will']],
  "that'll": [['that', 'will']],
  "there'll": [['there', 'will']],
  "who'll": [['who', 'will']],
  "i'd": [['i', 'would'], ['i', 'had']],
  "you'd": [['you', 'would'], ['you', 'had']],
  "we'd": [['we', 'would'], ['we', 'had']],
  "they'd": [['they', 'would'], ['they', 'had']],
  "he'd": [['he', 'would'], ['he', 'had']],
  "she'd": [['she', 'would'], ['she', 'had']],
  "it'd": [['it', 'would'], ['it', 'had']],
  "don't": [['do', 'not']],
  "doesn't": [['does', 'not']],
  "didn't": [['did', 'not']],
  "isn't": [['is', 'not']],
  "aren't": [['are', 'not']],
  "wasn't": [['was', 'not']],
  "weren't": [['were', 'not']],
  "haven't": [['have', 'not']],
  "hasn't": [['has', 'not']],
  "hadn't": [['had', 'not']],
  "won't": [['will', 'not']],
  "wouldn't": [['would', 'not']],
  "can't": [['can', 'not']],
  cannot: [['can', 'not']],
  "couldn't": [['could', 'not']],
  "shouldn't": [['should', 'not']],
  "mustn't": [['must', 'not']],
  "musn't": [['must', 'not']],
  "needn't": [['need', 'not']],
  "mightn't": [['might', 'not']],
  "shan't": [['shall', 'not']],
};

const SINGLE_TOKEN_EQUIVALENTS: ReadonlyArray<readonly [string, string]> = [
  ["can't", 'cannot'],
];

function areSingleContractionEquivalent(a: string, b: string): boolean {
  for (const [left, right] of SINGLE_TOKEN_EQUIVALENTS) {
    if ((a === left && b === right) || (a === right && b === left)) return true;
  }
  return false;
}

function matchesOneToTwo(single: string, first: string, second: string): boolean {
  const options = CONTRACTION_EXPANSIONS[single];
  if (!options) return false;
  return options.some(([a, b]) => a === first && b === second);
}

interface GradedToken {
  raw: string;
  norm: string;
}

function tokenizeForGrading(text: string): GradedToken[] {
  const normalized = text
    .trim()
    .replace(/[’‘`]/g, "'")
    // Treat hyphens / dashes separating word parts (e.g. "forty-five") as spaces
    // so both "forty-five" and "forty five" grade identically.
    .replace(/([A-Za-z0-9])[-–—]+([A-Za-z0-9])/g, '$1 $2')
    .replace(/\s[-–—]+\s/g, ' ');

  if (!normalized) return [];
  return normalized
    .split(/\s+/)
    .map((raw) => ({ raw, norm: normalizeWord(raw) }))
    .filter((x) => x.norm.length > 0);
}

export function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = [];
  for (let i = 0; i <= m; i++) {
    dp[i] = [i];
    for (let j = 1; j <= n; j++) {
      dp[i][j] = i === 0 ? j : 0;
    }
  }
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

/**
 * Optimal string alignment (Damerau-Levenshtein) distance: counts insertions,
 * deletions, substitutions, and adjacent transpositions (e.g. "teh" -> "the") as 1 edit.
 */
export function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, (_, i) => {
    const row = new Array<number>(n + 1).fill(0);
    row[0] = i;
    return row;
  });
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
    }
  }
  return dp[m][n];
}

function isAcceptedMildTypo(
  expectedNorm: string,
  typedNorm: string,
  contextWords: ReadonlySet<string>,
): boolean {
  if (expectedNorm === typedNorm) return false;
  if (expectedNorm.length < 2 || typedNorm.length < 2) return false;
  if (Math.max(expectedNorm.length, typedNorm.length) < 3) return false;
  if (damerauLevenshtein(expectedNorm, typedNorm) !== 1) return false;
  // Duolingo rule: reject a 1-char edit if it produces another valid English word.
  if (isRealEnglishWord(typedNorm)) return false;
  if (contextWords.has(typedNorm)) return false;
  return true;
}

export interface TargetHintWord {
  word: string;
  index: number;
  total: number;
}

function stripOuterPunctuation(word: string): string {
  return word.replace(/^[^A-Za-z0-9']+|[^A-Za-z0-9']+$/g, '');
}

/**
 * Determines which word of `expectedText` the learner is currently typing,
 * taking caret position, hyphenated words, and common contractions into account.
 */
export function getCurrentTargetHintWord(
  expectedText: string,
  userInput: string,
  caretIndex?: number,
): TargetHintWord | null {
  const expDisplayWords = expectedText.trim().split(/\s+/).filter(Boolean);
  if (!expDisplayWords.length) return null;

  const clampedCaret =
    typeof caretIndex === 'number'
      ? Math.max(0, Math.min(caretIndex, userInput.length))
      : userInput.length;
  const beforeCaret = userInput.slice(0, clampedCaret);

  if (!beforeCaret.trim()) {
    const clean = stripOuterPunctuation(expDisplayWords[0]) || expDisplayWords[0];
    return { word: clean, index: 0, total: expDisplayWords.length };
  }

  // Only tokens completed before trailing whitespace advance the word cursor.
  const hasTrailingSpace = /\s$/.test(beforeCaret);
  const rawUserTokens = beforeCaret.trim().split(/\s+/).filter(Boolean);
  const completedRaw = hasTrailingSpace ? rawUserTokens : rawUserTokens.slice(0, -1);
  const completedNorms = completedRaw
    .flatMap((tok) => tokenizeForGrading(tok))
    .map((t) => t.norm);

  let expIdx = 0;
  let usrIdx = 0;
  while (expIdx < expDisplayWords.length && usrIdx < completedNorms.length) {
    const expParts = tokenizeForGrading(expDisplayWords[expIdx]).map((t) => t.norm);
    if (!expParts.length) {
      expIdx++;
      continue;
    }

    // Hyphenated word like "forty-five" (multiple parts inside 1 display word)
    if (expParts.length > 1) {
      const remaining = completedNorms.length - usrIdx;
      if (remaining >= expParts.length) {
        expIdx++;
        usrIdx += expParts.length;
        continue;
      }
      // Still partway through the hyphenated word; keep hinting it.
      break;
    }

    const expSingle = expParts[0];

    // 1 expected contraction matched by 2 completed user words (e.g. "I'm" <- "I am ")
    if (
      usrIdx + 1 < completedNorms.length &&
      matchesOneToTwo(expSingle, completedNorms[usrIdx], completedNorms[usrIdx + 1])
    ) {
      expIdx++;
      usrIdx += 2;
      continue;
    }

    // Partial contraction expansion (e.g. expected "I'm", typed "I " so far)
    const expOptions = CONTRACTION_EXPANSIONS[expSingle];
    if (
      usrIdx + 1 === completedNorms.length &&
      expOptions &&
      expOptions.some(([first]) => first === completedNorms[usrIdx])
    ) {
      break;
    }

    // 2 expected words matched by 1 completed user contraction (e.g. "I am" <- "I'm ")
    if (expIdx + 1 < expDisplayWords.length) {
      const nextParts = tokenizeForGrading(expDisplayWords[expIdx + 1]).map((t) => t.norm);
      if (
        nextParts.length === 1 &&
        matchesOneToTwo(completedNorms[usrIdx], expSingle, nextParts[0])
      ) {
        expIdx += 2;
        usrIdx++;
        continue;
      }
    }

    expIdx++;
    usrIdx++;
  }

  while (expIdx < expDisplayWords.length && tokenizeForGrading(expDisplayWords[expIdx]).length === 0) {
    expIdx++;
  }

  if (expIdx >= expDisplayWords.length) {
    return null;
  }

  const clean = stripOuterPunctuation(expDisplayWords[expIdx]) || expDisplayWords[expIdx];
  return { word: clean, index: expIdx, total: expDisplayWords.length };
}

type AlignOpKind =
  | 'exact'
  | 'contraction-1-1'
  | 'contraction-1-2'
  | 'contraction-2-1'
  | 'typo'
  | 'wrong'
  | 'miss'
  | 'extra';

export function evaluateDictation(
  expectedText: string,
  userInput: string,
  autoStarBelowPct = DICTATION_CONFIG.autoStarBelowPct,
): DictationCheckResult {
  const expItems = tokenizeForGrading(expectedText);
  const usrItems = tokenizeForGrading(userInput);

  const m = expItems.length;
  const n = usrItems.length;

  const contextWords = new Set<string>();
  for (const item of expItems) {
    contextWords.add(item.norm);
  }

  const INF = Number.POSITIVE_INFINITY;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(INF));
  const prevOp: Array<Array<AlignOpKind | null>> = Array.from({ length: m + 1 }, () =>
    new Array<AlignOpKind | null>(n + 1).fill(null),
  );

  dp[0][0] = 0;

  for (let i = 0; i <= m; i++) {
    for (let j = 0; j <= n; j++) {
      if (i === 0 && j === 0) continue;

      let best = INF;
      let bestOp: AlignOpKind | null = null;

      const consider = (cost: number, op: AlignOpKind) => {
        if (cost < best) {
          best = cost;
          bestOp = op;
        }
      };

      // Zero-cost matches (exact & contractions) are evaluated first so ties favor them.
      if (i >= 1 && j >= 1) {
        if (expItems[i - 1].norm === usrItems[j - 1].norm) {
          consider(dp[i - 1][j - 1], 'exact');
        } else if (areSingleContractionEquivalent(expItems[i - 1].norm, usrItems[j - 1].norm)) {
          consider(dp[i - 1][j - 1], 'contraction-1-1');
        }
      }
      if (i >= 1 && j >= 2) {
        if (matchesOneToTwo(expItems[i - 1].norm, usrItems[j - 2].norm, usrItems[j - 1].norm)) {
          consider(dp[i - 1][j - 2], 'contraction-1-2');
        }
      }
      if (i >= 2 && j >= 1) {
        if (matchesOneToTwo(usrItems[j - 1].norm, expItems[i - 2].norm, expItems[i - 1].norm)) {
          consider(dp[i - 2][j - 1], 'contraction-2-1');
        }
      }

      // Mild 1-character typo tolerance (non-real-word only)
      if (i >= 1 && j >= 1) {
        const expNorm = expItems[i - 1].norm;
        const usrNorm = usrItems[j - 1].norm;
        if (isAcceptedMildTypo(expNorm, usrNorm, contextWords)) {
          consider(dp[i - 1][j - 1] + 0.25, 'typo');
        }
      }

      // Insertion / deletion
      if (i >= 1) {
        consider(dp[i - 1][j] + 1, 'miss');
      }
      if (j >= 1) {
        consider(dp[i][j - 1] + 1, 'extra');
      }

      // Rejected substitution (real-word 1-char collision or distance > 1)
      if (i >= 1 && j >= 1) {
        consider(dp[i - 1][j - 1] + 1.5, 'wrong');
      }

      dp[i][j] = best;
      prevOp[i][j] = bestOp;
    }
  }

  const tokensReversed: DiffToken[] = [];
  const missedWordsSet = new Set<string>();
  let correctCount = 0;
  let typoCount = 0;
  let wrongCount = 0;
  let missingCount = 0;
  let extraCount = 0;

  let i = m;
  let j = n;
  while (i > 0 || j > 0) {
    const op = prevOp[i][j];
    if (op === 'exact') {
      correctCount++;
      tokensReversed.push({
        type: 'ok',
        expected: expItems[i - 1].raw,
        cleanWord: expItems[i - 1].norm,
        matchKind: 'exact',
      });
      i--;
      j--;
    } else if (op === 'contraction-1-1') {
      correctCount++;
      tokensReversed.push({
        type: 'ok',
        expected: expItems[i - 1].raw,
        typed: usrItems[j - 1].raw,
        cleanWord: expItems[i - 1].norm,
        matchKind: 'contraction',
      });
      i--;
      j--;
    } else if (op === 'contraction-1-2') {
      correctCount++;
      tokensReversed.push({
        type: 'ok',
        expected: expItems[i - 1].raw,
        typed: `${usrItems[j - 2].raw} ${usrItems[j - 1].raw}`,
        cleanWord: expItems[i - 1].norm,
        matchKind: 'contraction',
      });
      i--;
      j -= 2;
    } else if (op === 'contraction-2-1') {
      correctCount += 2;
      tokensReversed.push({
        type: 'ok',
        expected: `${expItems[i - 2].raw} ${expItems[i - 1].raw}`,
        typed: usrItems[j - 1].raw,
        cleanWord: `${expItems[i - 2].norm} ${expItems[i - 1].norm}`,
        matchKind: 'contraction',
      });
      i -= 2;
      j--;
    } else if (op === 'typo') {
      correctCount++;
      typoCount++;
      tokensReversed.push({
        type: 'typo',
        typed: usrItems[j - 1].raw,
        expected: expItems[i - 1].raw,
        cleanWord: expItems[i - 1].norm,
        matchKind: 'typo',
      });
      i--;
      j--;
    } else if (op === 'wrong') {
      wrongCount++;
      const expItem = expItems[i - 1];
      const usrItem = usrItems[j - 1];
      const dist = damerauLevenshtein(expItem.norm, usrItem.norm);
      const isOtherWord = isRealEnglishWord(usrItem.norm) || contextWords.has(usrItem.norm);
      missedWordsSet.add(expItem.norm);
      tokensReversed.push({
        type: 'wrong',
        typed: usrItem.raw,
        expected: expItem.raw,
        cleanWord: expItem.norm,
        rejectReason: dist === 1 && isOtherWord ? 'real_word' : 'distance',
      });
      i--;
      j--;
    } else if (op === 'miss') {
      missingCount++;
      missedWordsSet.add(expItems[i - 1].norm);
      tokensReversed.push({
        type: 'miss',
        expected: expItems[i - 1].raw,
        cleanWord: expItems[i - 1].norm,
      });
      i--;
    } else {
      extraCount++;
      tokensReversed.push({
        type: 'extra',
        typed: usrItems[j - 1].raw,
      });
      j--;
    }
  }

  const tokens = tokensReversed.reverse();
  const isPassed = wrongCount === 0 && missingCount === 0 && extraCount === 0;
  const denom = m + extraCount;
  const accuracyPct = denom > 0 ? Math.round((correctCount / denom) * 100) : 100;

  return {
    tokens,
    correctCount,
    totalCount: m,
    typoCount,
    wrongCount,
    missingCount,
    extraCount,
    isPassed,
    accuracyPct,
    missedWords: Array.from(missedWordsSet),
    autoStarred: autoStarBelowPct > 0 && accuracyPct < autoStarBelowPct,
  };
}

export function getNextPlayableIndex(
  fromIdx: number,
  direction: 1 | -1,
  totalSegments: number,
  onlyStarredMode: boolean,
  starredSet: ReadonlySet<number>,
): number {
  if (totalSegments <= 0) return 0;
  if (!onlyStarredMode || starredSet.size === 0) {
    return fromIdx + direction;
  }
  const sorted = Array.from(starredSet)
    .filter((idx) => idx >= 0 && idx < totalSegments)
    .sort((a, b) => a - b);
  if (!sorted.length) return fromIdx + direction;

  if (direction > 0) {
    for (const idx of sorted) {
      if (idx > fromIdx) return idx;
    }
    return totalSegments;
  }
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (sorted[i] < fromIdx) return sorted[i];
  }
  return sorted[0];
}

export function parseSrtToPlainText(raw: string): string {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const cleaned: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (/^\d+$/.test(trimmed)) continue;
    if (/^\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}[,.]\d{3}/.test(trimmed)) continue;
    if (/^WEBVTT/i.test(trimmed)) continue;
    const noTags = trimmed.replace(/<[^>]+>/g, '').trim();
    if (noTags) cleaned.push(noTags);
  }
  return cleaned.join(' ').replace(/\s{2,}/g, ' ').trim();
}

export function analyzeWritingMetrics(text: string): WritingMetrics {
  const trimmed = text.trim();
  if (!trimmed) {
    return {
      wordCount: 0,
      sentenceCount: 0,
      paragraphCount: 0,
      avgWordsPerSentence: 0,
      uniqueWordRatio: 0,
      estimatedReadSec: 0,
      transitionWords: [],
    };
  }

  const words = trimmed
    .split(/\s+/)
    .map((w) => normalizeWord(w))
    .filter(Boolean);
  const wordCount = words.length;

  const paragraphs = trimmed
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  const sentences = splitEnglishSentences(trimmed.replace(/\n+/g, ' '));
  const sentenceCount = Math.max(1, sentences.length);
  const uniqueWords = new Set(words);
  const lower = trimmed.toLowerCase();

  const transitionWords = COMMON_TRANSITIONS.filter((phrase) => {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}\\b`, 'i').test(lower);
  });

  return {
    wordCount,
    sentenceCount,
    paragraphCount: paragraphs.length,
    avgWordsPerSentence: Number((wordCount / sentenceCount).toFixed(1)),
    uniqueWordRatio: wordCount > 0 ? Math.round((uniqueWords.size / wordCount) * 100) : 0,
    estimatedReadSec: Math.round((wordCount / 180) * 60),
    transitionWords,
  };
}
