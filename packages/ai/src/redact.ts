/**
 * Masks personal identifiers before text is sent to a model. Runs on every
 * outgoing message inside AIClient, so feature code cannot forget it.
 */
const RULES: Array<[RegExp, string | ((m: string) => string)]> = [
  // Emails
  [/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]"],
  // UPI VPAs (name.handle@bank): keep the bank part, drop the personal handle
  [/\b[a-z0-9._-]{2,}@(ok[a-z]+|ybl|ibl|axl|apl|paytm|upi|sbi|icici|hdfcbank|axisbank|kotak)\b/gi, (m) => `[upi]@${m.split("@")[1]}`],
  // Card numbers, possibly masked: 4111 1111 1111 1111, 4111XXXXXXXX1111
  [/\b(?:\d[ -]?){12,15}\d\b|\b\d{4}[X*]{4,8}\d{4}\b/gi, (m) => `[card …${m.replace(/\D/g, "").slice(-4)}]`],
  // Indian mobile numbers
  [/(?:\+91[ -]?)?\b[6-9]\d{9}\b/g, "[phone]"],
  // Bank account and long reference numbers (9–18 digits)
  [/\b\d{9,18}\b/g, (m) => `[number …${m.slice(-4)}]`],
  // PAN and Aadhaar
  [/\b[A-Z]{5}\d{4}[A-Z]\b/g, "[PAN]"],
  [/\b\d{4} \d{4} \d{4}\b/g, "[aadhaar]"],
];

export function redact(text: string): string {
  let out = text;
  for (const [re, rep] of RULES) out = out.replace(re, rep as never);
  return out;
}
