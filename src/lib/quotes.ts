import quotesJson from "../data/quotes.json" with { type: "json" };
import {
  QUOTE_LENGTH_OPTIONS,
  QUOTE_TOPIC_OPTIONS,
  type QuoteLengthFilter,
  type QuoteLengthTier,
  type QuoteTopic,
  type QuoteTopicFilter,
} from "./test-config-meta.ts";

export {
  QUOTE_LENGTH_OPTIONS,
  QUOTE_TOPIC_OPTIONS,
  type QuoteLengthFilter,
  type QuoteLengthTier,
  type QuoteTopic,
  type QuoteTopicFilter,
};

export interface QuoteEntry {
  id: string;
  text: string;
  author: string;
  length: QuoteLengthTier;
  topic?: QuoteTopic;
}

export const QUOTES: readonly QuoteEntry[] = quotesJson as QuoteEntry[];

export function getQuoteTopic(quote: QuoteEntry): QuoteTopic {
  return quote.topic === "literature" ? "literature" : "programming";
}

export function filterQuotes(options: {
  length?: QuoteLengthFilter;
  topic?: QuoteTopicFilter;
  query?: string;
} = {}): QuoteEntry[] {
  const lengthFilter = options.length ?? "all";
  const topicFilter = options.topic ?? "all";
  const query = options.query?.trim().toLowerCase() ?? "";

  return QUOTES.filter((q) => {
    if (lengthFilter !== "all" && q.length !== lengthFilter) return false;
    if (topicFilter !== "all" && getQuoteTopic(q) !== topicFilter) return false;
    if (query.length > 0) {
      const hay = `${q.text} ${q.author}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });
}

export function getRandomQuote(
  filter: QuoteLengthFilter = "all",
  excludeId?: string,
  random: () => number = Math.random,
  topic: QuoteTopicFilter = "all"
): QuoteEntry {
  const filtered = filterQuotes({ length: filter, topic });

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
