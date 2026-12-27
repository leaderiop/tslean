import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { beforeAll, describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { typeofCtorName } from "../src/typeof-unions.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-137: the value of `const <pattern>: T = e` flows into `T`, and each name is read from it at `T`. Every function
 * of the fixture is extracted with `noUncheckedIndexedAccess` on and off, translated, and `#guard`-evaluated in the real
 * Lean compiler against a fresh Node run of the same TypeScript (this process imports the fixture). */

const DIR = "packages/translate/test/fixtures/annotated-pattern"
const REL = `${DIR}/input.ts`
const CONFIGS = { on: `${DIR}/tsconfig.json`, off: `${DIR}/unchecked/tsconfig.json` } as const

type Fn = (...args: readonly unknown[]) => unknown

const NUMBERS = [[0], [3], [-2]]
const TEXTS = [[""], ["number"], ["t"]]
const PAIRS = [["", 0], ["number", 2], ["t", 3]]
const ROWS: Readonly<Record<string, readonly (readonly unknown[])[]>> = {
  missingField: NUMBERS,
  missingDefault: NUMBERS,
  presentField: NUMBERS,
  unionTest: TEXTS,
  unionKind: PAIRS.flatMap((p) => [[...p, true], [...p, false]]),
  unionValue: NUMBERS,
  recordMember: NUMBERS,
  textMember: TEXTS,
  optional: NUMBERS,
  arrayPattern: PAIRS,
  tuplePattern: PAIRS,
  nested: PAIRS,
  reassigned: PAIRS,
  loopHead: PAIRS,
}

/** The Lean term of a scalar at a scalar type or at the union `string | number`. */
function term(mod: TsirModule, type: TsirType, v: unknown): string {
  if (type.k === "ref") {
    const decl = mod.types.find((t) => t.id === type.decl)
    if (decl?.k !== "typeofUnion") throw new Error(`no Lean term at ${JSON.stringify(type)}`)
    const member = decl.members.find((m) => m.k === (typeof v === "string" ? "str" : "num"))!
    return `(${typeofCtorName(leanNames(indexProgram([mod]), DEFAULT_LEAN_ROOT), decl, typeof v as "string" | "number")} ${term(mod, member, v)})`
  }
  if (type.k === "num" && Number.isInteger(v)) return `(TsLean.JsNum.int (${v as number}))`
  if (type.k === "str" && typeof v === "string") return `(TsLean.JsString.ofString ${JSON.stringify(v)})`
  if (type.k === "bool" && typeof v === "boolean") return String(v)
  throw new Error(`no Lean term of ${String(v)} at ${type.k}`)
}

function guard(mod: TsirModule, name: string, row: readonly unknown[], value: unknown): string {
  const fn = mod.functions.find((f) => f.name === name)!
  const call = `(${name} (ε := Empty) ${fn.params.map((p, i) => term(mod, p.type, row[i])).join(" ")})`
  return `-- ${name}(${JSON.stringify(row)}): Node ${JSON.stringify(value)}\n#guard (match ${call}.run with | some (.ok v) => v == ${term(mod, fn.result, value)} | _ => false)`
}

const source = (mod: TsirModule, checks: readonly string[]): string =>
  [HEADER([mod]), moduleText(mod).join("\n"), `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...checks].join("\n")

describe.each(Object.entries(CONFIGS))("annotated destructuring declarations, `noUncheckedIndexedAccess` %s (T-P6-137)", (_flag, config) => {
  let mod: TsirModule
  beforeAll(async () => {
    mod = (await recorded(config)).program.modules.find((m) => m.path === REL)!
  }, 120000)

  it("every function is extracted and emitted, and has rows", () => {
    expect(mod.functions.map((f) => f.name).sort()).toEqual(Object.keys(ROWS).sort())
    const { declarations } = translate([mod])
    for (const f of mod.functions) expect(declarations.get(f.id), f.name).toMatchObject({ status: "emitted" })
  })

  it("every row agrees with Node", { timeout: 900000 }, async () => {
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    expect(exports.arrayPattern!("t", 3)).toBe("string number undefined")
    expect(exports.nested!("t", 3)).toBe("string 5 number")
    const guards = Object.entries(ROWS).flatMap(([name, rows]) => rows.map((row) => guard(mod, name, row, exports[name]!(...row))))
    const result = await lean(source(mod, guards))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard that asserts a wrong value is rejected by the same probe", { timeout: 900000 }, async () => {
    const result = await lean(source(mod, [guard(mod, "recordMember", [1], "string")]))
    expectRejected(result, FALSE_GUARD)
    expect(result.output).toContain("did not evaluate to `true`")
  })
})
