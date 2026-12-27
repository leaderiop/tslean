import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-128: the tag of a union read through `?.` on `U | null | undefined` (`u?._tag`). The receiver's carrier is
 * `TsLean.Nilable`; the tag is read from its payload (`val?`), so it is `undefined` for either nil and the union's tag
 * otherwise, as a value and in a comparison. Every row runs the fixture function in Node (this process imports the
 * fixture) and becomes a `#guard` on the emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/nilable-chain-tag"
const REL = `${DIR}/input.ts`

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

const A = { _tag: "A", a: 5 }
const B = { _tag: "B", b: "bee" }
const US = [null, undefined, A, B]
const SS = [null, undefined, { success: true, data: 9 }, { success: false, error: "oops" }]
const over = (fns: readonly string[], values: readonly unknown[], ...rest: readonly unknown[]): Row[] => fns.flatMap((fn) => values.map((v) => ({ fn, args: [v, ...rest] })))

const ROWS: readonly Row[] = [
  ...over(["tagIt", "widened", "isUndefined", "orElse", "isA", "notA", "literalFirst", "narrowed", "narrowedIf", "early", "switched", "generic", "result", "resultIsA", "noUndefined", "noNull"], US),
  ...[undefined, A, B].flatMap((v) => over(["sameTag"], US, v)),
  ...over(["success", "succeeded", "notFailed", "truthy"], SS),
  ...[true, false].flatMap((c) => over(["bound"], US, c)),
  ...over(["field"], US.map((u) => ({ u }))),
  ...over(["linked"], [null, undefined, { inner: A }, { inner: B }]),
  ...over(["onlyNull"], [null, A, B]),
  ...over(["onlyUndefined"], [undefined, A, B]),
]
/** A function that only gives another its receiver. */
const HELPERS = ["give"]

interface Emitted {
  readonly mod: TsirModule
  readonly text: string
}

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, e: Emitted): string {
  switch (type.k) {
    case "num":
      return `(TsLean.JsNum.int (${v as number}))`
    case "bool":
      return String(v)
    case "str":
      return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "option":
      if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, type.some, e)})`
      // The other nil at a `T | undefined` is a wrong value in Node, never a row.
      if (v === (type.none === "undef" ? null : undefined)) throw new Error(`${String(v)} at a type that does not hold it`)
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, e)})`
    case "ref": {
      const decl = e.mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "union") {
        const tag = (v as Record<string, unknown>)[decl.tagField]
        return `(.${String(tag)} ${term(v, { k: "ref", decl: decl.variants.find((x) => x.tag === tag)!.record }, e)})`
      }
      if (decl?.k === "record") return `{ ${decl.fields.map((f) => `${f.name} := ${term((v as Record<string, unknown>)[f.name], f.type, e)}`).join(", ")} }`
      if (decl?.k === "enum") return term(v, { k: "str" }, e)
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

const probe = (e: Emitted, guards: readonly string[]): string => [HEADER([e.mod]), e.text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")

function guardFor(row: Row, node: unknown, e: Emitted): string {
  const fn = e.mod.functions.find((f) => f.name === row.fn)!
  const call = `(${row.fn} (ε := Empty) ${fn.params.map((p, i) => term(row.args[i], p.type, e)).join(" ")})`
  return `-- ${row.fn}(${row.args.map((a) => JSON.stringify(a)).join(", ")}) Node: ${JSON.stringify(node)}\n#guard (match ${call}.run with | some (.ok v) => v == ${term(node, fn.result, e)} | _ => false)`
}

/** The emitted definition of `name`. */
const defOf = (text: string, name: string): string => new RegExp(`^def ${name} [\\s\\S]*?(?=\\n(?:def |end |--))`, "m").exec(text)![0]

describe("the tag of a union read through `?.` on `U | null | undefined` (T-P6-128)", () => {
  it("every row agrees with Node in the real Lean compiler, and every function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
    expect(new Set([...ROWS.map((r) => r.fn), ...HELPERS])).toEqual(new Set(e.mod.functions.map((f) => f.name)))
    // The headline facts are Node's: either nil gives `undefined`, never `null`.
    expect(US.map((u) => exports["widened"]!(u))).toEqual([undefined, undefined, "A", "B"])
    const outcome = await lean(probe(e, ROWS.map((row) => guardFor(row, exports[row.fn]!(...row.args), e))), { name: "NilableChainTagProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard that keeps `null` as the tag is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const outcome = await lean(probe(e, [guardFor({ fn: "widened", args: [null] }, null, e)]), { name: "NilableChainTagControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output).toContain("did not evaluate to `true`")
  })

  it("the receiver is read through `val?` once; a receiver with one nil, or narrowed to one, is the `Option` it was", async () => {
    const { text } = await fixture()
    const body = (name: string): string => defOf(text, name)
    // The tag as a value (`field`), and in a test (`typeTest tagEq`).
    for (const name of ["tagIt", "isA"]) expect(body(name)).toMatch(/\(_root_\.Option\.map [\w.]+\.tsTag \(TsLean\.Nilable\.val\? u\)\)/)
    for (const name of ["tagIt", "isA", "switched"]) expect(body(name).match(/val\?/g)).toHaveLength(1)
    for (const name of ["onlyNull", "onlyUndefined"]) expect(body(name)).not.toContain("TsLean.Nilable")
    for (const name of ["noUndefined", "noNull"]) expect(body(name)).not.toContain("val?")
  })
})
