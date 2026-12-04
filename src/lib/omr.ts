import type { OmrMarkingScheme, OmrQuestionRecord } from '../types.ts';

/**
 * Parses a sequential digit answer key string (e.g. "1352569...")
 * where each digit position corresponds to Q1, Q2, Q3, ...
 * Non-digit characters / whitespace are ignored.
 */
export function parseOmrAnswerKey(
  raw: string,
  maxQ = 100,
  choiceCount: 4 | 5 = 5
): Map<number, number> {
  const map = new Map<number, number>();
  const digits = raw.replace(/\D+/g, '');
  if (!digits) return map;

  const limit = Math.min(maxQ, digits.length);
  for (let i = 0; i < limit; i++) {
    const n = Number(digits[i]);
    if (Number.isInteger(n) && n >= 1 && n <= choiceCount) {
      map.set(i + 1, n);
    }
  }
  return map;
}

export function scoreOmrQuestions(
  questions: OmrQuestionRecord[],
  scheme: OmrMarkingScheme
): {
  score: number;
  maxScore: number;
  correctCount: number;
  wrongCount: number;
  blankCount: number;
} {
  let score = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let blankCount = 0;
  let gradedCount = 0;

  for (const q of questions) {
    if (q.correctOption == null) continue;
    gradedCount++;
    if (q.selected == null) {
      blankCount++;
      score += scheme.blankMarks;
    } else if (q.selected === q.correctOption) {
      correctCount++;
      score += scheme.correctMarks;
    } else {
      wrongCount++;
      score += scheme.wrongMarks;
    }
  }

  return {
    score: Number(score.toFixed(2)),
    maxScore: Number((gradedCount * scheme.correctMarks).toFixed(2)),
    correctCount,
    wrongCount,
    blankCount,
  };
}
