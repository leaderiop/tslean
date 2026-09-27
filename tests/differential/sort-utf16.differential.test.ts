/**
 * T-M0-07 differential (CCR-EL-111, EV-11) — JS's default `.sort()` on
 * strings compares UTF-16 CODE UNITS (ECMA-262 §22.1.3.29), where Lean
 * `String`'s own `≤` compares code points. The emitter now lowers
 * `sortStrings` to `mergeSort utf16Le`; this file pins the JS side of that
 * decision on a fixed pair table, and `lean/EffectLean/Core.lean` mirrors
 * the same rows as `#guard utf16Le …` (the model side) — keep the two
 * tables row-aligned.
 *
 * Lone surrogates are out of scope: a Lean `String` cannot hold them
 * (full fidelity is `JsString`, EL-COMP-012 / T-P1-06), so every row is a
 * well-formed string.
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"

/**
 * `[a, b, aComesFirst]` — JS's own relational operators on strings already
 * compare UTF-16 code units, so `a < b === aComesFirst` is the oracle, and
 * `aComesFirst` is exactly what the mirrored Lean `#guard utf16Le a b`
 * must produce.
 */
const PAIRS: ReadonlyArray<readonly [string, string, boolean]> = [
  ["a", "b", true],
  ["b", "a", false],
  ["", "a", true],
  ["ab", "b", true], // shorter prefix sorts first
  ["z", "é", true], // 0x7A < 0xE9 — BMP order
  ["😀", "！", true], // EV-11: 0xD83D < 0xFF01 — astral BEFORE high BMP
  ["！", "😀", false], // EV-11 reversed — Lean code-point order disagrees
  ["\uE000", "😀", false], // 0xE000 > 0xD83D — private-use after astral
]

describe("T-M0-07 differential: JS default string sort is UTF-16 code-unit order", () => {
  it("every pair's JS order matches its declared code-unit order", () => {
    for (const [a, b, aComesFirst] of PAIRS) {
      expect(a < b, `${JSON.stringify(a)} < ${JSON.stringify(b)}`).toBe(aComesFirst)
      expect(b < a, `${JSON.stringify(b)} < ${JSON.stringify(a)}`).toBe(!aComesFirst)
    }
  })

  it("a real Array.prototype.sort orders every pair by code units", () => {
    for (const [a, b, aComesFirst] of PAIRS) {
      expect([a, b].sort()).toEqual(aComesFirst ? [a, b] : [b, a])
      expect([b, a].sort()).toEqual(aComesFirst ? [a, b] : [b, a])
    }
  })

  it("EV-11's motivating grid: the emoji sorts before the fullwidth bang", () => {
    expect(["！", "😀"].sort()).toEqual(["😀", "！"])
    expect(["😀", "！"].sort()).toEqual(["😀", "！"])
  })
})
