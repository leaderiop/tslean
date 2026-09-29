import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { extractProgram, type ExtractResult } from "../src/extract.ts"
import { REALM_ASSUMPTIONS } from "../src/ownership/realm.ts"

/** T-P3-08: the ownership passes run inside `extractProgram`; a finding
 * refuses its declaration (outcome, located diagnostic, TSL-E217 closure),
 * the survivors carry their ownership facts, every module the realm
 * assumptions. R-Exact is computed and reported, enforced only on request. */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const TSCONFIG = "packages/front/test/fixtures/ownership-integration/tsconfig.json"

const cache = new Map<string, Promise<ExtractResult>>()
function extracted(options: { keepReceiverMutation?: boolean; enforceExactness?: boolean } = {}): Promise<ExtractResult> {
  const key = JSON.stringify(options)
  let result = cache.get(key)
  if (result === undefined) {
    result = extractProgram(TSCONFIG, { repoRoot: repositoryRoot(), ...options })
    cache.set(key, result)
  }
  return result
}

function outcome(result: ExtractResult, name: string): { readonly status: string; readonly codes: readonly string[] } {
  const found = result.outcomes.find((o) => o.decl.endsWith(`#${name}`))
  if (found === undefined) throw new Error(`no outcome for ${name}`)
  return { status: found.status, codes: found.codes.map(String) }
}

/** The error diagnostic of `code` naming `name`: located at the declaration
 * (line > 1), never at the placeholder the thrown-type rule used to push. */
function located(result: ExtractResult, code: string, name: string): number {
  const diagnostic = result.program.diagnostics.find((d) => d.category === "error" && d.code === code && d.message.includes(name))
  if (diagnostic === undefined) throw new Error(`no ${code} diagnostic for ${name}`)
  return diagnostic.span.line
}

const extractedNames = (result: ExtractResult): readonly string[] =>
  result.program.modules.flatMap((m) => [...m.functions.map((f) => f.name), ...m.constants.map((c) => c.name)])

describe("R-Identity, collection half, reaches the manifest (TSL-E304)", () => {
  it.each(["includesRecord", "indexOfRecord", "setOfRecords"])("%s is refused with a located TSL-E304", async (name) => {
    const result = await extracted()
    expect(outcome(result, name)).toEqual({ status: "refused", codes: ["TSL-E304"] })
    expect(located(result, "TSL-E304", name === "setOfRecords" ? "a Set of" : name === "includesRecord" ? "includes:" : "indexOf:")).toBeGreaterThan(1)
    expect(extractedNames(result)).not.toContain(name)
  })

  it("a user of a refused declaration is refused with TSL-E217", async () => {
    const result = await extracted()
    expect(outcome(result, "usesIncludesRecord")).toEqual({ status: "refused", codes: ["TSL-E217"] })
  })

  it.each(["includesString", "setOfStrings", "plain", "rebindParam", "rebindArrayParam"])("control: %s is extracted", async (name) => {
    const result = await extracted()
    expect(outcome(result, name)).toEqual({ status: "extracted", codes: [] })
  })
})

describe("a parameter rebinding is not a parameter mutation", () => {
  it("the effect summary of a function that only rebinds its parameters mutates none", async () => {
    const result = await extracted()
    for (const name of ["rebindParam", "rebindArrayParam"]) {
      const fn = result.program.modules.flatMap((m) => m.functions).find((f) => f.name === name)
      expect(fn?.effects.mutatesParams, name).toEqual([])
    }
  })
})

describe("R-LiveIteration does not blame a fresh temporary", () => {
  it("`[...ys].sort()` inside a for-of over xs is extracted", async () => {
    const result = await extracted()
    expect(outcome(result, "sortedCopyInLoop")).toEqual({ status: "extracted", codes: [] })
  })
})

describe("the mutation passes refuse through extraction (shapes kept with keepReceiverMutation)", () => {
  it.each([
    ["escapeThenPush", "TSL-E300"],
    ["liveIteration", "TSL-E306"],
    ["touch", "TSL-E301"],
    ["setThenCheck", "TSL-E307"],
  ] as const)("%s is refused with a located %s", async (name, code) => {
    const result = await extracted({ keepReceiverMutation: true })
    expect(outcome(result, name)).toEqual({ status: "refused", codes: [code] })
    expect(located(result, code, code === "TSL-E300" ? "l:out" : code === "TSL-E306" ? "l:a" : name)).toBeGreaterThan(1)
  })

  it("the caller of a refused callee is refused with TSL-E217", async () => {
    const result = await extracted({ keepReceiverMutation: true })
    expect(outcome(result, "callsSetThenCheck")).toEqual({ status: "refused", codes: ["TSL-E217"] })
  })

  it("control: the owned local builder moved out at the return is not refused by the passes", async () => {
    const result = await extracted({ keepReceiverMutation: true })
    expect(outcome(result, "localBuilder")).toEqual({ status: "extracted", codes: [] })
  })

  it("without the test-only option the lowering refuses the same shapes first (TSL-E313/E314)", async () => {
    const result = await extracted()
    expect(outcome(result, "escapeThenPush").codes).toEqual(["TSL-E313"])
    expect(outcome(result, "setThenCheck").codes).toEqual(["TSL-E314"])
  })
})

describe("with the lowering's TSL-E313/E314 off, the passes are the net (T-P0-47 probes)", () => {
  const RM = "packages/front/test/fixtures/receiver-mutation/tsconfig.json"
  let kept: Promise<ExtractResult> | undefined
  const keptResult = (): Promise<ExtractResult> => (kept ??= extractProgram(RM, { repoRoot: repositoryRoot(), keepReceiverMutation: true }))

  it.each([
    // the qadi group builder: the array read out of the map is written (another name holds it)
    ["groupBuilder", "TSL-E300"],
    ["paramPush", "TSL-E301"],
    ["viaLoopBinding", "TSL-E300"],
    ["interiorAliasField", "TSL-E300"],
    // T-P3-08 fixes: a non-primitive field read aliases the root's interior,
    ["interiorNested", "TSL-E300"],
    // and a module-level value written in place is shared by every caller.
    ["viaModuleConst", "TSL-E300"],
    ["pushedLength", "TSL-E300"],
  ] as const)("%s is refused by the passes with %s", async (name, code) => {
    const result = await keptResult()
    const found = result.outcomes.find((o) => o.decl.endsWith(`#${name}`))
    expect(found?.status).toBe("refused")
    expect(found?.codes.map(String)).toContain(code)
  })

  it.each(["localPush", "localMapSet", "tempSpreadSort", "readSlice"])("control: the owned, unescaped %s is not refused by the passes", async (name) => {
    const result = await keptResult()
    expect(result.outcomes.find((o) => o.decl.endsWith(`#${name}`))?.status).toBe("extracted")
  })
})

describe("thrown-type refusals go through the same post-lowering refusal", () => {
  it("a function throwing two types is a refused outcome with a located TSL-E240, and so is its caller", async () => {
    const result = await extracted()
    expect(outcome(result, "throwsTwo")).toEqual({ status: "refused", codes: ["TSL-E240"] })
    expect(outcome(result, "callsThrowsTwo").status).toBe("refused")
    expect(located(result, "TSL-E240", "throwsTwo")).toBeGreaterThan(1)
    expect(extractedNames(result)).not.toContain("callsThrowsTwo")
  })
})

describe("R-Exact is computed, not enforced unless asked (T-P3-11 gate)", () => {
  it("default: the spread over a parameter is extracted and reported", async () => {
    const result = await extracted()
    expect(outcome(result, "spreadOfParam")).toEqual({ status: "extracted", codes: [] })
    expect(result.exactnessFindings.map((f) => f.decl.split("#")[1])).toEqual(["spreadOfParam"])
  })

  it("enforceExactness: the same finding refuses its declaration; the literal spread stays", async () => {
    const result = await extracted({ enforceExactness: true })
    expect(outcome(result, "spreadOfParam")).toEqual({ status: "refused", codes: ["TSL-E305"] })
    expect(outcome(result, "spreadOfLiteral")).toEqual({ status: "extracted", codes: [] })
    expect(result.exactnessFindings.map((f) => f.decl.split("#")[1])).toEqual(["spreadOfParam"])
  })
})

describe("TSIR carries the ownership facts and the realm assumptions", () => {
  it("every extracted function has its facts (spec 007 §2), disjoint", async () => {
    const result = await extracted()
    const functions = result.program.modules.flatMap((m) => m.functions)
    expect(functions.length).toBeGreaterThan(0)
    for (const fn of functions) {
      const facts = fn.ownership
      expect(facts, fn.name).not.toBeNull()
      const all = [...(facts?.ownedLocals ?? []), ...(facts?.borrowedLocals ?? []), ...(facts?.escapingLocals ?? [])]
      expect(new Set(all).size, fn.name).toBe(all.length)
    }
    const plain = functions.find((f) => f.name === "plain")
    expect(plain?.ownership).toEqual({ ownedLocals: ["l:xs"], borrowedLocals: ["l:b"], escapingLocals: [] })
  })

  it("every module states the five realm assumptions verbatim (spec 007 §10)", async () => {
    const result = await extracted()
    for (const module of result.program.modules) {
      const realm = module.assumptions.filter((a) => a.k === "realm")
      expect(realm.map((a) => a.id)).toEqual(["a:realm.1", "a:realm.2", "a:realm.3", "a:realm.4", "a:realm.5"])
      expect(realm.map((a) => a.note)).toEqual([...REALM_ASSUMPTIONS])
      expect(realm.every((a) => a.span.file === module.path)).toBe(true)
    }
  })

  it("is deterministic", async () => {
    const first = await extractProgram(TSCONFIG, { repoRoot: repositoryRoot() })
    const second = await extractProgram(TSCONFIG, { repoRoot: repositoryRoot() })
    expect(first.program.contentHash).toBe(second.program.contentHash)
    expect(JSON.stringify(first.outcomes)).toBe(JSON.stringify(second.outcomes))
  })
})

describe("corpus census of the wired passes (fixtures/apps)", () => {
  it("no fixtures/apps declaration is refused by an ownership pass; R-Exact would refuse exactly two", async () => {
    const result = await extractProgram("tsconfig.json", { repoRoot: resolve(repositoryRoot(), "fixtures") })
    const ownershipCodes = new Set(["TSL-E300", "TSL-E301", "TSL-E304", "TSL-E305", "TSL-E306", "TSL-E307"])
    expect(result.outcomes.filter((o) => o.codes.some((c) => ownershipCodes.has(String(c)))).map((o) => o.decl)).toEqual([])
    // The owner's decision (T-P3-11): these are the only declarations enforcement refuses.
    expect(result.exactnessFindings.map((f) => f.decl)).toEqual(["v:apps/payment-service.ts#withStoredReceipt", "v:apps/simplify-policy.ts#simplify"])
  }, 120_000)
})
