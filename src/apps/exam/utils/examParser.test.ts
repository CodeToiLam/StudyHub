import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseAnswers,
  parseQuestions,
  splitExamAndAnswerKey,
} from './examParser';
import { SAMPLE_EXAM_COMBINED } from '../data/sampleExam';

test('splitExamAndAnswerKey splits combined exam with ANSWER KEY & EXPLANATIONS', () => {
  const { examText, answerText, wasAutoSplit } = splitExamAndAnswerKey(
    SAMPLE_EXAM_COMBINED
  );
  assert.equal(wasAutoSplit, true);
  assert.ok(examText.includes('Câu 10:'));
  assert.ok(!examText.includes('ANSWER KEY'));
  assert.ok(answerText.includes('1. C'));
  assert.ok(answerText.includes('10. This community library'));
});

test('splitExamAndAnswerKey splits Vietnamese ĐÁP ÁN header', () => {
  const input = `Câu 1: Thủ đô của Việt Nam là gì?
A. Đà Nẵng
B. Hà Nội
C. Huế
D. Cần Thơ

ĐÁP ÁN & GIẢI THÍCH
1. B - Hà Nội là thủ đô của Việt Nam.`;

  const { examText, answerText, wasAutoSplit } = splitExamAndAnswerKey(input);
  assert.equal(wasAutoSplit, true);
  assert.ok(examText.includes('Câu 1:'));
  assert.ok(answerText.startsWith('1. B'));
});

test('parseQuestions parses mixed MCQ, Reading Passage sections, and Writing prefix hints', () => {
  const { examText } = splitExamAndAnswerKey(SAMPLE_EXAM_COMBINED);
  const res = parseQuestions(examText);

  assert.equal(res.error, null);
  assert.equal(res.questions.length, 10);

  // Q1..Q7 are MCQ
  for (let i = 0; i < 7; i += 1) {
    assert.equal(res.questions[i].type, 'mcq');
    assert.deepEqual(Object.keys(res.questions[i].options), ['A', 'B', 'C', 'D']);
  }

  // Q5..Q7 share the same reading sectionId and Q5 has the reading passage
  assert.ok(res.questions[4].sectionIntro.includes('Urban rooftop gardens'));
  assert.equal(res.questions[4].sectionId, res.questions[5].sectionId);
  assert.equal(res.questions[5].sectionId, res.questions[6].sectionId);
  assert.ok(res.questions[4].sectionId !== null);
  assert.deepEqual(res.sections[res.questions[4].sectionId].questionIds, [5, 6, 7]);

  // Q8..Q10 are text writing questions with prefixHint extracted
  assert.equal(res.questions[7].type, 'text');
  assert.equal(res.questions[7].prefixHint, 'Minh promised');
  assert.equal(res.questions[8].prefixHint, 'I wish');
  assert.equal(res.questions[9].prefixHint, 'This community library');
});

test('parseQuestions handles inline PDF copy-paste, markdown bold, and 2-option True/False', () => {
  const raw = `**Câu 1:** Choose the correct tense. A. go B. goes C. went D. gone
Câu 2: The earth orbits the sun.
A) True
B) False`;

  const res = parseQuestions(raw);
  assert.equal(res.error, null);
  assert.equal(res.questions.length, 2);
  assert.equal(res.questions[0].options.A, 'go');
  assert.equal(res.questions[0].options.D, 'gone');
  assert.deepEqual(Object.keys(res.questions[1].options), ['A', 'B']);
});

test('parseAnswers preserves (hoặc: ...) and / alternatives plus explanations', () => {
  const { examText, answerText } = splitExamAndAnswerKey(SAMPLE_EXAM_COMBINED);
  const { questions } = parseQuestions(examText);
  const ans = parseAnswers(answerText, questions);

  assert.equal(ans.error, null);
  assert.equal(ans.missingIds.length, 0);
  assert.equal(ans.answerKey[1], 'C');
  assert.ok(ans.explanations[1].includes('quá khứ hoàn thành'));

  // Q8 has (hoặc: ...) alternative preserved!
  assert.equal(ans.acceptedAlternatives[8].length, 2);
  assert.ok(
    ans.acceptedAlternatives[8].includes(
      'Minh promised to send Lan the report that night'
    )
  );
  assert.ok(ans.explanations[8].includes('promise'));

  // Q10 has / alternative preserved!
  assert.equal(ans.acceptedAlternatives[10].length, 2);
});

test('parseAnswers handles compact key formats (1A 2B 3C) and reports missing answers', () => {
  const rawQ = `1. Question one?
A. One B. Two C. Three D. Four
2. Question two?
A. One B. Two C. Three D. Four
3. Question three?
A. One B. Two C. Three D. Four`;

  const { questions } = parseQuestions(rawQ);
  const okRes = parseAnswers('1A 2C 3D', questions);
  assert.equal(okRes.error, null);
  assert.equal(okRes.answerKey[1], 'A');
  assert.equal(okRes.answerKey[2], 'C');
  assert.equal(okRes.answerKey[3], 'D');

  const missingRes = parseAnswers('1A 3D', questions);
  assert.deepEqual(missingRes.missingIds, [2]);
  assert.ok(missingRes.error?.includes('2'));
});

test('parseQuestions keeps A:/B: dialogue turns as text questions and splits PART A..J headers', () => {
  const raw = `PART A: Write full sentences.
1. She / take a test
   -> _________________________________

PART B: Complete with "In addition" or "Therefore".
2. No one was hurt. _________________, we went home.

PART I: Answer each negative question with a SHORT ANSWER.
3. A: Isn't Jeremy a lawyer?
   B: _________________________. He's not a lawyer.
4. A: Doesn't Bob have two brothers?
   B: _________________________. He has two younger brothers.

PART J: Choose the best conjunction.
5. (Though / If / Unless) I study hard, I will pass.`;

  const res = parseQuestions(raw);
  assert.equal(res.error, null);
  assert.equal(res.questions.length, 5);
  assert.ok(res.questions.every((q) => q.type === 'text'));

  // Section headers must not leak into previous question stems
  assert.ok(!res.questions[0].stem.includes('PART B'));
  assert.ok(!res.questions[1].stem.includes('PART I'));
  assert.ok(!res.questions[3].stem.includes('PART J'));

  // Section intros attach to the first question of each part
  assert.ok(res.questions[0].sectionIntro.includes('PART A'));
  assert.ok(res.questions[1].sectionIntro.includes('PART B'));
  assert.ok(res.questions[2].sectionIntro.includes('PART I'));
  assert.ok(res.questions[4].sectionIntro.includes('PART J'));

  // Dialogue stems preserve both A: and B: lines
  assert.ok(res.questions[2].stem.includes("A: Isn't Jeremy a lawyer?"));
  assert.ok(res.questions[2].stem.includes("B: _________________________. He's not a lawyer."));
});

test('parseQuestions ignores label-like prefixHint ending with colon such as Correction:', () => {
  const raw = `PART G: Error Correction
1. [ ___ ] I'll never get use to the traffic here.
           -> Correction: ___________________________________________
2. "I will call you," he told me.
   -> He promised ______`;

  const res = parseQuestions(raw);
  assert.equal(res.error, null);
  assert.equal(res.questions[0].prefixHint, '');
  assert.equal(res.questions[1].prefixHint, 'He promised');
});

test('parseAnswers separates trailing parenthetical explanations, PART A..J headers, and [C]/[I] tags', () => {
  const rawQ = `PART B: Conjunctions
1. No one was hurt. _____, we went home.

PART G: Error Correction
2. [ ___ ] I'll never get use to the traffic here.
           -> Correction: ___________________________________________
3. [ ___ ] We didn't use to take vacations very often.
           -> Correction: ___________________________________________

PART I: Short Answers
4. A: Isn't Jeremy a lawyer?
   B: _____. He's not a lawyer.`;

  const rawA = `PART B: Conjunctions
1. Therefore (Kết quả: Không ai bị thương -> Vì vậy về nhà).

PART G: Error Correction
2. [ I ] Incorrect -> I'll never get USED to the traffic here. (Cấu trúc "get used to" luôn phải có -d).
3. [ C ] Correct   -> (Đúng chuẩn: sau "didn't" bỏ -d thành "use to").

PART I: Negative Yes/No Questions
4. No, he isn't. (Sự thật: "He's not a lawyer" -> Không phải -> No, he isn't).`;

  const { questions } = parseQuestions(rawQ);
  const ans = parseAnswers(rawA, questions);

  assert.equal(ans.error, null);
  assert.deepEqual(ans.missingIds, []);

  assert.equal(ans.answerKey[1], 'Therefore');
  assert.equal(ans.explanations[1], 'Kết quả: Không ai bị thương -> Vì vậy về nhà');

  assert.equal(ans.answerKey[2], "[ I ] Incorrect -> I'll never get USED to the traffic here.");
  assert.ok(ans.acceptedAlternatives[2].includes("I'll never get USED to the traffic here."));
  assert.equal(ans.explanations[2], 'Cấu trúc "get used to" luôn phải có -d');

  assert.equal(ans.answerKey[3], '[ C ] Correct');
  assert.ok(ans.acceptedAlternatives[3].includes('C'));
  assert.ok(ans.acceptedAlternatives[3].includes('Correct'));
  assert.equal(ans.explanations[3], 'Đúng chuẩn: sau "didn\'t" bỏ -d thành "use to"');

  assert.equal(ans.answerKey[4], "No, he isn't.");
  assert.equal(ans.explanations[4], 'Sự thật: "He\'s not a lawyer" -> Không phải -> No, he isn\'t');
});
