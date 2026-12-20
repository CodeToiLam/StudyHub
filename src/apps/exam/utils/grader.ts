import type { ExamSummary, GradedQuestion, Question } from '../types/exam';

const CONTRACTIONS: Array<[RegExp, string]> = [
  [/\bwon't\b/g, 'will not'],
  [/\bcan't\b/g, 'cannot'],
  [/\bdon't\b/g, 'do not'],
  [/\bdoesn't\b/g, 'does not'],
  [/\bdidn't\b/g, 'did not'],
  [/\bhaven't\b/g, 'have not'],
  [/\bhasn't\b/g, 'has not'],
  [/\bhadn't\b/g, 'had not'],
  [/\bwouldn't\b/g, 'would not'],
  [/\bcouldn't\b/g, 'could not'],
  [/\bshouldn't\b/g, 'should not'],
  [/\bmusn't\b/g, 'must not'],
  [/\bmustn't\b/g, 'must not'],
  [/\bneedn't\b/g, 'need not'],
  [/\bisn't\b/g, 'is not'],
  [/\baren't\b/g, 'are not'],
  [/\bwasn't\b/g, 'was not'],
  [/\bweren't\b/g, 'were not'],
  [/\bi'm\b/g, 'i am'],
  [/\byou're\b/g, 'you are'],
  [/\bwe're\b/g, 'we are'],
  [/\bthey're\b/g, 'they are'],
  [/\bi've\b/g, 'i have'],
  [/\byou've\b/g, 'you have'],
  [/\bwe've\b/g, 'we have'],
  [/\bthey've\b/g, 'they have'],
  [/\bi'd\s+rather\b/g, 'i would rather'],
  [/\byou'd\s+rather\b/g, 'you would rather'],
  [/\bwe'd\s+rather\b/g, 'we would rather'],
  [/\bthey'd\s+rather\b/g, 'they would rather'],
  [/\bhe'd\s+rather\b/g, 'he would rather'],
  [/\bshe'd\s+rather\b/g, 'she would rather'],
  [/\bi'll\b/g, 'i will'],
  [/\byou'll\b/g, 'you will'],
  [/\bwe'll\b/g, 'we will'],
  [/\bthey'll\b/g, 'they will'],
  [/\bhe'll\b/g, 'he will'],
  [/\bshe'll\b/g, 'she will'],
  [/\bthat's\b/g, 'that is'],
  [/\bthere's\b/g, 'there is'],
  [/\bit's\b/g, 'it is'],
  [/\blet's\b/g, 'let us'],
];

export function normalizeTextAnswer(input: string, expandContractions = true): string {
  if (!input) return '';
  let s = input
    .toLowerCase()
    .trim()
    .replace(/[’‘`]/g, "'");

  if (expandContractions) {
    for (const [pattern, replacement] of CONTRACTIONS) {
      s = s.replace(pattern, replacement);
    }
  }

  s = s.replace(/->|→/g, ' ');
  s = s.replace(/(^|\s)[-—–]+(?=\s|$)/g, ' ');
  s = s.replace(/[.?!,;:"'“”()[\]]/g, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  return s;
}

export function checkQuestionAnswer(
  question: Question,
  userAnswer: string | undefined,
  correctAnswer: string | undefined,
  acceptedAlternatives?: string[]
): boolean {
  if (!userAnswer || !userAnswer.trim() || !correctAnswer) {
    return false;
  }

  if (question.type === 'mcq') {
    return userAnswer.trim().toUpperCase() === correctAnswer.trim().toUpperCase();
  }

  const trimmedUser = userAnswer.trim();
  const candidates = [trimmedUser];

  if (question.prefixHint) {
    const normalizedHint = normalizeTextAnswer(question.prefixHint, false);
    const normalizedUser = normalizeTextAnswer(trimmedUser, false);
    if (!normalizedUser.startsWith(normalizedHint)) {
      candidates.push(`${question.prefixHint} ${trimmedUser}`);
    }
  }

  const rawTargets =
    acceptedAlternatives && acceptedAlternatives.length > 0
      ? acceptedAlternatives
      : correctAnswer
          .split(/[|/]/)
          .map((t) => t.trim())
          .filter(Boolean);

  if (rawTargets.some((t) => /^\[\s*[CI]\s*\]/i.test(t))) {
    const strippedTag = trimmedUser.replace(
      /^(?:\[\s*[CI]\s*\]\s*(?:Incorrect|Correct)?\s*(?:->|→|[,:\-])?|[CI]\s*(?:->|→|[,:\-])|(?:Incorrect|Correct)\s*(?:->|→|[,:\-])?)\s*/i,
      ''
    ).trim();
    if (strippedTag && strippedTag !== trimmedUser) {
      candidates.push(strippedTag);
    }
  }

  for (const cand of candidates) {
    for (const target of rawTargets) {
      if (
        normalizeTextAnswer(cand, true) === normalizeTextAnswer(target, true) ||
        normalizeTextAnswer(cand, false) === normalizeTextAnswer(target, false)
      ) {
        return true;
      }
    }
  }

  return false;
}

export function gradeExam(params: {
  questions: Question[];
  userAnswers: Record<number, string>;
  answerKey: Record<number, string>;
  acceptedAlternatives: Record<number, string[]>;
  explanations: Record<number, string>;
  manualOverrides?: Record<number, boolean>;
}): { graded: GradedQuestion[]; summary: ExamSummary } {
  const {
    questions,
    userAnswers,
    answerKey,
    acceptedAlternatives,
    explanations,
    manualOverrides = {},
  } = params;

  const graded: GradedQuestion[] = questions.map((question) => {
    const userAnswer = (userAnswers[question.id] ?? '').trim();
    const correctAnswer = answerKey[question.id] ?? '';
    const alternatives = acceptedAlternatives[question.id] ?? (correctAnswer ? [correctAnswer] : []);
    const explanation = explanations[question.id] ?? '';
    const isAnswered = userAnswer.length > 0;
    const isAutoCorrect = checkQuestionAnswer(
      question,
      userAnswer,
      correctAnswer,
      alternatives
    );
    const manualOverride = manualOverrides[question.id];
    const isCorrect =
      manualOverride !== undefined ? manualOverride : isAutoCorrect;

    return {
      question,
      userAnswer,
      correctAnswer,
      acceptedAlternatives: alternatives,
      explanation,
      isAnswered,
      isAutoCorrect,
      manualOverride,
      isCorrect,
    };
  });

  const total = graded.length;
  const answered = graded.filter((g) => g.isAnswered).length;
  const correct = graded.filter((g) => g.isCorrect).length;
  const unanswered = total - answered;
  const wrong = total - correct;

  const mcqItems = graded.filter((g) => g.question.type === 'mcq');
  const textItems = graded.filter((g) => g.question.type === 'text');

  const score10 = total > 0 ? Math.round((correct / total) * 1000) / 100 : 0;
  const accuracyPercent = total > 0 ? Math.round((correct / total) * 100) : 0;

  return {
    graded,
    summary: {
      total,
      answered,
      correct,
      wrong,
      unanswered,
      score10,
      accuracyPercent,
      mcqTotal: mcqItems.length,
      mcqCorrect: mcqItems.filter((g) => g.isCorrect).length,
      textTotal: textItems.length,
      textCorrect: textItems.filter((g) => g.isCorrect).length,
    },
  };
}

function deterministicOrRandomShuffle<T>(items: T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Prepares an exam run with optional option shuffling (re-mapping answer key letters cleanly)
 * and optional question shuffling while preserving section/reading passage cohesion.
 */
export function prepareExamSession(params: {
  questions: Question[];
  answerKey: Record<number, string>;
  acceptedAlternatives: Record<number, string[]>;
  explanations: Record<number, string>;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  rng?: () => number;
}): {
  questions: Question[];
  answerKey: Record<number, string>;
  acceptedAlternatives: Record<number, string[]>;
  explanations: Record<number, string>;
} {
  const rng = params.rng ?? Math.random;
  const nextAnswerKey: Record<number, string> = {};
  const nextAlternatives: Record<number, string[]> = {};
  const nextExplanations: Record<number, string> = {};

  // Group questions by sectionId so reading passages stay attached to their questions
  const blocks: Question[][] = [];
  let currentBlock: Question[] = [];
  let currentSecId: string | null | undefined = undefined;

  for (const q of params.questions) {
    if (q.sectionId !== currentSecId || q.sectionIntro) {
      if (currentBlock.length > 0) blocks.push(currentBlock);
      currentBlock = [q];
      currentSecId = q.sectionId;
    } else {
      currentBlock.push(q);
    }
  }
  if (currentBlock.length > 0) blocks.push(currentBlock);

  const orderedQuestions: Question[] = [];
  for (const block of blocks) {
    if (!params.shuffleQuestions || block.length <= 1) {
      orderedQuestions.push(...block);
    } else {
      // Preserve sectionIntro on the first question of the shuffled section block
      const introText = block[0].sectionIntro;
      const shuffled = deterministicOrRandomShuffle(block, rng).map((q, idx) => ({
        ...q,
        sectionIntro: idx === 0 ? introText : '',
      }));
      orderedQuestions.push(...shuffled);
    }
  }

  const finalQuestions: Question[] = orderedQuestions.map((origQ, idx) => {
    const newId = idx + 1;
    const origAns = params.answerKey[origQ.id];
    const origAlts = params.acceptedAlternatives[origQ.id];
    const origExp = params.explanations[origQ.id];

    if (origExp) nextExplanations[newId] = origExp;
    if (origAlts) nextAlternatives[newId] = origAlts;

    if (origQ.type === 'mcq' && params.shuffleOptions) {
      const letters = Object.keys(origQ.options);
      const entries = letters.map((letter) => ({
        origLetter: letter,
        text: origQ.options[letter],
      }));
      const shuffledEntries = deterministicOrRandomShuffle(entries, rng);
      const newOptions: Record<string, string> = {};
      let remappedAnswer = origAns;

      shuffledEntries.forEach((entry, optIdx) => {
        const targetLetter = letters[optIdx];
        newOptions[targetLetter] = entry.text;
        if (origAns && entry.origLetter.toUpperCase() === origAns.toUpperCase()) {
          remappedAnswer = targetLetter;
        }
      });

      if (remappedAnswer) nextAnswerKey[newId] = remappedAnswer;
      return { ...origQ, id: newId, options: newOptions };
    }

    if (origAns) nextAnswerKey[newId] = origAns;
    return { ...origQ, id: newId };
  });

  return {
    questions: finalQuestions,
    answerKey: nextAnswerKey,
    acceptedAlternatives: nextAlternatives,
    explanations: nextExplanations,
  };
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}
