import type {
  ParseAnswersResult,
  ParseQuestionsResult,
  Question,
  SectionGroup,
} from '../types/exam';

type IndexedMatch = RegExpExecArray & {
  indices?: Array<[number, number] | undefined>;
};

const OPT_PATTERNS: RegExp[] = [
  // 1. Standard uppercase dot: A. B. C. D.
  /(?:^|[\n\s])([A-D])\s*\.\s*/dg,
  // 2. Standard uppercase parenthesis: A) B) C) D) (not preceded by "or " / "and ")
  /(?:^|[\n\s])(?<!\bor\s)(?<!\band\s)([A-D])\s*\)\s*/dg,
  // 3. Colon or mixed punctuation, not preceded by "or " / "and "
  /(?:^|[\n\s])(?<!\bor\s)(?<!\band\s)([A-D])\s*[.):]\s*/dg,
  // 4. Lowercase a. b. c. d. or slash
  /(?:^|[\n\s])(?<!\bor\s)(?<!\band\s)([A-Da-d])\s*[.):/]\s*/dg,
  // 5. Options glued to preceding punctuation from PDF copy-paste
  /(?:^|[\n\s.;?!,)\]}"'/-])(?<!\bor\s)([A-D])\s*\.\s*/dg,
  // 6. Fallback: uppercase option glued right after non-letter
  /(?<![A-Za-z])([A-D])\s*\.\s*/dg,
];

const SECTION_HEADER_RE =
  /(?:\n\s*[=_-]{3,}[ \t]*)?(?:\n|\s{2,})\s*(?=(?:PART|PHẦN|SECTION|UNIT|TASK|EXERCISE)\s*(?:[\dIVX]+\b[.:(\-\s]|[A-Za-z]\b(?=\s*[.:(\-\n]|$))|(?:[IVX]+)\s*[.:]\s*(?:VOCABULARY|GRAMMAR|READING|WRITING|CONVERSATION|LISTENING|PRONUNCIATION|USE OF ENGLISH|NGỮ PHÁP|TỪ VỰNG|ĐỌC HIỂU|VIẾT)|Read the (?:following )?(?:passage|text|article|conversation|email|letter|advertisement|notice)|Choose the (?:best|most|correct) (?:answer|appropriate|word|option)|Mark the letter A,\s*B,\s*C,\s*or\s*D|Rewrite or complete|Complete the second sentence|Rewrite each sentence)/i;

function stripMarkdownBold(text: string): string {
  // Unwrap **bold** markers commonly pasted from AI/Markdown documents while keeping underscores intact
  return text.replace(/\*\*([^*\n]+)\*\*/g, '$1');
}

function normalizeInputText(rawText: string): string {
  return stripMarkdownBold(
    rawText
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .replace(/\u00a0/g, ' ')
      .replace(/\u200b/g, '')
      .replace(/\t/g, ' ')
      .replace(/．/g, '.')
      .replace(/：/g, ':')
      .replace(/）/g, ')')
  );
}

/**
 * Automatically splits a combined exam + answer key block into [examPart, answerPart].
 */
export function splitExamAndAnswerKey(rawText: string): {
  examText: string;
  answerText: string;
  wasAutoSplit: boolean;
} {
  if (!rawText) {
    return { examText: '', answerText: '', wasAutoSplit: false };
  }

  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const pattern =
    /(?:\n\s*[=_-]{4,}\s*)?\n\s*(?:#{1,4}\s*)?(?:\*\*)?(?:ANSWER KEY(?:\s*[&+]\s*EXPLANATIONS?)?|ĐÁP ÁN(?:\s*[&+]\s*GIẢI THÍCH)?|BẢNG ĐÁP ÁN)\b[^\n]*\n(?:\s*[=_-]{4,}\s*\n)?/i;

  const match = pattern.exec(normalized);
  if (match && match.index !== undefined) {
    return {
      examText: normalized.slice(0, match.index).trim(),
      answerText: normalized.slice(match.index + match[0].length).trim(),
      wasAutoSplit: true,
    };
  }

  return { examText: rawText, answerText: '', wasAutoSplit: false };
}

/**
 * Extracts a trailing section header / reading passage from a question block.
 */
export function splitSectionFromChunk(textChunk: string): {
  cleanPart: string;
  nextSection: string;
} {
  const match = SECTION_HEADER_RE.exec(textChunk);
  if (match && match.index !== undefined) {
    return {
      cleanPart: textChunk.slice(0, match.index).trim(),
      nextSection: textChunk.slice(match.index + match[0].length).trim(),
    };
  }
  return { cleanPart: textChunk.trim(), nextSection: '' };
}

function getAllIndexedMatches(pattern: RegExp, text: string): IndexedMatch[] {
  const clone = new RegExp(pattern.source, pattern.flags);
  const results: IndexedMatch[] = [];
  let match: IndexedMatch | null;
  while ((match = clone.exec(text) as IndexedMatch | null) !== null) {
    results.push(match);
    if (match[0].length === 0) {
      clone.lastIndex += 1;
    }
  }
  return results;
}

function findOrderedSeq(
  matches: IndexedMatch[],
  targetLetters: string[]
): Record<string, IndexedMatch> | null {
  const firstLetter = targetLetters[0];
  const secondLetter = targetLetters[1];

  const bIndices: number[] = [];
  for (let i = 0; i < matches.length; i += 1) {
    if (matches[i][1].toUpperCase() === secondLetter) {
      bIndices.push(i);
    }
  }

  for (const bIdx of bIndices) {
    let aIdx: number | null = null;
    for (let i = bIdx - 1; i >= 0; i -= 1) {
      if (matches[i][1].toUpperCase() === firstLetter) {
        aIdx = i;
        break;
      }
    }
    if (aIdx === null) continue;

    const seq: Record<string, IndexedMatch> = {
      [firstLetter]: matches[aIdx],
      [secondLetter]: matches[bIdx],
    };

    let lastPos = bIdx;
    let ok = true;
    for (const target of targetLetters.slice(2)) {
      let foundNext: number | null = null;
      for (let nextIdx = lastPos + 1; nextIdx < matches.length; nextIdx += 1) {
        if (matches[nextIdx][1].toUpperCase() === target) {
          foundNext = nextIdx;
          break;
        }
      }
      if (foundNext === null) {
        ok = false;
        break;
      }
      seq[target] = matches[foundNext];
      lastPos = foundNext;
    }

    if (ok) {
      return seq;
    }
  }

  return null;
}

function getGroup1Start(match: IndexedMatch): number {
  if (match.indices && match.indices[1]) {
    return match.indices[1][0];
  }
  const letterIdx = match[0].indexOf(match[1]);
  return match.index + Math.max(0, letterIdx);
}

function isDialogueFalsePositive(
  preCleanBlock: string,
  validSeq: Record<string, IndexedMatch>,
  letters: string[]
): boolean {
  const stem = preCleanBlock.slice(0, getGroup1Start(validSeq[letters[0]])).trim();
  const usesColon = letters.some((k) => validSeq[k][0].includes(':'));
  const optionTexts = letters.map((letter, idx) => {
    const match = validSeq[letter];
    const cStart = match.index + match[0].length;
    const cEnd =
      idx + 1 < letters.length
        ? getGroup1Start(validSeq[letters[idx + 1]])
        : preCleanBlock.length;
    return preCleanBlock.slice(cStart, cEnd).trim();
  });
  const hasBlankInOption = optionTexts.some((opt) => /_{3,}/.test(opt));

  // Two-label matches (A/B) with colons, empty stems, or fill-in blanks are dialogues, not True/False MCQs
  if (letters.length === 2 && (usesColon || !stem || hasBlankInOption)) {
    return true;
  }

  // Multi-turn colon dialogues (e.g. A: ... B: ... C: _____) with no stem and a blank inside a turn
  if (usesColon && !stem && hasBlankInOption) {
    return true;
  }

  return false;
}

export function extractOptionsAndPassage(block: string): {
  stem: string | null;
  options: Record<string, string> | null;
  trailingPassage: string;
} {
  const { cleanPart: preCleanBlock, nextSection: explicitSection } =
    splitSectionFromChunk(block);

  let validSeq: Record<string, IndexedMatch> | null = null;

  for (const pat of OPT_PATTERNS) {
    const allM = getAllIndexedMatches(pat, preCleanBlock);
    const seq = findOrderedSeq(allM, ['A', 'B', 'C', 'D']);
    if (seq && !isDialogueFalsePositive(preCleanBlock, seq, ['A', 'B', 'C', 'D'])) {
      validSeq = seq;
      break;
    }
  }

  // Fallback for typos in labels (e.g., A. ... B. ... C. ... C. ...)
  if (!validSeq) {
    for (const pat of OPT_PATTERNS.slice(0, 3)) {
      const allM = getAllIndexedMatches(pat, preCleanBlock);
      if (allM.length >= 4 && allM[0][1].toUpperCase() === 'A') {
        const candidate: Record<string, IndexedMatch> = {
          A: allM[0],
          B: allM[1],
          C: allM[2],
          D: allM[3],
        };
        if (!isDialogueFalsePositive(preCleanBlock, candidate, ['A', 'B', 'C', 'D'])) {
          validSeq = candidate;
          break;
        }
      }
    }
  }

  // Fallback for 3-option (A, B, C) or 2-option (True/False: A, B) questions
  if (!validSeq) {
    for (const targets of [
      ['A', 'B', 'C'],
      ['A', 'B'],
    ]) {
      const patterns = targets.length === 2 ? OPT_PATTERNS.slice(0, 2) : OPT_PATTERNS.slice(0, 3);
      for (const pat of patterns) {
        const allM = getAllIndexedMatches(pat, preCleanBlock);
        const seq = findOrderedSeq(allM, targets);
        if (seq && !isDialogueFalsePositive(preCleanBlock, seq, targets)) {
          validSeq = seq;
          break;
        }
      }
      if (validSeq) break;
    }
  }

  if (!validSeq) {
    return { stem: null, options: null, trailingPassage: explicitSection };
  }

  const letters = ['A', 'B', 'C', 'D'].filter((k) => Boolean(validSeq && validSeq[k]));
  const stem = preCleanBlock.slice(0, getGroup1Start(validSeq[letters[0]])).trim();
  const options: Record<string, string> = {};

  for (let idx = 0; idx < letters.length; idx += 1) {
    const letter = letters[idx];
    const match = validSeq[letter];
    const cStart = match.index + match[0].length;
    const cEnd =
      idx + 1 < letters.length
        ? getGroup1Start(validSeq[letters[idx + 1]])
        : preCleanBlock.length;
    options[letter] = preCleanBlock.slice(cStart, cEnd).trim();
  }

  // Separate trailing reading passage or header stuck after the last option
  const lastKey = letters[letters.length - 1];
  const lastVal = options[lastKey];
  let extraPassage = '';

  if (
    lastVal.includes('\n') &&
    letters.slice(0, -1).every((k) => !options[k].includes('\n'))
  ) {
    const newlinePos = lastVal.indexOf('\n');
    options[lastKey] = lastVal.slice(0, newlinePos).trim();
    extraPassage = lastVal.slice(newlinePos + 1).trim();
  }

  const combinedTrailing = [extraPassage, explicitSection]
    .filter(Boolean)
    .join('\n\n')
    .trim();

  return { stem, options, trailingPassage: combinedTrailing };
}

function cleanDecorators(text: string): string {
  return text
    .replace(/^[=_-]{4,}\s*|\s*[=_-]{4,}$/gm, '')
    .trim();
}

export function parseQuestions(rawText: string): ParseQuestionsResult {
  if (!rawText || !rawText.trim()) {
    return { questions: [], sections: {}, error: 'Chưa nhập nội dung đề bài.' };
  }

  let text = normalizeInputText(rawText);

  // Strip END OF TEST / --- HẾT --- footer
  text = text.replace(
    /\n\s*[=_-]{3,}\s*\n\s*(?:END OF TEST|HẾT)\s*\n\s*[=_-]{3,}[\s\S]*$/i,
    ''
  );
  text = text
    .replace(/\n+\s*[-=_]{2,}\s*(?:HẾT|END OF TEST)\s*[-=_]{2,}[\s\S]*$/i, '')
    .trim();

  // Put inline "Câu 2:" / "Question 2." onto a new line
  text = text.replace(
    /(?<!^)(?<!\n)(?<![([ ])\s+((?:Câu|Bài|Question)\s*\d{1,3}\s*[.:)\-])/gi,
    '\n$1'
  );

  const qPattern =
    /(?:^|\n)\s*(?:(?<prefix>Câu|Bài|Question)\s*(?<num1>\d{1,3})\s*[.:)\-]?|(?<num2>\d{1,3})\s*[.:)])\s*/gi;

  const matches: RegExpExecArray[] = [];
  let m: RegExpExecArray | null;
  while ((m = qPattern.exec(text)) !== null) {
    const numStr = m.groups?.num1 ?? m.groups?.num2 ?? '0';
    const numVal = Number.parseInt(numStr, 10);
    if (numVal >= 1 && numVal <= 250) {
      matches.push(m);
    }
  }

  if (matches.length === 0) {
    return {
      questions: [],
      sections: {},
      error: 'Không nhận diện được câu hỏi (bắt đầu bằng Câu 1:, Bài 1., Question 1., 1. hoặc 1)...).',
    };
  }

  const firstIntro = cleanDecorators(text.slice(0, matches[0].index));

  const rawItems: Array<{ num: number; body: string }> = [];
  for (let i = 0; i < matches.length; i += 1) {
    const curr = matches[i];
    const bStart = curr.index + curr[0].length;
    const bEnd = i + 1 < matches.length ? matches[i + 1].index : text.length;
    const body = text.slice(bStart, bEnd).trim();
    const fullSeg = text.slice(curr.index, bEnd).trim();
    const hasPrefix = Boolean(curr.groups?.prefix);
    const numVal = Number.parseInt(curr.groups?.num1 ?? curr.groups?.num2 ?? '0', 10);

    if (rawItems.length > 0 && !hasPrefix) {
      const prev = rawItems[rawItems.length - 1];
      const prevHasOpts = extractOptionsAndPassage(prev.body).options !== null;
      const currHasOpts = extractOptionsAndPassage(body).options !== null;
      const isNextSeq = numVal === prev.num + 1;

      if (!isNextSeq && (!prevHasOpts || !currHasOpts)) {
        prev.body = `${prev.body}\n${fullSeg}`;
        continue;
      }
    }

    rawItems.push({ num: numVal, body });
  }

  const parsed: Question[] = [];
  const sections: Record<string, SectionGroup> = {};
  let pendingIntro = firstIntro;
  let activeSectionId: string | null = null;
  let sectionCounter = 0;

  for (let idx = 0; idx < rawItems.length; idx += 1) {
    const item = rawItems[idx];
    const qNum = idx + 1;
    const currentIntro = cleanDecorators(pendingIntro);
    pendingIntro = '';

    if (currentIntro) {
      sectionCounter += 1;
      activeSectionId = `sec-${sectionCounter}`;
      sections[activeSectionId] = {
        id: activeSectionId,
        content: currentIntro,
        questionIds: [],
      };
    }

    if (activeSectionId && sections[activeSectionId]) {
      sections[activeSectionId].questionIds.push(qNum);
    }

    const { stem, options, trailingPassage } = extractOptionsAndPassage(item.body);
    if (trailingPassage) {
      pendingIntro = trailingPassage;
    }

    if (options) {
      parsed.push({
        id: qNum,
        sourceNumber: item.num,
        type: 'mcq',
        stem: stem && stem.length > 0 ? stem : `(Chỗ trống số ${qNum})`,
        options,
        prefixHint: '',
        sectionIntro: currentIntro,
        sectionId: activeSectionId,
      });
    } else {
      const { cleanPart, nextSection } = splitSectionFromChunk(item.body);
      if (nextSection) {
        pendingIntro = nextSection;
      }

      let prefixHint = '';
      const hintMatch = /(?:->|→)\s*([A-Za-zÀ-ỹ][^\n_]*?)\s*_{3,}/.exec(cleanPart);
      if (hintMatch) {
        const candidateHint = hintMatch[1].trim();
        if (!candidateHint.endsWith(':') && !/^write\b/i.test(candidateHint)) {
          prefixHint = candidateHint;
        }
      }

      parsed.push({
        id: qNum,
        sourceNumber: item.num,
        type: 'text',
        stem: cleanPart,
        options: {},
        prefixHint,
        sectionIntro: currentIntro,
        sectionId: activeSectionId,
      });
    }
  }

  return { questions: parsed, sections, error: null };
}

function isExplanatoryParenthetical(inside: string, before: string): boolean {
  if (/^(?:hoặc|or)\b/i.test(inside)) {
    return false;
  }

  if (
    /^(?:Giải thích|Explanation|Note|Notes|Lưu ý|Ghi chú|Quy tắc|Cấu trúc|Sự thật|Điều kiện|Kết quả|Tương phản|Bổ sung|Ngữ pháp|Nghĩa|Dịch|Cách dùng|Mẹo|Lý do|Vì|Do|Bởi vì|Trong câu|Trong ngữ cảnh|Câu|Động từ|Danh từ|Tính từ|Trạng từ|Giới từ|Mệnh đề|Chủ ngữ|Hỏi)\b/i.test(
      inside
    )
  ) {
    return true;
  }

  if (/(?:->|→|=)/.test(inside)) {
    return true;
  }

  if (/[À-ỹ]/.test(inside)) {
    if (!/[À-ỹ]/.test(before) || /[:;]/.test(inside) || inside.split(/\s+/).length >= 4) {
      return true;
    }
  }

  if (/[:;]/.test(inside) && inside.split(/\s+/).length >= 2) {
    return true;
  }

  return inside.split(/\s+/).length >= 6;
}

function extractTrailingParentheticalExplanation(text: string): {
  answerPart: string;
  explanationPart: string;
} {
  const trimmed = text.trim();
  const base = trimmed.endsWith(').') ? trimmed.slice(0, -1).trimEnd() : trimmed;
  const endIdx = base.length - 1;
  if (endIdx < 0 || base[endIdx] !== ')') {
    return { answerPart: trimmed, explanationPart: '' };
  }

  let depth = 0;
  let startIdx = -1;
  for (let i = endIdx; i >= 0; i -= 1) {
    const ch = base[i];
    if (ch === ')') {
      depth += 1;
    } else if (ch === '(') {
      depth -= 1;
      if (depth === 0) {
        startIdx = i;
        break;
      }
    }
  }

  if (startIdx <= 0) {
    return { answerPart: trimmed, explanationPart: '' };
  }

  const beforeCleaned = base
    .slice(0, startIdx)
    .trim()
    .replace(/(?:\s*(?:->|→|—|–|-|:)\s*)+$/, '')
    .trim();
  const inside = base.slice(startIdx + 1, endIdx).trim();

  if (!beforeCleaned || !inside || !isExplanatoryParenthetical(inside, beforeCleaned)) {
    return { answerPart: trimmed, explanationPart: '' };
  }

  return { answerPart: beforeCleaned, explanationPart: inside };
}

/**
 * Extracts primary answer + all valid alternative phrasings from a writing answer string.
 * Supports `(hoặc: ...)`, `(or: ...)`, `/`, `|`, and error-correction tags `[C] Correct` / `[I] Incorrect -> ...`.
 */
function extractTextAlternatives(rawSegment: string): {
  primary: string;
  alternatives: string[];
} {
  const alternatives: string[] = [];
  let working = rawSegment.trim();

  // Extract inline "(hoặc: ...)" or "(or: ...)" blocks without losing them!
  const altRegex = /\(\s*(?:hoặc|or)\s*[:\-]?\s*([^)]+)\)/gi;
  let altMatch: RegExpExecArray | null;
  while ((altMatch = altRegex.exec(working)) !== null) {
    const inside = altMatch[1].trim();
    for (const piece of inside.split(/[|/]/)) {
      const cleaned = piece.trim();
      if (cleaned) alternatives.push(cleaned);
    }
  }

  working = working.replace(altRegex, '').trim();

  if (/^\[\s*C\s*\]\s*(?:Correct)?$/i.test(working)) {
    return {
      primary: working,
      alternatives: Array.from(new Set([working, 'C', 'Correct'])),
    };
  }

  const incorrectTagMatch =
    /^\[\s*I\s*\]\s*Incorrect\s*(?:->|→|:|-)\s*(.+)$/i.exec(working);
  if (incorrectTagMatch) {
    const correctionBody = incorrectTagMatch[1].trim();
    const innerAlts = extractTextAlternatives(correctionBody);
    return {
      primary: working,
      alternatives: Array.from(new Set([working, ...innerAlts.alternatives, ...alternatives])),
    };
  }

  const primaryParts = working
    .split(/[|/]/)
    .map((s) => s.trim())
    .filter(Boolean);

  const primary = primaryParts[0] ?? working;
  const allUnique = Array.from(new Set([...primaryParts, ...alternatives].filter(Boolean)));

  return {
    primary,
    alternatives: allUnique.length > 0 ? allUnique : [primary],
  };
}

export function parseAnswers(rawAns: string, questions: Question[]): ParseAnswersResult {
  if (!rawAns || !rawAns.trim()) {
    return {
      answerKey: {},
      acceptedAlternatives: {},
      explanations: {},
      missingIds: questions.map((q) => q.id),
      error: 'Chưa nhập đáp án.',
    };
  }

  const totalQ = questions.length;
  const qTypeMap = new Map<number, Question['type']>(
    questions.map((q) => [q.id, q.type])
  );
  const clean = normalizeInputText(rawAns).trim();

  const answerKey: Record<number, string> = {};
  const acceptedAlternatives: Record<number, string[]> = {};
  const explanations: Record<number, string> = {};

  const linePattern =
    /(?:^|\n)\s*(?:(?:Câu|Bài|Question)\s*)?(\d{1,3})\s*[.:)\-]\s*/gi;
  const lineMatches: RegExpExecArray[] = [];
  let lm: RegExpExecArray | null;
  while ((lm = linePattern.exec(clean)) !== null) {
    lineMatches.push(lm);
  }

  if (lineMatches.length >= Math.max(1, Math.floor(totalQ / 2))) {
    for (let i = 0; i < lineMatches.length; i += 1) {
      const m = lineMatches[i];
      const qNum = Number.parseInt(m[1], 10);
      if (qNum < 1 || qNum > totalQ) continue;

      const bStart = m.index + m[0].length;
      const bEnd = i + 1 < lineMatches.length ? lineMatches[i + 1].index : clean.length;
      let seg = clean.slice(bStart, bEnd).trim();

      seg = seg
        .replace(
          /\n\s*(?:[=_-]{3,}|(?:PART|PHẦN|SECTION|UNIT|TASK|EXERCISE)\s*(?:[\dIVX]+\b[.:(\-\s]|[A-Za-z]\b(?=\s*[.:(\-\n]|$))|(?:[IVX]+)\s*[.:]\s*(?:VOCABULARY|GRAMMAR|READING|WRITING|CONVERSATION|LISTENING|PRONUNCIATION|USE OF ENGLISH|NGỮ PHÁP|TỪ VỰNG|ĐỌC HIỂU|VIẾT))[\s\S]*$/i,
          ''
        )
        .trim();

      const qType = qTypeMap.get(qNum) ?? 'mcq';

      if (qType === 'mcq') {
        const optMatch = /^([A-Da-d])(?:\b|[.):\-\s—–])([\s\S]*)$/.exec(seg);
        if (optMatch) {
          answerKey[qNum] = optMatch[1].toUpperCase();
          let expText = optMatch[2]
            .trim()
            .replace(/^[.:)\-—–\s]+/, '')
            .trim();
          // Unwrap leading "(Giải thích: ...)" if wrapped in parentheses
          const wrappedExp = /^\(\s*(?:Giải thích|Explanation)\s*[:\-]\s*([\s\S]+?)\)\s*\.?\s*$/i.exec(
            expText
          );
          if (wrappedExp) {
            expText = wrappedExp[1].trim();
          }
          if (expText) {
            explanations[qNum] = expText;
          }
        }
      } else {
        const expSplit = seg.split(
          /\n\s*(?=\(\s*(?:Giải thích|Explanation))|\s*\(\s*(?:Giải thích|Explanation)\s*[:\-]\s*/i
        );
        let rawMain = expSplit[0].trim();
        let expText = '';

        if (expSplit.length > 1) {
          expText = expSplit
            .slice(1)
            .join(' ')
            .replace(/^\(\s*(?:Giải thích|Explanation)\s*[:\-]?\s*/i, '')
            .replace(/\)\s*\.?\s*$/, '')
            .trim();
        } else {
          const splitTrailing = extractTrailingParentheticalExplanation(rawMain);
          rawMain = splitTrailing.answerPart;
          expText = splitTrailing.explanationPart;
        }

        const { primary, alternatives } = extractTextAlternatives(rawMain);
        answerKey[qNum] = primary;
        acceptedAlternatives[qNum] = alternatives;

        if (expText) {
          explanations[qNum] = expText;
        }
      }
    }
  }

  // Fallback for compact answer strings: "1A 2B 3C" or "ABCD"
  if (Object.keys(answerKey).length < totalQ) {
    if (/\d/.test(clean)) {
      const pairRegex = /(\d{1,3})\s*[.:\-)/\s]*([A-Da-d])(?![A-Za-zÀ-ỹ])/g;
      let pm: RegExpExecArray | null;
      while ((pm = pairRegex.exec(clean)) !== null) {
        const qn = Number.parseInt(pm[1], 10);
        if (!(qn in answerKey) && qTypeMap.get(qn) === 'mcq') {
          answerKey[qn] = pm[2].toUpperCase();
        }
      }
    } else {
      const letters = clean.match(/[A-Da-d]/g) ?? [];
      letters.forEach((ch, idx) => {
        const qn = idx + 1;
        if (!(qn in answerKey) && qTypeMap.get(qn) === 'mcq') {
          answerKey[qn] = ch.toUpperCase();
        }
      });
    }
  }

  const missingIds: number[] = [];
  for (let i = 1; i <= totalQ; i += 1) {
    if (!answerKey[i]) {
      missingIds.push(i);
    }
  }

  if (missingIds.length > 0) {
    return {
      answerKey,
      acceptedAlternatives,
      explanations,
      missingIds,
      error: `Thiếu đáp án của câu: ${missingIds.join(', ')}`,
    };
  }

  return {
    answerKey,
    acceptedAlternatives,
    explanations,
    missingIds: [],
    error: null,
  };
}

/**
 * Infers a readable exam title from the first heading line of the pasted text.
 */
export function inferExamTitle(rawText: string, questionCount: number): string {
  const firstLines = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => cleanDecorators(stripMarkdownBold(line)).trim())
    .filter((line) => line.length >= 4);

  if (firstLines.length > 0) {
    const candidate = firstLines[0];
    if (!/^(?:Câu|Bài|Question)\s*\d/i.test(candidate) && candidate.length <= 90) {
      return candidate;
    }
  }

  return `Đề luyện tập (${questionCount} câu)`;
}
