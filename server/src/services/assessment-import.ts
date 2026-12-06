export type ImportedQuestion = {
  statement: string;
  type: 'OBJECTIVE' | 'ESSAY';
  points: number;
  answerKey: string;
  rubric: string;
  options: Record<'A' | 'B' | 'C' | 'D', string>;
};

const questionStart = /^(?:quest(?:ão|ao)\s*)?(\d{1,2})(?:\s*[.)\-:]\s*|\s+|$)(.*)$/i;
const optionStart = /^([A-D])\s*[).:\-]\s*(.*)$/i;
const keyLine = /^(?:gabarito(?:\s+do\s+professor)?|respostas?|chave\s+de\s+respostas?)\b\s*[:\-]?\s*(.*)$/i;

export function parseAssessmentText(source: string): ImportedQuestion[] {
  const questions: Array<{ statement: string[]; options: Record<'A' | 'B' | 'C' | 'D', string[]> }> = [];
  const answerKeys = new Map<number, string>();
  let inKey = false;
  let current: (typeof questions)[number] | undefined;
  let currentOption: 'A' | 'B' | 'C' | 'D' | undefined;

  const readKeys = (line: string) => {
    for (const match of line.matchAll(/(?:quest[aã]o\s*)?(\d{1,2})\s*[-.)=:\s]+(?:alternativa\s*)?([A-D])\b/gi)) {
      answerKeys.set(Number(match[1]), match[2].toUpperCase());
    }
  };

  for (const rawLine of source.replace(/\r/g, '\n').split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    const keyMatch = line.match(keyLine);
    if (keyMatch) {
      inKey = true;
      readKeys(keyMatch[1]);
      continue;
    }
    if (inKey) {
      readKeys(line);
      continue;
    }
    const start = line.match(questionStart);
    if (start) {
      current = { statement: start[2] ? [start[2]] : [], options: { A: [], B: [], C: [], D: [] } };
      questions.push(current);
      currentOption = undefined;
      continue;
    }
    if (!current) continue;
    const option = line.match(optionStart);
    if (option) {
      currentOption = option[1].toUpperCase() as 'A' | 'B' | 'C' | 'D';
      current.options[currentOption].push(option[2]);
    } else if (currentOption) current.options[currentOption].push(line);
    else current.statement.push(line);
  }

  return questions.map((question, index): ImportedQuestion => {
    const options = Object.fromEntries((['A', 'B', 'C', 'D'] as const).map((label) => [label, question.options[label].join(' ').trim()])) as ImportedQuestion['options'];
    const objective = Object.values(options).filter(Boolean).length >= 2;
    return {
      statement: question.statement.join(' ').trim(),
      type: objective ? 'OBJECTIVE' : 'ESSAY',
      points: 1,
      answerKey: answerKeys.get(index + 1) || 'A',
      rubric: '',
      options,
    };
  }).filter(question => question.statement.length >= 5);
}
