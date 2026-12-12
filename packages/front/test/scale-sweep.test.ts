import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { programFlows, type SourceSpan, type TsirProgram } from "@ts-lean/tsir"
import { BUILTIN_FLOW_FACTS } from "@ts-lean/tsir/builtins"
import { extractProgram } from "../src/extract.ts"
import { MAX_SYNTAX_DEPTH } from "../src/nesting.ts"

/** T-CHK-16 (C09.14, C09.22): a size and shape sweep of the front. `extractProgram` and the flow walk under it return a
 * result or a located refusal on every input below, never a `RangeError: Maximum call stack size exceeded` and never a
 * `ts-lean internal error`. The inputs are generated here (linear generation, nothing committed in bulk):
 *
 *  - SIZE: modules of 1k, 5k and 20k functions (each calling the previous: the call graph is as deep as the module is
 *    wide), a 50k-element array literal, a 50k-field object literal, a 5k-member union, a call with 50k arguments, a 1 MB
 *    string, and a function with 600k `@ts-ignore` comments (the trust list of one module is longer than a call spread
 *    can carry: `push(...trust)` threw);
 *  - SHAPE: nesting 2,000 deep (parentheses, arrays, objects, lambdas, conditionals, `else if` ladders, call chains,
 *    sums, concatenations, generic types), which the loader refuses `TSL-E006` at the first node past the bound;
 *  - the bound itself: the deepest source below it is extracted and translated, the first one past it is refused;
 *  - ill-typed library arguments that used to reach `ts-lean internal error: array literal of non-array type`.
 *
 * Every case runs `extractProgram` on a project of its own and then `programFlows` on the result. */

const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i)
const repeat = (text: string, n: number): string => text.repeat(n)

interface Run {
  readonly program: TsirProgram
  readonly statuses: ReadonlyMap<string, string>
  readonly counts: ReadonlyMap<string, number>
  readonly typeErrors: readonly string[]
  readonly flows: "ok" | string
  readonly ms: number
}

async function run(source: string): Promise<Run> {
  const dir = mkdtempSync(join(tmpdir(), "tslean-scale-"))
  dirs.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "esnext", strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, module: "nodenext", moduleResolution: "nodenext", noEmit: true, types: [] }, include: ["./**/*.ts"] }))
  writeFileSync(join(dir, "index.ts"), source)
  const typeErrors: string[] = []
  const started = Date.now()
  const { program, outcomes } = await extractProgram(join(dir, "tsconfig.json"), {
    repoRoot: dir,
    onLoaded: (project) => {
      for (const error of project.errors) typeErrors.push(`${error.code} line ${error.span.line}`)
    },
  })
  let flows = "ok"
  try {
    programFlows(program, BUILTIN_FLOW_FACTS)
  } catch (error) {
    flows = String((error as Error).message)
  }
  const statuses = new Map<string, string>()
  const counts = new Map<string, number>()
  for (const o of outcomes) {
    const key = `${o.status}${o.codes.length === 0 ? "" : `:${o.codes.join(",")}`}`
    statuses.set(o.decl.split("#")[1] ?? o.decl, key)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return { program, statuses, counts, typeErrors, flows, ms: Date.now() - started }
}

/** The loader's refusal of a whole project (`TSL-E005`, `TSL-E006`): no modules, one located diagnostic. */
function loaderRefusal(r: Run): { readonly code: string; readonly span: SourceSpan; readonly message: string } | undefined {
  const d = r.program.diagnostics[0]
  return d === undefined || r.program.modules.length > 0 ? undefined : { code: d.code, span: d.span as SourceSpan, message: d.message }
}

/** A budget for one case: generous (the full gate runs under load), but a hang or a cubic blow-up still fails. */
const BUDGET_MS = 150_000

/** The most the extraction time of the 10,000-literal case may grow from n/4 to n declarations. Measured by T-P2-137
 * (its handoff has the table): linear 3.5 to 4.5 uninstrumented and 3.1 to 4.4 in front's Stryker sandbox; with
 * `namedRecordOf` back to a walk of every declaration per literal 5.6 to 6.8 and 11.1; with a checkpoint that copies
 * the mapper's tables 9.7 to 10.0 and 8.5. */
const LINEAR_GROWTH_BOUND = 5

// ---------------------------------------------------------------------------
// SIZE
// ---------------------------------------------------------------------------

const chainOfFunctions = (n: number): string => range(n).map((i) => (i === 0 ? "export const f0 = (n: number): number => n" : `export const f${i} = (n: number): number => f${i - 1}(n) + 1`)).join("\n")

describe("size: a wide module is a result (T-CHK-16)", () => {
  for (const n of [1_000, 5_000, 20_000]) {
    it(`${n} functions, each calling the previous one, are all extracted and walked`, async () => {
      const r = await run(chainOfFunctions(n))
      expect(r.typeErrors).toEqual([])
      expect(r.counts.get("extracted")).toBe(n)
      expect(r.flows).toBe("ok")
      expect(r.ms).toBeLessThan(BUDGET_MS)
    }, BUDGET_MS + 30_000)
  }

  it("a 50,000-element array literal is extracted and walked", async () => {
    const r = await run(`export const xs: ReadonlyArray<number> = [${range(50_000).join(",")}]\nexport const f = (): number => xs.length`)
    expect(r.typeErrors).toEqual([])
    expect([...r.counts.keys()]).toEqual(["extracted"])
    expect(r.flows).toBe("ok")
  }, BUDGET_MS)

  it("a 50,000-field object literal is extracted and walked (the slot lookup is indexed, not a scan per field)", async () => {
    const r = await run(`export const o = {${range(50_000).map((i) => `k${i}: ${i}`).join(",")}}\nexport const f = (): number => o.k1`)
    expect(r.typeErrors).toEqual([])
    expect([...r.counts.keys()]).toEqual(["extracted"])
    expect(r.flows).toBe("ok")
    expect(r.ms).toBeLessThan(BUDGET_MS)
  }, BUDGET_MS)

  // T-CHK-45 (C09.48): lowering is linear in the declarations of a module. Each top-level declaration is lowered under a
  // checkpoint of the type mapper; a checkpoint that copied the mapper's tables made N interfaces cost N x N entry copies
  // (20,000 interfaces took about 50 s). The budget is far below that and far above a linear run under load.
  it("20,000 interfaces in one module are extracted within 20 s (a checkpoint is a journal position, not a copy)", async () => {
    const n = 20_000
    const r = await run(range(n).map((i) => `export interface I${i} { readonly a${i}: number; readonly b: string }`).join("\n"))
    expect(r.typeErrors).toEqual([])
    expect([...r.counts]).toEqual([["typeOnly", n]])
    expect(r.flows).toBe("ok")
    expect(r.ms).toBeLessThan(20_000)
  }, BUDGET_MS)

  // Each object literal maps its type and checks its keys: the record of that shape, the record's slot names and the tag
  // fields of the unions it is a variant of are index lookups, not a walk of every declaration per literal.
  //
  // T-P2-137: the bound is a growth ratio measured in this process, n declarations against n/4. A wall-clock bound alone
  // failed in front's instrumented mutation dry run (21.6 s against about 7 s uninstrumented), and it caught the
  // regressions it guards only on a loaded machine. Instrumentation slows both runs alike, so the ratio holds there too.
  // n is 10,000 so that each run takes seconds (a ratio of short timings is noise), and a warm-up run at n/16 keeps the
  // JIT's and the checker's start-up cost out of the n/4 run. A load spike can only inflate one pair: when the first
  // pair is over a bound, a second pair is measured and the fastest run at each size decides (a lowering that is not
  // linear is over the bound in every pair). The absolute 20 s bound stays for the uninstrumented run; under Stryker
  // (`globalThis.__stryker__`, which its vitest setup defines) only the ratio applies.
  it("10,000 interfaces, each with an object literal of its record, are extracted in time linear in n (and within 20 s)", async () => {
    const n = 10_000
    const source = (size: number): string =>
      range(size)
        .map((i) => `export interface I${i} { readonly a${i}: number; readonly b: string }\nexport const v${i}: I${i} = { a${i}: ${i}, b: "s" }`)
        .join("\n")
    await run(source(n / 16))
    const quarters = [(await run(source(n / 4))).ms]
    const r = await run(source(n))
    expect(r.typeErrors).toEqual([])
    expect([...r.counts]).toEqual([["typeOnly", n], ["extracted", n]])
    expect(r.flows).toBe("ok")
    const fulls = [r.ms]
    const instrumented = "__stryker__" in globalThis
    if (r.ms / quarters[0]! >= LINEAR_GROWTH_BOUND || (!instrumented && r.ms >= 20_000)) {
      quarters.push((await run(source(n / 4))).ms)
      fulls.push((await run(source(n))).ms)
    }
    const full = Math.min(...fulls)
    const quarter = Math.min(...quarters)
    expect(full / quarter, `n/4: ${quarters.join(", ")} ms; n: ${fulls.join(", ")} ms`).toBeLessThan(LINEAR_GROWTH_BOUND)
    if (!instrumented) expect(full).toBeLessThan(20_000)
  }, BUDGET_MS)

  it("a union of 5,000 members is extracted", async () => {
    const r = await run(`export type U = ${range(5_000).map((i) => `"m${i}"`).join(" | ")}\nexport const f = (u: U): number => (u === "m1" ? 1 : 2)`)
    expect(r.typeErrors).toEqual([])
    expect(r.statuses.get("f")).toBe("extracted")
    expect(r.flows).toBe("ok")
  }, BUDGET_MS)

  it("a call with 50,000 arguments is a located refusal (a library spread form), not a crash", async () => {
    const r = await run(`export const g = (...xs: number[]): number => xs.length\nexport const f = (): number => g(${range(50_000).join(",")})`)
    expect(r.typeErrors).toEqual([])
    expect([...r.counts.keys()].every((k) => k === "extracted" || /^refused:TSL-E\d+$/.test(k))).toBe(true)
    expect(r.flows).toBe("ok")
  }, BUDGET_MS)

  it("a 1 MB string literal is extracted", async () => {
    const r = await run(`export const s = "${"a".repeat(1_000_000)}"\nexport const f = (): number => s.length`)
    expect(r.typeErrors).toEqual([])
    expect([...r.counts.keys()]).toEqual(["extracted"])
    expect(r.flows).toBe("ok")
  }, BUDGET_MS)

  it("600,000 @ts-ignore comments in one module are 600,000 assumptions (the trust list is appended in a loop, not spread into a call)", async () => {
    const r = await run(`export const f = (n: number): number => {\n${repeat("// @ts-ignore\n", 600_000)}return n\n}`)
    expect(r.typeErrors).toEqual([])
    expect(r.statuses.get("f")).toBe("extracted")
    const ignores = r.program.modules.flatMap((m) => m.assumptions).filter((a) => a.k === "tsIgnore")
    expect(ignores.length).toBe(600_000)
    expect(r.flows).toBe("ok")
  }, BUDGET_MS)
})

// ---------------------------------------------------------------------------
// SHAPE
// ---------------------------------------------------------------------------

const DEEP = 2_000
const shapes: ReadonlyArray<{ readonly name: string; readonly source: (n: number) => string }> = [
  { name: "parentheses", source: (n) => `export const f = (n: number): number => ${repeat("(", n)}n${repeat(")", n)}` },
  { name: "nested array literals", source: (n) => `export const f = (): unknown => ${repeat("[", n)}${repeat("]", n)}` },
  { name: "nested object literals", source: (n) => `export const f = (): unknown => ${repeat("{a: ", n)}1${repeat("}", n)}` },
  { name: "nested lambdas called at once", source: (n) => `export const f = (n: number): number => ${repeat("((x: number): number => ", n)}n${repeat(")(n)", n)}` },
  { name: "nested conditionals", source: (n) => `export const f = (n: number): number => ${range(n).map((i) => `n === ${i} ? ${i} : `).join("")}0` },
  { name: "an else-if ladder", source: (n) => `export const f = (n: number): number => { ${range(n).map((i) => `if (n === ${i}) { return ${i} } else `).join("")}{ return 0 } }` },
  { name: "a call chain", source: (n) => `export const f = (n: number): number => n${repeat(".valueOf()", n)}` },
  { name: "a left-nested sum", source: (n) => `export const f = (n: number): number => ${range(n).map(() => "n").join(" + ")}` },
  { name: "a left-nested string concatenation", source: (n) => `export const f = (s: string): string => ${range(n).map(() => "s").join(" + ")}` },
  { name: "nested generic types", source: (n) => `export const f = (x: ${repeat("ReadonlyArray<", n)}number${repeat(">", n)}): number => x.length` },
  { name: "nested blocks", source: (n) => `export const f = (n: number): number => { ${repeat("{ ", n)}${repeat("} ", n)} return n }` },
]

describe(`shape: nesting ${DEEP} deep is a located loader refusal, never a stack overflow (T-CHK-16)`, () => {
  for (const shape of shapes) {
    it(shape.name, async () => {
      const r = await run(shape.source(DEEP))
      expect(r.flows).toBe("ok")
      const refusal = loaderRefusal(r)
      expect(refusal?.code).toBe("TSL-E006")
      expect(refusal?.span.file).toBe("index.ts")
      expect(refusal?.span.line).toBeGreaterThanOrEqual(1)
      expect(refusal?.message).toContain(`${MAX_SYNTAX_DEPTH} levels`)
      expect(r.ms).toBeLessThan(BUDGET_MS)
    }, BUDGET_MS)
  }
})

describe("the bound: the deepest source below it is read, the first one past it is refused (T-CHK-16)", () => {
  it("is the 256 levels spec 008 states for TSL-E006", () => {
    expect(MAX_SYNTAX_DEPTH).toBe(256)
  })

  // A parenthesised body is `ParenthesizedExpression` x n below arrow (depth 4) and ends in the identifier at depth 5 + n.
  const parenDepth = (n: number): number => 5 + n
  it("n parentheses reaching exactly the bound are extracted and walked", async () => {
    const n = MAX_SYNTAX_DEPTH - 5
    expect(parenDepth(n)).toBe(MAX_SYNTAX_DEPTH)
    const r = await run(shapes[0]!.source(n))
    expect(r.statuses.get("f")).toBe("extracted")
    expect(r.flows).toBe("ok")
    expect(r.program.diagnostics.map((d) => d.code)).not.toContain("TSL-E006")
  })

  it("one more level is the loader refusal, located at the first node past the bound", async () => {
    const r = await run(shapes[0]!.source(MAX_SYNTAX_DEPTH - 4))
    expect(loaderRefusal(r)?.code).toBe("TSL-E006")
  })

  it("two branches past the bound: the refusal is located in the FIRST one in source order (reviewer)", async () => {
    const branch = (leaf: string): string => `${"(".repeat(MAX_SYNTAX_DEPTH + 4)}${leaf}${")".repeat(MAX_SYNTAX_DEPTH + 4)}`
    const source = `export const f = (): number[] => [${branch("1")}, ${branch("2")}]`
    const firstBranchEnd = source.indexOf("), (") + 1
    const refusal = loaderRefusal(await run(source))
    expect(refusal?.code).toBe("TSL-E006")
    expect(refusal?.span.line).toBe(1)
    expect(refusal?.span.column).toBeLessThanOrEqual(firstBranchEnd)
  })

  it("the refusal names the first file and counts the others", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tslean-scale-"))
    dirs.push(dir)
    writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "esnext", strict: true, module: "nodenext", moduleResolution: "nodenext", noEmit: true, types: [] }, include: ["./**/*.ts"] }))
    for (const name of ["a", "b", "c"]) writeFileSync(join(dir, `${name}.ts`), shapes[0]!.source(MAX_SYNTAX_DEPTH))
    const { program } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
    expect(program.diagnostics).toHaveLength(1)
    expect(program.diagnostics[0]!.code).toBe("TSL-E006")
    expect(program.diagnostics[0]!.message).toContain("2 more source files nest past it too")
    expect(program.diagnostics[0]!.span.file).toBe("a.ts")
    expect(program.diagnostics[0]!.message).toContain("at a.ts:")
  })
})

// ---------------------------------------------------------------------------
// Ill-typed library arguments (C09.14, the flows.ts crash)
// ---------------------------------------------------------------------------

describe("an array literal at a position that is no array is not an internal error (T-CHK-16, C09.14)", () => {
  const cases: ReadonlyArray<{ readonly name: string; readonly source: string }> = [
    { name: "Number.parseFloat([[\"a\", 1]])", source: `export const f = (): number => Number.parseFloat([["a", 1]])` },
    { name: "Math.abs([1])", source: `export const f = (): number => Math.abs([1])` },
    { name: "a spread item at a string parameter", source: `export const f = (xs: ReadonlyArray<string>): number => Number.parseFloat([...xs])` },
    { name: "a tuple literal longer than its tuple type", source: `export const f = (): readonly [number] => [1, 2]` },
    { name: "an array literal where a record is declared", source: `export interface R { readonly a: number }\nexport const f = (): R => [1, 2]` },
  ]
  for (const c of cases) {
    it(c.name, async () => {
      const r = await run(c.source)
      // The program is ill-typed: the loader reports the type error (the CLI refuses on it before any pass runs, T-PIPE-04)...
      expect(r.typeErrors.length).toBeGreaterThan(0)
      // ...and the entry point still returns, with a flow walk that does not throw.
      expect(r.flows).toBe("ok")
    }, BUDGET_MS)
  }
})
