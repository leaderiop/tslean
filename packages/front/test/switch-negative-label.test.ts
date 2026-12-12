import { beforeEach, describe, expect, it } from "vitest"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const DIR = "packages/front/test/fixtures/switch-negative-label"
const REL = `${DIR}/input.ts`

/** T-CHK-33 (C09.33): `case -1:` is a prefix minus over the literal `1`; JavaScript compares it with `===` like `case 1:`,
 * but the label check read only a bare literal and refused it TSL-E235 as "not a literal". A minus over an INTEGER literal
 * is now the negative label (`-0` is the label 0, since `-0 === 0`); a minus over anything else, `~1`, a cast, a
 * constant, `NaN`, an infinity, a finite non-integer and a bigint stay refused, each with a message that names what is
 * unsupported.
 *
 * The Node-vs-Lean rows of the extracted functions are in `packages/translate/test/loops.test.ts` (it spawns Lean). */
describe("T-CHK-33 a negative integer case label", () => {
  let outcomes!: Extraction["outcomes"], program!: Extraction["program"]
  let names!: string[]
  let REFUSED!: string[]
  let EXTRACTED!: string[]
  beforeEach(async () => {
    ;({ outcomes, program } = await extractCached(`${DIR}/tsconfig.json`, repositoryRoot()))
    names = outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`)).map((o) => o.decl.slice(`v:${REL}#`.length)).filter((n) => n !== "K")
    REFUSED = names.filter((n) => n.startsWith("refused"))
    EXTRACTED = names.filter((n) => !n.startsWith("refused"))
  })
  const outcomeOf = (name: string) => outcomes.find((o) => o.decl === `v:${REL}#${name}`)
  const lines = async (): Promise<string[]> => (await import("node:fs")).readFileSync(`${repositoryRoot()}/${REL}`, "utf8").split("\n")

  /** The `case` labels of every `switch` in a function, in source order: one array of values per case. */
  const labelsOf = (name: string): (string | number | boolean | null)[][] => {
    const fn = program.modules.find((m) => m.path === REL)!.functions.find((f) => f.name === name)!
    const found: (string | number | boolean | null)[][] = []
    const walk = (node: unknown): void => {
      if (Array.isArray(node)) return void node.forEach(walk)
      if (typeof node !== "object" || node === null) return
      const n = node as { k?: unknown; cases?: { match: { values: (string | number | boolean | null)[] } }[] }
      if (n.k === "switch") found.push(...n.cases!.map((c) => c.match.values))
      Object.values(node).forEach(walk)
    }
    walk(fn.body)
    return found
  }

  it("the fixture holds the shapes the task names (a guard against an emptied fixture)", () => {
    expect(REFUSED).toEqual([
      "refusedConstant", "refusedVariable", "refusedDoubleNegation", "refusedNegatedNegation", "refusedNegatedSum", "refusedFraction", "refusedNegInfinity",
      "refusedInfinity", "refusedNaN", "refusedNegNaN", "refusedBitNot", "refusedBigint", "refusedUndefined", "refusedNegString", "refusedNegBoolean", "refusedMathCall", "refusedCast",
    ])
    expect(EXTRACTED).toEqual([
      "signCode", "groups", "mixed", "onlyNegative", "negZero", "zeroThenNegZero", "negZeroThenZero", "spelled", "radix", "defaultFirst",
      "optional", "field", "lengthOf", "negScrutinee", "shifted", "sumSteps", "plusLabel",
    ])
  })

  it("extracts every function whose labels are integer literals, with or without a leading minus", () => {
    for (const name of EXTRACTED) {
      expect(outcomeOf(name), name).toMatchObject({ status: "extracted" })
    }
  })

  it("`case -n` is the label -n: next to positive labels, in groups, in either order, and past 2^53", () => {
    expect(labelsOf("signCode")).toEqual([[-1], [0], [1]])
    expect(labelsOf("groups")).toEqual([[-2, -1], [0, 1], [2, -3]])
    expect(labelsOf("mixed")).toEqual([[3], [-3], [-2], [2]])
    expect(labelsOf("onlyNegative")).toEqual([[-5], [-4]])
    expect(labelsOf("defaultFirst")).toEqual([[-1], [1]])
    expect(labelsOf("optional")).toEqual([[-1], [0]])
    expect(labelsOf("field")).toEqual([[-1], [1]])
    expect(labelsOf("lengthOf")).toEqual([[-1], [0]])
    expect(labelsOf("negScrutinee")).toEqual([[-1], [1], [0]])
    expect(labelsOf("shifted")).toEqual([[-2], [-1], [0]])
    expect(labelsOf("sumSteps")).toEqual([[-2], [-1]])
    // T-P6-30: unary `+` on a number is its operand, so `+1` is the literal 1 and `+-1` the negative label
    expect(labelsOf("plusLabel")).toEqual([[1], [-1]])
  })

  it("parentheses, whitespace, exponent, hex, binary and separator spellings fold to the same label", () => {
    expect(labelsOf("spelled")).toEqual([[-1], [-2], [-3], [-4], [-5]])
    // 2^53 + 1 is not a double: the literal text already denotes -9007199254740992 (the model's `int` holds it exactly)
    expect(labelsOf("radix")).toEqual([[-1000], [-16], [-5], [-1_000_000], [-9007199254740992], [-1e21]])
  })

  it("`-0` is the label +0 (a negative-zero label would print differently and compare with `Object.is`), repeated labels are kept", () => {
    const labels = labelsOf("negZero")
    expect(labels).toEqual([[0]])
    expect(Object.is(labels[0]![0], 0)).toBe(true)
    expect(labelsOf("zeroThenNegZero")).toEqual([[0], [0]])
    expect(labelsOf("negZeroThenZero")).toEqual([[0], [0]])
    for (const name of ["zeroThenNegZero", "negZeroThenZero"]) {
      expect(labelsOf(name).every(([v]) => Object.is(v, 0)), name).toBe(true)
    }
  })

  it("refuses a minus over a constant, a minus, a sum, a string or a boolean, a call, and `~1`, `NaN`, the infinities, `undefined`, a bigint, a cast and a fraction (TSL-E235)", () => {
    for (const name of REFUSED) {
      expect(outcomeOf(name), name).toMatchObject({ status: "refused", codes: ["TSL-E235"] })
    }
  })

  it("each refusal is located on the case clause and names what is unsupported, not the old 'must be literals' text", async () => {
    const source = await lines()
    const diagnostics = program.diagnostics.filter((d) => d.code === "TSL-E235" && d.span.file === REL)
    expect(diagnostics).toHaveLength(REFUSED.length)
    const fnLine = (name: string): number => source.findIndex((l) => l.startsWith(`export const ${name} =`)) + 1
    for (const name of REFUSED) {
      const from = fnLine(name)
      const to = Math.min(...[...names.map(fnLine), source.length + 1].filter((l) => l > from))
      const mine = diagnostics.filter((d) => d.span.line > from && d.span.line < to)
      expect(mine, name).toHaveLength(1)
      const d = mine[0]!
      expect(source[d.span.line - 1]!.trimStart(), name).toMatch(/^case /)
      expect(d.message, name).not.toContain("string/number/boolean literals")
      expect(d.message, name).toContain(name === "refusedFraction" ? "a fractional number label cannot be compared exactly" : "a switch case label must be a string, boolean, null or integer literal")
    }
  })

  it("the refusal of a non-literal names the shapes it covers, with the way out", () => {
    const d = program.diagnostics.find((x) => x.code === "TSL-E235" && x.span.file === REL && x.message.includes("integer literal"))!
    for (const word of ["a leading `-`", "NaN", "Infinity", "undefined", "- -1", "if`/`else if` chain"]) {
      expect(d.message, word).toContain(word)
    }
  })
})
