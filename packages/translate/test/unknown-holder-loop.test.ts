import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { UNKNOWN_TYPE } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { TAKING_MEMBERS } from "../../front/src/lower/receiver-mutation.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { REBINDINGS, TAKEN_ELEMENTS } from "../src/builders.ts"
import { derivable } from "../src/shapes.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-P0-79: an explicit stack of holder records (`{ readonly value: unknown; readonly depth: number }`) walked by a
 * `while` loop, with the taking call `const frame = stack.pop()` (the element read, `List.getLast?`, then the builder
 * rebound, `List.dropLast`), a `for…of` over the frame's `unknown` field narrowed to an array (the carrier's `asArr`),
 * and `Object.keys` / element reads of it narrowed to a plain object. The emitted Lean is elaborated and each function is
 * `#guard`ed against the value Node computes by running the fixture. */

const DIR = "packages/translate/test/fixtures/unknown-holder-loop"
const REL = `${DIR}/input.ts`
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

async function fixture(): Promise<{ mod: TsirModule; outcomes: readonly { readonly decl: string; readonly status: string }[] }> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  return { mod: program.modules.find((m) => m.path === REL) as TsirModule, outcomes }
}

type Fn = (...args: unknown[]) => unknown
const node = async (): Promise<Record<string, Fn>> => (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>

const s = (x: string): string => `(TsLean.JsString.ofUtf16 ${JSON.stringify(x)})`
const n = (k: number): string => `(TsLean.JsNum.int (${k}))`

/** A JSON-like JavaScript value as the `TsLean.Unknown` carrier (integers, strings, booleans, `null`, `undefined`,
 * dense arrays and plain objects in their own-key order). */
function unknownTerm(v: unknown): string {
  if (v === null) return "TsLean.Unknown.null"
  if (v === undefined) return "TsLean.Unknown.undef"
  if (typeof v === "boolean") return `(TsLean.Unknown.bool ${v})`
  if (typeof v === "number") {
    if (!Number.isInteger(v)) throw new Error(`unknownTerm: ${v} is not an integer`)
    return `(TsLean.Unknown.num ${n(v)})`
  }
  if (typeof v === "string") return `(TsLean.Unknown.str ${s(v)})`
  if (Array.isArray(v)) return `(TsLean.Unknown.arr [${v.map(unknownTerm).join(", ")}])`
  if (typeof v === "object") return `(TsLean.Unknown.obj [${Object.keys(v).map((k) => `(${s(k)}, ${unknownTerm((v as Record<string, unknown>)[k])})`).join(", ")}])`
  throw new Error(`unknownTerm: ${typeof v}`)
}

const ok = (call: string, expected: string): string => `#guard (match (${call}).run with | some (.ok v) => v == ${expected} | _ => false)`

const VALUES: readonly unknown[] = [
  null,
  undefined,
  0,
  "s",
  [],
  {},
  [1, [2, [3, [4]]]],
  { a: { b: { c: {} } } },
  { a: [1, { b: ["x", ["y"]] }], c: "z" },
  [[[]], { k: [[]] }, "w", [true, false, null]],
  { 2: "two", 1: "one", b: ["q", "r"], a: [] },
]

function program(mod: TsirModule, guards: readonly string[]): string {
  return [HEADER([mod]), moduleText(mod).join("\n"), `open ${namespacePrefix(REL)}`, ...guards].join("\n")
}

describe("explicit stacks of holder records and taking calls (T-P0-79)", () => {
  it("every declaration of the fixture extracts", async () => {
    const { outcomes } = await fixture()
    const mine = outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`)).map((o) => [o.decl.slice(`v:${REL}#`.length), o.status])
    expect(mine.sort()).toEqual([
      ["exceedsJsonDepth", "extracted"],
      ["isPlainObject", "extracted"],
      ["lastLength", "extracted"],
      ["stringsInOrder", "extracted"],
      ["takeEnds", "extracted"],
    ])
  })

  it("a taking call is the element read followed by the rebinding; the frame field narrowed to an array is the carrier's list", async () => {
    const { mod } = await fixture()
    const body = moduleText(mod).join("\n")
    expect(body).toContain("let frame := (_root_.List.getLast? stack)\n")
    expect(body).toContain("stack := (_root_.List.dropLast stack)")
    expect(body).toContain("let next := (_root_.List.head? queue)\n")
    expect(body).toContain("queue := (_root_.List.tail queue)")
    expect(body).toMatch(/let value_kind_\d+ ← \(TsLean\.Unknown\.asArr frame_some_\d+\.value\)\.getDM/)
    // The holder record derives `Repr` and `BEq` (the carrier does) and has no codec (the carrier has none).
    expect(HEADER([mod])).toMatch(/structure Shape_depth_value_\w+ where\n {2}depth : TsLean\.JsNum\n {2}value : TsLean\.Unknown\n {2}deriving Repr, BEq/)
    expect(body).not.toMatch(/enc_Record_RecordDepthValue/)
    // No update and no taken element is emitted as the external it names.
    expect(body).not.toMatch(/ext_es_Array_prototype_(push|unshift|pop|shift)_/)
  })

  it("type-checks with the real compiler and evaluates to the Node results", { timeout: 600000 }, async () => {
    const { mod } = await fixture()
    const js = await node()
    const guards: string[] = []
    for (const v of VALUES) {
      for (const depth of [0, 1, 2, 4]) guards.push(ok(`exceedsJsonDepth ${unknownTerm(v)} ${n(depth)}`, String(js.exceedsJsonDepth!(v, depth))))
      guards.push(ok(`stringsInOrder ${unknownTerm(v)}`, s(js.stringsInOrder!(v) as string)))
      guards.push(ok(`lastLength ${unknownTerm(v)} ${unknownTerm("abc")}`, n(js.lastLength!(v, "abc") as number)))
      guards.push(ok(`lastLength ${unknownTerm("abcd")} ${unknownTerm(v)}`, n(js.lastLength!("abcd", v) as number)))
    }
    for (const xs of [[], [7], [1, 2], [1, 2, 3, 4]]) guards.push(ok(`takeEnds [${xs.map(n).join(", ")}]`, n(js.takeEnds!(xs) as number)))
    // Node's values for the shapes the guards pin: the depth reached, the breadth-first order, the end taken.
    expect([0, 3, 4].map((d) => js.exceedsJsonDepth!([1, [2, [3, [4]]]], d))).toEqual([true, true, false])
    expect(js.stringsInOrder!([["x"], "a", ["y", ["z"]], "b"])).toBe("a;b;x;y;z;")
    expect(js.takeEnds!([1, 2, 3, 4])).toBe(412)
    guards.push(ok(`stringsInOrder ${unknownTerm([["x"], "a", ["y", ["z"]], "b"])}`, s("a;b;x;y;z;")))
    const result = await lean(program(mod, guards))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    expect(guards.length).toBeGreaterThan(80)
  })

  it("control: a guard that contradicts Node fails (a pop that took the first frame would visit depth-first from the left)", { timeout: 600000 }, async () => {
    const { mod } = await fixture()
    const result = await lean(program(mod, [ok(`takeEnds [${[1, 2, 3, 4].map(n).join(", ")}]`, n(142))]))
    expect(result.status).not.toBe(0)
  })

  it("the front end's taking members are exactly the translator's taken elements, each a rebindable member", () => {
    const members = (table: { readonly [owner: string]: Iterable<string> | object }): string[] =>
      Object.entries(table).flatMap(([owner, ms]) => (Array.isArray(ms) ? ms : Object.keys(ms)).map((m) => `${owner}.${m}`)).sort()
    expect(members(TAKING_MEMBERS)).toEqual(members(TAKEN_ELEMENTS))
    expect(members(TAKEN_ELEMENTS)).toEqual(["Array.pop", "Array.shift"])
    for (const m of members(TAKEN_ELEMENTS)) expect(members(REBINDINGS)).toContain(m)
  })
})

describe("only the `unknown` carrier among opaque types lets a record derive `Repr, BEq` (T-P0-79, reviewer finding F4)", () => {
  const OTHER_OPAQUE = { k: "opaque", origin: { k: "lib", name: "Date" } } as TsirType
  const recordOf = (name: string, field: TsirType): TsirTypeDecl =>
    ({ k: "record", id: `t:p.ts#${name}`, name, fields: [{ name: "value", type: field, optional: false }, { name: "depth", type: { k: "num" }, optional: false }], exact: true }) as unknown as TsirTypeDecl
  const decls = new Map<string, TsirTypeDecl>([recordOf("Holder", UNKNOWN_TYPE), recordOf("Stamped", OTHER_OPAQUE)].map((d) => [d.id as string, d]))
  it.each([
    ["the carrier", UNKNOWN_TYPE, true],
    ["another opaque type", OTHER_OPAQUE, false],
    ["a holder record (a carrier field)", { k: "ref", decl: "t:p.ts#Holder" } as TsirType, true],
    ["a record with a non-carrier opaque field", { k: "ref", decl: "t:p.ts#Stamped" } as TsirType, false],
  ] as const)("%s → %s", (_what, type, ok) => {
    expect(derivable(type, decls)).toBe(ok)
  })
})
