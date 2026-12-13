import quotesJson from "../data/quotes.json" with { type: "json" };

export type QuoteLengthTier = "short" | "medium" | "long";
export type QuoteLengthFilter = "all" | QuoteLengthTier;

export interface QuoteEntry {
  id: string;
  text: string;
  author: string;
  length: QuoteLengthTier;
}

export const QUOTE_LENGTH_OPTIONS: readonly QuoteLengthFilter[] = [
  "all",
  "short",
  "medium",
  "long",
];

export const QUOTES: readonly QuoteEntry[] = quotesJson as QuoteEntry[];

export function getRandomQuote(
  filter: QuoteLengthFilter = "all",
  excludeId?: string,
  random: () => number = Math.random
): QuoteEntry {
  const filtered =
    filter === "all"
      ? QUOTES
      : QUOTES.filter((q) => q.length === filter);

  const pool =
    filtered.length > 1 && excludeId
      ? filtered.filter((q) => q.id !== excludeId)
      : filtered;

  const source = pool.length > 0 ? pool : QUOTES;
  return source[Math.floor(random() * source.length)];
}

export function quoteToWords(quote: QuoteEntry): string[] {
  return quote.text.trim().split(/\s+/).filter(Boolean);
}
