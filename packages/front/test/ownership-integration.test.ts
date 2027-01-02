import { readFileSync, readdirSync, statSync } from "node:fs"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import { extractProgram, type ExtractResult } from "../src/extract.ts"
import { REALM_ASSUMPTIONS } from "../src/ownership/realm.ts"

/** T-P3-08: the ownership passes run inside `extractProgram`; a finding
 * refuses its declaration (outcome, located diagnostic, TSL-E217 closure),
 * the survivors carry their ownership facts, every module the realm
 * assumptions. R-Exact is enforced (T-P3-11), a first-position spread of a
 * declared record admitted under realm assumption 6 with a located reliance. */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const TSCONFIG = "packages/front/test/fixtures/ownership-integration/tsconfig.json"

const cache = new Map<string, Promise<ExtractResult>>()
function extracted(options: { keepReceiverMutation?: boolean } = {}): Promise<ExtractResult> {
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
    ["paramPush", "TSL-E301"],
    // T-P0-44: a write through a for-of binding over a parameter is the
    // parameter's interior (pending, not TSL-E300): the parameter passes refuse
    // it, the throwing `push` of a later iteration following an earlier write.
    ["viaLoopBinding", "TSL-E307"],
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

  // groupBuilder, the qadi group builder: its `existing.push(rest)` wrote the array read out of the map (TSL-E300 before
  // T-P2-31); the lowering now rewrites it as the `set` of the map it writes through, which the passes accept.
  it.each(["localPush", "localMapSet", "tempSpreadSort", "readSlice", "groupBuilder"])("control: the owned, unescaped %s is not refused by the passes", async (name) => {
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

describe("R-Exact is enforced; realm assumption 6 admits the first-position spread (T-P3-11)", () => {
  const REL = "packages/front/test/fixtures/ownership-integration/input.ts"

  it("the spread over a parameter is extracted and carries a located reliance on a:realm.6", async () => {
    const result = await extracted()
    expect(outcome(result, "spreadOfParam")).toEqual({ status: "extracted", codes: [] })
    expect(outcome(result, "spreadOfLiteral")).toEqual({ status: "extracted", codes: [] })
    const reliance = result.realmReliances.find((r) => r.decl === `v:${REL}#spreadOfParam`)
    expect(reliance).toMatchObject({ assumption: "a:realm.6", id: "a:realm.6.spreadOfParam.1", span: { file: REL } })
    expect(reliance?.span.line).toBeGreaterThan(1)
    // The module carries it as a `realm` assumption next to the module-wide a:realm.6.
    const module = result.program.modules.find((m) => m.path === REL)
    expect(module?.assumptions.find((a) => a.id === "a:realm.6.spreadOfParam.1")).toMatchObject({ k: "realm", span: reliance?.span })
    // The literal spread is exact: no reliance.
    expect(result.realmReliances.map((r) => r.decl)).not.toContain(`v:${REL}#spreadOfLiteral`)
  })

  it("a user of a relying declaration relies on it too, located at the call", async () => {
    const result = await extracted()
    expect(outcome(result, "usesSpreadOfParam")).toEqual({ status: "extracted", codes: [] })
    const [through] = result.realmReliances.filter((r) => r.decl === `v:${REL}#usesSpreadOfParam`)
    expect(through?.note).toContain(`through v:${REL}#spreadOfParam`)
    expect(result.realmReliances.map((r) => r.decl.split("#")[1]).sort()).toEqual(["spreadOfParam", "usesSpreadOfParam"])
  })

  it("reflection over a parameter refuses its declaration with a located TSL-E305, and its user with TSL-E217", async () => {
    const result = await extracted()
    expect(outcome(result, "keysOfBox")).toEqual({ status: "refused", codes: ["TSL-E305"] })
    expect(outcome(result, "usesKeysOfBox")).toEqual({ status: "refused", codes: ["TSL-E217"] })
    expect(located(result, "TSL-E305", "reflective operation on l:b")).toBeGreaterThan(1)
    expect(result.exactnessFindings.map((f) => f.decl.split("#")[1])).toEqual(["keysOfBox"])
  })

  it("enforcement has no switch: no source under packages/ or scripts/ names one", () => {
    const root = repositoryRoot()
    const users: string[] = []
    const scan = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        if (name === "node_modules" || name === ".lake" || name === ".git") continue
        const path = join(dir, name)
        if (statSync(path).isDirectory()) scan(path)
        else if (/\.(?:ts|mts|mjs|js)$/.test(name) && path !== fileURLToPath(import.meta.url) && readFileSync(path, "utf8").includes("enforceExactness")) users.push(path.slice(root.length + 1))
      }
    }
    for (const dir of ["packages", "scripts"]) scan(join(root, dir))
    expect(users).toEqual([])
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

  it("every module states the ten realm assumptions verbatim (spec 007 §10)", async () => {
    const result = await extracted()
    for (const module of result.program.modules) {
      const realm = module.assumptions.filter((a) => a.k === "realm" && /^a:realm\.\d+$/.test(a.id))
      expect(realm.map((a) => a.id)).toEqual(["a:realm.1", "a:realm.2", "a:realm.3", "a:realm.4", "a:realm.5", "a:realm.6", "a:realm.7", "a:realm.8", "a:realm.9", "a:realm.10"])
      expect(realm.map((a) => a.note)).toEqual([...REALM_ASSUMPTIONS])
      expect(realm.every((a) => a.span.file === module.path)).toBe(true)
      // Every other `realm` assumption is a per-declaration reliance on the first (T-P6-490; the entry that these share stands beside them, T-P6-574), the sixth, the seventh (T-P6-52) or the eighth (T-P6-54).
      const others = module.assumptions.filter((a) => a.k === "realm" && !/^a:realm\.\d+$/.test(a.id))
      expect(others.every((a) => (a.id === "a:realm.1.unshown" && a.note.startsWith("the source does not show ")) || (a.id.startsWith("a:realm.1.") && a.note.includes("which a place in a:realm.1.unshown could change")) || (a.id.startsWith("a:realm.6.") && a.note.includes("relies on realm assumption 6")) || (a.id.startsWith("a:realm.7.") && a.note.includes("relies on realm assumption 7")) || (a.id.startsWith("a:realm.8.") && a.note.includes("relies on realm assumption 8")))).toBe(true)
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
  it("no fixtures/apps declaration is refused by an ownership pass; two spreads rely on realm assumption 6, the questions about the kind of a value too, and seven places ask a library object of a caller", async () => {
    const result = await extractProgram("tsconfig.json", { repoRoot: resolve(repositoryRoot(), "fixtures") })
    const ownershipCodes = new Set(["TSL-E300", "TSL-E301", "TSL-E304", "TSL-E305", "TSL-E306", "TSL-E307"])
    // The explicit stacks of iterative-role-names were the last two (TSL-E304, their `Set<Role>` keyed by object
    // identity) until T-P0-75: the lowering drops the visited set of a last-in-first-out walk (spec 007 §5a).
    expect(result.outcomes.filter((o) => o.codes.some((c) => ownershipCodes.has(String(c)))).map((o) => [o.decl, o.codes])).toEqual([])
    // R-Exact is enforced and finds nothing (T-P3-08 found these two, H-12).
    expect(result.exactnessFindings).toEqual([])
    // The owner's decision (H-12 option b): the two spreads stay extracted, each with ONE located reliance on a:realm.6. So has each question about the
    // kind of a value that a caller gives (T-P6-843): `typeof` and `Array.isArray` of a union or a record, and a list or a dictionary that becomes an `unknown`.
    const at = (file: string, name: string, n: number, line: number, column: number, realm = 6) => [`v:apps/${file}.ts#${name}`, `a:realm.${realm}.${name}.${n}`, `apps/${file}.ts:${line}:${column}`]
    const spreads = [at("payment-service", "withStoredReceipt", 1, 77, 6), at("simplify-policy", "simplify", 1, 109, 12)]
    const relied = result.realmReliances.map((r) => [r.decl, r.id, `${r.span.file}:${r.span.line}:${r.span.column}`])
    expect(relied).toEqual([
      at("field-path-project", "project", 1, 130, 18), at("field-path-project", "projectRec", 1, 99, 24), at("field-path-project", "projectRec", 2, 99, 55),
      at("field-path-project", "projectRec", 3, 118, 28), at("field-path-project", "projectRec", 4, 120, 16), spreads[0],
      at("simplify-policy", "flattenAllOf", 1, 75, 29), at("simplify-policy", "flattenAnyOf", 1, 88, 29), spreads[1],
      at("simplify-policy", "simplify", 2, 116, 25), at("simplify-policy", "simplify", 3, 123, 25),
      at("unknown-questions", "forgotten", 1, 111, 117), at("unknown-questions", "plain", 1, 107, 79), at("unknown-questions", "plain", 2, 107, 106), at("unknown-questions", "stillPlain", 1, 108, 72),
      // A `Map` or an `Effect` that the verified code did not make (T-P6-846).
      at("class-service-port", "Directory.findUser", 1, 26, 46, 7), at("class-service-port", "lookupName", 1, 31, 18, 7), at("payment-port", "checkout", 1, 70, 17, 7),
      at("service-port", "activate", 1, 49, 18, 7), at("service-port", "activate", 2, 54, 21, 7),
      at("signature-history", "SignatureHistory.signaturesFor", 1, 41, 5, 7), at("signature-history", "signatureCount", 1, 86, 24, 7),
    ])
    const entries = result.program.modules.flatMap((m) => m.assumptions.filter((a) => a.id.startsWith("a:realm.6.")))
    expect(entries.map((a) => a.id).sort()).toEqual(relied.map(([, id]) => id!).filter((id) => id.startsWith("a:realm.6.")).sort())
    const isSpread = new Set(spreads.map(([, id]) => id))
    for (const a of entries) expect([a.id, a.note]).toEqual([a.id, expect.stringMatching(isSpread.has(a.id) ? /spread/ : /is decided by the static type| through v:/)])
  }, 120_000)
})
