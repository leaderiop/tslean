import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { Assumption, TsirProgram } from "@ts-lean/tsir"
import { extractProgram, type ExtractResult } from "../src/extract.ts"
import { externalHandOffViolations } from "../src/ownership/external.ts"
import { effectRowContract, PORT_CONTRACT_NOTE, PORT_OPERATION_CONTRACT, portContractNote } from "../src/registry/effect.ts"

/** T-P6-72 (EL-COMP-007 §9 R-External, `TSL-E309`; EL-COMP-011 §5): a value handed to a port operation.
 *
 * The handler a Layer binds to a port is code whose body is not in the program. Its contract, that it neither writes
 * nor retains its arguments, is the Layer binding's ASSUMED one (`PORT_OPERATION_CONTRACT`): nothing holds the handler
 * to it, so the Effect adapter records it as an `external` assumption at every port operation call that hands an
 * operand a writable slot could be in, and R-External applies the contract only to a call that carries that record at
 * its own span. A function value of unknown body that is not a port operation call stays uncontracted. */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const DIR = "packages/front/test/fixtures/port-operation-contract"
const FILE = `${DIR}/input.ts`
let fixture: Promise<ExtractResult> | undefined
/** The fixture as the pipeline extracts it: every ownership finding refuses its declaration. */
const extracted = (): Promise<ExtractResult> => (fixture ??= extractProgram(`${DIR}/tsconfig.json`, { repoRoot: repositoryRoot() }))
const outcomeOf = (x: ExtractResult, name: string) => x.outcomes.find((o) => o.decl === `v:${FILE}#${name}`)
const SOURCE = readFileSync(join(repositoryRoot(), FILE), "utf8").split("\n")
/** The 1-based line of the first source line after `export const <name> ` (or the class member) that contains `text`. */
const lineOf = (anchor: string, text: string): number => {
  const start = SOURCE.findIndex((line) => line.includes(anchor))
  const index = SOURCE.findIndex((line, i) => i >= start && line.includes(text))
  if (start < 0 || index < 0) throw new Error(`no line with ${text} after ${anchor}`)
  return index + 1
}
// The other `external` assumptions are the function inputs' (T-P6-91): each port operation call has one as well.
const isPortContract = (a: Assumption): boolean => a.k === "external" && !/^a:(function-input|unwritten)\./.test(a.id)
const portContracts = (program: TsirProgram): Assumption[] => program.modules.flatMap((m) => m.assumptions.filter(isPortContract))
/** The program with its port-contract assumptions replaced by `edit` (dropped when it answers undefined). */
const withAssumptions = (program: TsirProgram, edit: (a: Assumption) => Assumption | undefined): TsirProgram => ({
  ...program,
  modules: program.modules.map((m) => ({
    ...m,
    assumptions: m.assumptions.flatMap((a) => {
      if (a.k !== "external") return [a]
      const edited = edit(a)
      return edited === undefined ? [] : [edited]
    }),
  })),
})
const violationDecls = (program: TsirProgram): string[] => [...new Set(externalHandOffViolations(program).map((v) => String(v.decl)))].sort()
const BOTH_OPS = "`Ledger.lookup` or `Store.lookup`"

describe("T-P6-72 the port operation's contract", () => {
  it("neither modifies nor captures a place, and is no Effect row's", () => {
    expect(PORT_OPERATION_CONTRACT).toEqual({ modifies: [], captures: [] })
    expect(effectRowContract("pkg:effect/Context#Service.op")).toBeUndefined()
    expect(portContractNote(["Store.lookup"]).startsWith(PORT_CONTRACT_NOTE)).toBe(true)
    expect(portContractNote(["Ledger.lookup", "Store.lookup"])).toContain(`the port operation ${BOTH_OPS} neither writes nor retains its arguments`)
  })
})

describe("T-P6-72 a value handed to a port operation (extraction, ownership applied)", () => {
  const KEPT = ["Ledger.lookup", "keptRecordToPort", "keptAccessorCall", "keptRecordAmongPrimitives", "keptPrimitivesToPort", "keptFunctionToPort"]
  it.each(KEPT)("%s is extracted", async (name) => {
    const x = await extracted()
    expect(outcomeOf(x, name), name).toMatchObject({ status: "extracted", codes: [] })
  })

  const REFUSED: ReadonlyArray<readonly [string, string]> = [
    ["refusedFunctionValue", "hands the parameter `query` to the function value `f`, whose body is not in the program"],
    ["refusedLocalFunctionValue", "hands the parameter `query` to the function value `g`, whose body is not in the program"],
    ["refusedEscapedOperation", "hands the parameter `query` to the function value `op`, whose body is not in the program"],
  ]
  it.each(REFUSED)("an uncontracted function value handed a writable record still refuses: %s (TSL-E309)", async (name, message) => {
    const x = await extracted()
    expect(outcomeOf(x, name), name).toMatchObject({ status: "refused", codes: ["TSL-E309"] })
    const found = x.program.diagnostics.filter((d) => d.category === "error" && d.code === "TSL-E309" && d.message.includes(`${name} ${message}`))
    expect(found, name).toHaveLength(1)
  })

  it("records the ASSUMED contract at exactly the port operation calls that hand a writable operand", async () => {
    const x = await extracted()
    const recorded = portContracts(x.program).map((a) => ({ file: a.span.file, line: a.span.line, note: a.note }))
    const note = portContractNote(["Ledger.lookup", "Store.lookup"])
    expect(recorded).toEqual([
      { file: FILE, line: lineOf("static readonly lookup", "l.lookup(query)"), note },
      { file: FILE, line: lineOf("export const keptRecordToPort", "store.lookup(query)"), note },
      { file: FILE, line: lineOf("export const keptRecordAmongPrimitives", "store.page(10, query)"), note: portContractNote(["Ledger.page", "Store.page"]) },
    ])
    // The ids are the lowering's own (`freshAssumption`): the register keys them.
    expect(portContracts(x.program).map((a) => a.id)).toEqual(["a:external.1", "a:external.2", "a:external.3"])
  })
})

describe("T-P6-72 R-External applies the port contract only where it is recorded (the extracted program, re-judged)", () => {
  const ACCEPTED = [`v:${FILE}#Ledger.lookup`, `v:${FILE}#keptRecordAmongPrimitives`, `v:${FILE}#keptRecordToPort`]

  it("accepts every extracted declaration as recorded", async () => {
    const x = await extracted()
    expect(externalHandOffViolations(x.program)).toEqual([])
  })

  it("refuses every port operation call once its record is gone: an uncontracted port operation stays TSL-E309", async () => {
    const x = await extracted()
    const program = withAssumptions(x.program, () => undefined)
    expect(violationDecls(program)).toEqual(ACCEPTED.slice().sort())
    for (const v of externalHandOffViolations(program)) {
      expect(v.code).toBe("TSL-E309")
      expect(v.message).toContain("to the external `pkg:effect/Context#Service.op`, whose contract declares no `modifies` clause")
    }
  })

  it.each([
    ["a record at another span", (a: Assumption): Assumption => ({ ...a, span: { ...a.span, start: a.span.start + 1 } })],
    ["a record ending elsewhere", (a: Assumption): Assumption => ({ ...a, span: { ...a.span, end: a.span.end + 1 } })],
    ["a record in another file", (a: Assumption): Assumption => ({ ...a, span: { ...a.span, file: `${a.span.file}.x` } })],
    ["a record of another kind", (a: Assumption): Assumption => ({ ...a, k: "cast" })],
    ["a record with another note", (a: Assumption): Assumption => ({ ...a, note: `x${a.note}` })],
  ])("does not take %s for the contract", async (_label, edit) => {
    const x = await extracted()
    expect(violationDecls(withAssumptions(x.program, edit))).toEqual(ACCEPTED.slice().sort())
  })

  it("a record covers its own call only", async () => {
    const x = await extracted()
    const first = portContracts(x.program)[0]!
    const program = withAssumptions(x.program, (a) => (a.id === first.id ? undefined : a))
    expect(violationDecls(program)).toEqual([`v:${FILE}#Ledger.lookup`])
  })
})

describe("T-P6-72 the corpus: SignatureHistory hands its query record to its port operation", () => {
  it("extracts SignatureHistory.signaturesFor and signatureCount, with the contract in the register", () => {
    const root = repositoryRoot()
    const manifest = JSON.parse(readFileSync(join(root, "fixtures/golden/tsir/manifest.json"), "utf8")) as { refused: ReadonlyArray<{ decl: string }> }
    const refused = manifest.refused.map((r) => r.decl)
    expect(refused).not.toContain("v:apps/signature-history.ts#SignatureHistory.signaturesFor")
    expect(refused).not.toContain("v:apps/signature-history.ts#signatureCount")
    const golden = JSON.parse(readFileSync(join(root, "fixtures/golden/tsir/apps__signature-history.tsir.json"), "utf8")) as { assumptions: Assumption[] }
    const contracts = golden.assumptions.filter(isPortContract)
    expect(contracts.map((a) => [a.id, a.span.line, a.note])).toEqual([["a:external.1", 41, portContractNote(["qadi/SignatureHistory.signaturesFor"])]])
  })
})
