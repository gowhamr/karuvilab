// src/lib/search/synonyms.ts
// Map of common keywords to specific tools for fuzzy intent matching

// Broad topic buckets expand ONLY key -> aliases (never alias -> every sibling)
// so searching "json" does not pull in "base64", "regex", or "developer" tools.
const UNIDIRECTIONAL_BUCKETS = new Set([
  "dev", "banking", "time", "money", "image", "pdf", "data", "text",
  "doc", "sound", "movie", "calc", "seo", "color", "qr", "case",
  "count", "type", "speed", "iso8583", "emv", "swift", "card",
]);

export const SYNONYM_MAP: Record<string, string[]> = {
  // Verbs & Intents (bidirectional)
  "combine": ["merge", "join", "concatenate"],
  "shrink": ["compress", "reduce", "optimize", "minify", "smaller"],
  "change": ["convert", "transform", "encode", "decode"],
  "fix": ["repair", "clean", "validate", "lint"],
  "make": ["generate", "create", "build", "produce"],
  "look at": ["view", "preview", "open", "inspect", "read"],
  "cut": ["split", "trim", "crop", "slice"],
  "lock": ["encrypt", "protect", "secure", "password"],
  "unlock": ["decrypt", "remove password"],
  "find": ["search", "extract", "discover"],

  // File Extensions & Formats (one-way buckets)
  "pdf": [".pdf", "pdf document", "acrobat"],
  "image": ["picture", "photo", "png", "jpg", "jpeg", "webp", "gif", "svg", "ico", ".png", ".jpg", ".svg", ".webp"],
  "text": ["string", "plain text", "txt", "words", "letters", ".txt"],
  "doc": ["document", "word", "docx", ".doc", ".docx"],
  "sound": ["audio", "mp3", "wav", "music", ".mp3", ".wav"],
  "movie": ["video", "mp4", "webm", ".mp4", ".webm"],
  "data": ["json", "csv", "xml", "yaml", "yml", ".json", ".csv", ".xml", ".yaml"],

  // Specific Tool & Domain Synonyms (one-way buckets)
  "calc": ["calculator", "math", "numbers"],
  "money": ["finance", "currency", "salary", "investment", "loan", "emi", "tax", "gst"],
  "banking": ["iso8583", "emv", "tlv", "swift", "mt103", "mx", "bic", "iban", "finacle", "luhn", "pan", "apdu", "mti", "bitmap", "cryptogram"],
  "iso8583": ["mti", "bitmap", "field decoder", "0100", "0200", "card processing", "payment gateway"],
  "emv": ["tlv", "tag dictionary", "apdu", "chip card", "icc", "smartcard", "cryptogram"],
  "swift": ["mt103", "mt202", "mx", "iso20022", "bic", "iban", "wire transfer", "pacs.008"],
  "card": ["luhn", "pan", "track 2", "bin lookup", "expiry", "credit card", "debit card"],
  "time": ["clock", "date", "hours", "timezone", "utc", "ist"],
  "dev": ["developer", "code", "programming", "json", "base64", "hash", "regex", "sql", "js", "ts", "python"],
  "seo": ["search engine", "meta tags", "sitemap", "robots.txt", "slug"],
  "type": ["typing", "keyboard", "speed test"],
  "speed": ["internet", "bandwidth", "ping"],
  "color": ["hex", "rgb", "hsl", "palette"],
  "qr": ["barcode", "scan", "wifi"],
  "case": ["uppercase", "lowercase", "camelcase", "snakecase"],
  "count": ["length", "words", "characters", "letters"],
};

// Expand synonyms for a word or multi-word phrase
export function expandSynonyms(wordOrPhrase: string): string[] {
  const w = wordOrPhrase.toLowerCase().trim();
  const expanded = new Set<string>();
  if (!w) return [];
  expanded.add(w);

  for (const [key, aliases] of Object.entries(SYNONYM_MAP)) {
    if (w === key) {
      aliases.forEach(a => expanded.add(a));
    } else if (!UNIDIRECTIONAL_BUCKETS.has(key) && aliases.includes(w)) {
      expanded.add(key);
      aliases.forEach(a => expanded.add(a));
    } else if (UNIDIRECTIONAL_BUCKETS.has(key) && aliases.includes(w)) {
      // Only link the alias back to its parent topic key, never to unrelated siblings
      expanded.add(key);
    }
  }

  return Array.from(expanded);
}
