import { describe, it, expect } from "vitest";
import { wrapText } from "./textWrap.js";

const byLength = (line: string) => line.length;

describe("wrapText", () => {
  it("wraps on words, keeps explicit breaks, and never splits a word", () => {
    expect(wrapText("one two three four", 9, byLength)).toEqual([
      "one two",
      "three",
      "four",
    ]);
    expect(wrapText("one\n\ntwo three", 20, byLength)).toEqual([
      "one",
      "",
      "two three",
    ]);
    expect(wrapText("a extraordinarily b", 5, byLength)).toEqual([
      "a",
      "extraordinarily",
      "b",
    ]);
    expect(wrapText("one two\nthree", 0, byLength)).toEqual([
      "one two",
      "three",
    ]);
  });
});
