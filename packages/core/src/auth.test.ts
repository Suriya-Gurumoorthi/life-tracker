import { describe, expect, it } from "vitest";
import { checkPassword, normaliseEmail, safeNext } from "./auth";

describe("safeNext", () => {
  it("keeps same-site paths", () => {
    expect(safeNext("/finance/import")).toBe("/finance/import");
    expect(safeNext("/finance/transactions?review=1")).toBe("/finance/transactions?review=1");
  });
  it("rejects open-redirect shapes", () => {
    for (const bad of ["https://evil.com", "//evil.com", "/\\evil.com", "javascript:alert(1)", "evil.com", ""]) {
      expect(safeNext(bad)).toBe("/today");
    }
    expect(safeNext(null)).toBe("/today");
  });
  it("never loops back into the auth screens", () => {
    expect(safeNext("/sign-in")).toBe("/today");
    expect(safeNext("/sign-up?next=/x")).toBe("/today");
  });
  it("uses a custom fallback", () => {
    expect(safeNext("//x", "/onboarding")).toBe("/onboarding");
  });
});

describe("checkPassword", () => {
  it("scores guidance without changing the hard rule", () => {
    expect(checkPassword("").score).toBe(0);
    expect(checkPassword("abc12").score).toBe(1);
    expect(checkPassword("abcdefgh").score).toBe(2);
    expect(checkPassword("abcdefgh1234").score).toBe(3);
    expect(checkPassword("abcdefgh").longEnough).toBe(true);
    expect(checkPassword("abc12").longEnough).toBe(false);
  });
});

describe("normaliseEmail", () => {
  it("trims and lowercases", () => expect(normaliseEmail("  Me@Example.COM ")).toBe("me@example.com"));
});
