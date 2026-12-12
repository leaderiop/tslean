import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { assertTypeValid, extractProgram, type ExtractResult } from "../src/extract.ts"

/** T-P3-07: the ownership corpus (`fixtures/ownership/`), the P3 gate's fixture set and the
 * regression net for P8's relaxations. One negative fixture per counterexample of spec 007, its
 * expected code in the file name, and one safe variant per rule. The test asserts the exact codes
 * of EVERY declaration of every fixture, in production extraction and with the test-only
 * `keepReceiverMutation` (the lowering's TSL-E313/TSL-E314 off, so the ownership passes are the
 * net, as in `ownership-integration.test.ts`).
 *
 * Coverage is read from the spec itself: every code of the §11 table must have a negative fixture
 * named after it, or a `NO_PRODUCER` row naming the fixture that holds its counterexample and the
 * code that refuses it today; and a positive fixture. */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const ROOT = repositoryRoot()
const CORPUS = "fixtures/ownership"
const TSCONFIG = `${CORPUS}/tsconfig.json`
const SPEC = "spec/components/007-ownership-tier1.md"

type Codes = readonly string[]
/** The codes of one declaration: `default` in production extraction, `kept` with
 * `keepReceiverMutation` (omitted: the same as `default`). */
interface Expect {
  readonly default: Codes
  readonly kept?: Codes
}

interface Fixture {
  /** The §11 codes whose rule this fixture exercises. */
  readonly rules: readonly string[]
  /** Every declaration that is NOT extracted with no codes (types are `typeOnly`). */
  readonly refused: Readonly<Record<string, Expect>>
}

const E217 = ["TSL-E217"]

const NEGATIVE: Readonly<Record<string, Fixture>> = {
  "E300-mutate-after-escape.ts": { rules: ["TSL-E300"], refused: { storeThenZero: { default: ["TSL-E314"], kept: ["TSL-E300"] } } },
  "E301-mutate-shared-param.ts": {
    rules: ["TSL-E301"],
    refused: { touch: { default: ["TSL-E314"], kept: ["TSL-E301"] }, aliasObserves: { default: E217 } },
  },
  "E302-callback-mutates-capture.ts": { rules: ["TSL-E302"], refused: { countItems: { default: ["TSL-E302"] } } },
  "E303-record-identity.ts": {
    rules: ["TSL-E303"],
    refused: { sameRef: { default: ["TSL-E303"] }, distinctLiterals: { default: ["TSL-E303"] } },
  },
  "E304-record-membership.ts": {
    rules: ["TSL-E304"],
    refused: { setOfTwins: { default: ["TSL-E304"] }, containsRecord: { default: ["TSL-E304"] } },
  },
  "E305-reflect-non-exact.ts": { rules: ["TSL-E305"], refused: { keyCount: { default: ["TSL-E305"] } } },
  "E306-live-iteration.ts": { rules: ["TSL-E306"], refused: { visits: { default: ["TSL-E313"], kept: ["TSL-E306"] } } },
  "E307-throw-after-mutation.ts": {
    rules: ["TSL-E307"],
    refused: { setThenCheck: { default: ["TSL-E314"], kept: ["TSL-E307"] }, callsSetThenCheck: { default: E217 } },
  },
  "E308-shared-across-await.ts": {
    rules: ["TSL-E308"],
    // The module-level `let` is itself refused (TSL-E231); its async users with TSL-E308.
    refused: { counter: { default: ["TSL-E231"] }, readsAcrossAwait: { default: ["TSL-E308"] }, writesAcrossAwait: { default: ["TSL-E308"] } },
  },
  "E243-uncontracted-external.ts": { rules: ["TSL-E309"], refused: { sink: { default: ["TSL-E243"] }, handOff: { default: E217 } } },
  "E310-accessor-member.ts": { rules: ["TSL-E310"], refused: { Reading: { default: ["TSL-E310"] }, readTwice: { default: ["TSL-E310"] } } },
  "E310-reflected-realm-operation.ts": {
    rules: ["TSL-E310"],
    refused: { redefined: { default: ["TSL-E310"] }, reflectRead: { default: ["TSL-E310"] } },
  },
  "E214-this-mutation.ts": { rules: ["TSL-E311"], refused: { bumper: { default: ["TSL-E214"] } } },
  "E313-readonly-is-not-frozen.ts": {
    rules: ["TSL-E312"],
    refused: { append: { default: ["TSL-E313"], kept: ["TSL-E300", "TSL-E301"] }, afterAppend: { default: E217 } },
  },
  "E313-local-builder-vanishes.ts": {
    rules: ["TSL-E313"],
    // `const view = groups` gives the map a second holder, so the write-back is not applied (spec 007 §4a): `e.push` stays
    // and the ownership passes also see it (TSL-E307).
    refused: { groupByHead: { default: ["TSL-E313"], kept: ["TSL-E300", "TSL-E307"] } },
  },
  "E314-interior-assignment.ts": { rules: ["TSL-E314"], refused: { aliasSees: { default: ["TSL-E314"], kept: ["TSL-E300"] } } },
}

/** Safe variants: every declaration extracted with no codes in both modes, except the ones the
 * ownership pass accepts while the lowering still refuses the write (listed, exact). */
const POSITIVE: Readonly<Record<string, Fixture>> = {
  "r-escape-rebuild.ts": { rules: ["TSL-E300"], refused: {} },
  "r-uniqueparam-fresh-or-borrowed.ts": {
    rules: ["TSL-E301"],
    refused: { touch: { default: ["TSL-E314"], kept: [] }, freshArgument: { default: E217, kept: [] } },
  },
  "r-capture-fold.ts": { rules: ["TSL-E302"], refused: {} },
  "r-identity-primitive.ts": { rules: ["TSL-E303", "TSL-E304"], refused: {} },
  "r-exact-literal.ts": { rules: ["TSL-E305"], refused: {} },
  "r-liveiteration-copy.ts": { rules: ["TSL-E306"], refused: {} },
  "r-throwpath-check-first.ts": { rules: ["TSL-E307"], refused: {} },
  "realm-await-parameter.ts": { rules: ["TSL-E308"], refused: {} },
  "r-external-modelled.ts": { rules: ["TSL-E309"], refused: {} },
  "realm-data-fields.ts": { rules: ["TSL-E310"], refused: {} },
  "this-free-record.ts": { rules: ["TSL-E311"], refused: {} },
  "borrowed-readonly-copy.ts": { rules: ["TSL-E312"], refused: {} },
  "r-receivermutation-fresh.ts": { rules: ["TSL-E313"], refused: {} },
  "r-interiorassignment-rebuild.ts": { rules: ["TSL-E314"], refused: {} },
}

/** §11 codes that no extraction pass emits over this corpus. Each counterexample is still refused, by the
 * code its negative fixture is named after. */
const NO_PRODUCER: Readonly<Record<string, { readonly fixture: string; readonly why: string }>> = {
  "TSL-E309": { fixture: "E243-uncontracted-external.ts", why: "R-External is produced since T-P3-10 (`external-and-callback-mutation.test.ts`), but the corpus project has no package: its counterexample's ambient external has no value (TSL-E243)" },
  "TSL-E311": { fixture: "E214-this-mutation.ts", why: "v0 admits no object-literal method, so `this` cannot be written (TSL-E214)" },
  "TSL-E312": { fixture: "E313-readonly-is-not-frozen.ts", why: "a write through a borrowed parameter is refused as a receiver mutation / R-Escape / R-UniqueParam" },
}

/** The codes of the §11 table of spec 007, in table order. */
function specCodes(): readonly string[] {
  const text = readFileSync(join(ROOT, SPEC), "utf8")
  const section = text.slice(text.indexOf("## 11. Diagnostics"), text.indexOf("## 12."))
  return [...section.matchAll(/^\| `(TSL-E3\d\d)` \|/gm)].map((m) => m[1] as string)
}

const corpusFiles = (kind: "negative" | "positive"): readonly string[] =>
  readdirSync(join(ROOT, CORPUS, kind)).filter((f) => f.endsWith(".ts")).sort()

const runs = new Map<boolean, Promise<ExtractResult>>()
function extracted(kept: boolean): Promise<ExtractResult> {
  let run = runs.get(kept)
  if (run === undefined) {
    // `assertTypeValid` throws on any TypeScript error (TSL-E001) before lowering: a type-invalid
    // fixture fails the whole corpus instead of being refused for the wrong reason.
    run = extractProgram(TSCONFIG, { repoRoot: ROOT, keepReceiverMutation: kept, onLoaded: assertTypeValid })
    runs.set(kept, run)
  }
  return run
}

/** name → codes of every outcome of one fixture module, `typeOnly` and `extracted` as `[]`. */
function outcomesOf(result: ExtractResult, path: string): ReadonlyMap<string, { readonly status: string; readonly codes: Codes }> {
  const prefix = `:${path}#`
  const found = new Map<string, { status: string; codes: Codes }>()
  for (const o of result.outcomes) {
    const at = o.decl.indexOf(prefix)
    if (at < 0) continue
    found.set(o.decl.slice(at + prefix.length), { status: o.status, codes: o.codes.map(String) })
  }
  return found
}

function assertExact(result: ExtractResult, kind: "negative" | "positive", file: string, fixture: Fixture, kept: boolean): void {
  const outcomes = outcomesOf(result, `${CORPUS}/${kind}/${file}`)
  expect(outcomes.size, `${file} has outcomes`).toBeGreaterThan(0)
  for (const name of Object.keys(fixture.refused)) expect(outcomes.has(name), `${file}#${name} is a declaration`).toBe(true)
  for (const [name, actual] of outcomes) {
    const expectation = fixture.refused[name]
    const codes = expectation === undefined ? [] : kept ? (expectation.kept ?? expectation.default) : expectation.default
    if (codes.length === 0) {
      expect(["extracted", "typeOnly"], `${file}#${name} (${kept ? "kept" : "default"}): ${actual.status} ${actual.codes.join(",")}`).toContain(actual.status)
      expect(actual.codes, `${file}#${name}`).toEqual([])
    } else {
      expect({ status: actual.status, codes: [...actual.codes].sort() }, `${file}#${name} (${kept ? "kept" : "default"})`).toEqual({
        status: "refused",
        codes: [...codes].sort(),
      })
    }
  }
}

describe("the corpus lists exactly the fixtures on disk", () => {
  it.each(["negative", "positive"] as const)("%s", (kind) => {
    expect(corpusFiles(kind)).toEqual(Object.keys(kind === "negative" ? NEGATIVE : POSITIVE).sort())
  })

  /** Pitfall of T-P3-07: a type-invalid fixture is refused for the wrong reason (TSL-E001). The
   * corpus has its own project (`fixtures/ownership/tsconfig.json`, extending `fixtures/tsconfig.json`)
   * so the verified `apps/` project does not grow. */
  it("every fixture is in the extracted, type-valid project", async () => {
    const result = await extracted(false)
    for (const kind of ["negative", "positive"] as const) {
      for (const file of corpusFiles(kind)) expect(outcomesOf(result, `${CORPUS}/${kind}/${file}`).size, file).toBeGreaterThan(0)
    }
  })
})

describe("every rule of spec 007 §11 has a negative and a positive fixture", () => {
  const codes = specCodes()

  it("the §11 table is read (TSL-E300 to TSL-E314)", () => {
    expect(codes).toEqual(Array.from({ length: 15 }, (_, i) => `TSL-E3${String(i).padStart(2, "0")}`))
  })

  it.each(codes)("%s", (code) => {
    const negatives = Object.entries(NEGATIVE).filter(([, f]) => f.rules.includes(code))
    const positives = Object.entries(POSITIVE).filter(([, f]) => f.rules.includes(code))
    expect(negatives.length, `${code}: negative fixtures`).toBeGreaterThan(0)
    expect(positives.length, `${code}: positive fixtures`).toBeGreaterThan(0)
    const exempt = NO_PRODUCER[code]
    if (exempt === undefined) {
      // A produced code names its negative fixtures, and each refuses with it in some mode.
      for (const [file, fixture] of negatives) {
        expect(file.startsWith(code.slice("TSL-".length)), `${file} is named after ${code}`).toBe(true)
        const all = Object.values(fixture.refused).flatMap((e) => [...e.default, ...(e.kept ?? [])])
        expect(all, `${file} expects ${code}`).toContain(code)
      }
    } else {
      expect(negatives.map(([file]) => file)).toEqual([exempt.fixture])
    }
  })

  it("a code with no producer is not emitted anywhere in the corpus", async () => {
    for (const kept of [false, true]) {
      const result = await extracted(kept)
      const emitted = new Set(result.outcomes.flatMap((o) => o.codes.map(String)))
      for (const code of Object.keys(NO_PRODUCER)) expect(emitted.has(code), `${code} (kept: ${kept})`).toBe(false)
    }
  })

  it("every negative fixture names a §11 code or its no-producer refusal", () => {
    for (const [file, fixture] of Object.entries(NEGATIVE)) {
      const code = `TSL-${file.slice(0, 4)}`
      const ownCode = fixture.rules.some((r) => NO_PRODUCER[r] === undefined)
      if (ownCode) expect(fixture.rules, file).toContain(code)
      else expect(Object.values(fixture.refused).flatMap((e) => e.default), file).toContain(code)
    }
  })
})

describe("negative fixtures are refused with the exact codes", () => {
  it.each(Object.keys(NEGATIVE))("%s (production extraction)", async (file) => {
    assertExact(await extracted(false), "negative", file, NEGATIVE[file] as Fixture, false)
  })
  it.each(Object.keys(NEGATIVE))("%s (keepReceiverMutation: the ownership passes)", async (file) => {
    assertExact(await extracted(true), "negative", file, NEGATIVE[file] as Fixture, true)
  })
})

describe("positive fixtures are extracted", () => {
  it.each(Object.keys(POSITIVE))("%s (production extraction)", async (file) => {
    assertExact(await extracted(false), "positive", file, POSITIVE[file] as Fixture, false)
  })
  it.each(Object.keys(POSITIVE))("%s (keepReceiverMutation: the ownership passes)", async (file) => {
    assertExact(await extracted(true), "positive", file, POSITIVE[file] as Fixture, true)
  })
})

describe("every negative fixture states the JS behaviour a naive translation gets wrong", () => {
  it.each(Object.keys(NEGATIVE))("%s", (file) => {
    const text = readFileSync(join(ROOT, CORPUS, "negative", file), "utf8")
    expect(text).toMatch(/^\/\*\*[\s\S]*?\bJS\b[\s\S]*?naive[\s\S]*?\*\//)
  })
})

/** The JS side of each comment, run in Node: the value the comment says JavaScript produces. */
describe("the stated JS behaviour holds in Node", () => {
  const load = (file: string): Promise<Record<string, unknown>> => import(`../../../${CORPUS}/negative/${file}`)
  const call = async (file: string, name: string, ...args: unknown[]): Promise<unknown> =>
    ((await load(file))[name] as (...a: unknown[]) => unknown)(...args)

  it("R-Escape: the stored element reads the later write", async () => {
    expect(((await call("E300-mutate-after-escape.ts", "storeThenZero")) as Array<{ timeout: number }>)[0]?.timeout).toBe(0)
  })
  it("R-UniqueParam: the alias observes the callee's write", async () => {
    expect(await call("E301-mutate-shared-param.ts", "aliasObserves")).toBe(5)
  })
  it("R-Capture: the callback writes the shared counter", async () => {
    expect(await call("E302-callback-mutates-capture.ts", "countItems", [1, 2, 3])).toBe(3)
  })
  it("R-Identity: equal literals are distinct, an alias is identical", async () => {
    expect(await call("E303-record-identity.ts", "distinctLiterals")).toBe(false)
    const a = { n: 1 }
    expect(await call("E303-record-identity.ts", "sameRef", a, a)).toBe(true)
  })
  it("R-Identity, collections: a Set and includes compare by reference", async () => {
    expect(await call("E304-record-membership.ts", "setOfTwins")).toBe(2)
    expect(await call("E304-record-membership.ts", "containsRecord", [{ id: "x" }], { id: "x" })).toBe(false)
  })
  it("R-Exact: an excess key is reflected", async () => {
    expect(await call("E305-reflect-non-exact.ts", "keyCount", { timeout: 1, debug: true })).toBe(2)
  })
  it("R-LiveIteration: the pushed elements are visited", async () => {
    expect(await call("E306-live-iteration.ts", "visits")).toBe(4)
  })
  it("R-ThrowPath: the write precedes the throw", async () => {
    // `setThenCheck` is module-private (its call sites are known); its caller throws after the write.
    await expect(call("E307-throw-after-mutation.ts", "callsSetThenCheck", -1)).rejects.toBe("negative")
    expect(await call("E307-throw-after-mutation.ts", "callsSetThenCheck", 2)).toBe(2)
  })
  it("realm 4: the module state is read after the await", async () => {
    expect(await call("E308-shared-across-await.ts", "writesAcrossAwait", 41)).toBe(42)
    expect(await call("E308-shared-across-await.ts", "readsAcrossAwait", 0)).toBe(43)
  })
  it("realm 1-2: defineProperty changes what a read returns", async () => {
    expect(await call("E310-reflected-realm-operation.ts", "redefined")).toBe(2)
  })
  it("realm 3: an accessor runs on every read", async () => {
    let reads = 0
    const reading = {
      get value(): number {
        reads += 1
        return reads
      },
    }
    expect(await call("E310-accessor-member.ts", "readTwice", reading)).toBe(3)
  })
  it("the borrowed-mutation rule: the cast write reaches the caller", async () => {
    expect(await call("E313-readonly-is-not-frozen.ts", "afterAppend")).toBe(4)
  })
  it("R-ReceiverMutation: the builder fills its map", async () => {
    const groups = (await call("E313-local-builder-vanishes.ts", "groupByHead", [["a", "x"], ["b", "y"], ["a", "z"]])) as Map<string, string[][]>
    expect([...groups.entries()]).toEqual([["a", [["x"], ["z"]]], ["b", [["y"]]]])
  })
  it("R-InteriorAssignment: the alias sees the field write", async () => {
    expect(await call("E314-interior-assignment.ts", "aliasSees")).toBe(2)
  })
  it("the this-mutation rule: the method writes the shared record", async () => {
    const { bumper } = (await load("E214-this-mutation.ts")) as { bumper: { n: number; bump(): void } }
    const alias = bumper
    const before = bumper.n
    bumper.bump()
    expect(alias.n).toBe(before + 1)
  })
})
