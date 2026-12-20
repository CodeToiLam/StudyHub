import type {
  DictationCheckResult,
  DiffToken,
  ParsedPassage,
  SplitMode,
  TextLine,
  TextSegment,
  WritingMetrics,
} from '../types';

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
  prefetchCount: 2,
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
    .replace(/[^a-z0-9']/g, '');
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

export function evaluateDictation(
  expectedText: string,
  userInput: string,
  autoStarBelowPct = DICTATION_CONFIG.autoStarBelowPct,
): DictationCheckResult {
  const expItems = expectedText
    .trim()
    .split(/\s+/)
    .map((raw) => ({ raw, norm: normalizeWord(raw) }))
    .filter((x) => x.norm.length > 0);

  const usrItems = (userInput.trim() ? userInput.trim().split(/\s+/) : [])
    .map((raw) => ({ raw, norm: normalizeWord(raw) }))
    .filter((x) => x.norm.length > 0);

  const m = expItems.length;
  const n = usrItems.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] =
        expItems[i].norm === usrItems[j].norm
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  type RawOp =
    | { type: 'ok'; exp: string; expNorm: string }
    | { type: 'miss'; exp: string; expNorm: string }
    | { type: 'extra'; usr: string; usrNorm: string };

  const ops: RawOp[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (expItems[i].norm === usrItems[j].norm) {
      ops.push({ type: 'ok', exp: expItems[i].raw, expNorm: expItems[i].norm });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ type: 'miss', exp: expItems[i].raw, expNorm: expItems[i].norm });
      i++;
    } else {
      ops.push({ type: 'extra', usr: usrItems[j].raw, usrNorm: usrItems[j].norm });
      j++;
    }
  }
  while (i < m) {
    ops.push({ type: 'miss', exp: expItems[i].raw, expNorm: expItems[i].norm });
    i++;
  }
  while (j < n) {
    ops.push({ type: 'extra', usr: usrItems[j].raw, usrNorm: usrItems[j].norm });
    j++;
  }

  const tokens: DiffToken[] = [];
  const missedWordsSet = new Set<string>();
  let correctCount = 0;
  let idx = 0;

  while (idx < ops.length) {
    const cur = ops[idx];
    if (cur.type === 'ok') {
      correctCount++;
      tokens.push({ type: 'ok', expected: cur.exp, cleanWord: cur.expNorm });
      idx++;
      continue;
    }

    const misses: Extract<RawOp, { type: 'miss' }>[] = [];
    const extras: Extract<RawOp, { type: 'extra' }>[] = [];
    while (idx < ops.length && ops[idx].type !== 'ok') {
      const op = ops[idx];
      if (op.type === 'miss') misses.push(op);
      else if (op.type === 'extra') extras.push(op);
      idx++;
    }

    const pairs = Math.min(misses.length, extras.length);
    for (let k = 0; k < pairs; k++) {
      const dist = levenshtein(misses[k].expNorm, extras[k].usrNorm);
      const maxLen = Math.max(misses[k].expNorm.length, extras[k].usrNorm.length, 1);
      missedWordsSet.add(misses[k].expNorm);
      if (dist / maxLen <= 0.65 || (misses.length === 1 && extras.length === 1)) {
        tokens.push({
          type: 'typo',
          typed: extras[k].usr,
          expected: misses[k].exp,
          cleanWord: misses[k].expNorm,
        });
      } else {
        tokens.push({
          type: 'miss',
          expected: misses[k].exp,
          cleanWord: misses[k].expNorm,
        });
        tokens.push({
          type: 'extra',
          typed: extras[k].usr,
        });
      }
    }
    for (let k = pairs; k < misses.length; k++) {
      missedWordsSet.add(misses[k].expNorm);
      tokens.push({
        type: 'miss',
        expected: misses[k].exp,
        cleanWord: misses[k].expNorm,
      });
    }
    for (let k = pairs; k < extras.length; k++) {
      tokens.push({
        type: 'extra',
        typed: extras[k].usr,
      });
    }
  }

  const accuracyPct = m > 0 ? Math.round((correctCount / m) * 100) : 100;
  return {
    tokens,
    correctCount,
    totalCount: m,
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
