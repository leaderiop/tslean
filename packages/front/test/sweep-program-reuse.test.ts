import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { withProject } from "../src/project.ts"
import { closeKeptChecker, counts, keptProcess, onKeptChecker } from "./support/kept-checker.ts"
import { FIXTURES, differences, nameOf, removeMaterializedProjects, run } from "./support/lower-panic-sweep.ts"
import { sourceStack, stackOfNames, wholeStack } from "./support/whole-stack.ts"

/** T-P6-383: the panic sweeps open one project once per injected panic, in one checker process. What a run gives is what it gives in a
 * process of its own. These tests compare some runs; `PANIC_COMPARE=<file>` on the `lower-panic` files compares every pick of the sweep. */
const REPO = resolve(import.meta.dirname, "../../..")
const FIXTURE = "packages/front/test/fixtures/panic-collect/tsconfig.json"
const OTHER = "packages/front/test/fixtures/panic-survivors/tsconfig.json"
removeMaterializedProjects()

let dir = ""
let started = 0
beforeEach(() => {
  closeKeptChecker()
  started = counts.started
  dir = mkdtempSync(join(tmpdir(), "tslean-reuse-"))
  writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true, noEmit: true, types: [] }, files: ["index.ts"] }))
  writeFileSync(join(dir, "index.ts"), "export const x: number = 1\n")
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))
afterAll(closeKeptChecker)

describe("a run in the kept checker process gives what it gives in a process of its own", () => {
  it.each(["panic-collect", "panic-packages/rest"])("%s, for panics spread over its reads, once and recurring", async (name) => {
    const target = FIXTURES.find((candidate) => nameOf(candidate) === name)!
    const { calls } = await run(target, undefined, true)
    expect(calls).toBeGreaterThan(100)
    let changed = 0
    const plain = await run(target, undefined)
    for (const [k, sticky] of [[0, true], [1, false], [2, true], [3, false]] as const) {
      const at = Math.floor(((k + 0.5) * calls) / 4)
      const { opened } = counts
      const own = await run(target, at, false, sticky, "own")
      expect(counts.opened).toBe(opened)
      expect(differences(await run(target, at, false, sticky), own), `read ${at}`).toEqual([])
      if (own.program !== plain.program) changed++
    }
    // A panic that refuses something leaves nothing for the next run.
    expect(changed).toBeGreaterThan(0)
    expect(differences(await run(target, undefined), plain)).toEqual([])
    expect(differences(await run(target, undefined, false, false, "own"), plain)).toEqual([])
    expect(counts.started - started).toBe(1)
  }, 120_000)

  it("a recurring panic recurs at every read of its line, which a short stack finds as the whole one does", async () => {
    const target = { fixture: "panic-collect" }
    const { keys } = await run(target, undefined, true)
    const lines = keys.map((key) => key.split(" < ")[0]!)
    const reads = new Map<string, number>()
    for (const line of lines) reads.set(line, (reads.get(line) ?? 0) + 1)
    let told = 0
    for (const [line] of [...reads].sort(([, a], [, b]) => b - a).slice(0, 12)) {
      const at = lines.indexOf(line)
      const recurring = await run(target, at, false, true)
      expect(differences(recurring, await run(target, at, "uncached", true)), line).toEqual(["keys"])
      if (differences(recurring, await run(target, at)).includes("program")) told++
    }
    // A recurring panic that never recurred would give what a single one gives.
    expect(told).toBeGreaterThan(0)
  }, 120_000)

  it("`differences` names each part in which two runs differ", async () => {
    const plain = await run({ fixture: "panic-collect" }, undefined)
    expect(differences(plain, plain)).toEqual([])
    expect(differences(plain, { ...plain, items: new Map([...plain.items].slice(1)), program: "", calls: 1 })).toEqual(["calls", "items", "program"])
    expect(differences(plain, { ...plain, threw: true, error: "x", outcomes: {}, externals: new Map([["a", "b"]]), keys: ["k"] })).toEqual(["threw", "error", "outcomes", "externals", "keys"])
  })
})

describe("each run gets a new checker and new nodes", () => {
  /** The numbers the checker gives the types of the fixture's statements, asked in the order `order` puts them, listed in source order. */
  const numbers = (order: <A>(all: A[]) => A[]): Promise<{ readonly ids: readonly number[]; readonly file: object }> =>
    onKeptChecker(() =>
      withProject({ repoRoot: REPO, tsconfig: OTHER }, ({ adapter, sourceFiles }) => {
        const nodes = sourceFiles.flatMap((file) => [...file.statements])
        const ids = new Map<number, number>()
        for (const [k, node] of order([...nodes.entries()])) {
          const type = adapter.typeAt(node)
          if (type !== undefined) ids.set(k, adapter.typeId(type))
        }
        return { ids: [...ids].sort(([a], [b]) => a - b).map(([, id]) => id), file: sourceFiles[0]! }
      }),
    )

  it("the types are numbered from the start in every run, whatever the run before asked", async () => {
    const first = await numbers((all) => all)
    const reversed = await numbers((all) => all.reverse())
    const again = await numbers((all) => all)
    expect(first.ids.length).toBeGreaterThan(20)
    expect(reversed.ids).not.toEqual(first.ids)
    expect(again.ids).toEqual(first.ids)
    expect(counts.started - started).toBe(1)
  })

  it("no node of the run before is seen again", async () => {
    const first = await numbers((all) => all)
    expect((await numbers((all) => all)).file).not.toBe(first.file)
  })
})

describe("which process a run gets", () => {
  const names = (repoRoot: string, tsconfig: string): Promise<readonly string[]> =>
    onKeptChecker(async () => (await extractProgram(tsconfig, { repoRoot })).outcomes.map((outcome) => outcome.decl.slice(outcome.decl.indexOf("#") + 1)))

  it("the same one for every project of a directory, another one for another directory", async () => {
    const a = await names(REPO, FIXTURE)
    const b = await names(REPO, OTHER)
    expect(b).not.toEqual(a)
    expect(await names(REPO, FIXTURE)).toEqual(a)
    expect(counts.started - started).toBe(1)
    expect(await names(dir, join(dir, "tsconfig.json"))).toEqual(["x"])
    expect(counts.started - started).toBe(2)
  })

  it("a file that was changed between two runs is read again", async () => {
    expect(await names(dir, join(dir, "tsconfig.json"))).toEqual(["x"])
    writeFileSync(join(dir, "index.ts"), "export const y: number = 1\n")
    expect(await names(dir, join(dir, "tsconfig.json"))).toEqual(["y"])
    expect(counts.started - started).toBe(1)
  })

  it("the process holds the last program only", async () => {
    await names(REPO, OTHER)
    const process = keptProcess()!
    const open = process.updateSnapshot.bind(process)
    const snapshots: ReturnType<typeof open>[] = []
    process.updateSnapshot = (opening) => {
      const snapshot = open(opening)
      snapshots.push(snapshot)
      return snapshot
    }
    for (const project of [FIXTURE, FIXTURE, OTHER]) await names(REPO, project)
    expect(snapshots.filter((snapshot) => !snapshot.isDisposed())).toEqual([snapshots.at(-1)])
    expect(snapshots.at(-1)!.getProjects()).toHaveLength(1)
  })

  it("a new one after a process that no longer answers", async () => {
    expect(await names(dir, join(dir, "tsconfig.json"))).toEqual(["x"])
    keptProcess()!.close()
    expect(await names(dir, join(dir, "tsconfig.json"))).toEqual(["x"])
    expect(counts.started - started).toBe(2)
  })

  it("a new one for another mutant of a mutation run", async () => {
    const globals = globalThis as { __stryker__?: { activeMutant?: string | undefined } }
    const before = globals.__stryker__
    try {
      for (const activeMutant of ["1", "1", "2"]) {
        globals.__stryker__ = { ...before, activeMutant }
        await onKeptChecker(() => withProject({ repoRoot: dir, tsconfig: join(dir, "tsconfig.json") }, () => undefined))
      }
    } finally {
      if (before === undefined) delete globals.__stryker__
      else globals.__stryker__ = before
    }
    expect(counts.started - started).toBe(2)
  })

  it("its own one outside `onKeptChecker`, after a run that threw too", async () => {
    await expect(onKeptChecker(() => { throw new Error("the run") })).rejects.toThrow("the run")
    const opened = counts.opened
    expect((await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })).outcomes).toHaveLength(1)
    expect(counts.opened).toBe(opened)
  })

  it("none once the file has ended", async () => {
    await names(dir, join(dir, "tsconfig.json"))
    const process = keptProcess()!
    closeKeptChecker()
    expect(keptProcess()).toBeUndefined()
    expect(() => process.updateSnapshot({ openProjects: [join(dir, "tsconfig.json")] })).toThrow()
  })
})

describe("the stack a probe asks with", () => {
  const frames = (stack: string): readonly string[] => stack.split("\n").slice(1).map((line) => line.trim())
  const place = (frame: string): string => frame.replace(/:\d+\)?$/, "")
  function outer(ask: () => readonly string[]): readonly string[] {
    return ask()
  }

  it("`sourceStack` is the stack of its caller at its source lines, the same one when it is asked again", () => {
    // One line, so that the frames of the three differ in their columns only.
    const ask = (): readonly string[] => { const [a, b, c] = [new Error().stack!, sourceStack(), sourceStack()]; return [a, b, c] }
    const [plain, first, second] = outer(ask).map(frames)
    expect(plain![0]).toMatch(/sweep-program-reuse\.test\.ts:\d+:\d+\)?$/)
    expect(first!.map(place)).toEqual(plain!.map(place))
    expect(second!.map(place)).toEqual(plain!.map(place))
  })

  it.each([sourceStack, stackOfNames, wholeStack])("%o leaves the way a stack is written as it was", (ask) => {
    const traces = Error as unknown as { prepareStackTrace: unknown; stackTraceLimit: number }
    const before = [traces.prepareStackTrace, traces.stackTraceLimit]
    expect(before[0]).toBeTypeOf("function")
    ask()
    expect([traces.prepareStackTrace, traces.stackTraceLimit]).toEqual(before)
  })

  it("`stackOfNames` and `wholeStack` name the callers, the whole one all of them", () => {
    const deep = (n: number, ask: () => string): string => (n === 0 ? ask() : deep(n - 1, ask))
    const top = (ask: () => string): string => deep(20, ask)
    expect(stackOfNames()).toMatch(/^Error\n\s+at stackOfNames /)
    expect(top(stackOfNames)).toMatch(/at deep /)
    expect(top(stackOfNames)).not.toMatch(/at top /)
    expect(top(wholeStack)).toMatch(/at top /)
  })
})
