import { describe, expect, it } from "vitest";
import { toPrefixTsQuery } from "../../src/repositories/catalog.js";
import { normalizeEmail } from "../../src/repositories/users.js";

describe("toPrefixTsQuery", () => {
  it("turns words into prefix terms", () => {
    expect(toPrefixTsQuery("Linen sh")).toBe("linen:* & sh:*");
  });

  it("strips tsquery operators so user input cannot break the query", () => {
    expect(toPrefixTsQuery("a & b | !c (d) 'e':*")).toBe("a:* & b:* & c:* & d:* & e:*");
  });

  it("returns null for input without words", () => {
    expect(toPrefixTsQuery("  &&  ")).toBeNull();
  });

  it("keeps accented letters and caps the term count", () => {
    expect(toPrefixTsQuery("crème")).toBe("crème:*");
    expect(toPrefixTsQuery("a b c d e f g h i j")?.split(" & ")).toHaveLength(8);
  });
});

describe("normalizeEmail", () => {
  it("trims and lowercases", () => {
    expect(normalizeEmail("  Ada@Example.COM ")).toBe("ada@example.com");
  });
});
