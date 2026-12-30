const FEWEST_COPIES = 3;
const LONGEST_PHRASE_LETTERS = 200;
const EXTRA_COPIES_LENGTH = 100;
const EXTRA_REPEATED_LETTERS = 10;
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;
const LETTER = /\p{L}/u;
const WORD_GAP = /[\s、，。！？]/u;
const SENTENCE_GAP = /[.!?…。！？]/u;

interface Letter {
  key: string;
  start: number;
  gap: string;
}

interface Run {
  first: number;
  after: number;
  period: number;
}

export function withoutRepeatLoop(text: string): string {
  let rest = text;
  for (;;) {
    const shorter = withoutExtraCopies(rest);
    if (shorter.length >= rest.length) return rest;
    rest = shorter;
  }
}

function withoutExtraCopies(text: string): string {
  const letters = lettersOf(text);
  const run = longestRun(letters);
  if (!run) return text;
  const { first, after, period } = run;
  const from = first === 0 ? 0 : endOfFirstCopy(letters, first + period, period);
  if (after === letters.length) return text.slice(0, letters[from]?.start).trimEnd();
  const extraCopies = Math.floor((after - from) / period) - 1;
  const to = from + extraCopies * period;
  return text.slice(0, letters[from]?.start) + text.slice(letters[to]?.start);
}

function lettersOf(text: string): Letter[] {
  const letters: Letter[] = [];
  let start = 0;
  let gap = "";
  for (const character of text) {
    if (LETTER_OR_DIGIT.test(character)) {
      letters.push({ key: character.toLowerCase(), start, gap });
      gap = "";
    } else gap += character;
    start += character.length;
  }
  return letters;
}

function longestRun(letters: readonly Letter[]): Run | null {
  let longest: Run | null = null;
  const longestPeriod = Math.min(LONGEST_PHRASE_LETTERS, Math.floor(letters.length / FEWEST_COPIES));
  for (let period = 1; period <= longestPeriod; period += 1) {
    let first = 0;
    for (let after = period; after <= letters.length; after += 1) {
      if (after < letters.length && letters[after]?.key === letters[after - period]?.key) continue;
      const run = { first, after, period };
      if (isLoop(letters, run) && (!longest || after - first > longest.after - longest.first)) longest = run;
      first = after - period + 1;
    }
  }
  return longest;
}

function isLoop(letters: readonly Letter[], { first, after, period }: Run): boolean {
  if (after - first < period * FEWEST_COPIES) return false;
  if (period === 1 && after - first > EXTRA_REPEATED_LETTERS && LETTER.test(letters[first]?.key ?? "")) return true;
  return (letters[after - 1]?.start ?? 0) - (letters[first + period]?.start ?? 0) >= EXTRA_COPIES_LENGTH;
}

function endOfFirstCopy(letters: readonly Letter[], earliest: number, period: number): number {
  let wordStart: number | null = null;
  for (let index = earliest + period - 1; index >= earliest; index -= 1) {
    const gap = letters[index]?.gap ?? "";
    if (SENTENCE_GAP.test(gap) && WORD_GAP.test(gap)) return index;
    if (WORD_GAP.test(gap)) wordStart ??= index;
  }
  return wordStart ?? earliest;
}
