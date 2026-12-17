/** Pure helpers for the sign-in and sign-up screens. */

/**
 * Only same-site paths may be used as a post-login destination. Anything else
 * (absolute URLs, protocol-relative `//host`, backslash tricks) falls back, so
 * `?next=` can't be used as an open redirect.
 */
export function safeNext(next: string | null | undefined, fallback = "/today"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  // Never bounce back into the auth screens.
  if (/^\/(sign-in|sign-up)(\/|\?|$)/.test(next)) return fallback;
  return next;
}

export interface PasswordCheck {
  /** The only hard rule, enforced by the server too. */
  longEnough: boolean;
  mixed: boolean;
  /** 0 = empty, 1 = too short, 2 = ok, 3 = strong. */
  score: 0 | 1 | 2 | 3;
}

/** Guidance only: the server enforces length, the meter nudges toward better passwords. */
export function checkPassword(pw: string, minLength = 8): PasswordCheck {
  const longEnough = pw.length >= minLength;
  const mixed = /[a-z]/i.test(pw) && /\d/.test(pw);
  if (!pw) return { longEnough, mixed, score: 0 };
  if (!longEnough) return { longEnough, mixed, score: 1 };
  return { longEnough, mixed, score: mixed && pw.length >= 12 ? 3 : 2 };
}

export const normaliseEmail = (e: string) => e.trim().toLowerCase();
