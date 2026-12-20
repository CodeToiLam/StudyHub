import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkQuestionAnswer,
  formatDuration,
  gradeExam,
  prepareExamSession,
} from './grader';
import {
  parseAnswers,
  parseQuestions,
  splitExamAndAnswerKey,
} from './examParser';
import { SAMPLE_EXAM_COMBINED } from '../data/sampleExam';

test('checkQuestionAnswer expands English contractions and accepts prefix-completed writing', () => {
  const { examText, answerText } = splitExamAndAnswerKey(SAMPLE_EXAM_COMBINED);
  const { questions } = parseQuestions(examText);
  const { answerKey, acceptedAlternatives } = parseAnswers(answerText, questions);

  const q8 = questions[7]; // Minh promised ______
  // Student types ONLY the blank portion using the alternative phrasing
  assert.equal(
    checkQuestionAnswer(
      q8,
      'to send Lan the report that night.',
      answerKey[8],
      acceptedAlternatives[8]
    ),
    true
  );
  // Student types the full sentence
  assert.equal(
    checkQuestionAnswer(
      q8,
      'Minh promised not to forget to send Lan the report that night',
      answerKey[8],
      acceptedAlternatives[8]
    ),
    true
  );

  const q10 = questions[9]; // This community library ______
  // Contraction vs expanded form
  assert.equal(
    checkQuestionAnswer(
      q10,
      'has not been renovated since 2018',
      answerKey[10],
      acceptedAlternatives[10]
    ),
    true
  );
  assert.equal(
    checkQuestionAnswer(
      q10,
      "This community library hasn't been renovated since 2018!",
      answerKey[10],
      acceptedAlternatives[10]
    ),
    true
  );
});

test('gradeExam calculates 10-point score, MCQ/text breakdown, and manual self-grade override', () => {
  const { examText, answerText } = splitExamAndAnswerKey(SAMPLE_EXAM_COMBINED);
  const { questions } = parseQuestions(examText);
  const { answerKey, acceptedAlternatives, explanations } = parseAnswers(
    answerText,
    questions
  );

  const userAnswers: Record<number, string> = {
    1: 'C', // right
    2: 'A', // right
    3: 'A', // wrong (correct B)
    4: 'D', // right
    5: 'B', // right
    6: 'C', // right
    7: 'A', // right
    8: 'not to forget to send Lan the report that night', // right
    9: 'I had more time to finish this book', // wrong auto-check
    // 10 unanswered
  };

  const first = gradeExam({
    questions,
    userAnswers,
    answerKey,
    acceptedAlternatives,
    explanations,
  });

  assert.equal(first.summary.total, 10);
  assert.equal(first.summary.answered, 9);
  assert.equal(first.summary.unanswered, 1);
  assert.equal(first.summary.correct, 7);
  assert.equal(first.summary.score10, 7);
  assert.equal(first.summary.mcqTotal, 7);
  assert.equal(first.summary.mcqCorrect, 6);
  assert.equal(first.summary.textTotal, 3);
  assert.equal(first.summary.textCorrect, 1);

  // Manual self-grade override marks Q9 as correct -> score jumps to 8/10
  const overridden = gradeExam({
    questions,
    userAnswers,
    answerKey,
    acceptedAlternatives,
    explanations,
    manualOverrides: { 9: true },
  });
  assert.equal(overridden.summary.correct, 8);
  assert.equal(overridden.summary.score10, 8);
});

test('prepareExamSession shuffles options while accurately remapping the correct answer key', () => {
  const { examText, answerText } = splitExamAndAnswerKey(SAMPLE_EXAM_COMBINED);
  const { questions } = parseQuestions(examText);
  const { answerKey, acceptedAlternatives, explanations } = parseAnswers(
    answerText,
    questions
  );

  // Deterministic RNG
  let seed = 42;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const prepared = prepareExamSession({
    questions,
    answerKey,
    acceptedAlternatives,
    explanations,
    shuffleQuestions: true,
    shuffleOptions: true,
    rng,
  });

  assert.equal(prepared.questions.length, 10);

  // Verify every shuffled MCQ's remapped answer key still points to the exact same correct option text
  for (const q of prepared.questions) {
    if (q.type === 'mcq') {
      const origQ = questions.find((item) => item.stem === q.stem);
      assert.ok(origQ);
      const origCorrectText = origQ.options[answerKey[origQ.id]];
      const newCorrectText = q.options[prepared.answerKey[q.id]];
      assert.equal(newCorrectText, origCorrectText);
    }
  }
});

test('formatDuration formats minutes and hours cleanly', () => {
  assert.equal(formatDuration(0), '00:00');
  assert.equal(formatDuration(65), '01:05');
  assert.equal(formatDuration(3661), '01:01:01');
});

test('checkQuestionAnswer grades error-correction [C]/[I], dialogue short answers, and parenthetical keys cleanly', () => {
  const rawQ = `1. [ ___ ] I'll never get use to the traffic here.
   -> Correction: ___________________________________________
2. [ ___ ] We didn't use to take vacations very often.
   -> Correction: ___________________________________________
3. A: Isn't Jeremy a lawyer?
   B: _________________________. He's not a lawyer.`;

  const rawA = `1. [ I ] Incorrect -> I'll never get USED to the traffic here. (Cấu trúc "get used to" luôn phải có -d).
2. [ C ] Correct   -> (Đúng chuẩn: sau "didn't" bỏ -d thành "use to").
3. No, he isn't. (Sự thật: "He's not a lawyer" -> Không phải -> No, he isn't).`;

  const { questions } = parseQuestions(rawQ);
  const { answerKey, acceptedAlternatives } = parseAnswers(rawA, questions);

  // Q1: full sentence, tagged sentence, or I-prefixed sentence all match; bare "Incorrect" does not
  assert.equal(
    checkQuestionAnswer(questions[0], "I'll never get used to the traffic here", answerKey[1], acceptedAlternatives[1]),
    true
  );
  assert.equal(
    checkQuestionAnswer(questions[0], "I - I'll never get used to the traffic here.", answerKey[1], acceptedAlternatives[1]),
    true
  );
  assert.equal(
    checkQuestionAnswer(questions[0], "[I] Incorrect -> I'll never get used to the traffic here.", answerKey[1], acceptedAlternatives[1]),
    true
  );
  assert.equal(
    checkQuestionAnswer(questions[0], 'Incorrect', answerKey[1], acceptedAlternatives[1]),
    false
  );

  // Q2: C, Correct, [C], C - Correct all match
  assert.equal(checkQuestionAnswer(questions[1], 'C', answerKey[2], acceptedAlternatives[2]), true);
  assert.equal(checkQuestionAnswer(questions[1], 'Correct', answerKey[2], acceptedAlternatives[2]), true);
  assert.equal(checkQuestionAnswer(questions[1], '[C]', answerKey[2], acceptedAlternatives[2]), true);
  assert.equal(checkQuestionAnswer(questions[1], 'C - Correct', answerKey[2], acceptedAlternatives[2]), true);

  // Q3: contraction & expanded form both match without trailing explanation interference
  assert.equal(checkQuestionAnswer(questions[2], "No, he isn't.", answerKey[3], acceptedAlternatives[3]), true);
  assert.equal(checkQuestionAnswer(questions[2], 'No, he is not', answerKey[3], acceptedAlternatives[3]), true);
});
