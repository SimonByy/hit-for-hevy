import { describe, expect, it } from "vitest";
import { THEME_INIT_SCRIPT, parseTheme } from "@/lib/theme";

describe("parseTheme", () => {
  it("keeps the three known values", () => {
    expect(parseTheme("system")).toBe("system");
    expect(parseTheme("light")).toBe("light");
    expect(parseTheme("dark")).toBe("dark");
  });

  it("maps anything else to system", () => {
    expect(parseTheme("DARK")).toBe("system");
    expect(parseTheme("")).toBe("system");
    expect(parseTheme(undefined)).toBe("system");
    expect(parseTheme(null)).toBe("system");
    expect(parseTheme(42)).toBe("system");
  });

  it("init script only accepts light and dark as forced values", () => {
    expect(THEME_INIT_SCRIPT).toContain('t!=="light"&&t!=="dark"');
  });
});
