import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"

/** T-P6-297: the presence of a key in a value of a union of records with no tag is the presence it has in Node. Each row runs the
 * fixture function in Node (this process imports the fixture) and becomes a `#guard` on the emitted Lean, through the real
 * compiler. A value that holds the key with `undefined` or `null` has no Lean value, and the function that builds it no
 * translation (`packages/front/test/nil-key-at-open-union.test.ts` has every form). */

const DIR = "packages/translate/test/fixtures/nil-key-at-open-union"
const REL = `${DIR}/input.ts`

type Row = readonly [fn: string, ...args: unknown[]]

const ROWS: readonly Row[] = [
  ...[{ a: 3 }, { b: "xyz" }, { a: 3, b: "xy" }].flatMap((u): Row[] => [["hasB", u], ["len", u]]),
  ["valued", "xyz"],
  ["valued", ""],
  ["every", { a: 3, b: "xy" }],
  ...["xyz", "", undefined].flatMap((b): Row[] => [["leftOut", 3, b], ["leftOutTest", 3, b], ["leftOutLen", false, b], ["leftOutLen", true, b], ["leftOutBesideText", b], ["present", b]]),
  ["overridden", "x"],
  ...["xyz", "", undefined].flatMap((b): Row[] => [["fieldBelow", b], ["fieldValue", b], ["elementBelow", b], ["elementAmong", b], ["updatedBelow", b, { u: { a: 1 } }], ["updatedBelow", b, { u: { b: "s" } }]]),
  ...["xyz", "", undefined].flatMap((b): Row[] => [["returnedBelow", b], ["pushedBelow", b]]),
]

/** What Node answers where the key is there without a value. */
const LOST: Readonly<Record<string, true | "throws">> = {
  lostLocal: true, lostLiteral: true, lostMaybe: true, lostNull: true, lostCast: true, lostElement: true, lostField: true, lostMerge: true, lostRead: "throws",
  lostSecondWriter: true, lostSecondElement: true,
}

interface Emitted {
  readonly mod: TsirModule
  readonly names: LeanNames
  readonly refused: readonly string[]
}

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, e: Emitted): string {
  if (type.k === "option") return v === undefined ? "none" : `(some ${term(v, type.some, e)})`
  const decl = type.k === "ref" ? e.mod.types.find((t) => t.id === type.decl) : undefined
  if (decl?.k === "alias") return term(v, decl.target, e)
  if (decl?.k === "record") {
    const fields = decl.fields.map((f) => `${f.name} := ${term((v as Record<string, unknown>)[f.name], f.optional && f.type.k !== "option" ? { k: "option", some: f.type, none: "undef" } : f.type, e)}`)
    return `({ ${fields.join(", ")} } : ${e.names.ref(decl.id, "record")})`
  }
  if (typeof v === "string") return `(TsLean.JsString.ofUnits #[${Array.from({ length: v.length }, (_, k) => v.charCodeAt(k)).join(", ")}])`
  if (typeof v === "number") return `(TsLean.JsNum.int (${v}))`
  if (typeof v === "boolean") return String(v)
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

let emitted: Promise<Emitted> | undefined
const fixture = (): Promise<Emitted> =>
  (emitted ??= extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO }).then(({ program, outcomes }) => {
    const mod = program.modules.find((m) => m.path === REL) as TsirModule
    const refused = outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted").map((o) => o.decl.slice(`v:${REL}#`.length))
    return { mod, names: leanNames(indexProgram([mod]), DEFAULT_LEAN_ROOT), refused }
  }))
const inNode = async (): Promise<Record<string, (...args: unknown[]) => unknown>> => (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: unknown[]) => unknown>

function guardFor([name, ...args]: Row, node: unknown, e: Emitted): string {
  const fn = e.mod.functions.find((f) => f.name === name)
  if (fn === undefined) throw new Error(`no function ${name}`)
  // A function is emitted at every type of errors, or at the program's own.
  const errors = moduleText(e.mod).some((text) => new RegExp(`\\bdef ${name} [^:]*ε`).test(text)) ? "(ε := Empty) " : ""
  const call = `(${name} ${errors}${fn.params.map((p, i) => term(args[i], p.type, e)).join(" ")})`
  return `-- ${name}(${args.map((x) => JSON.stringify(x)).join(", ")}): Node ${JSON.stringify(node)}\n#guard (match ${call}.run with | some (.ok v) => v == ${term(node, fn.result, e)} | _ => false)`
}

const probe = (e: Emitted, guards: readonly string[]): string => `${HEADER([e.mod])}\n${moduleText(e.mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`

describe("the keys of a value of a union of records with no tag are the keys it has in Node (T-P6-297)", () => {
  it("a function that would lose a key has no translation, and every other one has", async () => {
    const node = await inNode()
    for (const [name, answer] of Object.entries(LOST)) {
      if (answer === "throws") expect(() => node[name]!(), name).toThrow(TypeError)
      else expect(node[name]!(), name).toBe(answer)
    }
    const e = await fixture()
    expect([...e.refused].sort()).toEqual(Object.keys(LOST).sort())
    expect(new Set([...ROWS.map(([name]) => name), "beside", "pushed"])).toEqual(new Set(e.mod.functions.map((f) => f.name)))
  })

  it("every row of what is translated agrees with Node in the real Lean compiler", { timeout: 900000 }, async () => {
    const e = await fixture()
    const node = await inNode()
    const outcome = await lean(probe(e, ROWS.map((row) => guardFor(row, node[row[0]]!(...row.slice(1)), e))), { name: "NilKeyAtOpenUnionProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: the other answer is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const outcome = await lean(probe(e, [guardFor(["leftOutTest", 3, undefined], true, e)]), { name: "NilKeyAtOpenUnionControl" })
    expect(outcome.output).toContain("did not evaluate to `true`")
    expectRejected(outcome, FALSE_GUARD)
  })
})
