import { readFileSync } from "node:fs"
import { beforeEach, describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule } from "@ts-lean/tsir"
import { translate } from "../../translate/src/index.ts"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const DIR = "packages/front/test/fixtures/field-callee"
const REL = `${DIR}/input.ts`

/** T-CHK-42 (C09.45; D-09): a call whose callee is a property (or element) access reading a function-typed record
 * field (`h.run(n)`, `o.a.run(n)`, `h.run?.(n)`, `hs[0]?.run(n)`, `BOX.run(n)`, `h["run"](n)`) was refused `TSL-E213`
 * ("callee does not resolve to a local or a collected declaration"), the unresolved-identifier code, although nothing
 * is unresolved: the checker knows the callee is a field and knows its function type. TSIR has no call of a value (a
 * `call` names a declaration or a local, EL-COMP-005), so such a call is not lowered; it is now classified by its type
 * and refused `TSL-E214` (an expression form outside the verified subset), located at the callee, with a message that
 * says the callee reads a function-typed field and names the local form that extracts. The local form
 * (`const run = h.run; return run(n)`) is unchanged: extracted, a `call` of the local, and translated; its Node-vs-Lean
 * rows are `packages/translate/test/record-fn-field-error-type.test.ts` (T-OUT-11). A method member (`m.run(n)` for
 * `{ run(n: number): number }`) and a namespace member are not fields and keep `TSL-E213`. */
describe("T-CHK-42 a function-typed record field as a callee", () => {
  let outcomes!: Extraction["outcomes"], program!: Extraction["program"]
  let names!: string[]
  let FIELD!: string[]
  let LOCAL!: string[]
  beforeEach(async () => {
    ;({ outcomes, program } = await extractCached(`${DIR}/tsconfig.json`, repositoryRoot()))
    names = outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`)).map((o) => o.decl.slice(`v:${REL}#`.length))
    FIELD = names.filter((n) => n.startsWith("field"))
    LOCAL = names.filter((n) => n.startsWith("local") || n.startsWith("use"))
  })
  const outcomeOf = (name: string) => outcomes.find((o) => o.decl === `v:${REL}#${name}`)
  const source = readFileSync(`${repositoryRoot()}/${REL}`, "utf8").split("\n")
  const mod = (): TsirModule => program.modules.find((m) => m.path === REL)!

  it("the fixture holds the shapes the task names (a guard against an emptied fixture)", () => {
    expect(FIELD).toEqual(["fieldDirect", "fieldNested", "fieldOptional", "fieldOfElement", "fieldOfConstant", "fieldOfNestedConstant", "fieldElementAccess"])
    expect(LOCAL).toEqual(["localDirect", "localNested", "localOptional", "localOfElement", "localOfConstant", "useDirect", "useNested", "useOptionalPresent", "useOptionalAbsent", "useOfElement", "useOfEmpty"])
  })

  it("refuses every field-callee call TSL-E214 (not TSL-E213, which says the callee does not resolve)", () => {
    for (const name of FIELD) {
      expect(outcomeOf(name), name).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
    }
  })

  it("each refusal is located at the callee and says it reads a function-typed field, naming the local form", () => {
    const diagnostics = program.diagnostics.filter((d) => d.span.file === REL && d.code === "TSL-E214")
    expect(diagnostics).toHaveLength(FIELD.length)
    const callee: Record<string, string> = {
      fieldDirect: "h.run",
      fieldNested: "o.a.run",
      fieldOptional: "h.run",
      fieldOfElement: "hs[0]?.run",
      fieldOfConstant: "BOX.run",
      fieldOfNestedConstant: "OUTER.a.run",
      fieldElementAccess: 'h["run"]',
    }
    for (const name of FIELD) {
      const line = source.findIndex((l) => l.startsWith(`export const ${name} =`)) + 1
      const mine = diagnostics.filter((d) => d.span.line === line)
      expect(mine, name).toHaveLength(1)
      const d = mine[0]!
      const text = callee[name]!
      // located at the callee: the span starts where the callee's text starts on that line
      expect(source[line - 1]!.slice(d.span.column - 1).startsWith(text), `${name} at column ${d.span.column}`).toBe(true)
      expect(d.span.end - d.span.start, `${name}: the span is the callee, not the call`).toBe(text.length)
      expect(d.message, name).toContain(`callee ${text} reads a function-typed record field`)
      expect(d.message, name).toContain(`const f = ${text}`)
      expect(d.message, name).not.toContain("does not resolve")
    }
  })

  it("the local form is unchanged: extracted, and the call is a `call` of the local the field was read into", () => {
    for (const name of LOCAL) {
      expect(outcomeOf(name), name).toMatchObject({ status: "extracted" })
    }
    const calls = (name: string): TsirExpr[] => {
      const out: TsirExpr[] = []
      const walk = (n: unknown): void => {
        if (Array.isArray(n)) return void n.forEach(walk)
        if (typeof n !== "object" || n === null) return
        if ((n as { k?: unknown }).k === "call") out.push(n as TsirExpr)
        Object.values(n).forEach(walk)
      }
      walk(mod().functions.find((f) => f.name === name)!.body)
      return out
    }
    for (const name of ["localDirect", "localNested", "localOptional", "localOfElement", "localOfConstant"]) {
      const found = calls(name)
      expect(found, name).toHaveLength(1)
      expect(found[0], name).toMatchObject({ k: "call", callee: expect.stringMatching(/^l:run/) })
    }
  })

  it("the local form translates (the Lean emission of every control is emitted, none refused)", () => {
    const translation = translate([mod()])
    expect(translation.projectRefusals).toEqual([])
    for (const name of LOCAL) {
      expect(translation.declarations.get(`v:${REL}#${name}`)?.status, name).toBe("emitted")
    }
  })

  it("a callee that is not a field keeps its own refusal: a method and a namespace member TSL-E213, a getter TSL-E310", () => {
    expect(outcomeOf("methodCall")).toMatchObject({ status: "refused", codes: ["TSL-E213"] })
    expect(outcomeOf("namespaceCall")).toMatchObject({ status: "refused", codes: ["TSL-E213"] })
    expect(outcomeOf("getterCall")).toMatchObject({ status: "refused", codes: ["TSL-E310"] })
    const said = (name: string): readonly string[] => {
      const line = source.findIndex((l) => l.startsWith(`export const ${name} =`)) + 1
      return program.diagnostics.filter((d) => d.span.file === REL && d.span.line === line).map((d) => d.message.slice(d.message.indexOf(": ") + 2))
    }
    expect(said("methodCall")).toEqual([expect.stringMatching(/^a call of a method: `m\.run` /)])
    expect(said("namespaceCall")).toEqual(["callee does not resolve to a local or a collected declaration"])
  })

  it("a `Function`-typed field never reaches the classification: the declaration is refused for the `any` it yields (TSL-E100)", () => {
    expect(outcomeOf("untypedCall")).toMatchObject({ status: "refused", codes: ["TSL-E100"] })
  })
})
