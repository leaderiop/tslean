import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { collectExternalSignatures } from "../src/externals.ts"
import type { ExternalSignature } from "../src/externals.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, derivingInstance, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-132: `x!` and `x as T` on a `T | null | undefined` read the payload of the `TsLean.Nilable`, with a model failure at
 * either nil. A row whose assertion holds runs the fixture function in Node and becomes a `#guard` on the emitted Lean,
 * through the real compiler; a row whose assertion is false is a `#guard` that the emitted Lean fails in the model. */

const DIR = "packages/translate/test/fixtures/nilable-assertions"
const REL = `${DIR}/input.ts`

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

const over = (fns: readonly string[], values: readonly unknown[], ...rest: readonly unknown[]): Row[] => fns.flatMap((fn) => values.map((v) => ({ fn, args: [v, ...rest] })))

const NILS = [null, undefined]
const LIST = [4, null, undefined, 0]
const CIRCLE = { _tag: "Circle", r: 3 }
const SQUARE = { _tag: "Square", s: 2 }
const NUMBERS = ["bangVar", "castVar", "bangAlias", "castNonNullable", "bangCall", "castCall", "bangLocal", "bangWidened"]
const RULE = { name: "one", n: 1 }

/** The assertion is true: the Lean value is Node's. */
const HOLDS: readonly Row[] = [
  ...over(NUMBERS, [7, 0]),
  ...over(["bangGet", "castGet"], [new Map([["a", 7]])], "a"),
  ...[0, 3].flatMap((i) => over(["bangAt", "castAt"], [LIST], i)),
  ...over(["bangField"], [{ v: 7 }]),
  ...over(["bangMember"], [["k", 7]]),
  ...over(["bangReceiver"], [RULE]),
  ...over(["bangList"], [[], [1, 2]]),
  ...over(["bangArm"], [7], true),
  // The arm that is not taken asserts nothing.
  ...over(["bangArm"], [7, ...NILS], false),
  ...over(["bangEach"], [[], [1, 2]]),
  ...over(["castRebuilt"], [{ ...RULE, note: "n" }]),
  ...over(["bangUnion", "castUnion"], [CIRCLE, SQUARE]),
  ...over(["castArm", "castInline"], [CIRCLE]),
  ...over(["castPrimitive"], ["s", ""]),
  ...over(["onlyUndefined", "onlyNull"], [7]),
]

/** The assertion is false: a model failure, at each nil, and where the present value is another member of the union. */
const FAILS: readonly Row[] = [
  ...over([...NUMBERS, "bangReceiver", "bangList", "castRebuilt", "bangUnion", "castUnion"], NILS),
  ...over(["castArm", "castInline"], [...NILS, SQUARE]),
  ...over(["castPrimitive"], [...NILS, 7]),
  // A stored `null`, and an absent key.
  ...over(["bangGet", "castGet"], [new Map([["a", null]]), new Map()], "a"),
  // Each stored nil, and an index out of range.
  ...[1, 2, 9].flatMap((i) => over(["bangAt", "castAt"], [LIST], i)),
  ...over(["bangField"], NILS.map((v) => ({ v }))),
  ...over(["bangMember"], NILS.map((v) => ["k", v])),
  ...over(["bangArm"], NILS, true),
  ...over(["bangEach"], NILS.map((v) => [1, v])),
  ...over(["onlyUndefined"], [undefined]),
  ...over(["onlyNull"], [null]),
]
/** The function only another one calls. */
const HELPERS = ["give"]

interface Emitted {
  readonly mod: TsirModule
  readonly text: string
}

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, mod: TsirModule): string {
  switch (type.k) {
    case "num":
      return `(TsLean.JsNum.int (${v as number}))`
    case "bool":
      return String(v)
    case "str":
      return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "array":
      return `[${(v as readonly unknown[]).map((x) => term(x, type.elem, mod)).join(", ")}]`
    case "tuple":
      return `(${type.elems.map((t, i) => term((v as readonly unknown[])[i], t, mod)).join(", ")})`
    case "map":
      return [...(v as Map<string, unknown>)].reduce((m, [k, x]) => `(TsLean.JsMap.set ${m} (TsLean.JsKey.str ${term(k, { k: "str" }, mod)}) ${term(x, type.value, mod)})`, "TsLean.JsMap.empty")
    case "option":
      if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, type.some, mod)})`
      // The other nil at a `T | undefined` is a wrong value in Node, never a row.
      if (v === (type.none === "undef" ? null : undefined)) throw new Error(`${String(v)} at a type that does not hold it`)
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, mod)})`
    case "ref": {
      const decl = mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "alias") return term(v, decl.target, mod)
      if (decl?.k === "union") {
        const tag = (v as Record<string, unknown>)[decl.tagField]
        return `(.${String(tag)} ${term(v, { k: "ref", decl: decl.variants.find((x) => x.tag === tag)!.record }, mod)})`
      }
      if (decl?.k === "typeofUnion") return `(.${typeof v} ${term(v, { k: typeof v === "string" ? "str" : "num" }, mod)})`
      if (decl?.k === "record") return `{ ${decl.fields.map((f) => `${f.name} := ${term((v as Record<string, unknown>)[f.name], f.type, mod)}`).join(", ")} }`
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

async function fixture(): Promise<Emitted> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  return { mod, text: moduleText(mod).join("\n") }
}

/** The two externals of the fixture on the library's own functions: an element that is not there is `undefined`, a stored
 * value keeps its own nil (the map's values hold `null` alone, the list's both). */
function standIn(sig: ExternalSignature): string {
  const bodies: Record<string, string> = {
    at: "do let r ← TsLean.Array.atIndex p0 p1; pure (r.getD .undef)",
    get: "pure (match TsLean.JsMap.get p0 (TsLean.JsKey.str p1) with | none => .undef | some v => TsLean.Nilable.ofNullOption v)",
  }
  const body = bodies[sig.id.split("#prototype.")[1]!]
  if (body === undefined) throw new Error(`no stand-in for the external ${sig.name}`)
  return `${sig.decl.replace(/^opaque /, "def ")} := ${body}`
}

/** The header with the corpus externals removed: the probe declares the ones the module calls. */
const header = (mod: TsirModule): string => HEADER([mod]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")

const probe = (e: Emitted, guards: readonly string[]): string =>
  [header(e.mod), "namespace TsLeanCorpus.External", ...collectExternalSignatures([e.mod]).map(standIn), "end TsLeanCorpus.External", e.text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, derivingInstance("BEq", ["Union_Shape"], e.text), ...guards].join("\n")

const shown = (v: unknown): string => (v instanceof Map ? `Map(${shown([...v])})` : Array.isArray(v) ? `[${v.map(shown).join(", ")}]` : (JSON.stringify(v) ?? "undefined"))

function guard(row: Row, e: Emitted, arms: string): string {
  const fn = e.mod.functions.find((f) => f.name === row.fn)!
  // A function that calls an external fixes its error type itself, so it has no `ε` parameter.
  const err = e.text.includes(`def ${row.fn} {ε : Type}`) ? "(ε := Empty) " : ""
  const call = `(${row.fn} ${err}${fn.params.map((p, i) => term(row.args[i], p.type, e.mod)).join(" ")})`
  return `-- ${row.fn}(${row.args.map(shown).join(", ")})\n#guard (match ${call}.run with ${arms})`
}
const returns = (row: Row, node: unknown, e: Emitted): string => guard(row, e, `| some (.ok v) => v == ${term(node, e.mod.functions.find((f) => f.name === row.fn)!.result, e.mod)} | _ => false`)
const fails = (row: Row, e: Emitted): string => guard(row, e, "| some (.error (.model .unsupported)) => true | _ => false")

/** The emitted definition of `name`. */
const defOf = (text: string, name: string): string => new RegExp(`^def ${name} [\\s\\S]*?(?=\\n(?:def |end |--))`, "m").exec(text)![0]

describe("an assertion that removes both nils (T-P6-132)", () => {
  it("a true assertion is Node's value, a false one a model failure, in the real Lean compiler; every function has both rows", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
    const names = new Set(e.mod.functions.map((f) => f.name))
    for (const rows of [HOLDS, FAILS]) expect(new Set([...rows.map((r) => r.fn), ...HELPERS])).toEqual(names)
    const outcome = await lean(probe(e, [...HOLDS.map((row) => returns(row, exports[row.fn]!(...row.args), e)), ...FAILS.map((row) => fails(row, e))]), { name: "NilableAssertionsProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard with a wrong value, and one that a nil has a value, are rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const outcome = await lean(probe(e, [returns({ fn: "bangVar", args: [7] }, 8, e), returns({ fn: "bangVar", args: [null] }, 0, e), fails({ fn: "bangVar", args: [7] }, e)]), { name: "NilableAssertionsControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(3)
  })

  it("the payload is read through `Nilable.val?` for both nils only, before the projection when one follows", async () => {
    const { text } = await fixture()
    for (const name of ["bangVar", "castVar", "bangCall", "bangGet", "castAt"]) expect(defOf(text, name), name).toMatch(/← \(TsLean\.Nilable\.val\? .*\)\.getDM/)
    for (const name of ["onlyUndefined", "onlyNull"]) expect(defOf(text, name), name).toMatch(/← x\.getDM/)
    for (const name of ["castArm", "castInline", "castPrimitive"]) expect(defOf(text, name), name).toMatch(/TsLean\.Nilable\.val\? [\s\S]*tsAs_/)
  })
})
