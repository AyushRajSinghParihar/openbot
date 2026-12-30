import { source as en } from "./messages/en/source";
import type { SourceMessages } from "./source-english";
import { sourceMatcher } from "./source-matcher";

export type { TranslatedLocale } from "./locale";
export { type SourceMessages, sourceText } from "./source-english";

const POOL_SIGN_IN_KEYS: ReadonlySet<string> = new Set<keyof SourceMessages>([
  "error.provider.poolSignedOut",
  "error.provider.poolSignedOutNamed",
]);

export function sourceTextValues(text: string, key: keyof SourceMessages): Readonly<Record<string, string>> | null {
  return sourceMatcher.values(text, key);
}

export function matchingSourceKeys(text: string): readonly string[] {
  return sourceMatcher.matchingKeys(text);
}

export function fewestChoices(text: string): number | null {
  if (sourceTextValues(text, "status.agent.choiceLimitMost")) return 1;
  const range = sourceTextValues(text, "status.agent.choiceLimitRange");
  if (range) return /^\d+$/u.test(`${range.min}${range.max}`) ? Number(range.min) : null;
  const fixed =
    sourceTextValues(text, "status.agent.choiceLimitExact") ?? sourceTextValues(text, "status.agent.choiceLimitLeast");
  return fixed ? Number(fixed.count) : null;
}

export function statesChoiceLimit(text: string): boolean {
  return fewestChoices(text) !== null;
}

const templates: Readonly<Record<string, string | Readonly<Record<string, string>>>> = en;

export function isFixedSourceText(text: string): boolean {
  return matchingSourceKeys(text).some((key) => templates[key] === text);
}

export function isPoolSignInText(text: string): boolean {
  return matchingSourceKeys(text).some((key) => POOL_SIGN_IN_KEYS.has(key));
}
