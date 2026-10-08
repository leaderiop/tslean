import { execFileSync } from "node:child_process"
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { caseArbitrary } from "@ts-lean/drt"
import type { DrtFunction } from "@ts-lean/drt"
import { TslValueError } from "@ts-lean/tsir"
import type { TsirType } from "@ts-lean/tsir"
import { afterEach, describe, expect, it, vi } from "vitest"
import { DEFAULT_SEED, parseDrtArgs, runDrtCommand } from "../src/commands/drt.ts"
import { readTsirGoldens } from "../src/corpus.ts"
import { LeanToolchainError, toolchainVersion } from "../src/lean/index.ts"
import type { LeanRun, LeanToolchain } from "../src/lean/index.ts"
import { NIGHTLY_MIN_TOTAL, PR_CASES, buildOracle, corpusFunctions, isOracleCommand, profileCases } from "../src/pipeline/drt-corpus.ts"

/* T-P4-05: `ts-lean drt` argument parsing and the corpus it runs. The gate
 * itself is exercised by packages/cli/test/drt-gate.test.ts and check-step
 * 80-drt-pr (T-PIPE-05 moved it there from packages/drt/test/run.test.ts).
 * T-PIPE-09: the command's exit code when the oracle cannot be built, the
 * profile arithmetic against literals, and `mutatesParams` (a declared-mutated function is run: T-RUN-06). */

const REPO = resolve(import.meta.dirname, "../../..")
const ENV = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env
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
    execFileSync("chmod", ["755", path])
    return path
  }
  const pinned = toolchainVersion(readFileSync(join(REPO, "lean-toolchain"), "utf8"))
  /** The command, in process, no `--oracle`, no `--no-build`; the output it wrote. */
  const run = async (): Promise<{ code: number; stderr: string; stdout: string; out: string }> => {
    const out = join(temp(), "reports")
    const err = vi.spyOn(console, "error").mockImplementation(() => {})
    const log = vi.spyOn(console, "log").mockImplementation(() => {})
    const code = await runDrtCommand(["--root", REPO, "--out", out])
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

  it("an oracle entry refused with a codec text is refused by the generator when the text is a parameter's", () => {
    for (const fn of functions) {
      if (fn.refused === null || TRANSLATOR_REFUSED.test(fn.refused)) continue
      const texts = new Set(fn.params.flatMap((p) => { const o = codec.form(p); return "refused" in o ? [o.refused] : [] }))
      let thrown: unknown
      try { caseArbitrary(fn, codec, literals.get(fn.module)) } catch (error) { thrown = error }
      if (texts.has(fn.refused)) expect(thrown, fn.key).toBeInstanceOf(TslValueError)
    }
  })

  it("the same holds with every first parameter replaced by a type without a form: equal text, in the oracle table and in the generator", () => {
    const refusals: readonly TsirType[] = [
      { k: "bigint" },
      { k: "null" },
      { k: "fn", params: [], result: { k: "num" }, throws: null },
      { k: "option", some: { k: "num" }, none: "null" },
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
