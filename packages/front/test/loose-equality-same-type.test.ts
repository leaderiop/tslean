import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { Diagnostic, TsirExpr, TsirModule } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"

/** T-P6-68: `a == b` / `a != b` whose operands' mapped checker types are one primitive type (`number`, `string`,
 * `boolean`, literals of one of them) lower exactly as `a === b` / `a !== b` (ECMA-262 §7.2.14 IsLooselyEqual step 1:
 * same type, IsStrictlyEqual). A literal union of strings and a string enum (the mapper's `enum` declaration) count as
 * `string` (the mapper inlines an alias of a primitive). Every other loose equality (a union of several primitives, an option,
 * `unknown`, an object, `bigint`, an operand of a refused type) stays `TSL-E200`. Node agreement of the admitted forms, tempo's `diffRound` included:
 * `packages/translate/test/loose-equality-same-type.test.ts`, whose fixture directories hold both sides. */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const DIR = "packages/translate/test/fixtures/loose-equality-same-type"
const REFUSED = "packages/translate/test/fixtures/loose-equality-same-type-refused"

async function extracted(dir: string) {
  const result = await extractProgram(`${dir}/tsconfig.json`, { repoRoot: repositoryRoot() })
  const rel = `${dir}/input.ts`
  const mod = result.program.modules.find((m) => m.path === rel) as TsirModule
  const status = (name: string): readonly [string, readonly string[]] => {
    const outcome = result.outcomes.find((o) => o.decl === `v:${rel}#${name}`)!
    return [outcome.status, outcome.codes]
  }
  const diagnostics = (result.program as unknown as { readonly diagnostics: readonly Diagnostic[] }).diagnostics
  const source = readFileSync(join(repositoryRoot(), rel), "utf8").split("\n")
  const at = (name: string): string[] => {
    const first = source.findIndex((line) => new RegExp(`^(export )?function ${name}\\(`).test(line)) + 1
    const last = first + source.slice(first).findIndex((line) => line === "}") + 1
    if (first === 0) throw new Error(`no function ${name} in ${rel}`)
    return diagnostics.filter((d) => d.span.file === rel && d.span.line >= first && d.span.line <= last).map((d) => `${d.code} ${d.message}`)
  }
  return { mod, status, at }
}

/** The returned expression of a function whose last statement returns a value. */
function returned(mod: TsirModule, name: string): TsirExpr {
  const body = mod.functions.find((f) => f.name === name)!.body
  const last = body[body.length - 1]!
  if (last.k !== "return" || last.value === null) throw new Error(`${name}: no returned value`)
  return last.value
}

/** The node without its spans, for a structural comparison. */
function shape(expr: unknown): unknown {
  return JSON.parse(JSON.stringify(expr, (key, value) => (key === "span" ? undefined : value)))
}

const ADMITTED = ["diffRound", "numEq", "numNe", "isZero", "notZero", "strEq", "strNe", "isEmpty", "boolEq", "boolNe", "boolTrue", "falseNe", "literalUnion", "enumStr", "aliasNum", "numberLiterals"]

describe("a loose equality between two operands of one primitive type lowers as strict equality (T-P6-68)", () => {
  it("every admitted declaration extracts, tempo's `diffRound` (`r == 0 ? 0 : r`) included", async () => {
    const { status } = await extracted(DIR)
    for (const name of ADMITTED) expect(status(name), name).toEqual(["extracted", []])
  })

  it("two numbers (and a number literal on either side) lower to the `num` relation, negated for `!=`", async () => {
    const { mod } = await extracted(DIR)
    expect(shape(returned(mod, "numEq"))).toMatchObject({ k: "num", op: "eq", args: [{ k: "var", ref: "l:a" }, { k: "var", ref: "l:b" }] })
    expect(shape(returned(mod, "numNe"))).toMatchObject({ k: "num", op: "ne", args: [{ k: "var", ref: "l:a" }, { k: "var", ref: "l:b" }] })
    expect(shape(returned(mod, "isZero"))).toMatchObject({ k: "num", op: "eq", args: [{ k: "var", ref: "l:a" }, { k: "lit", value: 0 }] })
    expect(shape(returned(mod, "notZero"))).toMatchObject({ k: "num", op: "ne", args: [{ k: "lit", value: 0 }, { k: "var", ref: "l:a" }] })
  })

  it("two strings and two booleans (a boolean literal on either side included) lower to the strict `eq` node, negated for `!=`", async () => {
    const { mod } = await extracted(DIR)
    for (const [name, negate] of [["strEq", false], ["strNe", true], ["boolEq", false], ["boolNe", true]] as const) {
      expect(shape(returned(mod, name)), name).toMatchObject({ k: "eq", strict: true, negate, l: { k: "var", ref: "l:a" }, r: { k: "var", ref: "l:b" } })
    }
    expect(shape(returned(mod, "boolTrue"))).toMatchObject({ k: "eq", strict: true, negate: false, l: { k: "var", ref: "l:a" }, r: { k: "lit", value: true } })
    expect(shape(returned(mod, "falseNe"))).toMatchObject({ k: "eq", strict: true, negate: true, l: { k: "lit", value: false }, r: { k: "var", ref: "l:a" } })
    expect(shape(returned(mod, "isEmpty"))).toMatchObject({ k: "eq", strict: true, negate: false, l: { k: "var", ref: "l:s" }, r: { k: "lit", value: "" } })
  })

  it("tempo's `diffRound`: the test of `r == 0 ? 0 : r` is the node `r === 0` lowers to", async () => {
    const { mod } = await extracted(DIR)
    const cond = returned(mod, "diffRound")
    if (cond.k !== "cond") throw new Error("diffRound: the returned value is not the conditional")
    expect(shape(cond.test)).toMatchObject({ k: "num", op: "eq", args: [{ k: "var", ref: "l:r" }, { k: "lit", value: 0 }] })
  })

  it("tempo's `diffRound` lowers to the same TSIR as its `===` spelling (T-P6-58's fixture): one code path", async () => {
    const loose = (await extracted(DIR)).mod.functions.find((f) => f.name === "diffRound")!
    const strict = (await extracted("packages/translate/test/fixtures/math-computed-member")).mod.functions.find((f) => f.name === "diffRound")!
    // the two fixtures differ only in their module path, which declaration ids carry
    const local = (body: unknown, dir: string) => JSON.stringify(shape(body)).replaceAll(dir, "<fixture>")
    expect(local(loose.body, DIR)).toEqual(local(strict.body, "packages/translate/test/fixtures/math-computed-member"))
  })

  it("a literal union of strings and a string enum (the mapper's `enum` declaration) are strings; an alias of `number` (inlined by the mapper) and a literal union of numbers are numbers", async () => {
    const { mod } = await extracted(DIR)
    expect(shape(returned(mod, "literalUnion"))).toMatchObject({ k: "eq", strict: true, negate: false, l: { k: "var", ref: "l:k" }, r: { k: "var", ref: "l:s" } })
    expect(shape(returned(mod, "enumStr"))).toMatchObject({ k: "eq", strict: true, negate: true, l: { k: "var", ref: "l:e" }, r: { k: "var", ref: "l:s" } })
    expect(shape(returned(mod, "aliasNum"))).toMatchObject({ k: "num", op: "eq", args: [{ k: "var", ref: "l:a" }, { k: "var", ref: "l:b" }] })
    expect(shape(returned(mod, "numberLiterals"))).toMatchObject({ k: "num", op: "eq", args: [{ k: "var", ref: "l:k" }, { k: "var", ref: "l:n" }] })
  })
})

describe("a loose equality whose operands are not one primitive type stays TSL-E200 (T-P6-68)", () => {
  const CASES = ["unionNum", "unionStr", "optionNum", "unknownNum", "objects", "bigintMix", "bigints", "mixedLiterals", "differentPrimitives", "anyNum", "bigintLiteral", "strTrue", "numTrue", "boolNeStr", "strOne"]

  it("a union of several primitives, an option beside a value, `unknown`, an object, a `bigint`, two different primitives (a primitive against a literal of another primitive included: `s == true`, `n == true`) or an operand of a refused type is refused", async () => {
    const { status } = await extracted(REFUSED)
    for (const name of CASES) expect(status(name), name).toEqual(["refused", ["TSL-E200"]])
  })

  it("the word `null` or `undefined` against an option is the strict comparison with the option's nil (T-P6-766)", async () => {
    const { mod, status } = await extracted(REFUSED)
    for (const name of ["eqNull", "eqUndefined"]) {
      expect(status(name), name).toEqual(["extracted", []])
      expect(returned(mod, name), name).toMatchObject({ k: "eq", strict: true, negate: false, l: { type: { k: "option" } } })
    }
  })

  it("the refusal names the narrowed construct and the strict spelling", async () => {
    const { at } = await extracted(REFUSED)
    for (const name of CASES) {
      expect(at(name), name).toEqual(["TSL-E200 Loose equality is outside the verified subset: loose equality whose operands are not both of one primitive type (`number`, `string` or `boolean`, literals included) coerces (ECMA-262 §7.2.14 steps 2-14): use `===` / `!==`"])
    }
  })
})
