import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { typeofCtorName } from "../src/typeof-unions.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-P6-326: `s.match(r) ?? []` is the array of the match, or the empty one. Each row runs the fixture function in Node (this
 * process imports the fixture) and becomes a `#guard` on the emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/comments-and-checker-panic"
const REL = `${DIR}/input.ts`

interface Row {
  readonly fn: string
  readonly arg: unknown
}

const each = (fns: readonly string[], values: readonly unknown[]): Row[] => fns.flatMap((fn) => values.map((arg) => ({ fn, arg })))

const ROWS: readonly Row[] = [
  ...each(
    ["counted", "byOr", "firstMatch", "bound", "first", "captures", "looped", "destructured", "inField", "commented"],
    ["", "xyz", "a", "b", "xabxaa"],
  ),
  ...each(["each"], [[], ["", "aa", "b"]]),
  ...each(["written", "writtenNever"], [[], [1, 2]]),
  ...each(["optional"], [undefined, [], [1, 2]]),
  ...each(["besideText"], ["", "ab", [], ["a", "b", "c"]]),
]

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, mod: TsirModule, names: LeanNames): string {
  if (type.k === "option") return v === undefined || v === null ? "none" : `(some ${term(v, type.some, mod, names)})`
  if (type.k === "array") return `[${(v as readonly unknown[]).map((x) => term(x, type.elem, mod, names)).join(", ")}]`
  if (type.k === "num") return `(TsLean.JsNum.int (${v as number}))`
  if (type.k === "str") return `(TsLean.JsString.ofUnits #[${(v as string).split("").map((c) => c.charCodeAt(0)).join(", ")}])`
  const decl = type.k === "ref" ? mod.types.find((t) => t.id === type.decl) : undefined
  if (decl?.k === "typeofUnion") {
    const member = decl.members.find((m) => (m.k === "array") === Array.isArray(v))!
    return `(${typeofCtorName(names, decl, Array.isArray(v) ? "object" : "string")} ${term(v, member, mod, names)})`
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

describe("an empty list as the other value of an array (T-P6-326)", () => {
  it("every row agrees with Node in the real Lean compiler, and every function has a row", { timeout: 900000 }, async () => {
    const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
    expect(outcomes.filter((o) => o.decl.startsWith("v:") && o.status !== "extracted")).toEqual([])
    const mod = program.modules.find((m) => m.path === REL) as TsirModule
    const names = leanNames(indexProgram([mod]), DEFAULT_LEAN_ROOT)
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (arg: unknown) => unknown>
    expect(new Set(ROWS.map((row) => row.fn))).toEqual(new Set(mod.functions.map((f) => f.name)))
    // The headline facts are Node's: no match gives the empty list, and a capture that took no part is `undefined`.
    expect([exports["counted"]!("xyz"), exports["counted"]!("xabxaa"), exports["captures"]!("b")]).toEqual([0, 3, Object.assign(["b", undefined, "b"], { index: 0, input: "b", groups: undefined })])
    const text = moduleText(mod).join("\n")
    const guards = ROWS.map((row) => {
      const fn = mod.functions.find((f) => f.name === row.fn)!
      const node = exports[row.fn]!(row.arg)
      const error = new RegExp(`^def ${row.fn} \\{ε : Type\\}`, "m").test(text) ? "(ε := Empty) " : ""
      return `-- ${row.fn}(${JSON.stringify(row.arg)}) Node: ${JSON.stringify(node)}\n#guard (match (${row.fn} ${error}${term(row.arg, fn.params[0]!.type, mod, names)}).run with | some (.ok v) => v == ${term(node, fn.result, mod, names)} | _ => false)`
    })
    const outcome = await lean([HEADER([mod]), text, `open ${namespacePrefix(mod.path, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n"), { name: "CommentsAndCheckerPanicProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })
  it("a use that needs an array of strings is refused, as the same use with no empty list is", async () => {
    const { program } = await extractTypeValid(`${DIR}/tsconfig.refused.json`, { repoRoot: REPO })
    const outcomes = [...translate(program.modules).declarations.values()].filter((o) => o.kind === "function")
    expect(outcomes.map((o) => [o.id.split("#")[1], o.status === "refused" ? o.code : o.status]).toSorted()).toEqual(["alone", "kept", "lengths", "listed", "spread"].map((fn) => [fn, "TSL-E512"]))
  })
})
