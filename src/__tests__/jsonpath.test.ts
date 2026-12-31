import { describe, it, expect } from "vitest";
import {
  evaluateJsonPath,
  formatNormalizedPath,
  JSONPATH_LIMITS,
} from "../lib/jsonpath";

const BOOKSTORE = {
  limit: 10,
  store: {
    book: [
      {
        category: "reference",
        author: "Nigel Rees",
        title: "Sayings of the Century",
        price: 8.95,
      },
      {
        category: "fiction",
        author: "Evelyn Waugh",
        title: "Sword of Honour",
        price: 12.99,
      },
      {
        category: "fiction",
        author: "Herman Melville",
        title: "Moby Dick",
        isbn: "0-553-21311-3",
        price: 8.99,
      },
      {
        category: "fiction",
        author: "J. R. R. Tolkien",
        title: "The Lord of the Rings",
        isbn: "0-395-19395-8",
        price: 22.99,
      },
    ],
    bicycle: {
      color: "red",
      price: 19.95,
    },
  },
};

describe("formatNormalizedPath", () => {
  it("formats root, string keys, numeric indices, and escaped characters", () => {
    expect(formatNormalizedPath([])).toBe("$");
    expect(formatNormalizedPath(["store", "book", 0, "title"])).toBe(
      "$['store']['book'][0]['title']",
    );
    expect(formatNormalizedPath(["a'b", "c\\d", "e\nf", "\t"])).toBe(
      "$['a\\'b']['c\\\\d']['e\\nf']['\\t']",
    );
  });
});

describe("evaluateJsonPath (Goessner bookstore queries)", () => {
  it("evaluates root, dot child, wildcard, and recursive descent selectors", () => {
    const rootRes = evaluateJsonPath(BOOKSTORE, "$");
    expect(rootRes.count).toBe(1);
    expect(rootRes.paths).toEqual(["$"]);
    expect(rootRes.values).toEqual([BOOKSTORE]);
    expect(rootRes.truncated).toBe(false);

    const authors = evaluateJsonPath(BOOKSTORE, "$.store.book[*].author");
    expect(authors.values).toEqual([
      "Nigel Rees",
      "Evelyn Waugh",
      "Herman Melville",
      "J. R. R. Tolkien",
    ]);
    expect(authors.paths).toEqual([
      "$['store']['book'][0]['author']",
      "$['store']['book'][1]['author']",
      "$['store']['book'][2]['author']",
      "$['store']['book'][3]['author']",
    ]);
    expect(authors.count).toBe(4);
    expect(authors.truncated).toBe(false);

    const allAuthors = evaluateJsonPath(BOOKSTORE, "$..author");
    expect(allAuthors.values).toEqual(authors.values);
    expect(allAuthors.paths).toEqual(authors.paths);

    const storeChildren = evaluateJsonPath(BOOKSTORE, "$.store.*");
    expect(storeChildren.count).toBe(2);
    expect(storeChildren.paths).toEqual([
      "$['store']['book']",
      "$['store']['bicycle']",
    ]);

    const prices = evaluateJsonPath(BOOKSTORE, "$.store..price");
    expect(prices.values).toEqual([8.95, 12.99, 8.99, 22.99, 19.95]);
    expect(prices.paths).toEqual([
      "$['store']['book'][0]['price']",
      "$['store']['book'][1]['price']",
      "$['store']['book'][2]['price']",
      "$['store']['book'][3]['price']",
      "$['store']['bicycle']['price']",
    ]);
  });

  it("evaluates indices, negative indices, unions, and slices", () => {
    expect(evaluateJsonPath(BOOKSTORE, "$..book[2]").values).toEqual([
      BOOKSTORE.store.book[2],
    ]);
    expect(evaluateJsonPath(BOOKSTORE, "$..book[-1]").values).toEqual([
      BOOKSTORE.store.book[3],
    ]);
    expect(evaluateJsonPath(BOOKSTORE, "$..book[0,1]").values).toEqual([
      BOOKSTORE.store.book[0],
      BOOKSTORE.store.book[1],
    ]);
    expect(evaluateJsonPath(BOOKSTORE, "$..book[:2]").values).toEqual([
      BOOKSTORE.store.book[0],
      BOOKSTORE.store.book[1],
    ]);
    expect(evaluateJsonPath(BOOKSTORE, "$..book[1:4:2]").values).toEqual([
      BOOKSTORE.store.book[1],
      BOOKSTORE.store.book[3],
    ]);
    expect(evaluateJsonPath(BOOKSTORE, "$..book[::-1]").values).toEqual([
      BOOKSTORE.store.book[3],
      BOOKSTORE.store.book[2],
      BOOKSTORE.store.book[1],
      BOOKSTORE.store.book[0],
    ]);
    expect(evaluateJsonPath(BOOKSTORE, "$..book[-2:]").values).toEqual([
      BOOKSTORE.store.book[2],
      BOOKSTORE.store.book[3],
    ]);
    expect(evaluateJsonPath(BOOKSTORE, "$..book[3:1:-1]").values).toEqual([
      BOOKSTORE.store.book[3],
      BOOKSTORE.store.book[2],
    ]);
  });

  it("evaluates filter expressions safely without eval", () => {
    expect(evaluateJsonPath(BOOKSTORE, "$..book[?(@.isbn)]").values).toEqual([
      BOOKSTORE.store.book[2],
      BOOKSTORE.store.book[3],
    ]);
    expect(
      evaluateJsonPath(BOOKSTORE, "$..book[?(@.price < 10)]").values,
    ).toEqual([BOOKSTORE.store.book[0], BOOKSTORE.store.book[2]]);
    expect(
      evaluateJsonPath(
        BOOKSTORE,
        "$..book[?(@.price >= 8.95 && @.category == 'fiction')]",
      ).values,
    ).toEqual([
      BOOKSTORE.store.book[1],
      BOOKSTORE.store.book[2],
      BOOKSTORE.store.book[3],
    ]);
    expect(evaluateJsonPath(BOOKSTORE, "$..book[?(!(@.isbn))]").values).toEqual(
      [BOOKSTORE.store.book[0], BOOKSTORE.store.book[1]],
    );
    expect(
      evaluateJsonPath(BOOKSTORE, "$..book[?(@.price < $.limit)]").values,
    ).toEqual([BOOKSTORE.store.book[0], BOOKSTORE.store.book[2]]);
    expect(
      evaluateJsonPath(
        BOOKSTORE,
        "$..book[?(@.category == 'reference' || @.price > 20)]",
      ).values,
    ).toEqual([BOOKSTORE.store.book[0], BOOKSTORE.store.book[3]]);
    expect(
      evaluateJsonPath(
        BOOKSTORE,
        "$..book[?(@.category != \"fiction\" && @.price <= 8.95)]",
      ).values,
    ).toEqual([BOOKSTORE.store.book[0]]);
  });

  it("handles quoted keys, escapes, mixed unions, descendant variants, and special identifiers", () => {
    const data = {
      "a'b": 1,
      'c"d': 2,
      "e\\f": 3,
      "k-1_$": { nested: [10, 20] },
      items: [
        { flag: false, empty: "", zero: 0, nil: null, undef: undefined },
        { note: "ok" },
      ],
    };

    expect(evaluateJsonPath(data, "$['a\\'b']").values).toEqual([1]);
    expect(evaluateJsonPath(data, '$["c\\"d"]').values).toEqual([2]);
    expect(evaluateJsonPath(data, "$['e\\\\f']").values).toEqual([3]);
    expect(evaluateJsonPath(data, "$.k-1_$.nested[0]").values).toEqual([10]);
    expect(evaluateJsonPath(data, "$[0,'a\\'b']").values).toEqual([1]);
    expect(evaluateJsonPath(data, "$['a\\'b','c\"d']").values).toEqual([1, 2]);
    expect(evaluateJsonPath(data, "$..['a\\'b']").values).toEqual([1]);
    expect(evaluateJsonPath(data, "$..[0]").values).toEqual([
      10,
      data.items[0],
    ]);
    expect(evaluateJsonPath(data, "$..*").count).toBeGreaterThan(5);
    expect(
      evaluateJsonPath(data, "$.items[?(@.flag == false && @.nil == null)]")
        .count,
    ).toBe(1);
    expect(evaluateJsonPath(data, "$.items[?(@.flag)]").count).toBe(1);
    expect(evaluateJsonPath(data, "$.items[?(@.empty)]").count).toBe(1);
    expect(evaluateJsonPath(data, "$.items[?(@.zero)]").count).toBe(1);
    expect(evaluateJsonPath(data, "$.items[?(@.nil)]").count).toBe(1);
    expect(evaluateJsonPath(data, "$.items[?(@.undef)]").count).toBe(0);
    expect(
      evaluateJsonPath(data, "$..[?(@.note == 'ok')]").values,
    ).toEqual([{ note: "ok" }]);
  });

  it("handles scalar roots and negative/float literals in filters", () => {
    expect(evaluateJsonPath(42, "$").values).toEqual([42]);
    expect(evaluateJsonPath(null, "$").values).toEqual([null]);
    const nums = [{ v: -5.5 }, { v: 0 }, { v: 3.25 }];
    expect(evaluateJsonPath(nums, "$[?(@.v < -1.5)]").values).toEqual([
      { v: -5.5 },
    ]);
    expect(evaluateJsonPath(nums, "$[?(@.v == -5.5)]").values).toEqual([
      { v: -5.5 },
    ]);
  });
});

describe("evaluateJsonPath (validation and error handling)", () => {
  it("rejects empty query, missing leading $, and oversized queries", () => {
    expect(() => evaluateJsonPath(BOOKSTORE, "")).toThrow();
    expect(() => evaluateJsonPath(BOOKSTORE, "   ")).toThrow();
    expect(() => evaluateJsonPath(BOOKSTORE, "store.book")).toThrow();
    expect(() => evaluateJsonPath(BOOKSTORE, "@.price")).toThrow();
    expect(() =>
      evaluateJsonPath(
        BOOKSTORE,
        "$." + "a".repeat(JSONPATH_LIMITS.MAX_QUERY_LENGTH),
      ),
    ).toThrow();
  });

  it("rejects zero slice step, unclosed brackets/quotes/parens, and malformed syntax", () => {
    for (const invalid of [
      "$..book[1:4:0]",
      "$..book[::0]",
      "$..book[",
      "$..book['title",
      '$..book["title',
      "$..book['title'",
      "$..book[?(@.price < 10]",
      "$..book[?(@.price < 10)",
      "$..book[?()]",
      "$..book[]",
      "$..book[0,]",
      "$.",
      "$..",
      "$...",
      "$..book[?(@.price = 10)]",
      "$..book[?(@.price === 10)]",
      "$..book[?(@.a & @.b)]",
      "$..book[?(@.a | @.b)]",
      "$..book[0:1:2:3]",
      "$['\\x']",
    ]) {
      expect(() => evaluateJsonPath(BOOKSTORE, invalid), invalid).toThrow();
    }
  });

  it("rejects excessive nesting depth", () => {
    const deepFilter =
      "$[?(".repeat(JSONPATH_LIMITS.MAX_PARSE_DEPTH + 1) +
      "@.a" +
      ")]".repeat(JSONPATH_LIMITS.MAX_PARSE_DEPTH + 1);
    expect(() => evaluateJsonPath({}, deepFilter)).toThrow(/depth/i);

    const deepNot =
      "$[?(" + "!".repeat(JSONPATH_LIMITS.MAX_PARSE_DEPTH + 1) + "@.a)]";
    expect(() => evaluateJsonPath({}, deepNot)).toThrow(/depth/i);
  });
});

describe("evaluateJsonPath (prototype-pollution defense)", () => {
  it("returns 0 matches for __proto__, constructor, prototype, and inherited keys", () => {
    const polluted = JSON.parse(
      '{"__proto__":{"admin":true},"constructor":{"bad":1},"prototype":{"bad":2},"safe":42}',
    ) as Record<string, unknown>;

    for (const payload of [
      "$.__proto__",
      "$.constructor",
      "$..prototype",
      "$.toString",
      "$['__proto__']",
      "$['constructor']",
      "$['prototype']",
    ]) {
      expect(evaluateJsonPath(polluted, payload).count, payload).toBe(0);
      expect(evaluateJsonPath({}, payload).count, payload).toBe(0);
    }

    expect(evaluateJsonPath(polluted, "$.*").paths).toEqual(["$['safe']"]);
    expect(evaluateJsonPath(polluted, "$..*").paths).toEqual(["$['safe']"]);
    expect(evaluateJsonPath(polluted, "$.safe").values).toEqual([42]);
  });
});

describe("evaluateJsonPath (truncation and node-limit guards)", () => {
  it("truncates matches at MAX_MATCHES without exceeding the cap", () => {
    const exact = Array.from(
      { length: JSONPATH_LIMITS.MAX_MATCHES },
      (_, i) => i,
    );
    const exactRes = evaluateJsonPath(exact, "$[*]");
    expect(exactRes.count).toBe(JSONPATH_LIMITS.MAX_MATCHES);
    expect(exactRes.truncated).toBe(false);

    const overflow = Array.from(
      { length: JSONPATH_LIMITS.MAX_MATCHES + 500 },
      (_, i) => i,
    );
    const overflowRes = evaluateJsonPath(overflow, "$[*]");
    expect(overflowRes.count).toBe(JSONPATH_LIMITS.MAX_MATCHES);
    expect(overflowRes.truncated).toBe(true);
    expect(overflowRes.matches.length).toBe(JSONPATH_LIMITS.MAX_MATCHES);
    expect(overflowRes.values.length).toBe(JSONPATH_LIMITS.MAX_MATCHES);
    expect(overflowRes.paths.length).toBe(JSONPATH_LIMITS.MAX_MATCHES);
  });

  it("stops traversal at MAX_VISIT_NODES and marks result truncated", () => {
    const groups = Array.from({ length: 120 }, () =>
      Array.from({ length: 500 }, () => ({ v: 1 })),
    );
    const res = evaluateJsonPath(groups, "$..target");
    expect(res.count).toBe(0);
    expect(res.truncated).toBe(true);
  });

  it("terminates cleanly on cyclic object references", () => {
    const cyclic: Record<string, unknown> = { label: "loop" };
    cyclic.self = cyclic;
    const res = evaluateJsonPath(cyclic, "$..missing");
    expect(res.count).toBe(0);
    expect(res.truncated).toBe(true);
  });
});
