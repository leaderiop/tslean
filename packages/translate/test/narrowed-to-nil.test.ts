import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { isUnknownType } from "@ts-lean/tsir"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { collectExternalSignatures } from "../src/externals.ts"
import type { ExternalSignature } from "../src/externals.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-133: a read the checker narrowed to `null` or `undefined` is that nil's `()`, whatever option its place is declared
 * at, and a model failure where the value is not that nil. Each row runs the fixture function in Node and becomes a
 * `#guard` on the emitted Lean, through the real compiler: the value Node returns, or a throw where Node throws. A row of
 * a false type predicate is a `#guard` that the emitted Lean fails in the model. */

const DIR = "packages/translate/test/fixtures/narrowed-to-nil"
const REL = `${DIR}/input.ts`

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

const over = (fns: readonly string[], values: readonly unknown[], ...rest: readonly unknown[]): Row[] => fns.flatMap((fn) => values.map((v) => ({ fn, args: [v, ...rest] })))

const ONE = [null, 7]
const BOTH = [null, undefined, 7]
const HOLDER = { v: null, w: undefined }

const ROWS: readonly Row[] = [
  ...over(["oneNull", "throughAlias", "byTypeof", "programOne", "localNull", "localOption", "slot", "item", "cast", "optionOne", "widened", "present"], ONE),
  ...over(["oneUndef", "optionUndef"], [undefined, 7]),
  ...over(["bothNull", "bothUndef", "programBoth", "localBoth", "optionBoth", "tested"], BOTH),
  ...[[null, 1], [1]].flatMap((xs) => ONE.map((y) => ({ fn: "externalOne", args: [xs, y] }))),
  ...[[undefined], [null, 1]].flatMap((xs) => BOTH.map((y) => ({ fn: "externalBoth", args: [xs, y] }))),
  ...over(["assignedNil"], [true, false]),
  { fn: "constantNull", args: [] },
  ...over(["chained"], ONE, 3),
  ...[null, 5, 0].flatMap((d) => over(["coalesced"], ONE, d)),
  ...[2, 0].flatMap((a) => over(["coalescedFallible"], ONE, a)),
  ...over(["nilThenNull", "nilThenOther", "nilTwice", "nilTwiceOption", "nilThrice"], ONE),
  ...over(["nilThenUndef", "undefTwice", "undefTwiceOption"], BOTH),
  ...ONE.flatMap((z) => [...over(["nilPairOption"], ONE, z), ...[null, 5].flatMap((d) => over(["nilPairThen"], ONE, z, d))]),
  ...[null, "k"].flatMap((z) => over(["nilPair"], ONE, z)),
  ...[null, 5].flatMap((d) => over(["nilTwiceThen", "thenNilTwice"], ONE, d)),
  ...[0, 2, 9].flatMap((a) => over(["nilTwiceArm", "nilTwiceFallible"], ONE, a)),
  ...BOTH.flatMap((z) => [
    ...over(["joinBoth", "joinBothNull", "joinTwice", "joinThen", "joinConst", "joinItem", "joinAssigned"], BOTH, z),
    ...over(["joinOne", "joinHeld"], ONE, z),
    ...over(["joinUndef"], [undefined, 7], z),
    ...over(["joinText"], [null, "k"], z),
    ...over(["joinElement", "joinElementHeld", "joinLong"], [[], [7]], z),
  ]),
  ...[null, 5].flatMap((d) => over(["joinOption"], BOTH, d)),
  ...[-1, 0, 2, 9].flatMap((a) => [...over(["joinCall"], BOTH, a), ...over(["joinCallHeld", "joinNested"], ONE, a)]),
  ...over(["joinField"], [HOLDER, { v: null, w: null }, { v: null, w: 5 }, { v: 7, w: 5 }]),
  ...[0, 2, 9].flatMap((a) => [...over(["joinArm"], BOTH, a), ...over(["joinArmHeld"], ONE, a)]),
  ...over(["fieldOne", "fieldBoth", "fieldOptional"], [HOLDER, { v: 7, w: 7, o: 7 }, { v: 7, w: null }]),
  ...over(["fieldChained"], [{}, { inner: { n: 7 } }]),
  ...over(["fieldChainedOptional"], [{}, { inner: { n: 7 } }, { inner: { n: 7, o: 7 } }]),
  ...over(["memberOne"], ONE.map((v) => ["k", v])),
  ...over(["memberBoth"], BOTH.map((v) => ["k", v])),
  ...over(["element"], [[], [7]]),
  ...over(["unit", "unitOption"], ["", "ab"]),
  ...over(["unitChained"], [{}, { s: "" }, { s: "ab" }]),
  ...over(["carrierElement"], [[], [undefined], [null], [7]]),
  ...[true, false].flatMap((c) => over(["arm"], ONE, c)),
  { fn: "plainNull", args: [null] },
  { fn: "plainField", args: [{ u: undefined }] },
  ...over(["plainElement"], [[], [undefined]]),
  { fn: "plainMember", args: [["k", undefined]] },
]

/** The predicate is false: the value is a present one, or the other nil. */
const LIES: readonly Row[] = [...over(["lieOne", "lieCoalesced", "lieThenThrow"], [7]), ...over(["lieNull"], [undefined, 7]), ...over(["lieUndef", "lieOther"], [null, 7]), ...over(["lieUnit"], ["ab"]), ...over(["lieJoin"], [7], null)]
/** The predicate is true of the same functions' own nil, or the value lands at the option that holds it: Node's value. */
const TRUE_CLAIMS: readonly Row[] = [...over(["lieOne", "lieNull", "lieCoalesced", "lieThenThrow"], [null]), ...over(["lieUndef", "lieOther"], [undefined]), ...over(["lieOption"], ONE), ...[null, 5].flatMap((d) => over(["lieLeft"], ONE, d)), ...over(["lieUnit"], [""]), ...BOTH.flatMap((z) => over(["lieJoin"], [null], z))]
/** The functions only another one calls. */
const HELPERS = ["takeNull", "takeUndef", "claimsNull", "claimsUndef", "claimsUnit", "positive", "wide", "thrown"]

interface Emitted {
  readonly mod: TsirModule
  readonly text: string
}

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, mod: TsirModule): string {
  if (isUnknownType(type)) return v === undefined ? "TsLean.Unknown.undef" : v === null ? "TsLean.Unknown.null" : `(TsLean.Unknown.num ${term(v, { k: "num" }, mod)})`
  switch (type.k) {
    case "null":
    case "undef":
      if (v !== (type.k === "null" ? null : undefined)) throw new Error(`${String(v)} is not ${type.k}`)
      return "()"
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
    case "option":
      if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, type.some, mod)})`
      if (v === (type.none === "undef" ? null : undefined)) throw new Error(`${String(v)} at a type that does not hold it`)
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, mod)})`
    case "ref": {
      const decl = mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "alias") return term(v, decl.target, mod)
      if (decl?.k === "record") {
        const at = (f: (typeof decl.fields)[number]): TsirType => (f.optional && f.type.k !== "option" ? { k: "option", some: f.type, none: "undef" } : f.type)
        return `{ ${decl.fields.map((f) => `${f.name} := ${term((v as Record<string, unknown>)[f.name], at(f), mod)}`).join(", ")} }`
      }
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

/** `includes` of a nil, on the library's own functions: the nil sought is the argument's type, `Unit /- null -/` or `Unit`
 * (T-P6-131), so it is read from the signature. */
function standIn(sig: ExternalSignature): string {
  const decl = sig.decl.replace(/^opaque /, "def ")
  if (decl.includes("(p1 : Unit /- null -/)")) return `${decl} := pure (p0.any (·.isNone))`
  if (decl.includes("(p1 : Unit)")) return `${decl} := pure (p0.any (·.isUndef))`
  throw new Error(`no stand-in for the external ${sig.decl}`)
}

/** The header with the corpus externals removed: the probe declares the ones the module calls. */
const header = (mod: TsirModule): string => HEADER([mod]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")

const probe = (e: Emitted, guards: readonly string[]): string =>
  [header(e.mod), "namespace TsLeanCorpus.External", ...collectExternalSignatures([e.mod]).map(standIn), "end TsLeanCorpus.External", e.text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")

const shown = (v: unknown): string => (Array.isArray(v) ? `[${v.map(shown).join(", ")}]` : (JSON.stringify(v) ?? "undefined"))

function guard(row: Row, e: Emitted, arm: string): string {
  const fn = e.mod.functions.find((f) => f.name === row.fn)!
  // A function that throws or calls an external fixes its error type itself, so it has no `ε` parameter.
  const err = e.text.includes(`def ${row.fn} {ε : Type}`) ? "(ε := Empty) " : ""
  const call = `(${row.fn} ${err}${fn.params.map((p, i) => term(row.args[i], p.type, e.mod)).join(" ")})`
  return `-- ${row.fn}(${row.args.map(shown).join(", ")})\n#guard (match ${call}.run with | ${arm} | _ => false)`
}
const returns = (row: Row, node: unknown, e: Emitted): string => guard(row, e, `some (.ok v) => v == ${term(node, e.mod.functions.find((f) => f.name === row.fn)!.result, e.mod)}`)
const throws = (row: Row, e: Emitted): string => guard(row, e, "some (.error (.thrown _)) => true")
const fails = (row: Row, e: Emitted): string => guard(row, e, "some (.error (.model .unsupported)) => true")

type Exports = Record<string, (...args: readonly unknown[]) => unknown>

/** What Node does with the row, as a guard on the Lean. */
function asNode(row: Row, exports: Exports, e: Emitted): string {
  let node: unknown
  try {
    node = exports[row.fn]!(...row.args)
  } catch {
    return throws(row, e)
  }
  return returns(row, node, e)
}

/** The emitted definition of `name`. */
const defOf = (text: string, name: string): string => new RegExp(`^def ${name} [\\s\\S]*?(?=\\n(?:def |end |--))`, "m").exec(text)![0]

describe("a value narrowed to its nil (T-P6-133)", () => {
  it("is Node's nil, and a model failure where the narrowing is false, in the real Lean compiler; every function has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Exports
    expect(new Set([...ROWS, ...TRUE_CLAIMS].map((r) => r.fn).concat(HELPERS))).toEqual(new Set(e.mod.functions.map((f) => f.name)))
    const outcome = await lean(probe(e, [...[...ROWS, ...TRUE_CLAIMS].map((row) => asNode(row, exports, e)), ...LIES.map((row) => fails(row, e))]), { name: "NarrowedToNilProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard with a wrong value, a wrong throw and a wrong model failure are rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const outcome = await lean(probe(e, [returns({ fn: "localOption", args: [null] }, 0, e), throws({ fn: "oneNull", args: [null] }, e), fails({ fn: "lieOne", args: [null] }, e)]), { name: "NarrowedToNilControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(3)
  })

  it("a read that lands whole, and a place declared at a nil, are not matched", async () => {
    const { text } = await fixture()
    for (const name of ["optionOne", "optionUndef", "coalesced", "localOption", "localBoth", "chained", "lieOption", "lieLeft", "plainNull", "plainField", "plainElement", "plainMember"]) expect(defOf(text, name), name).not.toContain("_nil")
    // `y === null && !y && typeof y === "object"`: each test checks the claim (T-P6-179, T-P6-191).
    expect(defOf(text, "tested").match(/let y_nil_\d+ ←/g)).toHaveLength(4)
    expect(defOf(text, "bothUndef")).toContain("| TsLean.Nilable.undef => pure ()")
    expect(defOf(text, "present")).toContain("return (some y_some")
    expect(defOf(text, "oneNull")).toContain("| none => pure ()")
  })
})
