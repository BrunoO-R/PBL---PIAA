export type ObjectiveQuestionLike = {
  points: number | string | { toString(): string };
  answerKey?: string | null;
  options?: { label?: string | null; isCorrect: boolean }[];
};

export function detectMarkedOption(transcribedText?: string | null): string | null {
  if (!transcribedText) return null;
  const text = transcribedText;
  const markedAfterOption = text.match(/\b([A-D])\s*[).:\-]\s*(?:\d+\s*)?resposta\s+marcada\b/i);
  if (markedAfterOption) return markedAfterOption[1].toUpperCase();
  const markedBeforeOption = text.match(/\bresposta\s+marcada\s*[:\-]?\s*(?:alternativa\s*)?([A-D])\b/i);
  if (markedBeforeOption) return markedBeforeOption[1].toUpperCase();
  const explicit =
    text.match(/\b(?:alternativa|op[cç][aã]o|resposta(?:\s+marcada)?)\s*[:\-]?\s*\(?([A-D])\)?\b/i) ||
    text.match(/\bmarcou\s+(?:a\s+)?(?:alternativa|op[cç][aã]o)\s+([A-D])\b/i) ||
    text.match(/^\s*\(?([A-D])\)?\s*[).:\-]/i) ||
    text.match(/^\s*\(?([A-D])\)?\s*$/i);
  return explicit?.[1].toUpperCase() || null;
}

export function resolveCorrectOptionLabel(question: ObjectiveQuestionLike): string | null {
  if (question.options?.length) {
    const idx = question.options.findIndex(option => option.isCorrect);
    if (idx >= 0) {
      return (question.options[idx].label || String.fromCharCode(65 + idx)).toUpperCase();
    }
  }
  return question.answerKey?.trim().toUpperCase() || null;
}

export function evaluateObjectiveAnswer(
  transcribedText: string | null | undefined,
  question: ObjectiveQuestionLike,
  explicitOptionLabel?: string | null,
): {
  selectedOptionLabel: string | null;
  suggestedScore: number | null;
  feedback: string | null;
} {
  const selectedOptionLabel =
    explicitOptionLabel !== undefined
      ? (explicitOptionLabel?.trim().toUpperCase() || null)
      : detectMarkedOption(transcribedText);
  if (!selectedOptionLabel) {
    return { selectedOptionLabel: null, suggestedScore: null, feedback: null };
  }
  const correctLabel = resolveCorrectOptionLabel(question);
  if (!correctLabel) {
    return { selectedOptionLabel, suggestedScore: null, feedback: null };
  }
  const isCorrect = selectedOptionLabel === correctLabel;
  const points = Number(Number(question.points).toFixed(2));
  return {
    selectedOptionLabel,
    suggestedScore: isCorrect ? points : 0,
    feedback: isCorrect
      ? `Correção automática: alternativa ${selectedOptionLabel} coincide com o gabarito (${correctLabel}).`
      : `Correção automática: alternativa ${selectedOptionLabel} diverge do gabarito (${correctLabel}).`,
  };
}
