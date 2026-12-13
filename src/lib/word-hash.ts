/**
 * Computes a deterministic 128-bit digest of the prompt word stream so clients
 * and servers can bind a test session token to the prompt without transmitting
 * full word arrays on /api/results. Compatible with ES2017 browser & Node targets.
 */
export function computeWordStreamHash(words: readonly string[]): string {
  const input = words.join(" ");
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  let h3 = 0x85ebca6b;
  let h4 = 0xc2b2ae35;

  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (ch + i + 1), 0x85ebca6b) >>> 0;
    h3 = Math.imul(h3 ^ (ch * 31 + i), 0xc2b2ae35) >>> 0;
    h4 = Math.imul(h4 ^ ((ch << 5) ^ i), 0x27d4eb2f) >>> 0;
  }

  h1 = (h1 ^ Math.imul(words.length, 0x9e3779b1)) >>> 0;
  h2 = (h2 ^ Math.imul(input.length, 0x85ebca77)) >>> 0;
  h3 = (h3 ^ (h1 >>> 13)) >>> 0;
  h4 = (h4 ^ (h2 >>> 15)) >>> 0;

  return (
    h1.toString(16).padStart(8, "0") +
    h2.toString(16).padStart(8, "0") +
    h3.toString(16).padStart(8, "0") +
    h4.toString(16).padStart(8, "0")
  );
}
