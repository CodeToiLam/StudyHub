import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeWritingMetrics,
  buildProgressiveHint,
  damerauLevenshtein,
  evaluateDictation,
  formatTime,
  getCurrentTargetHintWord,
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

test('evaluateDictation applies Duolingo-style punctuation, mild typo, wrong word, and auto-star', () => {
  const perfect = evaluateDictation(
    'Learning English, takes daily practice?!',
    'learning english takes daily practice',
  );
  assert.equal(perfect.accuracyPct, 100);
  assert.equal(perfect.isPassed, true);
  assert.equal(perfect.typoCount, 0);
  assert.equal(perfect.autoStarred, false);
  assert.equal(perfect.missedWords.length, 0);

  const mixed = evaluateDictation(
    'Clear communication prevents costly misunderstandings.',
    'Clear comunication prevents very misunderstandings',
  );
  // "comunication" is a 1-char mild typo (non-word) -> accepted as typo; "very" -> "costly" is wrong
  assert.equal(mixed.correctCount, 4);
  assert.equal(mixed.totalCount, 5);
  assert.equal(mixed.typoCount, 1);
  assert.equal(mixed.wrongCount, 1);
  assert.equal(mixed.isPassed, false);
  assert.equal(mixed.accuracyPct, 80);
  assert.equal(mixed.autoStarred, true);
  assert.ok(
    mixed.tokens.some((t) => t.type === 'typo' && t.expected === 'communication' && t.typed === 'comunication'),
  );
  assert.ok(
    mixed.tokens.some((t) => t.type === 'wrong' && t.expected === 'costly' && t.typed === 'very'),
  );
  assert.ok(!mixed.missedWords.includes('communication'));
  assert.ok(mixed.missedWords.includes('costly'));
});

test('evaluateDictation accepts common contractions bidirectionally and hyphenated splits', () => {
  const expanded = evaluateDictation("I'm sure you don't know it's ready.", 'I am sure you do not know it is ready');
  assert.equal(expanded.isPassed, true);
  assert.equal(expanded.accuracyPct, 100);
  assert.equal(expanded.typoCount, 0);
  assert.ok(expanded.tokens.some((t) => t.type === 'ok' && t.matchKind === 'contraction' && t.expected === "I'm"));
  assert.ok(expanded.tokens.some((t) => t.type === 'ok' && t.matchKind === 'contraction' && t.expected === "don't"));

  const contracted = evaluateDictation(
    'I am waiting, and I do not want to rush.',
    "I'm waiting and I don't want to rush",
  );
  assert.equal(contracted.isPassed, true);
  assert.equal(contracted.accuracyPct, 100);
  assert.equal(contracted.correctCount, contracted.totalCount);

  const ambiguous = evaluateDictation(
    "She's finished and I'd left earlier.",
    'she has finished and i had left earlier',
  );
  assert.equal(ambiguous.isPassed, true);
  assert.equal(ambiguous.accuracyPct, 100);

  const cannotVariants = evaluateDictation("I can't wait for forty-five minutes.", 'i cannot wait for forty five minutes');
  assert.equal(cannotVariants.isPassed, true);
  assert.equal(cannotVariants.accuracyPct, 100);
});

test('evaluateDictation allows 1-char typos (including transpositions) unless they form another English word', () => {
  assert.equal(damerauLevenshtein('teh', 'the'), 1);
  assert.equal(damerauLevenshtein('receive', 'recieve'), 1);

  const mildTypo = evaluateDictation(
    "I don't think the message arrived.",
    'i dont thnik teh mesage arived',
  );
  assert.equal(mildTypo.isPassed, true);
  assert.equal(mildTypo.accuracyPct, 100);
  assert.equal(mildTypo.typoCount, 5);

  const cantTypo = evaluateDictation("I can't stay.", 'i cant stay');
  assert.equal(cantTypo.isPassed, true);
  assert.equal(cantTypo.typoCount, 1);

  const realWordPairs: Array<[string, string]> = [
    ['I like cats.', 'I like cat.'],
    ['The cat slept.', 'The cut slept.'],
    ["It's raining today.", 'Its raining today.'],
    ["We're going home.", 'Were going home.'],
    ["He'll arrive soon.", 'Hell arrive soon.'],
    ['Please be quiet.', 'Please be quite.'],
    ['Choose a word.', 'Choose a work.'],
  ];

  for (const [expected, typed] of realWordPairs) {
    const res = evaluateDictation(expected, typed);
    assert.equal(res.isPassed, false, `Expected "${typed}" vs "${expected}" to be rejected`);
    assert.equal(res.wrongCount, 1, `Expected 1 wrong token for "${typed}" vs "${expected}"`);
    assert.equal(res.typoCount, 0, `Expected 0 accepted typos for "${typed}" vs "${expected}"`);
    assert.ok(
      res.tokens.some((t) => t.type === 'wrong' && t.rejectReason === 'real_word'),
      `Expected rejectReason=real_word for "${typed}" vs "${expected}"`,
    );
  }

  // Confusable homophones with edit distance 2 are also rejected.
  const homophone = evaluateDictation('That is their bag.', 'That is there bag.');
  assert.equal(homophone.isPassed, false);
  assert.equal(homophone.wrongCount, 1);
  assert.equal(homophone.typoCount, 0);

  // Single-letter words should never accept arbitrary 1-char substitution.
  const shortWord = evaluateDictation('I have a pen.', 'I have q pen.');
  assert.equal(shortWord.isPassed, false);
  assert.equal(shortWord.wrongCount, 1);
});

test('evaluateDictation reports missing and extra words accurately', () => {
  const withExtra = evaluateDictation('I like cats.', 'I like very big cats.');
  assert.equal(withExtra.isPassed, false);
  assert.equal(withExtra.extraCount, 2);
  assert.equal(withExtra.missingCount, 0);
  assert.equal(withExtra.accuracyPct, 60);

  const withMissing = evaluateDictation('She went to the park yesterday.', 'She went park.');
  assert.equal(withMissing.isPassed, false);
  assert.equal(withMissing.missingCount, 3);
  assert.equal(withMissing.extraCount, 0);
  assert.equal(withMissing.accuracyPct, 50);
});

test('getCurrentTargetHintWord tracks active word, caret, contractions, and hyphens', () => {
  const sentence = "I'm protecting forty-five minutes today.";

  assert.deepEqual(getCurrentTargetHintWord(sentence, ''), { word: "I'm", index: 0, total: 5 });
  assert.deepEqual(getCurrentTargetHintWord(sentence, 'I '), { word: "I'm", index: 0, total: 5 });
  assert.deepEqual(getCurrentTargetHintWord(sentence, 'I am '), {
    word: 'protecting',
    index: 1,
    total: 5,
  });
  assert.deepEqual(getCurrentTargetHintWord(sentence, 'I am pro'), {
    word: 'protecting',
    index: 1,
    total: 5,
  });
  assert.deepEqual(getCurrentTargetHintWord(sentence, "I'm protecting forty "), {
    word: 'forty-five',
    index: 2,
    total: 5,
  });
  assert.deepEqual(getCurrentTargetHintWord(sentence, "I'm protecting forty five "), {
    word: 'minutes',
    index: 3,
    total: 5,
  });
  assert.deepEqual(
    getCurrentTargetHintWord(sentence, "I'm protecting forty-five minutes today."),
    { word: 'today', index: 4, total: 5 },
  );
  assert.equal(getCurrentTargetHintWord(sentence, "I'm protecting forty-five minutes today. "), null);

  // Caret in the middle of the sentence targets the word at the caret.
  assert.deepEqual(getCurrentTargetHintWord("I am happy today.", "I'm hap today", 7), {
    word: 'happy',
    index: 2,
    total: 4,
  });
  assert.deepEqual(getCurrentTargetHintWord("I am happy today.", "I'm ", 4), {
    word: 'happy',
    index: 2,
    total: 4,
  });
  assert.deepEqual(getCurrentTargetHintWord('Wait — listen carefully.', 'Wait '), {
    word: 'listen',
    index: 2,
    total: 4,
  });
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
