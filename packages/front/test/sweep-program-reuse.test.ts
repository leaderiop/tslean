import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { basename, join, resolve } from "node:path"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { withProject } from "../src/project.ts"
import { closeKeptChecker, counts, keptProcess, onKeptChecker, onKeptCheckerSync, shareChecker } from "./support/kept-checker.ts"
import { programConfig } from "./support/program-config.ts"
import { sourceStack, stackOfNames, wholeStack } from "./support/whole-stack.ts"

/** T-P6-383: the panic sweeps open one project once per injected panic, in one checker process. What a run gives is what it gives in a
 * process of its own. These tests say what a run gets from the kept process; `kept-checker-panic-runs.test.ts` compares whole runs. */
const REPO = resolve(import.meta.dirname, "../../..")
const FIXTURE = "packages/front/test/fixtures/panic-collect/tsconfig.json"
const OTHER = "packages/front/test/fixtures/panic-survivors/tsconfig.json"

let dir = ""
let started = 0
beforeEach(() => {
  // These tests are about the reuse, so they have it in a run without reuse too.
  vi.stubEnv("TSL_TEST_FRESH", "")
  closeKeptChecker()
  started = counts.started
  dir = mkdtempSync(join(tmpdir(), "tslean-reuse-"))
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { strict: true, noEmit: true, types: [] }, files: ["index.ts"] }))
  writeFileSync(join(dir, "index.ts"), "export const x: number = 1\n")
})
afterEach(() => {
  vi.unstubAllEnvs()
  rmSync(dir, { recursive: true, force: true })
})
afterAll(closeKeptChecker)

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

  it("the same one for every project, of whatever directory", async () => {
    const a = await names(REPO, FIXTURE)
    const b = await names(REPO, OTHER)
    expect(b).not.toEqual(a)
    expect(await names(REPO, FIXTURE)).toEqual(a)
    expect(await names(dir, join(dir, "tsconfig.json"))).toEqual(["x"])
    expect(counts.started - started).toBe(1)
  })

  /** A project of its own in `dir`, and what its extraction gives. */
  const other = (name: string, files: Readonly<Record<string, string>>): string => {
    mkdirSync(join(dir, name), { recursive: true })
    writeFileSync(join(dir, name, "tsconfig.json"), programConfig({ compilerOptions: { strict: true, noEmit: true, types: [] }, include: ["*.ts"] }))
    for (const [file, text] of Object.entries(files)) writeFileSync(join(dir, name, file), text)
    return join(dir, name)
  }
  const errors = (root: string): Promise<readonly string[]> =>
    onKeptChecker(() => withProject({ repoRoot: root, tsconfig: "tsconfig.json" }, (project) => project.errors.map((e) => `${e.span.file}: ${e.message}`)))

  it.each([["again at once", false], ["after another project", true]])("a project that is opened %s is as it is on the disk now", async (_, between) => {
    const b = other("b", { "index.ts": "export const b: number = 1\n" })
    const a = other("a", { "index.ts": "import { d } from \"./dep/d.ts\"\nexport const x: number = d\n", "base.json": "{}" })
    const config = (strict: boolean): void => writeFileSync(join(a, "base.json"), programConfig({ compilerOptions: { noImplicitReturns: strict } }))
    writeFileSync(join(a, "tsconfig.json"), programConfig({ extends: "./base.json", compilerOptions: { strict: true, noEmit: true, types: [], module: "esnext", moduleResolution: "bundler", allowImportingTsExtensions: true }, include: ["*.ts"] }))
    const now = async (change: () => void): Promise<readonly unknown[]> => {
      change()
      if (between) expect(await errors(b)).toEqual([])
      return onKeptChecker(() =>
        withProject({ repoRoot: a, tsconfig: "tsconfig.json" }, (project) => [project.sourceFiles.map((file) => basename(file.fileName)).filter((name) => name !== "d.ts"), project.options.noImplicitReturns, project.errors.map((e) => /TS\d+/.exec(e.message)?.[0])]),
      )
    }
    expect(await now(() => config(false))).toEqual([["index.ts"], false, ["TS2307"]])
    mkdirSync(join(a, "dep"))
    expect(await now(() => writeFileSync(join(a, "dep/d.ts"), "export const d = 1\n"))).toEqual([["index.ts"], false, []])
    expect(await now(() => writeFileSync(join(a, "dep/d.ts"), "export const d = \"a\"\n"))).toEqual([["index.ts"], false, ["TS2322"]])
    expect(await now(() => config(true))).toEqual([["index.ts"], true, ["TS2322"]])
    expect(await now(() => writeFileSync(join(a, "more.ts"), "export const z = 1\n"))).toEqual([["index.ts", "more.ts"], true, ["TS2322"]])
    expect(await now(() => rmSync(join(a, "more.ts")))).toEqual([["index.ts"], true, ["TS2322"]])
    expect(await now(() => rmSync(join(a, "dep"), { recursive: true }))).toEqual([["index.ts"], true, ["TS2307"]])
    expect(counts.started - started).toBe(1)
  })

  it("no program sees what the one before declared: a global of its own, a member it added to the library, a module", async () => {
    const own = other("own", {
      "globals.d.ts": "declare const mine: number\ninterface Mine { readonly n: number }\ndeclare module \"mine\" { export const m: number }\n",
      "index.ts": "import { m } from \"mine\"\ndeclare global { interface Array<T> { readonly mine: number } }\nexport const x = (a: Mine): number => a.n + mine + [1].mine + m\n",
    })
    const after = other("after", { "index.ts": "import { m } from \"mine\"\nexport const x = (a: Mine): number => a.n + mine + [1].mine + m\n" })
    expect(await errors(own)).toEqual([])
    const kept = await errors(after)
    expect(counts.started - started).toBe(1)
    expect(kept).toHaveLength(4)
    expect(kept).toEqual(withProject({ repoRoot: after, tsconfig: "tsconfig.json" }, (project) => project.errors.map((e) => `${e.span.file}: ${e.message}`)))
    expect(await errors(own)).toEqual([])
  })

  it("a program that is opened while another one is open has a process of its own, and the outer one goes on", () => {
    const inner = other("inner", { "index.ts": "export const i: number = 1\n" })
    const opened = counts.opened
    const text = onKeptCheckerSync(() =>
      withProject({ repoRoot: dir, tsconfig: join(dir, "tsconfig.json") }, ({ adapter, sourceFiles }) => {
        const nested = withProject({ repoRoot: inner, tsconfig: "tsconfig.json" }, (project) => project.sourceFiles.map((file) => file.text).join())
        return [nested, adapter.typeText(adapter.typeAt(sourceFiles[0]!.statements[0]!)!)]
      }),
    )
    expect(text).toEqual(["export const i: number = 1\n", expect.any(String)])
    expect(counts.started - started).toBe(1)
    expect(counts.opened - opened, "the kept process got the outer one only").toBe(1)
  })

  it("programs that are opened one after the other in one run share the process", () => {
    const opened = counts.opened
    onKeptCheckerSync(() => {
      for (const _ of [1, 2]) withProject({ repoRoot: dir, tsconfig: join(dir, "tsconfig.json") }, () => undefined)
    })
    expect([counts.started - started, counts.opened - opened]).toEqual([1, 2])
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
    /** Whether the program before was still there when the next one was opened: only then its parsed files are not parsed again. */
    const held: boolean[] = []
    let last: ReturnType<typeof open> | undefined
    process.updateSnapshot = (opening) => {
      const snapshot = open(opening)
      if (opening?.openProjects !== undefined) {
        if (last !== undefined) held.push(!last.isDisposed())
        last = snapshot
      }
      snapshots.push(snapshot)
      return snapshot
    }
    for (const project of [FIXTURE, FIXTURE, OTHER]) await names(REPO, project)
    expect(snapshots.filter((snapshot) => !snapshot.isDisposed())).toEqual([snapshots.at(-1)])
    expect(snapshots.at(-1)!.getProjects()).toHaveLength(1)
    expect(held).toEqual([true, true])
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
    const processes: ReturnType<typeof keptProcess>[] = []
    try {
      for (const activeMutant of ["1", "1", "2"]) {
        globals.__stryker__ = { ...before, activeMutant }
        await onKeptChecker(() => withProject({ repoRoot: dir, tsconfig: join(dir, "tsconfig.json") }, () => undefined))
        processes.push(keptProcess())
      }
    } finally {
      if (before === undefined) delete globals.__stryker__
      else globals.__stryker__ = before
    }
    expect(counts.started - started).toBe(2)
    expect(() => processes[0]!.updateSnapshot({ openProjects: [join(dir, "tsconfig.json")] }), "the one before has ended").toThrow()
  })

  it("its own one outside `onKeptChecker`, after a run that threw too", async () => {
    await expect(onKeptChecker(() => { throw new Error("the run") })).rejects.toThrow("the run")
    const opened = counts.opened
    expect((await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })).outcomes).toHaveLength(1)
    expect(counts.opened).toBe(opened)
  })

  describe("`onKeptCheckerSync`, for a test that reads the open project itself", () => {
    const text = (): string => withProject({ repoRoot: dir, tsconfig: join(dir, "tsconfig.json") }, ({ sourceFiles }) => sourceFiles.map((file) => file.text).join())
    const ownFrom = (opened: number): void => {
      expect(text()).toContain("const")
      expect(counts.opened).toBe(opened)
    }

    it("opens every program in one process, reads a changed file again, and gives back what the test returns", () => {
      expect(onKeptCheckerSync(text)).toBe("export const x: number = 1\n")
      writeFileSync(join(dir, "index.ts"), "export const y: number = 1\n")
      expect(onKeptCheckerSync(text)).toBe("export const y: number = 1\n")
      expect(counts.started - started).toBe(1)
      ownFrom(counts.opened)
    })

    it("is over when the test has thrown", () => {
      expect(() => onKeptCheckerSync(() => { throw new Error("the test") })).toThrow("the test")
      ownFrom(counts.opened)
      expect(onKeptCheckerSync(text)).toContain("const")
    })

    it("refuses a promise, which would go on without the kept checker", () => {
      expect(() => onKeptCheckerSync(async () => text())).toThrow(/use onKeptChecker/)
      ownFrom(counts.opened)
    })

    it("one inside another is refused, in both forms, and the outer one is over afterwards", async () => {
      expect(() => onKeptCheckerSync(() => onKeptCheckerSync(text))).toThrow(/one program is open/)
      await expect(onKeptChecker(() => onKeptCheckerSync(text))).rejects.toThrow(/one program is open/)
      await expect(onKeptChecker(() => onKeptChecker(text))).rejects.toThrow(/one program is open/)
      ownFrom(counts.opened)
      expect(onKeptCheckerSync(text)).toContain("const")
    })
  })

  /** What was kept after the tests of the file that shares; not undefined before. */
  let left: unknown = "not asked"
  describe("`shareChecker`, for all tests of a file", () => {
    // Runs after the `afterAll` of `shareChecker`: the last one that is named runs first.
    afterAll(() => {
      left = keptProcess()
    })
    // `shareChecker` asks before the tests, so before the `beforeEach` of this file: the daily check, which reuses nothing, would have it off here.
    beforeAll(() => vi.stubEnv("TSL_TEST_FRESH", ""))
    shareChecker()

    it("opens every program in the kept process", () => {
      const opened = counts.opened
      for (const _ of [1, 2]) withProject({ repoRoot: dir, tsconfig: join(dir, "tsconfig.json") }, () => undefined)
      expect([counts.started - started, counts.opened - opened]).toEqual([1, 2])
    })
  })
  it("`shareChecker` ends the process with the file, and the next program has its own", () => {
    expect(left).toBeUndefined()
    const opened = counts.opened
    withProject({ repoRoot: dir, tsconfig: join(dir, "tsconfig.json") }, () => undefined)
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
