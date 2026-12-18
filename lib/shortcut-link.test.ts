import { describe, expect, it } from "vitest";
import { shortcutUrl } from "@/lib/auto-sync";

describe("shortcutUrl with a token", () => {
  it("runs HIT Health with the token as text input, encoded", () => {
    expect(shortcutUrl({ token: "hit_ab-c_1" })).toBe("shortcuts://run-shortcut?name=HIT%20Health&input=text&text=hit_ab-c_1");
  });
});
