import { readdirSync, readFileSync } from "node:fs"
import { afterAll, beforeEach, describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { moduleInitRefusals, presentDeclarations } from "../src/lower/module-init.ts"
import { CheckerPanicError, probeNativeReads } from "../src/tsapi.ts"
import type { CheckerAdapter } from "../src/tsapi.ts"
import { collectTypeDecls, createTypeMapContext } from "../src/types.ts"
import { withProject } from "../src/project.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { closeKeptChecker, onKeptChecker } from "./support/kept-checker.ts"
import { sourceStack } from "./support/whole-stack.ts"

/** T-CHK-13. A contained checker panic in the type-declaration collection refuses ONE declaration (`TSL-E241`, or `TSL-E218`
 * for the infinite literal) and keeps every other declaration of every module (C09.37); a service port the checker cannot
 * read is refused alone (the T-CHK-35 reviewer's `serviceTable` instance). The survivor attempts of the sweep live in
 * `lower-panic.test.ts` next to each site's pin. */
const root = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const FIXTURE = "packages/front/test/fixtures/panic-collect/tsconfig.json"
afterAll(closeKeptChecker)

interface Outcome {
  readonly outcomes: Readonly<Record<string, string>>
  readonly items: ReadonlyMap<string, string>
  readonly diagnostics: readonly { readonly code: string; readonly message: string; readonly file: string; readonly line: number }[]
  /** Where the probe threw. */
  readonly faults: readonly string[]
}

/** Extract the fixture; `fault` is asked before every contained read with the stack of the asker and returns whether to make that read panic. */
async function extract(fault?: (stack: string, index: number) => boolean, fixture: string = FIXTURE): Promise<Outcome> {
  const faults: string[] = []
  let index = 0
  probeNativeReads(
    fault === undefined
      ? undefined
      : () => {
          const stack = sourceStack()
          if (fault(stack, index++)) {
            faults.push((stack.split("\n").find((l) => /\/src\/(?!tsapi)/.test(l)) ?? "?").trim())
            throw new Error("injected checker panic")
          }
        },
  )
  try {
    const result = await onKeptChecker(() => extractProgram(fixture, { repoRoot: root }))
    const items = new Map<string, string>()
    for (const m of result.program.modules) for (const item of [...m.functions, ...m.constants, ...m.types]) items.set(item.id, JSON.stringify(item))
    return {
      outcomes: Object.fromEntries(result.outcomes.map((o) => [o.decl.split(`${fixture.replace(/tsconfig\.json$/, "")}`)[1]!, `${o.status}:${o.codes.join("+")}`])),
      items,
      diagnostics: result.program.diagnostics.map((d) => ({ code: d.code, message: d.message, file: d.span.file.split("/").pop()!, line: d.span.line })),
      faults,
    }
  } finally {
    probeNativeReads(undefined)
  }
}

/** The unfaulted extraction of the fixture, shared by the tests of the first two `describe`s (computed in the first test that reads it). */
const unfaulted = memoInTests(() => extract())

const inTypes = (stack: string): boolean => /\/src\/types(?:\.ts|\/[\w-]+\.ts):\d+/.test(stack.split("\n").slice(1).filter((l) => !l.includes("/src/tsapi.ts") && !l.includes("panic-survivors")).slice(0, 1).join(""))

/** A declaration named in `names` (by `file#name` ids) whose outcome and lowered items equal the unfaulted run's. */
function untouched(base: Outcome, faulty: Outcome, except: readonly string[]): string[] {
  const out: string[] = []
  for (const [decl, outcome] of Object.entries(base.outcomes)) {
    if (except.includes(decl)) continue
    if (faulty.outcomes[decl] !== outcome) out.push(`${decl}: ${outcome} -> ${faulty.outcomes[decl]}`)
  }
  for (const [id, text] of base.items) if (!except.some((e) => id.endsWith(`/${e}`)) && faulty.items.get(id) !== text) out.push(`${id}: lowered item differs`)
  return out
}

describe("a panic in the type collection refuses one declaration, not the project (T-CHK-13, C09.37)", () => {
  let base!: Outcome
  beforeEach(async () => {
    base = await unfaulted()
  })

  it("the unfaulted fixture is what the cases below assume (control)", () => {
    expect(base.outcomes["a.ts#f"]).toBe("extracted:")
    expect(base.outcomes["b.ts#g"]).toBe("extracted:")
    expect(base.outcomes["a.ts#P"]).toBe("typeOnly:")
    expect(base.outcomes["ports.ts#GoodPort"]).toBe("typeOnly:")
    expect(base.outcomes["ports.ts#GoodClass"]).toBe("typeOnly:")
  })

  it("the reproduction: a panic at the first contained read the type collection makes ends no module (before: the extraction threw)", async () => {
    let seen = false
    const faulty = await extract((stack) => {
      if (seen || !inTypes(stack)) return false
      seen = true
      return true
    })
    expect(faulty.faults).toHaveLength(1)
    // `g` of the other module, `f` of the same module, and the unrelated declarations are extracted as before.
    expect(faulty.outcomes["b.ts#g"]).toBe("extracted:")
    expect(faulty.outcomes["a.ts#f"]).toBe("extracted:")
    // The declaration the read belongs to (the first one collected, `P`) is the one refused, TSL-E241, located at it, naming the query.
    expect(faulty.outcomes["a.ts#P"]).toBe("refused:TSL-E241")
    const e241 = faulty.diagnostics.filter((d) => d.code === "TSL-E241")
    expect(e241.map((d) => `${d.file}:${d.line}`)).toEqual(["a.ts:2"])
    expect(e241[0]!.message).toContain("the checker panicked on `symbolAt`")
    expect(e241[0]!.message).toContain("P")
    // The one function that names `P` is refused with it (a reference to a set-aside declaration resolves to its refusal), not lowered around the hole.
    expect(faulty.outcomes["a.ts#useP"]).toBe("refused:TSL-E241")
    // Nothing else is lost: every other declaration keeps its outcome and its lowered item. `U` is `P | string`, whose union
    // is declared with `P` as its record member (T-P6-108), so that declaration goes with `P`.
    const lost = untouched(base, faulty, ["a.ts#P", "a.ts#U", "a.ts#StringOrP", "a.ts#useP"])
    expect(lost).toEqual([])
  })

  /** The n-th (1-based) declaration the collection reads the name symbol of: P, U, Q, Shape of `a.ts`, then `b.ts` and `ports.ts`. */
  const nthCollected = (n: number) => {
    let seen = 0
    return (stack: string): boolean => stack.includes("collectTypeDeclsOnce") && /at (?:Object\.)?symbolAt /.test(stack) && ++seen === n
  }

  it("the retry sets aside the declaration being collected, not an innocent neighbour: a panic at the third refuses `Q` alone", async () => {
    const faulty = await extract(nthCollected(3))
    expect(faulty.faults).toHaveLength(1)
    expect(faulty.outcomes["a.ts#Q"]).toBe("refused:TSL-E241")
    expect(faulty.diagnostics.filter((d) => d.code === "TSL-E241").map((d) => `${d.file}:${d.line}`)).toEqual(["a.ts:8"])
    // P and U (collected before it) and everything after are as before; nothing names Q.
    expect(untouched(base, faulty, ["a.ts#Q"])).toEqual([])
  })

  it("a type alias that is set aside takes its readers with it: `area(s: Shape)` is refused, not lowered around an inline union", async () => {
    const faulty = await extract(nthCollected(4))
    expect(faulty.outcomes["a.ts#Shape"]).toBe("refused:TSL-E241")
    expect(faulty.outcomes["a.ts#area"]).toBe("refused:TSL-E241")
    expect(base.outcomes["a.ts#area"]).toBe("extracted:")
    expect(untouched(base, faulty, ["a.ts#Shape", "a.ts#area", "a.ts#ShapeSq", "a.ts#ShapeCi", "a.ts#EnumCiSq"])).toEqual([])
    // No accepted function names a type the refused alias would have been inlined as.
    expect([...faulty.items.keys()].filter((id) => /Union(Sq|Ci)/.test(id) && !base.items.has(id))).toEqual([])
  })

  it("a recurring panic at one read site refuses the declarations that ask there and still ends no module", async () => {
    const faulty = await extract((stack) => inTypes(stack) && /symbolAt/.test(stack))
    expect(faulty.outcomes["b.ts#g"]).toBe("extracted:")
    expect(faulty.outcomes["a.ts#f"]).toBe("extracted:")
    expect(faulty.diagnostics.some((d) => d.code === "TSL-E241")).toBe(true)
  })
})

describe("a service port the checker cannot read is refused alone (T-CHK-35 reviewer, serviceTable)", () => {
  let base!: Outcome
  beforeEach(async () => {
    base = await unfaulted()
  })

  it("`Context.Service<1e999>`, `Context.Service<typeof K>` (K = 1e999) and the class form with a 1e999 shape are refused TSL-E218 and nothing else is", () => {
    expect(base.outcomes["ports.ts#InfiniteConst"]).toBe("refused:TSL-E218")
    expect(base.outcomes["ports.ts#InfiniteTypeof"]).toBe("refused:TSL-E218")
    expect(base.outcomes["ports.ts#InfiniteClass"]).toBe("refused:TSL-E218")
    // Before: the table threw out of `collectTypeDecls` with the collection's last declaration current, so an innocent declaration was set aside and every const that asked the table was refused.
    for (const innocent of ["ports.ts#Innocent", "ports.ts#GoodClass", "ports.ts#GoodPort", "ports.ts#Clock"]) expect(base.outcomes[innocent], innocent).toBe("typeOnly:")
    expect(base.outcomes["ports.ts#innocent"]).toBe("extracted:")
    expect(base.outcomes["a.ts#f"]).toBe("extracted:")
    expect(base.diagnostics.filter((d) => d.code === "TSL-E218" && d.file === "ports.ts").map((d) => d.line)).toEqual([11, 13, 14, 16])
    expect(base.diagnostics.filter((d) => d.code === "TSL-E241")).toEqual([])
  })

  it("a generic panic reading one port refuses that port TSL-E241 and no other declaration", async () => {
    // The first read the port table makes (the callee of `GoodPort`'s initializer, the first declaration whose initializer is a call).
    let seen = false
    const faulty = await extract((stack) => {
      if (seen || !stack.includes("constFormPort")) return false
      seen = true
      return true
    })
    expect(faulty.faults).toHaveLength(1)
    const refused = Object.entries(faulty.outcomes).filter(([decl, outcome]) => outcome.startsWith("refused:") && base.outcomes[decl] === "typeOnly:")
    expect(faulty.outcomes["ports.ts#GoodPort"]).toBe("refused:TSL-E241")
    expect(refused.map(([decl]) => decl)).toEqual(["ports.ts#GoodPort"])
    expect(untouched(base, faulty, ["ports.ts#GoodPort"])).toEqual([])
  })
})

describe("only a contained checker panic is set aside; a defect of the lowering is thrown (T-CHK-13)", () => {
  it("a TypeError out of the type collection is not swallowed into a refusal", async () => {
    await withProject({ repoRoot: root, tsconfig: FIXTURE }, ({ adapter, sourceFiles }) => {
      const file = sourceFiles.find((candidate) => candidate.fileName.endsWith("/panic-collect/a.ts"))!
      // A defect: an adapter method throws a TypeError (not a contained native panic, which `certain` turns into a CheckerPanicError).
      // Once, at the first declaration collected: a catcher that swallowed it would set the declaration aside and go on (and the later
      // declarations, which collect normally, would hide the swallow behind an ordinary result).
      let thrown = false
      const broken = new Proxy(adapter, {
        get(target, property, receiver) {
          if (property === "symbolName") {
            return (...args: Parameters<typeof adapter.symbolName>) => {
              if (!thrown) {
                thrown = true
                throw new TypeError("a defect of the collection")
              }
              return adapter.symbolName(...args)
            }
          }
          return Reflect.get(target, property, receiver)
        },
      })
      const ctx = createTypeMapContext({ adapter: broken, sourceFile: file, sourceFiles, repoRoot: root })
      expect(() => collectTypeDecls(ctx, [file])).toThrow(TypeError)
    })
  })

  it("control: the same collection over the unbroken adapter collects the declarations", async () => {
    await withProject({ repoRoot: root, tsconfig: FIXTURE }, ({ adapter, sourceFiles }) => {
      const file = sourceFiles.find((candidate) => candidate.fileName.endsWith("/panic-collect/a.ts"))!
      const ctx = createTypeMapContext({ adapter, sourceFile: file, sourceFiles, repoRoot: root })
      expect([...collectTypeDecls(ctx, [file]).keys()].some((id) => id.endsWith("#P"))).toBe(true)
    })
  })
})

/** The trust analysis (`module-init.ts`, reviewer T-CHK-13): a contained panic widens its reading, a defect is thrown. */
describe("the trust analysis reads a contained panic as the widest answer and throws a defect (T-CHK-13)", () => {
  const MODULE_STATEMENTS = "packages/front/test/fixtures/module-statements/tsconfig.json"
  /** Asks the queries that `module-statements` does not: a shorthand, a member of `globalThis`, an overloaded call. */
  const OTHER_QUESTIONS = "packages/front/test/fixtures/panic-trust-analysis/tsconfig.json"
  const loadOf = (tsconfig: string) => memoInTests(async () => {
    const extracted = await onKeptChecker(() => extractProgram(tsconfig, { repoRoot: root }))
    // The declarations the unmodelled state refuses (TSL-E244 / TSL-E217) are the analysis's own output: feed it every declaration as extracted.
    const outcomes = extracted.outcomes.map((o) => ({ decl: o.decl, status: (o.status === "refused" && !o.codes.some((c) => c === "TSL-E244" || c === "TSL-E217") ? "refused" : "extracted") as "refused" | "extracted", ...(o.span === undefined ? {} : { span: o.span }) }))
    const lowered: ReadonlySet<string> = new Set(extracted.program.modules.map((m) => m.path))
    const present: ReadonlySet<string> = new Set([...presentDeclarations(extracted.program), ...outcomes.filter((o) => o.status === "extracted").map((o) => o.decl)])
    /** The lowered modules of the case: all of them, or two (`relevantModules` then follows the import edges). */
    const SUBSET: ReadonlySet<string> = new Set([...lowered].filter((rel) => /\/(clean|victim)\.ts$/.test(rel)))
    const bases = new Map<ReadonlySet<string>, readonly string[]>()
    const facts = { tsconfig, outcomes, lowered, present, SUBSET, bases }
    await inProject(facts, (loaded) => {
      for (const which of [lowered, SUBSET]) bases.set(which, analyse(loaded, facts, which, undefined, -1, () => new Error("never")).refusals)
    })
    return facts
  })
  interface Facts {
    readonly tsconfig: string
    readonly outcomes: readonly { readonly decl: string; readonly status: "refused" | "extracted" }[]
    readonly present: ReadonlySet<string>
  }
  const statements = loadOf(MODULE_STATEMENTS)
  const otherQuestions = loadOf(OTHER_QUESTIONS)

  type Loaded = Parameters<Parameters<typeof withProject<void>>[1]>[0]
  /** One loaded project for a whole loop of faults. Each fault runs the analysis again over the same nodes, so an answer of the checker
   * about one node, symbol or type is asked once and remembered for the loop (T-P6-383): below the injection of the faults, which
   * counts every call as before. */
  const inProject = ({ tsconfig }: Facts, use: (loaded: Loaded) => void): Promise<void> => onKeptChecker(() => withProject({ repoRoot: root, tsconfig }, (loaded) => use({ ...loaded, adapter: remembering(loaded.adapter) })))
  function remembering(adapter: CheckerAdapter): CheckerAdapter {
    const answers = new Map<PropertyKey, (...args: readonly unknown[]) => unknown>()
    return new Proxy(adapter, {
      get(target, property, receiver) {
        const value = Reflect.get(target, property, receiver)
        if (typeof value !== "function") return value
        let answer = answers.get(property)
        if (answer === undefined) {
          const known = new Map<unknown, unknown>()
          answer = (...args) => {
            const [of] = args
            if (args.length !== 1 || typeof of !== "object") return (value as (...a: readonly unknown[]) => unknown).apply(target, [...args])
            if (!known.has(of)) known.set(of, (value as (a: unknown) => unknown).call(target, of))
            return known.get(of)
          }
          answers.set(property, answer)
        }
        return answer
      },
    })
  }

  /** Run the analysis with the `n`-th (0-based) call of `method` throwing `error`; `n` -1 = no fault. Returns the refusals and whether it faulted. */
  function analyse(
    { adapter, program, sourceFiles }: Loaded,
    { outcomes, present }: Facts,
    which: ReadonlySet<string>,
    method: string | undefined,
    n: number,
    error: () => Error,
  ): { readonly refusals: readonly string[]; readonly faulted: boolean } {
    let calls = 0
    let faulted = false
    const proxy = new Proxy(adapter, {
      get(target, property, receiver) {
        const value = Reflect.get(target, property, receiver)
        if (property !== method || typeof value !== "function") return value
        return (...args: unknown[]) => {
          if (calls++ === n) {
            faulted = true
            throw error()
          }
          return (value as (...a: unknown[]) => unknown).apply(target, args)
        }
      },
    }) as CheckerAdapter
    const { refusals } = moduleInitRefusals({ adapter: proxy, program, sourceFiles, repoRoot: root, lowered: which, absent: new Set(), outcomes }, present)
    return { refusals: refusals.map((r) => `${r.decl}:${r.code}`).sort(), faulted }
  }

  it("control: the unfaulted analysis refuses something in each case (the cases below compare against it)", async () => {
    const { bases, lowered, SUBSET } = await statements()
    expect(bases.get(lowered)!.length).toBeGreaterThan(0)
    expect(SUBSET.size).toBe(2)
    expect(bases.get(SUBSET)!.length).toBeGreaterThan(0)
    const other = await otherQuestions()
    expect(other.bases.get(other.lowered)!.length).toBeGreaterThan(0)
  })

  // The adapter queries that the analysis wraps in `certain` (the only reads that can raise a contained panic; the others are bare), and the cases that
  // ask each: a row for a case that never asks would compare nothing (T-P6-606).
  const CASES = {
    "all modules": async () => { const facts = await statements(); return { facts, which: facts.lowered } },
    "two modules": async () => { const facts = await statements(); return { facts, which: facts.SUBSET } },
    "the other questions": async () => { const facts = await otherQuestions(); return { facts, which: facts.lowered } },
  }
  const [ALL, TWO, OTHER] = ["all modules", "two modules", "the other questions"] as const
  const ASKED_IN: Readonly<Record<string, readonly (keyof typeof CASES)[]>> = {
    symbolAt: [ALL, TWO, OTHER],
    canonicalSymbol: [ALL, TWO, OTHER],
    typesAt: [ALL, TWO, OTHER],
    declarationsOf: [ALL, TWO, OTHER],
    sourceFileOf: [ALL, TWO, OTHER],
    primaryDeclaration: [ALL, TWO, OTHER],
    shorthandValueSymbol: [OTHER],
    callSignatures: [ALL, TWO, OTHER],
    constructSignatures: [ALL, TWO],
    unionParts: [ALL, OTHER],
    typeArguments: [ALL, OTHER],
    properties: [ALL, TWO, OTHER],
    propertyNamed: [OTHER],
    typeAt: [OTHER],
  }

  it("each query that the analysis wraps in `certain` has a case", () => {
    const source = readFileSync(`${root}/packages/front/src/lower/module-init.ts`, "utf8")
    const wrapped = [...source.matchAll(/certain\(.*/g)].flatMap(([line]) => [...line.matchAll(/this\.adapter\.(\w+)\(/g)].map(([, name]) => name!))
    // The rest of such a line may ask bare queries too; none does today.
    expect(Object.keys(ASKED_IN).sort()).toEqual([...new Set(wrapped)].sort())
  })

  for (const [method, cases] of Object.entries(ASKED_IN)) {
    for (const label of cases) {
      it(`${label}: a checker panic at any ${method} read never narrows the refusals and ends no analysis; a defect there is thrown`, async () => {
        const { facts, which } = await CASES[label]()
        const base = facts.bases.get(which)!
        await inProject(facts, (loaded) => {
          for (let n = 0; n < 400; n++) {
            const { refusals, faulted } = analyse(loaded, facts, which, method, n, () => new CheckerPanicError(method))
            if (n === 0) expect(faulted, `the analysis of this case asks no ${method}`).toBe(true)
            if (!faulted) break
            // Every declaration the unfaulted analysis refuses is still refused (the code may name another root: a reader of an unreadable
            // unit names the first tainted unit). A refusal of a unit that is no declaration of the program (an enum) is a diagnostic only.
            for (const refusal of base) {
              const decl = refusal.slice(0, refusal.lastIndexOf(":"))
              if (!facts.present.has(decl)) continue
              expect(refusals.some((candidate) => candidate.startsWith(`${decl}:`)), `${method} #${n}: ${refusal} is no longer refused`).toBe(true)
            }
          }
          // A defect at ANY read is thrown: a fault that was injected and did not come out as a TypeError was swallowed.
          for (let n = 0; n < 400; n++) {
            let faulted = false
            let thrown: unknown
            try {
              faulted = analyse(loaded, facts, which, method, n, () => new TypeError("a defect of the analysis")).faulted
            } catch (error) {
              thrown = error
              faulted = true
            }
            if (!faulted) break
            expect(thrown, `${method} #${n}: a defect was swallowed`).toBeInstanceOf(TypeError)
          }
        })
      }, 240_000)
    }
  }
})

describe("a set-aside enum refuses its members as a refused enum does (T-CHK-47, C09.50)", () => {
  const SURVIVORS = "packages/front/test/fixtures/panic-survivors/tsconfig.json"
  const loadBase = memoInTests(() => extract(undefined, SURVIVORS))
  let base!: Outcome
  beforeEach(async () => {
    base = await loadBase()
  })
  // The pass-3 read of an enum member's initializer; found by its text in the type mapper's modules (`types.ts` and
  // `types/*.ts`, T-P0-80), so the test follows the line when it moves.
  const PASS3 = "const initType = certain(() => ctx.adapter.typeAt(initializer))"
  const mapperFiles = ["types.ts", ...readdirSync(`${root}/packages/front/src/types`).filter((f) => f.endsWith(".ts")).map((f) => `types/${f}`)]
  const pass3File = mapperFiles.find((f) => readFileSync(`${root}/packages/front/src/${f}`, "utf8").includes(PASS3)) ?? "types.ts"
  const pass3 = readFileSync(`${root}/packages/front/src/${pass3File}`, "utf8").split("\n").findIndex((line) => line.includes(PASS3)) + 1
  const asker = (stack: string): string =>
    stack.split("\n").slice(1).find((l) => /\/src\//.test(l) && !l.includes("/src/tsapi.ts")) ?? ""

  it("the default path: a member union, a member and a member beside a literal of a refused enum are TSL-E114", () => {
    expect(pass3).toBeGreaterThan(0)
    expect(base.outcomes["input.ts#idMixed"]).toBe("refused:TSL-E114")
    expect(base.outcomes["input.ts#idMixedA"]).toBe("refused:TSL-E114")
    expect(base.outcomes["input.ts#idMixedOr"]).toBe("refused:TSL-E114")
  })

  it("a panic at the enum's initializer read sets `Mixed` aside, and `Mixed.A | Mixed.B`, `Mixed.A` and `Mixed.A | \"z\"` stay TSL-E114, never the bare string literals", async () => {
    const faulty = await extract((stack) => new RegExp(`/src/${pass3File.replace(".", "\\.")}:${pass3}:`).test(asker(stack)), SURVIVORS)
    expect(faulty.faults.length).toBeGreaterThan(0)
    expect(faulty.diagnostics.some((d) => d.code === "TSL-E241" && d.message.includes("Mixed"))).toBe(true)
    expect(faulty.outcomes["input.ts#idMixed"]).toBe("refused:TSL-E114")
    expect(faulty.outcomes["input.ts#idMixedA"]).toBe("refused:TSL-E114")
    expect(faulty.outcomes["input.ts#idMixedOr"]).toBe("refused:TSL-E114")
    // Nothing the default path refuses is accepted.
    const accepted = Object.entries(base.outcomes).filter(([decl, outcome]) => outcome.startsWith("refused") && faulty.outcomes[decl] === "extracted:")
    expect(accepted).toEqual([])
  })
})
