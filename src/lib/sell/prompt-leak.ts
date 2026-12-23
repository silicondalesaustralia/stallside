export const SELL_PROMPT_LEAK =
  /\bdo not (invent|promise|mention|include|claim)\b|supplied research/i;

export function sellCopyHasPromptLeak(text: string): boolean {
  return SELL_PROMPT_LEAK.test(text);
}
