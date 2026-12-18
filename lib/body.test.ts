import { describe, expect, it } from "vitest";
import { readBodyCapped } from "@/lib/body";

/** A stream that emits the given chunks one by one. */
function chunked(parts: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const part of parts) controller.enqueue(encoder.encode(part));
      controller.close();
    },
  });
}

describe("readBodyCapped", () => {
  it("reads a body that is within the limit, across several chunks", async () => {
    expect(await readBodyCapped(chunked(["{\"a\":", "1}"]), 100)).toBe('{"a":1}');
  });

  it("reads a body that is exactly at the limit", async () => {
    expect(await readBodyCapped(chunked(["abcd", "efgh"]), 8)).toBe("abcdefgh");
  });

  it("returns null as soon as the body passes the limit", async () => {
    expect(await readBodyCapped(chunked(["abcd", "efghi"]), 8)).toBeNull();
  });

  it("counts bytes, not characters", async () => {
    // "é" is two bytes in UTF-8: 5 characters but 6 bytes.
    expect(await readBodyCapped(chunked(["ééé"]), 5)).toBeNull();
    expect(await readBodyCapped(chunked(["ééé"]), 6)).toBe("ééé");
  });

  it("reads a missing body as an empty string", async () => {
    expect(await readBodyCapped(null, 10)).toBe("");
  });
});
