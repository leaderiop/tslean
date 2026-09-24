/**
 * INV-PILOT-013 differential (json-get-by-path tranche, CCR-EL-065) — the
 * corpus `getByPath` (a curated recursive reformulation, recursing over a
 * bounded index into `path.split(".")` rather than a mutable `for(;;)`
 * loop) vs the REAL, unmodified, exported qadi `getByPath` (Matcher.ts).
 *
 * `getByPath` is genuinely exported in real qadi (unlike `isPlainObject`/
 * `isObject`/`lengthOf`/`containsValue`/`exceedsJsonDepth`... no,
 * `exceedsJsonDepth` is also exported — but `isPlainObject`/`isObject`/
 * `lengthOf`/`containsValue` are not), so this is a true differential
 * test, not a standalone behavioral one.
 *
 * Real qadi's own doc comment pins several edge-case behaviors this grid
 * specifically covers: a trailing dot's empty final segment, a doubled
 * dot's empty middle segment, and the `__proto__`/prototype-pollution
 * guard (`Object.hasOwn`, not `current[part]` alone).
 *
 * Deterministic: fixed payloads, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import { getByPath as corpusGetByPath } from "../../fixtures/apps/json-get-by-path.ts"
import { getByPath as realGetByPath } from "../../../qadi/packages/core/src/Matcher.ts"

describe("CCR-EL-065: json-get-by-path.ts's getByPath vs real qadi", () => {
  const cases: ReadonlyArray<{ label: string; input: unknown; path: string }> = [
    { label: "empty path returns input verbatim", input: { a: 1 }, path: "" },
    { label: "one-level hit", input: { a: 1 }, path: "a" },
    { label: "one-level miss", input: { a: 1 }, path: "b" },
    { label: "two-level hit", input: { a: { b: 42 } }, path: "a.b" },
    { label: "two-level miss at second segment", input: { a: { b: 42 } }, path: "a.c" },
    { label: "three-level hit", input: { a: { b: { c: "x" } } }, path: "a.b.c" },
    { label: "path through a non-object value", input: { a: 1 }, path: "a.b" },
    { label: "path through an array", input: { a: [1, 2, 3] }, path: "a.b" },
    { label: "root itself is an array", input: [1, 2, 3], path: "a" },
    { label: "root itself is a scalar", input: 42, path: "a" },
    { label: "root is null", input: null, path: "a" },
    { label: "found value is null", input: { a: null }, path: "a" },
    { label: "found value is a nested object", input: { a: { b: 1, c: 2 } }, path: "a" },
    { label: "trailing dot — empty final segment", input: { a: { "": 1 } }, path: "a." },
    { label: "doubled dot — empty middle segment", input: { a: { "": { b: 1 } } }, path: "a..b" },
    { label: "leading dot — empty first segment", input: { "": { a: 1 } }, path: ".a" },
    { label: "__proto__ segment does not resolve prototype members", input: { a: 1 }, path: "__proto__.constructor" },
    { label: "hasOwnProperty as a literal key name, not the inherited method", input: { a: 1 }, path: "hasOwnProperty" },
  ]

  for (const { label, input, path } of cases) {
    it(`agrees with real qadi: ${label} (path=${JSON.stringify(path)})`, () => {
      expect(corpusGetByPath(input, path)).toEqual(realGetByPath(input, path))
    })
  }
})
