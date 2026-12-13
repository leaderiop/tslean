import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { memoInTests, type StrykerNamespace } from "./support/extract-cache.ts"

/** T-P2-121: `memoInTests`, the memo the front tests read their extractions through once those moved from collection into the
 * tests. Stryker's namespace is a fake here (`globalThis.__stryker__` is never touched, so a mutation run of this file is
 * unaffected): `hit` stands for the instrumented code, which adds to the current test's hit counts, or to the static ones. */
interface Fake {
  activeMutant?: string | undefined
  currentTestId?: string | undefined
  mutantCoverage: { static: Record<string, number>; perTest: Record<string, Record<string, number> | undefined> }
}

const fake = (): Fake => ({ mutantCoverage: { static: {}, perTest: {} } })

/** What the instrumented code does when it reaches mutants `ids` (Stryker's `stryCov_9fa48`). */
function hit(ns: Fake, ...ids: string[]): void {
  const counts = ns.currentTestId === undefined ? ns.mutantCoverage.static : (ns.mutantCoverage.perTest[ns.currentTestId] ??= {})
  for (const id of ids) counts[id] = (counts[id] ?? 0) + 1
}

/** A computation that counts its runs and reaches mutants `ids` of `ns`. */
function counted(ns: Fake | undefined, ids: readonly string[], value = "v") {
  const runs = { n: 0 }
  const compute = async (): Promise<string> => {
    runs.n++
    await Promise.resolve()
    if (ns !== undefined) hit(ns, ...ids)
    return `${value}${runs.n}`
  }
  return { runs, compute }
}

describe("memoInTests outside a mutation run", () => {
  it("computes once and hands every later reader the same value", async () => {
    const { runs, compute } = counted(undefined, [])
    const read = memoInTests(compute, () => undefined)
    expect(await read()).toBe("v1")
    expect(await read()).toBe("v1")
    expect(runs.n).toBe(1)
  })

  it("does not keep a rejected computation: the next reader computes again", async () => {
    let n = 0
    const read = memoInTests(async () => {
      if (++n === 1) throw new Error("first fails")
      return n
    }, () => undefined)
    await expect(read()).rejects.toThrow("first fails")
    expect(await read()).toBe(2)
    expect(await read()).toBe(2)
  })

  it("defaults to Stryker's global namespace, which a plain test run does not have", async () => {
    const { runs, compute } = counted(undefined, [])
    const read = memoInTests(compute)
    await read()
    await read()
    expect(runs.n).toBe(1)
  })
})

describe("memoInTests in a mutant run: a value is reused only under the mutant it was computed under", () => {
  it("recomputes when the active mutant changes, and reuses it while it stays", async () => {
    const ns = fake()
    const { runs, compute } = counted(ns, [])
    const read = memoInTests(compute, () => ns)
    // The dry run (no mutant), then mutant 1 twice, then mutant 2, then no mutant again.
    expect(await read()).toBe("v1")
    ns.activeMutant = "1"
    expect(await read()).toBe("v2")
    expect(await read()).toBe("v2")
    ns.activeMutant = "2"
    expect(await read()).toBe("v3")
    ns.activeMutant = undefined
    expect(await read()).toBe("v4")
    expect(runs.n).toBe(4)
  })

  it("an older computation that fails after a newer one replaced it does not evict the newer one", async () => {
    const ns = fake()
    let fail!: (error: Error) => void
    let n = 0
    const read = memoInTests(() => {
      n++
      return n === 1 ? new Promise<string>((_, reject) => (fail = reject)) : Promise.resolve(`v${n}`)
    }, () => ns)
    ns.activeMutant = "1"
    const older = read()
    ns.activeMutant = "2"
    expect(await read()).toBe("v2")
    fail(new Error("mutant 1's computation failed"))
    await expect(older).rejects.toThrow("mutant 1's computation failed")
    expect(await read()).toBe("v2")
    expect(n).toBe(2)
  })
})

describe("memoInTests in the dry run: every reader covers what the computation reached", () => {
  it("records the mutants the computation reached against each later test that reads the value, and nothing else", async () => {
    const ns = fake()
    const { compute } = counted(ns, ["5", "6"])
    const read = memoInTests(compute, () => ns)
    ns.currentTestId = "t1"
    // t1 reached mutant 7 itself before it read the value: 7 is t1's own coverage, not the computation's.
    hit(ns, "7")
    await read()
    expect(ns.mutantCoverage.perTest["t1"]).toEqual({ "5": 1, "6": 1, "7": 1 })
    ns.currentTestId = "t2"
    await read()
    expect(ns.mutantCoverage.perTest["t2"]).toEqual({ "5": 1, "6": 1 })
    ns.currentTestId = "t3"
    await read()
    await read()
    expect(ns.mutantCoverage.perTest["t3"]).toEqual({ "5": 2, "6": 2 })
    // Nothing is static.
    expect(ns.mutantCoverage.static).toEqual({})
  })

  it("counts a mutant the computation reaches again, though the filling test had already reached it", async () => {
    const ns = fake()
    const { compute } = counted(ns, ["5"])
    const read = memoInTests(compute, () => ns)
    ns.currentTestId = "t1"
    hit(ns, "5")
    await read()
    ns.currentTestId = "t2"
    await read()
    expect(ns.mutantCoverage.perTest["t2"]).toEqual({ "5": 1 })
  })

  it("a computation run outside a test is static, and a reader in a test covers it too", async () => {
    const ns = fake()
    const { compute } = counted(ns, ["9"])
    const read = memoInTests(compute, () => ns)
    await read()
    expect(ns.mutantCoverage.static).toEqual({ "9": 1 })
    ns.currentTestId = "t1"
    await read()
    expect(ns.mutantCoverage.perTest["t1"]).toEqual({ "9": 1 })
  })

  it("a reader that asks while the computation is still running covers it once it settles", async () => {
    const ns = fake()
    const { runs, compute } = counted(ns, ["5"])
    const read = memoInTests(compute, () => ns)
    ns.currentTestId = "t1"
    const first = read()
    ns.currentTestId = "t2"
    const second = read()
    ns.currentTestId = "t1"
    expect(await first).toBe("v1")
    expect(await second).toBe("v1")
    expect(runs.n).toBe(1)
    expect(ns.mutantCoverage.perTest["t2"]).toEqual({ "5": 1 })
  })

  it("a reader outside a test adds nothing (a mutant run sets no current test; the static counts already hold the computation)", async () => {
    const ns = fake()
    ns.activeMutant = "3"
    const { compute } = counted(ns, ["5"])
    const read = memoInTests(compute, () => ns)
    await read()
    await read()
    expect(ns.mutantCoverage.static).toEqual({ "5": 1 })
    expect(ns.mutantCoverage.perTest).toEqual({})
  })
})

/** T-P2-121: front's test files extract inside their tests, never while vitest collects them and never in a `beforeAll`.
 * Code run outside a test is static coverage in Stryker's dry run, and a static mutant runs the whole suite: one such
 * extraction made most of front's mutants static (T-P2-102 row 1; nine files added after T-P2-102's census did it again).
 * A source scan, because the collection probe's CPU attribution misses files: an `async` `describe` body, a module-level
 * `(async () => { … })()`, an extraction awaited outside any async function (a top-level statement or loop), and a
 * `beforeAll` that extracts or lowers. */
describe("no front test file extracts while collected or in a beforeAll", () => {
  const TEST_DIR = decodeURIComponent(new URL(".", import.meta.url).pathname)
  const ASYNC_DESCRIBE = /^.*\bdescribe(?:\.\w+)*\(.*,\s*async\s*(?:\(\)|\w+)\s*=>.*$/gm
  const MODULE_IIFE = /^(?:export )?(?:void |(?:const|let|var) [^=\n]*= )\(async\b.*$/gm
  const BEFORE_ALL = /^[ \t]*beforeAll\([\s\S]*?^[ \t]*\}(?:,\s*[\d_]+)?\)[ \t]*$/gm
  const FRONT_WORK = /\b(?:extract|lower|translate)\w*\(/
  const FRONT_AWAIT = /\bawait\s+(?:extract|lower|translate|run)\w*\(/
  const indentOf = (line: string): number => line.length - line.trimStart().length

  const TOP_LEVEL_STATEMENT = /^(?:for|if|else|while|do|try|switch|const|let|var|await)\b|^\{/

  /** The lines that await front work outside any async function: the line, or the line that opens its outermost
   * enclosing block (by indentation), is a top-level statement and no line on the way declares `async`. Lines inside a
   * template literal (a script a test writes) are text, not code. */
  function topLevelAwaits(lines: readonly string[]): string[] {
    const found: string[] = []
    let backticks = 0
    lines.forEach((line, i) => {
      const inTemplate = backticks % 2 === 1
      backticks += (line.match(/(?<!\\)`/g) ?? []).length
      const at = line.search(FRONT_AWAIT)
      if (inTemplate || at < 0 || /\basync\b/.test(line.slice(0, at))) return
      let indent = indentOf(line)
      let outermost = line
      for (let j = i - 1; j >= 0 && indent > 0; j--) {
        const above = lines[j]!
        const text = above.trim()
        if (text === "" || text.startsWith("//") || text.startsWith("*") || text.startsWith("/*") || indentOf(above) >= indent) continue
        if (/\basync\b/.test(above)) return
        indent = indentOf(above)
        outermost = above
      }
      if (indent === 0 && TOP_LEVEL_STATEMENT.test(outermost.trim())) found.push(`top-level await: ${line.trim()}`)
    })
    return found
  }

  /** Every offending line or hook of `source`, as `<shape>: <first line>`. */
  function offences(source: string): string[] {
    const found: string[] = []
    for (const [name, pattern] of [["async describe", ASYNC_DESCRIBE], ["module-level async IIFE", MODULE_IIFE]] as const) {
      for (const match of source.matchAll(pattern)) found.push(`${name}: ${match[0].trim()}`)
    }
    found.push(...topLevelAwaits(source.split("\n")))
    for (const match of source.matchAll(BEFORE_ALL)) if (FRONT_WORK.test(match[0])) found.push(`beforeAll: ${match[0].split("\n")[0]!.trim()}`)
    return found
  }

  it("the scan finds each shape it looks for, and nothing in a test, a helper or a lazy memo", () => {
    expect(offences('describe("x", async () => {\n  const r = await extractProgram(a)\n})')).toEqual(['async describe: describe("x", async () => {'])
    expect(offences('describe.skip("x", async () => {\n  const r = await extractProgram(a)\n})')).toEqual(['async describe: describe.skip("x", async () => {'])
    expect(offences('describe.skipIf(off).sequential("x", async () => {\n  await extractProgram(a)\n})')).toEqual(['async describe: describe.skipIf(off).sequential("x", async () => {'])
    expect(offences("const extracted = (async () => {\n  return extractTypeValid(a)\n})()")).toEqual(["module-level async IIFE: const extracted = (async () => {"])
    expect(offences("const { outcomes } = await extractProgram(a)")).toEqual(["top-level await: const { outcomes } = await extractProgram(a)"])
    expect(offences("for (const t of TARGETS) {\n  // traced\n  const traced = await run(t)\n}")).toEqual(["top-level await: const traced = await run(t)"])
    expect(offences("for (const t of TARGETS) {\n// not an async function: a comment is not code\n  const traced = await run(t)\n}")).toEqual(["top-level await: const traced = await run(t)"])
    expect(offences("beforeAll(async () => {\n  on = await extract(true)\n}, 120000)")).toEqual(["beforeAll: beforeAll(async () => {"])
    expect(offences("beforeAll(() => {\n  dir = mkdtempSync(p)\n})")).toEqual([])
    expect(offences('describe("async callers", () => {\n  it(\n    "x",\n    async () => {\n      await extractProgram(a)\n    },\n  )\n})')).toEqual([])
    expect(offences("async function helper() {\n  return await extractProgram(a)\n}")).toEqual([])
    expect(offences("async function helper(): Promise<{\n  readonly n: number\n}> {\n  const r = await extractProgram(a)\n  return r\n}")).toEqual([])
    expect(offences("const outcomeOf = async (name: string) => (await extracted()).outcomes")).toEqual([])
    expect(offences("const script = `\nconst { program } = await extractProgram(dir)\n`")).toEqual([])
    expect(offences("function lazy() {\n  cached ??= (async () => {\n    return extractTypeValid(a)\n  })()\n  return cached\n}")).toEqual([])
  })

  it("every front test file extracts inside its tests", () => {
    const files = readdirSync(TEST_DIR).filter((name) => name.endsWith(".test.ts") && name !== "memo-in-tests.test.ts").sort()
    expect(files.length).toBeGreaterThan(100)
    const found = files.flatMap((name) => offences(readFileSync(join(TEST_DIR, name), "utf8")).map((offence) => `${name}: ${offence}`))
    expect(found).toEqual([])
  })
})
