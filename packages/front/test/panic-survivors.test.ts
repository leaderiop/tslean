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
import { sourceStack, stackOfNames } from "./support/whole-stack.ts"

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
  /** In each group of declarations, one answer of the checker is all that shows a write. */
  const DECIDING = "packages/front/test/fixtures/panic-trust-analysis/tsconfig.json"
  /** The same for the answers that show code which loads a file; such code can write everything, so it is a program of its own. */
  const LOADER = "packages/front/test/fixtures/panic-trust-loader/tsconfig.json"
  /** The name of the file that `import()` loads stands in a constant. */
  const BY_NAME = "packages/front/test/fixtures/panic-trust-loader/by-name/tsconfig.json"
  /** A failure at these two is caught in the analysis itself, and only a program that is refused for this one answer shows which way it is read (T-P6-618). */
  const DEBUGGER = "packages/front/test/fixtures/panic-trust-loader/debugger/tsconfig.json"
  const BASE_CLASS = "packages/front/test/fixtures/panic-trust-analysis/base-class/tsconfig.json"
  const loadOf = (tsconfig: string) => memoInTests(async () => {
    const extracted = await onKeptChecker(() => extractProgram(tsconfig, { repoRoot: root }))
    // The declarations the unmodelled state refuses (TSL-E244 / TSL-E217, and TSL-E248 for a debugger) are the analysis's own output: feed it every declaration as extracted.
    const outcomes = extracted.outcomes.map((o) => ({ decl: o.decl, status: (o.status === "refused" && !o.codes.some((c) => c === "TSL-E244" || c === "TSL-E217" || c === "TSL-E248") ? "refused" : "extracted") as "refused" | "extracted", ...(o.span === undefined ? {} : { span: o.span }) }))
    const lowered: ReadonlySet<string> = new Set(extracted.program.modules.map((m) => m.path))
    const present: ReadonlySet<string> = new Set([...presentDeclarations(extracted.program), ...outcomes.filter((o) => o.status === "extracted").map((o) => o.decl)])
    /** The lowered modules of the case: all of them, or two (`relevantModules` then follows the import edges). */
    const SUBSET: ReadonlySet<string> = new Set([...lowered].filter((rel) => /\/(clean|victim)\.ts$/.test(rel)))
    const bases = new Map<ReadonlySet<string>, readonly string[]>()
    const facts = { tsconfig, outcomes, lowered, present, SUBSET, bases }
    await inProject(facts, (loaded) => {
      for (const which of [lowered, SUBSET]) bases.set(which, analyse(loaded, facts, which, undefined, -1, throws(new Error("never"))).refusals)
    })
    return facts
  })
  interface Facts {
    readonly tsconfig: string
    readonly outcomes: readonly { readonly decl: string; readonly status: "refused" | "extracted" }[]
    readonly present: ReadonlySet<string>
  }
  const statements = loadOf(MODULE_STATEMENTS)
  const deciding = loadOf(DECIDING)
  const loader = loadOf(LOADER)
  const byName = loadOf(BY_NAME)
  const ofDebugger = loadOf(DEBUGGER)
  const baseClass = loadOf(BASE_CLASS)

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

  /** What stands in for one answer of the checker: `of` is what was asked about. */
  type Fault = (of: any) => unknown
  const throws = (error: Error): Fault => () => { throw error }

  /** Run the analysis with `fault` in place of the `n`-th (0-based) call of `method`; `n` -1 = no fault. Returns the refusals and whether it faulted. */
  function analyse(
    { adapter, program, sourceFiles }: Loaded,
    { outcomes, present }: Facts,
    which: ReadonlySet<string>,
    method: string | undefined,
    n: number,
    fault: Fault,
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
            return fault(args[0])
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
    for (const { bases: own, lowered: all } of [await deciding(), await loader(), await byName(), await ofDebugger(), await baseClass()]) expect(own.get(all)!.length).toBeGreaterThan(0)
  })

  const CASES = {
    "all modules": async () => { const facts = await statements(); return { facts, which: facts.lowered } },
    "two modules": async () => { const facts = await statements(); return { facts, which: facts.SUBSET } },
    "one answer decides": async () => { const facts = await deciding(); return { facts, which: facts.lowered } },
    "a loader": async () => { const facts = await loader(); return { facts, which: facts.lowered } },
    "a file named by a constant": async () => { const facts = await byName(); return { facts, which: facts.lowered } },
    "a debugger named by a constant": async () => { const facts = await ofDebugger(); return { facts, which: facts.lowered } },
    "a class that extends another": async () => { const facts = await baseClass(); return { facts, which: facts.lowered } },
  }
  type Case = keyof typeof CASES
  const [ALL, ONE, LOADS] = ["all modules", "one answer decides", "a loader"] as const
  /** The adapter queries that the analysis wraps in `certain` (the only reads that can raise a contained panic; the others are bare). */
  interface Asked {
    /** The empty answer, which an analysis that took no notice of the panic would go on with. */
    readonly nothing: Fault
    /** The case in which that answer loses a refusal, so that "never narrows" can fail there; or why no program has one. */
    readonly decides: Case | { readonly never: string }
  }
  const none: Fault = () => undefined
  const empty: Fault = () => []
  const ASKED: Readonly<Record<string, Asked>> = {
    symbolAt: { nothing: none, decides: ALL },
    // The adapter follows an alias as far as it can, and then answers with the alias.
    canonicalSymbol: { nothing: (symbol) => symbol, decides: ALL },
    typesAt: { nothing: (nodes: readonly unknown[]) => nodes.map(() => undefined), decides: ONE },
    declarationsOf: { nothing: empty, decides: ALL },
    sourceFileOf: { nothing: none, decides: ALL },
    primaryDeclaration: {
      nothing: none,
      decides: { never: "a name without a declaration is taken for no local one, and what is written to it or through it then counts as module state" },
    },
    shorthandValueSymbol: { nothing: none, decides: ONE },
    callSignatures: { nothing: empty, decides: ONE },
    constructSignatures: { nothing: empty, decides: ONE },
    unionParts: { nothing: empty, decides: LOADS },
    // The adapter itself answers `undefined` after a panic, and that is wide: a list of what is not known. No arguments at all would be narrow.
    typeArguments: { nothing: empty, decides: ONE },
    properties: { nothing: empty, decides: ONE },
    propertyNamed: { nothing: none, decides: LOADS },
    typeAt: { nothing: none, decides: LOADS },
    indexInfos: { nothing: empty, decides: ONE },
    resolvedSignature: { nothing: none, decides: { never: "a call whose function is not known is not one of the library, and may give out anything" } },
    typeOfSymbol: { nothing: none, decides: { never: "a value whose type is not known counts as one that holds an object" } },
  }

  /** Each time that the analysis of the case asks one of these queries, without a fault: the places in the sources that lead to the question, the nearest five. */
  const askedIn = new Map((Object.keys(CASES) as Case[]).map((label) => [label, memoInTests(async () => {
    const { facts, which } = await CASES[label]()
    const asked = new Map<string, string[]>()
    await inProject(facts, (loaded) => {
      const adapter = new Proxy(loaded.adapter, {
        get(target, property, receiver) {
          const value = Reflect.get(target, property, receiver)
          if (typeof property !== "string" || !(property in ASKED)) return value
          return (...args: unknown[]) => {
            const place = stackOfNames().split("\n").filter((line) => line.includes("/front/src/")).slice(0, 5).join("\n")
            const places = asked.get(property) ?? []
            asked.set(property, places)
            places.push(place)
            return (value as (...a: unknown[]) => unknown).apply(target, args)
          }
        },
      })
      analyse({ ...loaded, adapter }, facts, which, undefined, -1, none)
    })
    return asked
  })] as const))

  /** The answers that a row lets fail, one at a time: the first at each place, then others at equal distances over the whole run, 150 in all. The largest
   * case asks one query almost 4,000 times. Not tried: a later answer at a place that has had one, where it lies between two of those distances,
   * but for the one that is known to decide something (`deciding`).
   * All of them were tried by hand once (T-P6-618). */
  const tried = async (label: Case, method: string): Promise<readonly number[]> => {
    const places = (await askedIn.get(label)!()).get(method) ?? []
    const first = new Map<string, number>()
    for (const [n, place] of places.entries()) if (!first.has(place)) first.set(place, n)
    const others = Math.min(places.length, Math.max(0, 150 - first.size))
    return [...new Set([...first.values(), ...Array.from({ length: others }, (_, i) => Math.floor((i * places.length) / others))])]
  }

  it("each query that the analysis wraps in `certain` has a row", () => {
    const lines = readFileSync(`${root}/packages/front/src/lower/module-init.ts`, "utf8").split("\n").filter((line) => line.includes("certain("))
    // A query on the line after `certain(` would be missed.
    expect(lines.filter((line) => !/certain\(.*this\.adapter\.\w+\(/.test(line))).toEqual([])
    // The rest of such a line may ask bare queries too; none does today.
    const wrapped = lines.flatMap((line) => [...line.slice(line.indexOf("certain(")).matchAll(/this\.adapter\.(\w+)\(/g)].map(([, name]) => name!))
    expect(Object.keys(ASKED).sort()).toEqual([...new Set(wrapped)].sort())
  })

  /** Every declaration the unfaulted analysis refuses and this one does not (the code may name another root: a reader of an unreadable unit names
   * the first tainted unit). A refusal of a unit that is no declaration of the program (an enum) is a diagnostic only. */
  const lost = (base: readonly string[], refusals: readonly string[], { present }: Facts): string[] =>
    base.filter((refusal) => {
      const decl = refusal.slice(0, refusal.lastIndexOf(":"))
      return present.has(decl) && !refusals.some((candidate) => candidate.startsWith(`${decl}:`))
    })

  for (const [method, { nothing, decides }] of Object.entries(ASKED)) {
    const never = typeof decides === "string" ? undefined : decides.never
    /** Of `reads`, the first whose answer loses a refusal of the case when "nothing there" takes its place. */
    const narrowing = async (label: Case, reads: Iterable<number>): Promise<number | undefined> => {
      const { facts, which } = await CASES[label]()
      let found: number | undefined
      await inProject(facts, (loaded) => {
        for (const n of reads) {
          const { refusals, faulted } = analyse(loaded, facts, which, method, n, nothing)
          expect(faulted).toBe(true)
          if (lost(facts.bases.get(which)!, refusals, facts).length === 0) continue
          found = n
          return
        }
      })
      return found
    }
    /** In the case that decides, of all answers: which one it is depends on what is asked about, and not on the place alone. */
    const deciding = memoInTests(async () => (typeof decides === "string" ? await narrowing(decides, new Set([...(await tried(decides, method)), ...((await askedIn.get(decides)!()).get(method) ?? []).keys()])) : undefined))
    it(never === undefined ? `${decides}: "nothing there" as the answer of a ${method} read narrows the refusals, so the row below can fail` : `"nothing there" as the answer of a ${method} read narrows no refusal: ${never}`, async () => {
      if (never === undefined) expect(await deciding()).toBeDefined()
      else for (const label of Object.keys(CASES) as Case[]) expect(await narrowing(label, await tried(label, method)), label).toBeUndefined()
    }, 240_000)

    it(`a checker panic at each place of a ${method} read ${never === undefined ? "never narrows the refusals and " : ""}ends no analysis; a defect there is thrown`, async () => {
      let asked = 0
      for (const label of Object.keys(CASES) as Case[]) {
        const { facts, which } = await CASES[label]()
        const base = facts.bases.get(which)!
        const decidingRead = label === decides ? await deciding() : undefined
        const reads = new Set([...(await tried(label, method)), ...(decidingRead === undefined ? [] : [decidingRead])])
        asked += reads.size
        await inProject(facts, (loaded) => {
          for (const n of reads) {
            const { refusals, faulted } = analyse(loaded, facts, which, method, n, throws(new CheckerPanicError(method)))
            expect(faulted).toBe(true)
            expect(lost(base, refusals, facts), `${label}, ${method} #${n}: no longer refused`).toEqual([])
          }
          // A defect at each of them is thrown: a fault that was injected and did not come out as a TypeError was swallowed.
          for (const n of reads) {
            let thrown: unknown
            try {
              analyse(loaded, facts, which, method, n, throws(new TypeError("a defect of the analysis")))
            } catch (error) {
              thrown = error
            }
            expect(thrown, `${label}, ${method} #${n}: a defect was swallowed`).toBeInstanceOf(TypeError)
          }
        })
      }
      expect(asked, `no case asks ${method}`).toBeGreaterThan(0)
    }, 240_000)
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
