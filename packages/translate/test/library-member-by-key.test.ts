import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { isUnknownType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-235: a member of a list, a tuple, a string, a `Set` or a `Map` read by a string key (`x["length"]`, `x?.[LENGTH]`), and an
 * element read at the text of its index (`x["0"]`). Every function is run in Node (this process imports the fixture) at every nil its
 * parameter admits and at values, and each run becomes a `#guard` on the emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/library-member-by-key"
const REL = `${DIR}/input.ts`

const LISTS = [[], [7], [7, 8, 9]]
const TUPLES = [[4, "b"], [5, ""]]
const TEXTS = ["", "a", "abc", "\u{1F600}"]
const WORDS = [[], ["a"], ["ab", "", "\u{1F600}"]]
const ANY = [undefined, null, 7, true, "", "ab", [], [1, "x", null]]

/** The present arguments of the functions of each form, by the stem of their names. */
const VALUES: Readonly<Record<string, readonly unknown[]>> = {
  list: LISTS,
  listChain: LISTS,
  present: LISTS,
  tuple: TUPLES,
  tupleChain: TUPLES,
  text: TEXTS,
  textChain: TEXTS,
  unit: ["km", "h"],
  either: [...TEXTS, ...WORDS],
  set: [new Set(), new Set(["a", "b"])],
  setChain: [new Set(), new Set(["a", "b"])],
  map: [new Map(), new Map([["a", 1], ["b", 2]])],
  element: LISTS,
  before: LISTS,
  half: LISTS,
  unknown: [[], ...ANY.map((v) => [v])],
  member: TUPLES,
  carried: ANY.map((v) => [1, v]),
  inner: ANY.map((v) => [1, v]),
  absent: ANY.map((v) => [1, v]),
  deep: ANY.map((v) => [1, v]),
  unitOf: TEXTS,
  eitherOf: [...TEXTS, ...WORDS],
  inside: WORDS,
  narrowed: ANY,
  global: [0, Number.MAX_SAFE_INTEGER],
}
const stemOf = (name: string): string => name.replace(/(?:Dot|At|Key|Const|Local|Template|Parens)$/, "")

interface Emitted {
  readonly mod: TsirModule
  readonly text: string
}

/** A string by its code units: `x[0]` may be one half of a pair. */
const text = (s: string): string => `(TsLean.JsString.mk #[${Array.from({ length: s.length }, (_, i) => s.charCodeAt(i)).join(", ")}])`

/** The carrier's term of any value. */
function carrier(v: unknown): string {
  if (v === undefined) return "TsLean.Unknown.undef"
  if (v === null) return "TsLean.Unknown.null"
  if (typeof v === "boolean") return `(TsLean.Unknown.bool ${v})`
  if (typeof v === "number") return `(TsLean.Unknown.num (TsLean.JsNum.int (${v})))`
  if (typeof v === "string") return `(TsLean.Unknown.str ${text(v)})`
  return `(TsLean.Unknown.arr [${(v as unknown[]).map(carrier).join(", ")}])`
}

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, mod: TsirModule): string {
  if (isUnknownType(type)) return carrier(v)
  const list = (items: readonly unknown[], elem: TsirType): string => `[${items.map((x) => term(x, elem, mod)).join(", ")}]`
  switch (type.k) {
    case "num":
      return `(TsLean.JsNum.int (${v as number}))`
    case "bool":
      return String(v)
    case "str":
      return text(v as string)
    case "array":
      return list(v as unknown[], type.elem)
    case "tuple":
      return `(${type.elems.map((elem, i) => term((v as unknown[])[i], elem, mod)).join(", ")})`
    case "set":
      return `(TsLean.JsSet.ofValues [${[...(v as Set<string>)].map((x) => `TsLean.JsKey.str ${text(x)}`).join(", ")}])`
    case "map":
      return `(TsLean.JsMap.ofEntries [${[...(v as Map<string, number>)].map(([k, x]) => `(TsLean.JsKey.str ${text(k)}, ${term(x, type.value, mod)})`).join(", ")}])`
    case "option":
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, mod)})`
    case "ref": {
      const decl = mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "alias") return term(v, decl.target, mod)
      if (decl?.k === "enum") return text(v as string)
      if (decl?.k === "typeofUnion") {
        const member = decl.members.find((m) => (m.k === "array") === Array.isArray(v))!
        return `(.${Array.isArray(v) ? "object" : "string"} ${term(v, member, mod)})`
      }
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

/** The nil a parameter's type admits. */
const nilsOf = (type: TsirType): readonly unknown[] => (type.k !== "option" ? [] : [type.none === "undef" ? undefined : null])

async function fixture(): Promise<Emitted> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith("v:") && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  expect([...translate([mod]).declarations.values()].filter((d) => d.status === "refused")).toEqual([])
  return { mod, text: moduleText(mod).join("\n") }
}

const probe = (e: Emitted, guards: readonly string[]): string => [HEADER([e.mod]), e.text, `open ${namespacePrefix(e.mod.path, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")
/** The emitted definition of `name`. */
const defOf = (e: Emitted, name: string): string => new RegExp(`^def ${name} [\\s\\S]*?(?=\\n(?:def |end |--|$))`, "m").exec(e.text)![0]

function guard(e: Emitted, name: string, arg: unknown, value: unknown): string {
  const fn = e.mod.functions.find((f) => f.name === name)!
  const err = defOf(e, name).includes("{ε : Type}") ? "(ε := Empty) " : ""
  return `#guard (match (${name} ${err}${term(arg, fn.params[0]!.type, e.mod)}).run with | some (.ok v) => v == ${term(value, fn.result, e.mod)} | _ => false)`
}

const load = async (): Promise<Record<string, (arg: unknown) => unknown>> => (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (arg: unknown) => unknown>

describe("a member of a library value read by a string key (T-P6-235)", () => {
  it("every row and every constant agrees with Node in the real Lean compiler, and every function has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = await load()
    expect(new Set(e.mod.functions.map((f) => stemOf(f.name)))).toEqual(new Set(Object.keys(VALUES)))
    // The headline facts are Node's.
    expect([exports.listKey!([7, 8]), exports.tupleKey!([4, "b"]), exports.textConst!("\u{1F600}"), exports.setKey!(new Set(["a"])), exports.textChainKey!(null), exports.elementKey!([7]), exports.elementKey!([]), exports.beforeKey!([7])]).toEqual([
      2, 2, 2, 1, undefined, 7, undefined, undefined,
    ])
    const guards = e.mod.functions.flatMap((f) => [...nilsOf(f.params[0]!.type), ...VALUES[stemOf(f.name)]!].map((v) => guard(e, f.name, v, exports[f.name]!(v))))
    const constants = e.mod.constants.filter((c) => c.name.startsWith("OF_")).map((c) => `#guard ${c.name} == ${term(exports[c.name], c.type, e.mod)}`)
    expect(constants).toHaveLength(2)
    const outcome = await lean(probe(e, [...guards, ...constants]), { name: "LibraryMemberByKeyProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard with another value is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const wrong = [guard(e, "listKey", [7, 8], 1), guard(e, "setChainKey", undefined, 0), guard(e, "elementKey", [7, 8], 8)]
    const outcome = await lean(probe(e, wrong), { name: "LibraryMemberByKeyControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(3)
  })
})
