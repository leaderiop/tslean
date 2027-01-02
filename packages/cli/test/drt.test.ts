import { spawn as nodeSpawn } from "node:child_process"
import { chmodSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { caseArbitrary } from "@ts-lean/drt"
import type { DrtFunction } from "@ts-lean/drt"
import { TslValueError } from "@ts-lean/tsir"
import type { TsirType } from "@ts-lean/tsir"
import { Worker } from "node:worker_threads"
import { afterEach, describe, expect, it, vi } from "vitest"
import { stopBusy } from "../../drt/src/left-threads.ts"
import { run as runAnalyzeCommand } from "../src/commands/analyze.ts"
import { DEFAULT_SEED, parseDrtArgs, run as runDrtEntry, runDrtCommand } from "../src/commands/drt.ts"
import { readTsirGoldens } from "../src/corpus.ts"
import { LeanToolchainError, toolchainVersion } from "../src/lean/index.ts"
import type { LeanRun, LeanToolchain } from "../src/lean/index.ts"
import { NIGHTLY_MIN_TOTAL, PR_CASES, buildOracle, corpusFunctions, isOracleCommand, profileCases } from "../src/pipeline/drt-corpus.ts"
import { repositoryOfLinks, withLean } from "./support/fake-lake.ts"

/* T-P4-05: `ts-lean drt` argument parsing and the corpus it runs. The gate
 * itself is exercised by packages/cli/test/drt-gate.test.ts and check-step
 * 80-drt-pr (T-PIPE-05 moved it there from packages/drt/test/run.test.ts).
 * T-PIPE-09: the command's exit code when the oracle cannot be built, the
 * profile arithmetic against literals, and `mutatesParams` (a declared-mutated function is run: T-RUN-06). */

const REPO = resolve(import.meta.dirname, "../../..")
const ENV = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env
/** The start of a preload that acts when a shard has written its report and ends. */
const AT_ITS_END = 'const out = process.argv[process.argv.lastIndexOf("--out") + 1]; const fs = require("node:fs"); if (require("node:worker_threads").isMainThread) process.on("exit", () => { '
const existsSync = (path: string): boolean => {
  try {
    lstatSync(path)
    return true
  } catch {
    return false
  }
}

describe("ts-lean drt arguments", () => {
  it("defaults: the PR profile, the fixed seed, one lane, a 5 s timeout, reports under .reports/tsl/drt", () => {
    expect(parseDrtArgs([])).toMatchObject({ profile: "pr", seed: DEFAULT_SEED, cases: null, jobs: 1, timeoutMs: 5000, build: true, out: ".reports/tsl/drt", verbose: false, bench: false })
    expect(PR_CASES).toBe(200)
  })

  it("parses every option, seeds in decimal or hex", () => {
    const a = parseDrtArgs(["--profile", "nightly", "--seed", "0x10", "--cases", "7", "--only", "v:apps/x.ts#f", "--only", "v:apps/y.ts", "--jobs", "3", "--timeout", "900", "--oracle", "o", "--no-build", "--out", "d", "--root", "r", "--tsir", "t", "--bench", "--verbose", "--shard", "1/3"])
    expect(a).toMatchObject({ profile: "nightly", seed: 16, cases: 7, only: ["v:apps/x.ts#f", "v:apps/y.ts"], jobs: 3, timeoutMs: 900, oracle: "o", build: false, out: "d", root: "r", tsir: "t", bench: true, verbose: true, shard: { index: 1, count: 3 } })
    expect(parseDrtArgs(["--seed", "42"])).toMatchObject({ seed: 42 })
    expect(parseDrtArgs([])).toMatchObject({ fullLimits: false })
    expect(parseDrtArgs(["--full-limits", "--jobs", "2"])).toMatchObject({ fullLimits: true, jobs: 2 })
  })

  it("refuses bad input with a message (exit 2 in the command)", () => {
    for (const argv of [["--profile", "weekly"], ["--seed", "-1"], ["--seed", "0x1ffffffff"], ["--cases", "0"], ["--jobs", "0"], ["--timeout", "5"], ["--only"], ["--wat"], ["--shard", "3/3"], ["--shard", "x"]]) {
      expect(typeof parseDrtArgs(argv), argv.join(" ")).toBe("string")
    }
  })
})

describe("the corpus as the DRT run sees it", () => {
  it("every oracle entry, with its effect summary and TypeScript file", () => {
    const modules = readTsirGoldens(join(REPO, "fixtures/golden/tsir")).modules.filter((m) => m.path.startsWith("apps/"))
    const { functions, literals } = corpusFunctions(modules, join(REPO, "fixtures"))
    const expected = modules.flatMap((m) => [...m.functions, ...m.constants].map((d) => d.id as string)).sort()
    expect(functions.map((f) => f.key).sort()).toEqual(expected)
    const evalTree = functions.find((f) => f.key === "v:apps/predicate-tree.ts#evalTree")!
    expect(evalTree).toMatchObject({ exported: true, refused: null, mutatesParams: [], mutatesCaptures: false, async: false, modulePath: join(REPO, "fixtures/apps/predicate-tree.ts") })
    // Literal pools reach string-keyed branches (`tag === "compare"`) and the sentinel spellings.
    expect(literals.get("apps/predicate-tree.ts")!.strings).toEqual(expect.arrayContaining(["compare", "NaN", "+Inf", "-Inf"]))
  })

  it("cases per function come from the profile over the WHOLE corpus, so `--only` (a divergence's replay command) re-runs exactly the cases of the full run", () => {
    const modules = readTsirGoldens(join(REPO, "fixtures/golden/tsir")).modules.filter((m) => m.path.startsWith("apps/"))
    const { functions } = corpusFunctions(modules, join(REPO, "fixtures"))
    const nightly = profileCases("nightly", null, functions)
    // Before: `--only f` divided the nightly floor by ONE function (10⁶ cases for it: out of memory).
    expect(nightly).toBeLessThan(NIGHTLY_MIN_TOTAL / 10)
    expect(profileCases("pr", null, functions)).toBe(PR_CASES)
    expect(profileCases("nightly", 7, functions)).toBe(7)
  })
})

/** A hand-made declaration: exported, not refused, not mutating, `arity` parameters. */
const decl = (name: string, over: Partial<DrtFunction> & { arity?: number } = {}): DrtFunction => {
  const { arity = 1, ...rest } = over
  const num = { kind: "number" } as unknown as DrtFunction["result"]
  return {
    key: `v:synthetic.ts#${name}`, module: "synthetic.ts", name, kind: "function", exported: true,
    params: Array.from({ length: arity }, () => num), result: num, throws: null, refused: null,
    modulePath: "/synthetic.ts", mutatesParams: [], mutatesCaptures: false, async: false, ...rest,
  }
}

describe("the case profile arithmetic, against literals (T-PIPE-09)", () => {
  // The nightly floor of ADR-EL-014's gate: 10^6 cases over the corpus.
  it("the floor and the PR count are the documented numbers", () => {
    expect(NIGHTLY_MIN_TOTAL).toBe(1_000_000)
    expect(PR_CASES).toBe(200)
  })

  it("nightly: the floor minus one case per nullary runnable declaration, spread over the runnable declarations with parameters", () => {
    const corpus = [
      decl("a"), decl("b", { arity: 2 }), decl("c", { arity: 3 }), // 3 runnable with parameters
      decl("n1", { arity: 0 }), decl("k", { kind: "constant", arity: 0 }), // 2 runnable nullary (a function and a constant)
      decl("refused", { refused: "TSL-E999" }), // refused: counts for nothing
      decl("hidden", { exported: false }), // not exported: counts for nothing
      decl("mut", { mutatesParams: [0] }), // a backward-mode declaration is run (T-RUN-06): a fourth runnable one with parameters
    ]
    expect(profileCases("nightly", null, corpus)).toBe(250_000) // ceil((1_000_000 - 2) / 4) = ceil(249999.5)
  })

  it("a declared-mutated function is run (T-RUN-06): it counts as a runnable declaration with parameters, or as a nullary case, like any other", () => {
    const base = [decl("a"), decl("b")]
    expect(profileCases("nightly", null, base)).toBe(500_000)
    expect(profileCases("nightly", null, [...base, decl("m", { mutatesParams: [1], arity: 2 })])).toBe(333_334) // ceil(1_000_000 / 3)
    expect(profileCases("nightly", null, [decl("a"), decl("m", { mutatesParams: [0], arity: 0 })])).toBe(999_999) // one nullary case: ceil((1_000_000 - 1) / 1)
    // …and a refused or unexported one still counts for nothing, mutated or not.
    expect(profileCases("nightly", null, [...base, decl("r", { mutatesParams: [0], refused: "TSL-E501" }), decl("h", { mutatesParams: [0], exported: false })])).toBe(500_000)
  })

  it("a corpus with no function with parameters does not divide by zero", () => {
    expect(profileCases("nightly", null, [decl("n", { arity: 0 })])).toBe(999_999)
    expect(profileCases("nightly", null, [])).toBe(1_000_000)
  })

  it("`cases` wins over any profile; pr is PR_CASES whatever the corpus", () => {
    expect(profileCases("nightly", 7, [decl("a")])).toBe(7)
    expect(profileCases("pr", 3, [decl("a")])).toBe(3)
    expect(profileCases("pr", null, [decl("a")])).toBe(200)
    expect(profileCases("pr", null, [])).toBe(200)
  })
})

describe("corpusFunctions: mutatesParams from the effect summary (T-PIPE-09)", () => {
  it("the indices of the parameters the summary lists, in parameter order; [] for a function that mutates nothing", () => {
    const modules = readTsirGoldens(join(REPO, "fixtures/golden/tsir")).modules.filter((m) => m.path === "apps/field-path-shape.ts")
    const only = modules[0]!
    const mutate = (id: string, mutatesParams: string[]) => (f: (typeof only.functions)[number]): (typeof only.functions)[number] =>
      f.id === id ? { ...f, effects: { ...f.effects, mutatesParams: mutatesParams as unknown as typeof f.effects.mutatesParams } } : f
    const edits = [mutate("v:apps/field-path-shape.ts#samePath", ["l:b"]), mutate("v:apps/field-path-shape.ts#isStrictPrefix", ["l:longer", "l:shorter"])]
    const patched = { ...only, functions: only.functions.map((f) => edits.reduce((acc, e) => e(acc), f)) }
    const { functions } = corpusFunctions([patched], join(REPO, "fixtures"))
    const by = (name: string) => functions.find((f) => f.key === `v:apps/field-path-shape.ts#${name}`)!
    expect(by("samePath").mutatesParams).toEqual([1]) // l:b is the second parameter
    expect(by("isStrictPrefix").mutatesParams).toEqual([0, 1]) // both, in parameter order (not summary order)
    expect(by("compareShapes").mutatesParams).toEqual([])
    expect(by("compareFieldPaths").mutatesParams).toEqual([])
  })
})

describe("runDrtCommand: the oracle cannot be built (T-PIPE-09)", () => {
  const scratch: string[] = []
  const savedLake = ENV.TSL_LAKE
  afterEach(() => {
    if (savedLake === undefined) delete ENV.TSL_LAKE
    else ENV.TSL_LAKE = savedLake
    vi.restoreAllMocks()
    for (const d of scratch.splice(0)) rmSync(d, { recursive: true, force: true })
  })
  const temp = (): string => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-drt-cmd-"))
    scratch.push(dir)
    return dir
  }
  const stubLake = (body: string): string => {
    const path = join(temp(), "lake")
    writeFileSync(path, `#!/bin/sh\n${body}\n`)
    return withLean(path)
  }
  const pinned = toolchainVersion(readFileSync(join(REPO, "lean-toolchain"), "utf8"))
  /** The command, in process, no `--oracle`, no `--no-build`; the output it wrote. */
  const run = async (): Promise<{ code: number; stderr: string; stdout: string; out: string }> => {
    const out = join(temp(), "reports")
    const err = vi.spyOn(console, "error").mockImplementation(() => {})
    const log = vi.spyOn(console, "log").mockImplementation(() => {})
    const code = await runDrtCommand(["--root", repositoryOfLinks(temp()), "--out", out])
    return { code, stderr: err.mock.calls.map((c) => c.join(" ")).join("\n"), stdout: log.mock.calls.map((c) => c.join(" ")).join("\n"), out }
  }

  it("TSL_LAKE names no executable: exit 2, the missing toolchain named, nothing written", async () => {
    ENV.TSL_LAKE = "/nonexistent/lake"
    const r = await run()
    expect(r.code).toBe(2)
    expect(r.stderr).toMatch(/^drt: the Lean toolchain is missing/)
    expect(r.stderr).toContain("/nonexistent/lake")
    expect(r.stdout).toBe("")
    expect(existsSync(r.out)).toBe(false)
  })

  it("a lake whose Lean is not the pinned version: exit 2, `drt: ` and the mismatch problem, and no build is attempted", async () => {
    const log = join(temp(), "calls")
    ENV.TSL_LAKE = stubLake(`echo "$@" >> '${log}'\necho "Lean (version 4.0.0, x86_64-apple-darwin, commit abc, Release)"`)
    const r = await run()
    expect(r.code).toBe(2)
    expect(r.stderr).toMatch(/^drt: the Lean toolchain is not the pinned version: lean-toolchain pins /)
    expect(r.stderr).toContain(`pins ${pinned} but`)
    expect(r.stderr).toContain("reports 4.0.0")
    expect(readFileSync(log, "utf8")).toBe("env lean --version\n")
    expect(existsSync(r.out)).toBe(false)
  })

  it("the right version but `lake build tsl-oracle` fails: exit 2, stderr carries the build's first error", async () => {
    ENV.TSL_LAKE = stubLake(`if [ "$1" = build ]; then\n  echo "error: TsLean/A.lean:3:4: unknown identifier 'frobnicate'"\n  exit 1\nfi\necho "Lean (version ${pinned}, x86_64-apple-darwin, commit abc, Release)"`)
    const r = await run()
    expect(r.code).toBe(2)
    expect(r.stderr).toMatch(/^drt: lake build tsl-oracle failed \(exit 1\):\n/)
    expect(r.stderr).toContain("error: TsLean/A.lean:3:4: unknown identifier 'frobnicate'")
    expect(r.stdout).toBe("")
    expect(existsSync(r.out)).toBe(false)
  })

  it("`--no-build` with no executable is a different path: the build is never asked for", async () => {
    const log = join(temp(), "calls")
    ENV.TSL_LAKE = stubLake(`echo "$@" >> '${log}'\nexit 1`)
    const err = vi.spyOn(console, "error").mockImplementation(() => {})
    vi.spyOn(console, "log").mockImplementation(() => {})
    // `--only` matching nothing stops the command before it would start the (missing) executable.
    const code = await runDrtCommand(["--root", REPO, "--out", join(temp(), "o"), "--no-build", "--only", "v:no/such.ts"])
    expect(code).toBe(2)
    expect(err.mock.calls.map((c) => c.join(" ")).join("\n")).toContain("--only matches no declaration")
    expect(existsSync(log)).toBe(false)
  })
})

describe("runDrtCommand: a function with a mutated parameter is counted as runnable (T-PIPE-09, T-RUN-06)", () => {
  it("the `N functions` of the header counts the declarations the run runs: a declared-mutated one is run, since the oracle answers its post-state", async () => {
    // The corpus has no backward-mode declaration yet (the front end admits none), so it is wrapped to present one
    // that the translator accepted, with a declared-mutated parameter.
    vi.resetModules()
    vi.doMock("../src/pipeline/drt-corpus.ts", async (importOriginal) => {
      const real = await importOriginal<typeof import("../src/pipeline/drt-corpus.ts")>()
      return {
        ...real,
        corpusFunctions: (...args: Parameters<typeof real.corpusFunctions>) => {
          const corpus = real.corpusFunctions(...args)
          return { ...corpus, functions: corpus.functions.map((f) => ({ ...f, refused: null, mutatesParams: f.key.endsWith("#compareFieldPaths") ? [1] : [] })) }
        },
      }
    })
    // The header is printed before `runDrt`; stopping there keeps the test free of an oracle.
    vi.doMock("@ts-lean/drt", async (importOriginal) => ({ ...(await importOriginal<typeof import("@ts-lean/drt")>()), runDrt: () => Promise.reject(new Error("stop after the header")) }))
    try {
      const { runDrtCommand: command } = await import("../src/commands/drt.ts")
      const lines: string[] = []
      vi.spyOn(console, "log").mockImplementation((...a: unknown[]) => { lines.push(a.join(" ")) })
      vi.spyOn(console, "error").mockImplementation(() => {})
      await expect(command(["--root", REPO, "--oracle", "/nonexistent/tsl-oracle", "--out", join(tmpdir(), "tsl-drt-mut-unused"), "--only", "v:apps/field-path-shape.ts#compareFieldPaths", "--only", "v:apps/field-path-shape.ts#compareShapes", "--timeout", "100"])).rejects.toThrow("stop after the header")
      expect(lines.find((l) => l.startsWith("drt: profile pr"))).toMatch(/, 2 functions, /)
    } finally {
      vi.doUnmock("../src/pipeline/drt-corpus.ts")
      vi.doUnmock("@ts-lean/drt")
      vi.resetModules()
      vi.restoreAllMocks()
      rmSync(join(tmpdir(), "tsl-drt-mut-unused"), { recursive: true, force: true })
    }
  })
})

describe("buildOracle: the one way to build the oracle (T-PIPE-05)", () => {
  const withRoot = <T>(use: (root: string) => T): T => {
    const root = mkdtempSync(join(tmpdir(), "tsl-build-oracle-"))
    try {
      writeFileSync(join(root, "lean-toolchain"), "leanprover/lean4:4.34.0\n")
      return use(root)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  }
  const memory = (build: LeanRun | Error, version = "Lean (version 4.34.0, x86_64-apple-darwin, commit abc, Release)"): LeanToolchain & { readonly builds: string[][] } => {
    const builds: string[][] = []
    return {
      id: "recorded:memory",
      builds,
      build: (_workspace, targets) => {
        builds.push([...targets])
        if (build instanceof Error) throw build
        return build
      },
      elaborate: () => { throw new Error("not used") },
      inspect: () => { throw new Error("not used") },
      version: () => version,
    }
  }

  it("a passing build is the executable under .lake/build/bin, built once, target tsl-oracle", () => withRoot((root) => {
    const tc = memory({ exit: 0, diagnostics: [], lines: [] })
    const r = buildOracle(tc, root)
    expect(isOracleCommand(r)).toBe(true)
    expect(r).toEqual({ command: join(root, ".lake/build/bin/tsl-oracle"), args: [], cwd: root })
    expect(tc.builds).toEqual([["tsl-oracle"]])
  }))

  it("a failing build is a failed build outcome carrying the diagnostics and the output, and does not throw", () => withRoot((root) => {
    const r = buildOracle(memory({ exit: 1, diagnostics: [{ severity: "error", file: "TsLean/A.lean", line: 3, column: 4, message: "unknown identifier" }], lines: ["error: build failed"] }), root)
    expect(isOracleCommand(r)).toBe(false)
    expect(r).toMatchObject({ step: "build", status: "fail", value: null })
    expect((r as { detail: string }).detail).toBe("lake build tsl-oracle failed (exit 1):\nerror: TsLean/A.lean:3:4: unknown identifier\nerror: build failed")
  }))

  it("an unusable toolchain (wrong version, could not run) is a failed outcome too, and no build is attempted for a wrong version", () => withRoot((root) => {
    const wrong = memory({ exit: 0, diagnostics: [], lines: [] }, "Lean (version 4.0.0, x, commit abc, Release)")
    const mismatch = buildOracle(wrong, root)
    expect(mismatch).toMatchObject({ step: "build", status: "fail" })
    expect((mismatch as { detail: string }).detail).toContain("not the pinned version")
    expect(wrong.builds).toEqual([])
    const broken = buildOracle(memory(new LeanToolchainError("spawn failed", ["lake", "build"])), root)
    expect(broken).toMatchObject({ step: "build", status: "fail" })
    expect((broken as { detail: string }).detail).toContain("spawn failed")
  }))

  it("any other error is a defect and propagates", () => withRoot((root) => {
    expect(() => buildOracle(memory(new TypeError("bug")), root)).toThrow("bug")
  }))
})

/* T-VAL-06: the DRT generator and the translator's oracle refuse the same
 * types, with the same text. Both ask `ValueCodec.form`; this test is the
 * proof over the whole DRT corpus (the oracle table is `translate`'s, which
 * `@ts-lean/drt` may not import, hence the test lives with the corpus in the
 * cli). */

/** The oracle's refusal for a translator refusal comes before any parameter. */
const TRANSLATOR_REFUSED = /^the translator refused it \(/

describe("the DRT generator refuses what the oracle refuses (T-VAL-06)", () => {
  const modules = readTsirGoldens(join(REPO, "fixtures/golden/tsir")).modules.filter((m) => m.path.startsWith("apps/"))
  const { functions, codec, literals } = corpusFunctions(modules, join(REPO, "fixtures"))

  it("for every corpus declaration: the generator refuses with a form refusal iff a parameter has no form, and then the oracle entry carries the same text", () => {
    let refusedByForm = 0
    let oracleRefusedOther = 0
    let compared = 0
    for (const fn of functions) {
      const firstRefused = fn.params.map((p) => codec.form(p)).find((o) => "refused" in o)
      let thrown: unknown
      try { caseArbitrary(fn, codec, literals.get(fn.module)) } catch (error) { thrown = error }
      const formRefusal = thrown instanceof TslValueError ? thrown.reason : undefined
      // The generator refuses with the codec's text iff some parameter has no form.
      expect(formRefusal, fn.key).toBe(firstRefused === undefined ? undefined : (firstRefused as { refused: string }).refused)
      // Nothing else makes a corpus declaration unrunnable for the generator.
      if (thrown !== undefined && formRefusal === undefined) expect((thrown as Error).message, fn.key).toMatch(/^(no generator for a raw position|tsl-value: type .* has no finite value)/)
      if (formRefusal !== undefined) {
        refusedByForm += 1
        // The oracle entry's refusal is the same text, unless the translator refused the declaration first.
        expect(fn.refused, fn.key).not.toBeNull()
        if (!TRANSLATOR_REFUSED.test(fn.refused!)) expect(fn.refused, fn.key).toBe(formRefusal)
      } else if (fn.refused !== null) oracleRefusedOther += 1
      compared += 1
    }
    console.log(`[drt] generator/oracle parity: ${compared} declarations, ${refusedByForm} refused through a parameter form, ${oracleRefusedOther} oracle-refused for another reason`)
    expect(compared).toBeGreaterThan(100)
  })

  it("the same holds with every first parameter replaced by a type without a form: equal text, in the oracle table and in the generator", () => {
    const refusals: readonly TsirType[] = [
      { k: "bigint" },
      // A parameter that is a function itself is drawn (T-P6-610); the next row shows it. Inside a value it has no form.
      { k: "array", elem: { k: "fn", params: [], result: { k: "num" }, throws: null }, readonly: true },
      { k: "option", some: { k: "bigint" }, none: "null" },
      { k: "array", elem: { k: "bigint" }, readonly: true },
      { k: "tuple", elems: [{ k: "num" }, { k: "fn", params: [], result: { k: "num" }, throws: null }], readonly: true },
    ]
    let equal = 0
    for (const replacement of refusals) {
      const patched = modules.map((m) => ({
        ...m,
        functions: m.functions.map((f) => (f.params.length === 0 ? f : { ...f, params: [{ ...f.params[0]!, type: replacement }, ...f.params.slice(1)] })),
      }))
      const { functions: fns, codec: c, literals: pools } = corpusFunctions(patched, join(REPO, "fixtures"))
      const expected = (c.form(replacement) as { refused: string }).refused
      for (const fn of fns.filter((f) => f.kind === "function" && f.params.length > 0)) {
        let thrown: unknown
        try { caseArbitrary(fn, c, pools.get(fn.module)) } catch (error) { thrown = error }
        expect(thrown, `${replacement.k} ${fn.key}`).toBeInstanceOf(TslValueError)
        expect((thrown as TslValueError).reason, fn.key).toBe(expected)
        expect(fn.refused, fn.key).not.toBeNull()
        if (!TRANSLATOR_REFUSED.test(fn.refused!)) {
          expect(fn.refused, fn.key).toBe(expected)
          equal += 1
        }
      }
    }
    expect(equal, "entries compared byte for byte").toBeGreaterThan(100)
  })

  it("a first parameter that is itself a function is drawn, and the oracle entry reads what is drawn (T-P6-610; `drt-blind-spots.test.ts` runs such functions in Node and in Lean)", () => {
    const replacement: TsirType = { k: "fn", params: [], result: { k: "num" }, throws: null }
    const patched = modules.map((m) => ({
      ...m,
      functions: m.functions.map((f) => (f.params.length === 0 ? f : { ...f, params: [{ ...f.params[0]!, type: replacement }, ...f.params.slice(1)] })),
    }))
    const { functions: fns, codec: c, literals: pools } = corpusFunctions(patched, join(REPO, "fixtures"))
    const effectful = new Set(modules.flatMap((m) => m.functions).filter((f) => f.result.k === "lib" && f.result.model === "pkg:effect/Effect#Effect").map((f) => f.id as string))
    const expected = (c.form(replacement) as { refused: string }).refused
    let drawn = 0
    let effects = 0
    // A body that used the parameter as what it was is refused by the translator before any parameter; nothing runs it.
    for (const fn of fns.filter((f) => f.kind === "function" && f.params.length > 0 && !(f.refused !== null && TRANSLATOR_REFUSED.test(f.refused)))) {
      // Another parameter without a form refuses the entry, as in the rows above.
      if (fn.params.slice(1).some((p) => "refused" in c.form(p))) continue
      const draw = () => caseArbitrary(fn, c, pools.get(fn.module))
      if (effectful.has(fn.key)) {
        // The entry of an Effect function takes its arguments as they are declared: it still refuses, on both sides.
        expect(fn.refused, fn.key).toBe(expected)
        expect(draw, fn.key).toThrow(TslValueError)
        effects += 1
        continue
      }
      expect(fn.refused, fn.key).toBeNull()
      expect(fn.callbacks?.map((k) => k.param), fn.key).toContain(0)
      expect(draw, fn.key).not.toThrow()
      drawn += 1
    }
    console.log(`[drt] a function as first parameter: ${drawn} declarations drawn, ${effects} Effect functions refused`)
    expect(effects).toBeGreaterThan(0)
    expect(drawn).toBeGreaterThan(20)
  })

  it("a raw first parameter (library model, opaque) has no generator for a raw position", () => {
    const raw: TsirType = { k: "opaque", origin: "unknown" as never }
    const patched = modules.map((m) => ({
      ...m,
      functions: m.functions.map((f) => (f.params.length === 0 ? f : { ...f, params: [{ ...f.params[0]!, type: raw }, ...f.params.slice(1)] })),
    }))
    const { functions: fns, codec: c, literals: pools } = corpusFunctions(patched, join(REPO, "fixtures"))
    let checked = 0
    for (const fn of fns.filter((f) => f.kind === "function" && f.params.length > 0)) {
      expect(() => caseArbitrary(fn, c, pools.get(fn.module)), fn.key).toThrow("no generator for a raw position")
      checked += 1
    }
    expect(checked).toBeGreaterThan(50)
  })
})

/* T-RUN-13 (C06.13): `ts-lean drt` bounds its oracle build like `analyze` (T-RUN-09) and cleans up on SIGINT/SIGTERM.
 * A fake `lake` on `TSL_LAKE` reports the pinned Lean and then hangs in `lake build`, ignoring SIGTERM, with a child of
 * its own; both pids go to a file. */
describe("ts-lean drt: the oracle build is bounded and an interrupt cleans up (T-RUN-13)", { timeout: 120000 }, () => {
  const scratch: string[] = []
  const started: number[] = []
  const savedLake = ENV.TSL_LAKE
  const savedBound = ENV.TSL_ORACLE_BUILD_TIMEOUT
  afterEach(() => {
    // Here and not at the end of a row: one that ended at its limit has not come to its end, and the next row would start its programs with this environment.
    vi.unstubAllEnvs()
    if (savedLake === undefined) delete ENV.TSL_LAKE
    else ENV.TSL_LAKE = savedLake
    if (savedBound === undefined) delete ENV.TSL_ORACLE_BUILD_TIMEOUT
    else ENV.TSL_ORACLE_BUILD_TIMEOUT = savedBound
    vi.restoreAllMocks()
    // Whatever a failing test left running (a mutant that drops the bound or the handler) is killed here.
    for (const pid of started.splice(0)) {
      try {
        process.kill(pid, "SIGKILL")
      } catch {
        // gone
      }
    }
    for (const d of scratch.splice(0)) rmSync(d, { recursive: true, force: true })
  })
  const temp = (): string => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-drt-bound-"))
    scratch.push(dir)
    return dir
  }
  const pinned = toolchainVersion(readFileSync(join(REPO, "lean-toolchain"), "utf8"))
  /** The hanging lake, and the file its `lake build` writes its pid and its child's to. */
  const hangingLake = (): { readonly lake: string; readonly pids: string } => {
    const dir = temp()
    const pids = join(dir, "pids")
    const lake = join(dir, "lake")
    writeFileSync(lake, `#!/bin/sh\nif [ "$1" = "env" ]; then echo "Lean (version ${pinned}, x86_64-unknown-linux-gnu, commit 0, Release)"; exit 0; fi\ntrap '' TERM\necho $$ >> ${pids}\nsleep 1000 &\necho $! >> ${pids}\nwait\n`)
    return { lake: withLean(lake), pids }
  }
  const pidsOf = (path: string): number[] => {
    const pids = existsSync(path) ? readFileSync(path, "utf8").split("\n").filter((l) => l !== "").map(Number) : []
    for (const pid of pids) if (!started.includes(pid)) started.push(pid)
    return pids
  }
  const alive = (pid: number): boolean => {
    try {
      process.kill(pid, 0)
      return true
    } catch {
      return false
    }
  }
  const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
  /** Waits (up to 10 s) for the process to be gone: a killed process stays visible to `kill(pid, 0)` until it is reaped. */
  const gone = async (pid: number): Promise<boolean> => {
    for (let i = 0; i < 100 && alive(pid); i += 1) await sleep(100)
    return !alive(pid)
  }
  const waitFor = async (what: string, ready: () => boolean): Promise<void> => {
    for (let i = 0; i < 1200; i += 1) {
      if (ready()) return
      await sleep(100)
    }
    throw new Error(`timed out waiting for ${what}`)
  }
  /** The command in process; what it printed. */
  const run = async (argv: readonly string[]): Promise<{ code: number; stderr: string; stdout: string }> => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {})
    const log = vi.spyOn(console, "log").mockImplementation(() => {})
    const code = await runDrtCommand(argv)
    return { code, stderr: err.mock.calls.map((c) => c.join(" ")).join("\n"), stdout: log.mock.calls.map((c) => c.join(" ")).join("\n") }
  }

  it("parses --oracle-build-timeout (seconds, fractions allowed) and refuses anything else", () => {
    expect(parseDrtArgs([])).toMatchObject({ oracleBuildTimeout: null })
    expect(parseDrtArgs(["--oracle-build-timeout", "2.5"])).toMatchObject({ oracleBuildTimeout: 2.5 })
    for (const v of ["0", "-1", "x", ""]) expect(typeof parseDrtArgs(["--oracle-build-timeout", v]), v).toBe("string")
    expect(typeof parseDrtArgs(["--oracle-build-timeout"])).toBe("string")
  })

  it("a lake build that outlives --oracle-build-timeout: exit 2, `drt: oracle build timed out after 1s`, lake and its child are gone, nothing written", async () => {
    const { lake, pids } = hangingLake()
    ENV.TSL_LAKE = lake
    const out = join(temp(), "reports")
    const t0 = performance.now()
    const r = await run(["--root", repositoryOfLinks(temp()), "--out", out, "--oracle-build-timeout", "1"])
    expect(r.code).toBe(2)
    expect(r.stderr).toBe("drt: oracle build timed out after 1s")
    expect(r.stdout).toBe("")
    expect(existsSync(out)).toBe(false)
    // 1 s bound + 2 s grace before SIGKILL (the fake ignores SIGTERM): far from the 1000 s it would hang.
    expect(performance.now() - t0).toBeLessThan(30000)
    const all = pidsOf(pids)
    expect(all).toHaveLength(2)
    for (const pid of all) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
  })

  it("TSL_ORACLE_BUILD_TIMEOUT sets the bound when the flag is absent; an invalid value is a usage error (exit 2) and nothing runs", async () => {
    const { lake, pids } = hangingLake()
    ENV.TSL_LAKE = lake
    ENV.TSL_ORACLE_BUILD_TIMEOUT = "0.5"
    const r = await run(["--root", repositoryOfLinks(temp()), "--out", join(temp(), "reports")])
    expect(r.code).toBe(2)
    expect(r.stderr).toBe("drt: oracle build timed out after 0.5s")
    for (const pid of pidsOf(pids)) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
    ENV.TSL_ORACLE_BUILD_TIMEOUT = "soon"
    const bad = await run(["--root", REPO, "--out", join(temp(), "reports")])
    expect(bad.code).toBe(2)
    expect(bad.stderr).toContain('TSL_ORACLE_BUILD_TIMEOUT must be a positive number of seconds, got "soon"')
  })

  interface Child {
    readonly pid?: number
    kill(signal: string): boolean
    on(event: "exit", listener: (code: number | null, signal: string | null) => void): void
  }
  const spawnChild = nodeSpawn as unknown as (command: string, args: readonly string[], options: { readonly env: Record<string, string | undefined>; readonly stdio: "ignore" }) => Child
  /** `ts-lean drt` as a child process with its own TMPDIR; `ready` says when to send `signal`; how it ended. */
  async function interrupted(argv: readonly string[], env: Record<string, string>, signal: "SIGINT" | "SIGTERM", ready: (home: string) => boolean): Promise<{ readonly code: number | null; readonly signal: string | null; readonly home: string }> {
    const home = temp()
    const child = spawnChild(process.execPath, ["--experimental-strip-types", join(REPO, "packages/cli/src/main.ts"), "drt", ...argv], { env: { ...ENV, ...env, TMPDIR: home }, stdio: "ignore" })
    if (child.pid !== undefined) started.push(child.pid)
    const ended = new Promise<{ code: number | null; signal: string | null }>((done) => child.on("exit", (code, sig) => done({ code, signal: sig })))
    await waitFor("the run to reach the point of interruption", () => ready(home))
    child.kill(signal)
    const end = await Promise.race([ended, sleep(60000).then(() => "hung" as const)])
    if (end === "hung") {
      child.kill("SIGKILL")
      throw new Error(`drt did not end within 60 s of ${signal}`)
    }
    return { ...end, home }
  }

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    it(`${signal} while lake build hangs: lake and its child are killed, the process ends by ${signal}, nothing is left in TMPDIR and no report is written`, async () => {
      const { lake, pids } = hangingLake()
      const out = join(temp(), "reports")
      const r = await interrupted(["--root", repositoryOfLinks(temp()), "--out", out], { TSL_LAKE: lake }, signal, () => pidsOf(pids).length >= 2)
      expect(r.signal).toBe(signal)
      expect(r.code).toBeNull()
      for (const pid of pidsOf(pids)) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
      expect(readdirSync(r.home)).toEqual([])
      expect(existsSync(out)).toBe(false)
    })
  }

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    it(`${signal} while the TypeScript runners work: their compile cache is not left in TMPDIR, and no report of an earlier run stands as the one of this run (T-P6-868)`, async () => {
      const dir = temp()
      mkdirSync(join(dir, "reports"))
      for (const name of ["pr.json", "divergences.json", "nightly.json"]) writeFileSync(join(dir, "reports", name), "{}")
      const oracle = join(dir, "hanging-oracle.sh")
      writeFileSync(oracle, "#!/bin/sh\ncat > /dev/null\n")
      chmodSync(oracle, 0o755)
      const r = await interrupted(
        ["--root", REPO, "--out", join(dir, "reports"), "--oracle", oracle, "--timeout", "600000", "--only", "v:apps/predicate-tree.ts"],
        {},
        signal,
        (home) => readdirSync(home).some((n) => n.startsWith("tsl-runner-")),
      )
      expect(r.signal).toBe(signal)
      expect(readdirSync(r.home)).toEqual([])
      expect(readdirSync(join(dir, "reports"))).toEqual(["nightly.json"])
    })
  }

  it.each([
    ["is killed", 'process.kill(process.pid, "SIGKILL")', "drt: shard 1/2 was ended by SIGKILL: "],
    ["ends well and leaves no report", "process.exit(0)", "drt: shard 1/2 ended without a whole report: ENOENT"],
    ["ends well and leaves half a report", 'const out = process.argv[process.argv.lastIndexOf("--out") + 1]; const fs = require("node:fs"); fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(out + "/pr.json", "{"); process.exit(0)', "drt: shard 1/2 ended without a whole report: "],
    ["is killed after half a word about its exit code", `${AT_ITS_END}fs.writeFileSync(out + "/exit-code", "0"); process.kill(process.pid, "SIGKILL") })`, "drt: shard 1/2 was ended by SIGKILL: "],
    ["says it ended with 1 and is killed", `${AT_ITS_END}fs.writeFileSync(out + "/exit-code", "1\\n"); process.kill(process.pid, "SIGKILL") })`, "drt: shard 1/2 exited with 1: "],
    ["says it ended well, without a report, and is killed", `${AT_ITS_END}fs.rmSync(out + "/pr.json"); fs.writeFileSync(out + "/exit-code", "0\\n"); process.kill(process.pid, "SIGKILL") })`, "drt: shard 1/2 ended without a whole report: ENOENT"],
  ])("a --jobs shard that %s: exit 2, the shard is named, and no report is written (T-P6-292)", async (_, does, words) => {
    const dir = temp()
    const first = join(dir, "first.cjs")
    writeFileSync(first, `if (process.argv.includes("--shard") && process.argv.includes("1/2")) { ${does} }\n`)
    const oracle = join(dir, "oracle.sh")
    // The other shard ends well, whatever its cases give.
    writeFileSync(oracle, "#!/bin/sh\nexit 1\n")
    chmodSync(oracle, 0o755)
    vi.stubEnv("NODE_OPTIONS", `--require ${first}`)
    const log = vi.spyOn(console, "log").mockImplementation(() => {})
    const err = vi.spyOn(console, "error").mockImplementation(() => {})
    try {
      expect(await runDrtCommand(["--root", REPO, "--out", join(dir, "reports"), "--oracle", oracle, "--jobs", "2", "--timeout", "100", "--cases", "1", "--only", "v:apps/predicate-tree.ts"])).toBe(2)
      expect(err.mock.calls.join("\n")).toContain(words)
      expect(existsSync(join(dir, "reports"))).toBe(false)
    } finally {
      log.mockRestore()
      err.mockRestore()
    }
  }, 60_000)

  it("--jobs where Node has no process.execve: a shard with a function that Node cannot stop ends itself, and its report and its exit code count (T-P6-292)", async () => {
    const dir = temp()
    mkdirSync(join(dir, "fixtures", "apps"), { recursive: true })
    symlinkSync(join(REPO, "fixtures", "golden"), join(dir, "fixtures", "golden"))
    for (const name of readdirSync(join(REPO, "fixtures", "apps"))) if (name !== "predicate-tree.ts") symlinkSync(join(REPO, "fixtures", "apps", name), join(dir, "fixtures", "apps", name))
    writeFileSync(join(dir, "fixtures", "apps", "predicate-tree.ts"), "export function evalTree(): boolean { for (;;) { /* for ever */ } }\n")
    // In the shards no thread stops, and the 60 s that the runner waits for one are short. Only that wait:
    // a worker that is given up while it still loads has no loop after that, and the shard waits the whole 60 s for it. The first line says that a shard ended itself.
    const first = join(dir, "first.cjs")
    writeFileSync(first, `if (process.argv.includes("--shard") && require("node:worker_threads").isMainThread) {
  const kill = process.kill
  process.kill = (pid, signal) => { if (pid === process.pid) require("node:fs").appendFileSync(${JSON.stringify(join(dir, "ended"))}, signal + "\\n"); return kill.call(process, pid, signal) }
  delete process.execve
  let told = false
  require("node:worker_threads").Worker.prototype.terminate = () => { told = true; return new Promise(() => {}) }
  const wait = globalThis.setTimeout
  globalThis.setTimeout = (f, ms, ...rest) => wait(f, told && ms > 50000 ? 200 : ms, ...rest)
}
`)
    const oracle = join(dir, "oracle.sh")
    writeFileSync(oracle, "#!/bin/sh\nexit 1\n")
    chmodSync(oracle, 0o755)
    vi.stubEnv("NODE_OPTIONS", `--require ${first}`)
    const log = vi.spyOn(console, "log").mockImplementation(() => {})
    const err = vi.spyOn(console, "error").mockImplementation(() => {})
    try {
      expect(await runDrtCommand(["--root", dir, "--out", join(dir, "reports"), "--oracle", oracle, "--jobs", "2", "--timeout", "100", "--cases", "2", "--only", "v:apps/predicate-tree.ts#evalTree"])).toBe(1)
      expect(err.mock.calls).toEqual([])
      expect(readFileSync(join(dir, "ended"), "utf8")).toBe("SIGKILL\n")
      const report = JSON.parse(readFileSync(join(dir, "reports", "pr.json"), "utf8")) as { verdict: string; totals: { cases: number; harness: number } }
      expect([report.verdict, report.totals.cases, report.totals.harness]).toEqual(["fail", 2, 2])
    } finally {
      log.mockRestore()
      err.mockRestore()
    }
  }, 60_000)

  it.each([
    ["drt", runDrtEntry],
    ["analyze", runAnalyzeCommand],
  ])("%s gives its exit code when each thread that it stopped has ended, so that a healthy run is never ended by a signal (T-P6-292)", async (name, run) => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {})
    const worker = new Worker("setInterval(() => {}, 1000)", { eval: true })
    await new Promise((done) => worker.on("online", done))
    const stop = worker.terminate.bind(worker)
    let ended = false
    worker.on("exit", () => { ended = true })
    worker.terminate = async () => {
      await new Promise((done) => setTimeout(done, 300))
      return stop()
    }
    try {
      stopBusy(`healthy-${name}`, worker, "a timer or request of the module")
      expect([await run(["--help"]), ended]).toEqual([0, true])
    } finally {
      log.mockRestore()
    }
  })

  it("SIGTERM while --jobs shards run: the shard processes are killed, the tsl-drt-shards-* directory is removed, the process ends by SIGTERM", async () => {
    const dir = temp()
    const pids = join(dir, "oracle-pids")
    const oracle = join(dir, "hanging-oracle.sh")
    // Never answers; records its pid and its parent's (a shard process); ends when its stdin closes.
    writeFileSync(oracle, `#!/bin/sh\necho "$$ $PPID" >> ${pids}\ncat > /dev/null\n`)
    chmodSync(oracle, 0o755)
    const shards = (home: string): string[] => readdirSync(home).filter((n) => n.startsWith("tsl-drt-shards-"))
    const r = await interrupted(
      ["--root", REPO, "--out", join(dir, "reports"), "--oracle", oracle, "--jobs", "2", "--timeout", "600000", "--only", "v:apps/predicate-tree.ts"],
      {},
      "SIGTERM",
      (home) => existsSync(pids) && readFileSync(pids, "utf8").trim() !== "" && shards(home).length === 1,
    )
    const shardPids = readFileSync(pids, "utf8").trim().split("\n").map((l) => Number(l.split(" ")[1]))
    for (const pid of shardPids) if (!started.includes(pid)) started.push(pid)
    expect(r.signal).toBe("SIGTERM")
    expect(r.code).toBeNull()
    for (const pid of shardPids) expect(await gone(pid), `shard ${pid} is still running`).toBe(true)
    expect(readdirSync(r.home)).toEqual([])
  })
})
