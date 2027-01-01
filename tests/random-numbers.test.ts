import { globSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { below, fractions, STEP, words } from "./support/random.ts"

/** T-P6-555: a test tries as many different cases as it says, so every test and script draws its numbers from `support/random.ts`. */
const ROOT = path.resolve(import.meta.dirname, "..")
const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i)
const SEEDS = [0, 1, 7, 42, 12345, 2 ** 31, 2 ** 32 - 1]

describe("the random numbers", () => {
  it("the state meets each of the 2^32 values before one a second time: what is added to it is odd", () => {
    expect(STEP % 2).toBe(1)
    expect(Number.isSafeInteger(2 ** 32 + STEP)).toBe(true)
  })

  it.each(SEEDS)("seed %i: of a million numbers fewer than 350 come back, and in no circle", (seed) => {
    const next = words(seed)
    const all = Float64Array.from(range(1_000_000), next)
    // Chance alone gives the same number 116 times (n² / 2^33). mulberry32 gives it about 270 times: different states can have one number.
    expect(new Set(all).size).toBeGreaterThan(1_000_000 - 350)
  })

  it.each(SEEDS)("seed %i: each of the last eight bits is set half of the time, and follows none of the 64 numbers before it", (seed) => {
    const next = words(seed)
    const n = 20_000
    const all = range(n).map(next)
    for (const bit of range(8)) {
      const bits = all.map((one) => (one >>> bit) & 1)
      const share = (picked: readonly number[]): number => picked.filter((one) => one === 1).length / picked.length
      expect(Math.abs(share(bits) - 0.5)).toBeLessThan(0.02)
      for (const back of range(64)) expect(Math.abs(share(bits.slice(back + 1).map((one, i) => one ^ bits[i]!)) - 0.5)).toBeLessThan(0.025)
    }
  })

  it("the same seed gives the same numbers, another one others; `below` gives each number up to the last", () => {
    expect(range(5).map(words(7))).toEqual(range(5).map(words(7)))
    expect(range(5).map(words(7))).not.toEqual(range(5).map(words(8)))
    const [next, unit] = [below(3), fractions(3)]
    expect(new Set(range(1000).map(() => next(10)))).toEqual(new Set(range(10)))
    expect(range(1000).map(() => unit()).every((one) => one >= 0 && one < 1)).toBe(true)
  })
})

/** What makes numbers by itself: a state that grows by the step of mulberry32, or is multiplied by a large number and added to or
 * reduced, or takes in itself moved to the left. */
const OWN = [/0x6d2b79f5|1831565813/i, /\b(\w+)\s*=\s*\(*\s*(?:Math\.imul\(\s*)?\1\s*[*,]\s*(?:\d{5,}|0x[\da-f]{4,})n?\s*\)*\s*\+\s*\d/i, /\b(\w+)\s*=\s*\(*\s*\1\s*\*\s*\d{5,}n?\s*\)*\s*[%&]/, /\b(\w+)\s*(?:\^=|=\s*\1\s*\^)\s*\(?\s*\1\s*<</]
/** A name for a file is no case. */
const CHANCE = /Math\.random\(\)(?!\.toString\(36\))/
/** The files that may write `Math.random()`, with why. */
const MAY: Readonly<Record<string, string>> = {
  "packages/cli/test/counted-assumption-owner.test.ts": "it is in the text of a program",
  "packages/front/test/getter-is-no-field.test.ts": "it is in a comment and in the text of a program",
  "packages/front/test/nondeterministic-externals.test.ts": "it is in a comment and in the text of a program",
  "packages/front/test/shown-value.test.ts": "it is in the text of a program",
  "scripts/check-determinism.mjs": "it is what the self-test must find",
  "scripts/lib/check-slots.mjs": "it is how long a run waits",
  "tests/memory-scope.test.ts": "it is the name by which the row finds its own programs, in digits, since `sleep` reads it",
}
const own = (text: string): boolean => OWN.some((pattern) => pattern.test(text))

describe("no test and no script makes its own random numbers", () => {
  const files = globSync(["tests/**", "scripts/**", "features/**", "spec/scripts/**", "packages/*/test/**"], { cwd: ROOT, exclude: ["**/node_modules/**"] }).sort()
    .filter((file) => /\.(ts|mts|mjs|js)$/.test(file) && !file.includes("/node_modules/"))
    .filter((file) => file !== "tests/support/random.ts" && file !== "tests/random-numbers.test.ts")
  const text = new Map(files.map((file) => [file, readFileSync(path.join(ROOT, file), "utf8")]))

  it("each draws from `tests/support/random.ts`", () => {
    expect(files.length).toBeGreaterThan(500)
    expect(files.filter((file) => own(text.get(file)!))).toEqual([])
  })

  it("`Math.random()` makes no case, and each file that may write it does", () => {
    // A fixture is a program that is read, not a test.
    const writes = files.filter((file) => !file.includes("/fixtures/") && !file.includes("/recorded/") && CHANCE.test(text.get(file)!))
    expect(writes).toEqual(Object.keys(MAY))
  })

  it.each([
    ["the line of six tests", "    state = (state * 1103515245 + 12345) & 0x7fffffff", true],
    ["with a remainder", "seed = (seed * 1103515245 + 12345) % 2 ** 31", true],
    ["exact, but not the shared one", "state = (Math.imul(state, 1664525) + 1013904223) >>> 0", true],
    ["the step of mulberry32", "a = (a + 0x6d2b79f5) | 0", true],
    ["in an expression", "chars[(state = (state * 48271 + 11) % 2147483647) % chars.length]", true],
    ["without an addition", "(seed = (seed * 48271) % 2147483647) % n", true],
    ["moved and joined", "x ^= x << 13; x ^= x >>> 17; x ^= x << 5", true],
    ["a hash of a text, moved", "h ^= h >>> 16", false],
    ["a hash of a text", "h = Math.imul(h, 0x01000193) >>> 0", false],
    ["a sum", "total = (total + 1103515245)", false],
  ])("%s", (_, line, found) => {
    expect(own(line)).toBe(found)
  })
  it("a name for a file may be by chance, a case may not", () => {
    expect([CHANCE.test("`out-${Math.random().toString(36).slice(2)}`"), CHANCE.test("xs[Math.floor(Math.random() * 3)]")]).toEqual([false, true])
  })
})
