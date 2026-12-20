import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeWritingMetrics,
  buildProgressiveHint,
  evaluateDictation,
  formatTime,
  getNextPlayableIndex,
  parsePassage,
  parseSrtToPlainText,
  splitEnglishClauses,
  splitEnglishSentences,
} from './dictationEngine';

test('splitEnglishSentences preserves abbreviations and decimals', () => {
  const result = splitEnglishSentences(
    'Dr. Smith arrived at 9.30 a.m. in the U.S. He greeted everyone warmly!',
  );
  assert.equal(result.length, 2);
  assert.equal(result[0], 'Dr. Smith arrived at 9.30 a.m. in the U.S.');
  assert.equal(result[1], 'He greeted everyone warmly!');
});

test('splitEnglishClauses splits long sentences at natural pauses and merges tiny fragments', () => {
  const sentence =
    'Although remote work saves commuting time every morning, many teams still struggle to build spontaneous trust across different time zones.';
  const clauses = splitEnglishClauses(sentence);
  assert.equal(clauses.length, 2);
  assert.match(clauses[0], /^Although remote work/);
  assert.match(clauses[1], /^many teams still struggle/);
});

test('parsePassage produces consistent counts across split modes', () => {
  const sample = 'First line has two sentences. Here is another one.\nSecond line stands alone.';
  const bySentence = parsePassage(sample, 'sentence');
  const byLine = parsePassage(sample, 'line');
  assert.equal(bySentence.segments.length, 3);
  assert.equal(byLine.segments.length, 2);
  assert.equal(bySentence.totalWords, byLine.totalWords);
});

test('evaluateDictation computes exact match, typo, miss, extra, and auto-star', () => {
  const perfect = evaluateDictation('Learning English takes daily practice.', 'learning english takes daily practice');
  assert.equal(perfect.accuracyPct, 100);
  assert.equal(perfect.autoStarred, false);
  assert.equal(perfect.missedWords.length, 0);

  const mixed = evaluateDictation(
    'Clear communication prevents costly misunderstandings.',
    'Clear comunication prevents very misunderstandings',
  );
  assert.equal(mixed.correctCount, 3);
  assert.equal(mixed.totalCount, 5);
  assert.equal(mixed.accuracyPct, 60);
  assert.equal(mixed.autoStarred, true);
  assert.ok(mixed.tokens.some((t) => t.type === 'typo' && t.expected === 'communication'));
  assert.ok(mixed.missedWords.includes('communication'));
});

test('buildProgressiveHint reveals requested words and masks remaining words', () => {
  const hint = buildProgressiveHint('Practice makes progress every day.', 2);
  assert.equal(hint, 'Practice makes p______ e____ d__.');
});

test('getNextPlayableIndex respects onlyStarredMode filtering', () => {
  const starred = new Set([1, 4, 7]);
  assert.equal(getNextPlayableIndex(1, 1, 10, true, starred), 4);
  assert.equal(getNextPlayableIndex(7, 1, 10, true, starred), 10);
  assert.equal(getNextPlayableIndex(4, -1, 10, true, starred), 1);
  assert.equal(getNextPlayableIndex(2, 1, 10, false, starred), 3);
});

test('parseSrtToPlainText strips sequence numbers and timestamps', () => {
  const srt = `1\n00:00:01,000 --> 00:00:03,500\nWelcome back to the podcast.\n\n2\n00:00:03,800 --> 00:00:06,000\n<i>Today</i> we discuss habits.`;
  assert.equal(parseSrtToPlainText(srt), 'Welcome back to the podcast. Today we discuss habits.');
});

test('analyzeWritingMetrics calculates word, sentence, and transition stats', () => {
  const text =
    'Remote work has transformed modern offices. However, clear writing matters more than ever.\n\nIn conclusion, concise habits save hours every week.';
  const metrics = analyzeWritingMetrics(text);
  assert.equal(metrics.paragraphCount, 2);
  assert.equal(metrics.sentenceCount, 3);
  assert.ok(metrics.wordCount >= 20);
  assert.ok(metrics.transitionWords.includes('however'));
  assert.ok(metrics.transitionWords.includes('in conclusion'));
  assert.equal(formatTime(75), '01:15');
});
