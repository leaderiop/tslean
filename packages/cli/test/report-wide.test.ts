import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import { BENCH_CATALOGUE, BENCH_MODULE, CLAIMS_INTERNAL, MAX_DOCUMENT_ARRAY, MAX_RECORDED_CHARS, claimInvariants, combineClaims, recorded } from "../src/claims.ts"
import { combine, plain, world } from "./support/claims-world.ts"
import { checkFile, dir, eachReportTest, err, files, gate, out, put, report, written } from "./support/report-run.ts"

/** The wide documents of `ts-lean report` and its gate (F6), apart from `report.test.ts` since T-P6-119. */
eachReportTest()

describe("F6: a wide input (300,000 array elements) is a located violation or a refusal, never a RangeError", () => {
  const WIDE = 300_000
  const kinds = (n: number): unknown[][] => [
    Array.from({ length: n }, (_, i) => `s${i}`),
    Array.from({ length: n }, (_, i) => i),
    Array.from({ length: n }, () => null),
    Array.from({ length: n }, (_, i) => ({ id: `d${i}` })),
  ]
  const set = (doc: any, path: (string | number)[], v: unknown): void => {
    const parent = path.slice(0, -1).reduce((a, k) => a[k], doc)
    parent[path[path.length - 1]!] = v
  }

  /* T-TRK-25: boundedness is proved by an operation count, never by the clock (a bound on the machine flaked at load
   * 120-300 and says nothing about the code). `counting` puts a counting getter on the first, the middle and the last
   * element of a wide array. A walk that makes P passes over the array reads each of those P times; a quadratic walk
   * (`indexOf` or `includes` per element, a re-scan per element, a `find` per row) reads one of them about width times
   * (150,000 to 300,000 here). The corpus code makes at most 9 passes at any position of the sweep (measured on
   * 2026-10-07 over the 40 mutations); PASS_BUDGET = 32 leaves room for a few new passes and is still three orders of
   * magnitude under the cheapest quadratic. The getter throws at the first read over the budget, so a quadratic walk
   * fails fast with a message, it does not hang for minutes. The count is independent of the load, the CPU and the
   * run: it is the same number on every machine. */
  const PASS_BUDGET = 32
  /* The vitest timeout of the in-process wide cases is a hang detector, not a bound (D-01): their work is the same at
   * any load, but it runs 15-30 times slower at a 1-minute load of 200 (the default 30 s expired at load 100-170, 120 s
   * at 200), so it is generous. It is no part of any assertion about boundedness. */
  const HANG_MS = 600_000
  /* A default-stack child is killed after this long. It is a hang detector, never a bound (D-01): the work of those
   * cases (a 300,000-element document is built, written, parsed and walked, up to twice per case) is the same at any
   * load but runs 15-30 times slower at a 1-minute load of 200, so it is generous: the slowest case ever seen took
   * 183.9 s (verify.theorems.about at a 1-minute load of 280-316, T-TRK-34), and 900 s is 4.9 times that. No
   * assertion reads the clock. The cases block the vitest worker in spawnSync, so the vitest timeout cannot interrupt
   * a hung child; this spawn timeout is the detector, and a killed child fails the case with a message naming the
   * timeout. Every spawn passes killSignal "SIGKILL": with the default SIGTERM a child that ignores it never returns. */
  const SPAWN_HANG_MS = 900_000
  /* The vitest timeout of a default-stack case is derived from its spawns, so it never speaks before a spawn timeout:
   * one spawn timeout per spawn plus 60 s for the in-process work around them. */
  const ONE_SPAWN_MS = SPAWN_HANG_MS + 60_000
  const TWO_SPAWNS_MS = 2 * SPAWN_HANG_MS + 60_000
  const counting = <T>(wide: T[], label: string): { readonly reads: readonly number[]; readonly wide: T[] } => {
    const reads = [0, 0, 0]
    ;[0, wide.length >> 1, wide.length - 1].forEach((at, s) => {
      const value = wide[at]
      Object.defineProperty(wide, at, {
        enumerable: true,
        configurable: true,
        get() {
          if (++reads[s]! > PASS_BUDGET) throw new RangeError(`${label}: element ${at} of ${wide.length} read more than ${PASS_BUDGET} times (a bounded walk makes a few passes; this one is not linear)`)
          return value
        },
      })
    })
    return { reads, wide }
  }

  it("the three positions the reviewer found (declarations, declarations[].theorems, project.modules) through combineClaims, claimInvariants and checkClaims", () => {
    for (const [name, mutate] of [
      ["declarations", (v: any, wide: unknown[]) => (v.declarations = wide)],
      ["declarations[].theorems", (v: any, wide: unknown[]) => (v.declarations[0].theorems = wide)],
      ["project.modules", (v: any, wide: unknown[]) => (v.project.modules = wide)],
    ] as const) {
      for (const wide of [kinds(WIDE)[0]!, kinds(WIDE)[3]!]) {
        const w = world()
        mutate(w.verify as any, wide)
        let doc: any
        expect(() => claimInvariants(w.verify), `${name} claimInvariants`).not.toThrow()
        expect(claimInvariants(w.verify).length, `${name} claimInvariants`).toBeGreaterThan(0)
        expect(() => (doc = plain(combine(w))), `${name} combine`).not.toThrow()
        expect(doc.verdict, name).toBe("fail")
        expect(doc.verdictReasons.length, name).toBeGreaterThan(0)
        // the combined document itself, widened at its own arrays
        const clean = plain(combine(world()))
        for (const [at, field] of [["declarations", "declarations"], ["modules", "modules"], ["verdictReasons", "verdictReasons"]] as const) {
          const d = structuredClone(clean)
          d[field] = wide
          expect(() => gate.checkClaims(d), `${at} checkClaims`).not.toThrow()
          expect(gate.checkClaims(d).length, `${at}`).toBeGreaterThan(0)
        }
        const d2 = structuredClone(clean)
        d2.declarations.find((x: any) => x.theorems.length > 0).theorems = wide
        expect(gate.checkClaims(d2).length).toBeGreaterThan(0)
      }
    }
  }, HANG_MS)

  /* Vitest workers have a larger stack than a `node` process, where a call spread of ~120k elements overflows: the
   * tests that must kill a restored `push(...x)` run in a child process with node's default stack. */
  const mutators: Record<string, string> = {
    declarations: "(v, w) => { v.declarations = w }",
    theorems: "(v, w) => { v.declarations[0].theorems = w }",
    modules: "(v, w) => { v.project.modules = w }",
  }
  for (const [name, fn] of Object.entries(mutators)) {
    for (const kind of [0, 3]) {
      it(`default-stack child: claimInvariants, combineClaims and the CLI on ${name} with 300,000 elements (kind ${kind}) neither throw nor crash`, () => {
        const w = world()
        ;(w.verify as any).declarations ??= []
        const wide = kinds(WIDE)[kind]!
        const mutate = eval(fn) as (v: any, w: unknown[]) => void
        mutate(w.verify, wide)
        const f = files(w)
        const probe = `
          import { claimInvariants } from ${JSON.stringify(pathToFileURL(join(process.cwd(), "packages/cli/src/claims.ts")).href)}
          import { readFileSync } from "node:fs"
          const v = JSON.parse(readFileSync(${JSON.stringify(f.verify)}, "utf8"))
          const violations = claimInvariants(v)
          console.log(violations.length, violations.some((x) => x.startsWith(${JSON.stringify(CLAIMS_INTERNAL)})) ? "internal" : "clean")`
        const r = spawnSync(process.execPath, ["--experimental-strip-types", "--input-type=module", "-e", probe], { encoding: "utf8", maxBuffer: 1 << 28, timeout: SPAWN_HANG_MS, killSignal: "SIGKILL" })
        expect(r.error, `${name} claimInvariants child timed out`).toBeUndefined()
        expect(r.stderr.replace(/\(node:\d+\)[^\n]*\n/g, ""), `${name} claimInvariants`).not.toMatch(/RangeError/)
        expect(r.status, `${name} claimInvariants exit`).toBe(0)
        const [count, marker] = r.stdout.trim().split(" ")
        expect(Number(count)).toBeGreaterThan(0)
        expect(marker, `${name} claimInvariants returned a ${CLAIMS_INTERNAL} violation`).toBe("clean")
        const cli = spawnSync(process.execPath, ["--experimental-strip-types", "packages/cli/src/main.ts", "report", "--verify", f.verify, "--smt", f.smt, "--drt", f.drt, "--divergences", f.divergences, "--out", join(dir, "child-claims.json")], { encoding: "utf8", maxBuffer: 1 << 28, timeout: SPAWN_HANG_MS, killSignal: "SIGKILL" })
        expect(cli.error, `${name} CLI child timed out`).toBeUndefined()
        expect(cli.stderr, `${name} CLI stderr`).not.toMatch(/RangeError|Maximum call stack/)
        expect(cli.status, `${name} CLI exit (2: the located refusal)`).toBe(2)
        expect(cli.stderr).toMatch(/--verify .*: (declarations|declarations\.0\.theorems|project\.modules) is an array of 300000 elements, more than 50000/)
        expect(cli.stderr.length).toBeLessThan(5000)
      }, TWO_SPAWNS_MS)
    }
  }

  for (const field of ["declarations", "modules"]) {
    it(`default-stack child: the gate (path mode) on a claims document with 300,000 ${field} is exit 1 with violations, not a crash`, () => {
      const d = structuredClone(plain(combine(world())))
      d[field] = kinds(WIDE)[0]
      const file = put(`wide-${field}.json`, d)
      const r = spawnSync(process.execPath, ["--experimental-strip-types", "scripts/check-report-claims.mjs", file], { encoding: "utf8", maxBuffer: 1 << 28, timeout: SPAWN_HANG_MS, killSignal: "SIGKILL" })
      expect(r.error, `${field} gate child timed out`).toBeUndefined()
      expect(r.stderr, field).not.toMatch(/RangeError|Maximum call stack/)
      expect(r.stderr, `${field}: the gate printed a swallowed error`).not.toContain(CLAIMS_INTERNAL)
      expect(r.status, field).toBe(1)
    }, ONE_SPAWN_MS)
  }
  for (const name of ["claims.theorems", "claims.declarations.theorems.strings", "verify.theorems", "verify.theorems.about", "verify.modules.valid", "smt.functions.bounded", "smt.bench.entries", "judgeSpec.bounded", "drt.functions.strings", "verify.declarations.deps", "claims.declarations.deps"]) {
    it(`default-stack child (${name}): 300,000 elements at the position are judged without a RangeError`, () => {
      const r = spawnSync(process.execPath, ["--experimental-strip-types", join(process.cwd(), "packages/cli/test/support/wide-child.ts"), name], { encoding: "utf8", maxBuffer: 1 << 28, timeout: SPAWN_HANG_MS, killSignal: "SIGKILL" })
      expect(r.error, `${name} child timed out`).toBeUndefined()
      expect(r.stderr.replace(/\(node:\d+\)[^\n]*\n/g, ""), name).not.toMatch(/RangeError|Maximum call stack/)
      expect(r.stderr, `${name}: the child saw a swallowed error`).not.toContain(CLAIMS_INTERNAL)
      expect(r.stdout, name).toMatch(/^ok \d+/)
      expect(r.status, name).toBe(0)
    }, ONE_SPAWN_MS)
  }
  it("ts-lean report refuses a 300,000-element array at any position with a located exit 2 (the cap is MAX_DOCUMENT_ARRAY = 50,000); a real-sized one is not refused", async () => {
    expect(MAX_DOCUMENT_ARRAY).toBeGreaterThan(10_000)
    for (const [which, mutate] of [
      ["verify", (v: any) => (v.declarations = kinds(WIDE)[0])],
      ["verify", (v: any) => (v.declarations[0].theorems = kinds(WIDE)[3])],
      ["verify", (v: any) => (v.project.modules = kinds(WIDE)[0])],
      ["smt", (v: any) => (v.modules = kinds(WIDE)[1])],
      ["drt", (v: any) => (v.functions = kinds(WIDE)[2])],
      ["divergences", (v: any) => (v.divergences = kinds(WIDE)[0])],
    ] as const) {
      const w = world()
      mutate((w as any)[which])
      err.length = 0
      expect(await report(w), which).toBe(2)
      expect(err.join("\n")).toMatch(/is an array of 300000 elements, more than 50000/)
    }
    const w = world()
    w.verify.declarations = [...w.verify.declarations, ...Array.from({ length: 60 }, (_, i) => ({ ...w.verify.declarations[0], id: `v:z.ts#g${i}` }))]
    expect(await report(w)).not.toBe(2)
  })
  it("the gate in path mode on a document with 300,000-element arrays is exit 1 (violations), not an exception", () => {
    const clean = plain(combine(world()))
    for (const field of ["declarations", "modules"]) {
      const d = structuredClone(clean)
      d[field] = kinds(WIDE)[0]
      expect(checkFile(d), field).toBe(1)
    }
  })

  it("seeded wide sweep: 150k-300k elements at every array path (depth <= 3) of all five documents never throws", () => {
    let n = 0
    let walked = 0
    let mostPasses = 0
    let state = 0x2545f491
    const rnd = (): number => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32)
    const base = world()
    const arrayPaths = (v: unknown, at: (string | number)[], out: (string | number)[][]): void => {
      if (at.length > 3) return
      if (Array.isArray(v)) {
        out.push(at)
        // one representative element per array: the walk stays bounded
        if (v.length > 0) arrayPaths(v[0], [...at, 0], out)
      } else if (typeof v === "object" && v !== null) for (const [k, x] of Object.entries(v)) arrayPaths(x, [...at, k], out)
    }
    const names = ["verify", "smt", "drt", "divergences"] as const
    const claims = plain(combine(base))
    for (const name of [...names, "claims"] as const) {
      const src = name === "claims" ? claims : plain(base[name as (typeof names)[number]])
      const paths: (string | number)[][] = []
      arrayPaths(src, [], paths)
      for (const p of paths.filter((x) => x.length > 0)) {
        const size = 150_000 + Math.floor(rnd() * 150_000)
        const at = `${name} ${p.join(".")}`
        const { reads, wide } = counting(kinds(size)[Math.floor(rnd() * 4)]!, at)
        n++
        if (name === "claims") {
          const d = structuredClone(src)
          set(d, p, wide)
          expect(() => gate.checkClaims(d), at).not.toThrow()
        } else {
          const w = world()
          set((w as any)[name], p, wide)
          expect(() => combine(w), at).not.toThrow()
        }
        const passes = Math.max(...reads)
        expect(passes, `${at}: passes over ${wide.length} elements`).toBeLessThanOrEqual(PASS_BUDGET)
        mostPasses = Math.max(mostPasses, passes)
        if (passes > 0) walked++
      }
    }
    expect(n).toBeGreaterThan(20)
    // the counting is live: the code does walk the wide arrays (a count that never moves proves nothing)
    expect(walked, `${n} wide mutations, ${walked} walked`).toBeGreaterThan(n / 2)
    expect(mostPasses).toBeGreaterThan(1)
  }, HANG_MS)

  /* T-CLAIM-09 (C08.14): the cases above widen an array with elements the first shape check refuses (strings, numbers,
   * nulls, `{id}`), so the walk stops before any per-row loop. This case widens `smt.functions` and `smt.bench.entries`
   * with rows that PASS the shape check (each is a copy of a real row of `world()`, with its own function name), so
   * every per-row loop of `claimInvariants` and `combineClaims` runs over the full width. `sentinels` puts counting
   * getters on the identity and verdict fields of the first, the middle and the last row: a walk that finds or compares
   * rows by property per row (`copy.indexOf`, `find`, `includes`, a re-scan per row) reads one row's property about
   * width times and trips PASS_BUDGET; a linear extra pass reads each property once more and stays inside it. */
  const sentinels = <T extends Record<string, unknown>>(wide: T[], props: readonly string[], label: string): { readonly reads: Record<string, number[]> } => {
    const reads: Record<string, number[]> = Object.fromEntries(props.map((p) => [p, [0, 0, 0]]))
    ;[0, wide.length >> 1, wide.length - 1].forEach((at, s) => {
      const row = wide[at]!
      for (const prop of props) {
        const value = row[prop]
        Object.defineProperty(row, prop, {
          enumerable: true,
          configurable: true,
          get() {
            if (++reads[prop]![s]! > PASS_BUDGET) throw new RangeError(`${label}: ${prop} of row ${at} of ${wide.length} read more than ${PASS_BUDGET} times (a bounded walk makes a few passes; this one is not linear)`)
            return value
          },
        })
      }
    })
    return { reads }
  }
  it("T-CLAIM-09 (C08.14): 150,000 VALID smt rows and 150,000 shaped bench entries are walked in bounded passes by claimInvariants and combineClaims (sentinel property reads, never a clock)", () => {
    const WIDE_ROWS = 150_000
    const w = world()
    const rows = Array.from({ length: WIDE_ROWS }, (_, i) => ({ module: "a.ts", fn: `w${i}`, verdict: "BOUNDED", query: "spec", depth: 3 }))
    const entries = Array.from({ length: WIDE_ROWS }, (_, i) => ({ module: BENCH_MODULE, fn: `x${i}`, bug: BENCH_CATALOGUE[i % BENCH_CATALOGUE.length]!.bug, verdict: "BOUNDED" }))
    const rowProps = ["module", "fn", "verdict", "query", "depth"] as const
    const entryProps = ["module", "fn", "bug", "verdict"] as const
    const smtReads = sentinels(rows, rowProps, "smt.functions").reads
    const benchReads = sentinels(entries, entryProps, "smt.bench.entries").reads
    w.smt.functions = rows
    w.smt.bench = { set: "wide", entries, confirmedCount: 0 }
    let violations: readonly string[] = []
    let doc: any
    // (a) no throw and no RangeError (a sentinel over its budget throws one)
    expect(() => (violations = claimInvariants(w.smt))).not.toThrow()
    expect(() => (doc = plain(combine(w)))).not.toThrow()
    // the input really was walked to its end: the combined report holds one reason per unlisted function, and the bench
    // entries are located one by one (a refused or short-circuited input would pass the budget vacuously)
    expect(doc.verdictReasons.filter((r: string) => r.endsWith("evidence about a declaration the verify report does not list")).length, "one reason per row").toBe(WIDE_ROWS)
    expect(violations.filter((v) => v.includes("is not a bench function")).length, "one violation per bench entry").toBe(WIDE_ROWS)
    expect(violations.length, "summary and missing-entry violations come on top").toBeGreaterThanOrEqual(WIDE_ROWS)
    expect(doc.declarations.length).toBe(5)
    // (b) each sentinel property of each position was read at most PASS_BUDGET times, (c) and was read at all
    for (const [label, reads] of [["smt.functions", smtReads], ["smt.bench.entries", benchReads]] as const) {
      for (const [prop, counts] of Object.entries(reads)) {
        for (const [s, n] of counts.entries()) {
          expect(n, `${label}[${["first", "middle", "last"][s]}].${prop} reads`).toBeLessThanOrEqual(PASS_BUDGET)
          expect(n, `${label}[${["first", "middle", "last"][s]}].${prop} is read at all (liveness)`).toBeGreaterThan(0)
        }
      }
    }
  }, HANG_MS)

  it("recorded() is bounded: a 1,000,000-key object is named in a short text, by reading a bounded number of its values, and short values print unchanged", () => {
    /* T-TRK-25: the bound is on the work, not on the clock. The object has 1,000,000 plain keys and counting getters
     * at keys 100, 1,000, 10,000, 100,000 and 999,999. `recorded` stops at MAX_RECORDED_CHARS = 200 characters, and
     * every key it prints costs at least four of them (`"k":`), so it reads at most 50 values, all of them among the
     * first 50 keys: no getter (the first is key 100) is ever read. A walk that does not stop at the bound (the early
     * stop removed, or a `JSON.stringify` of the whole value) reads every getter. The count is the same on every
     * machine; the old assertion (under 500 ms) failed at 756-1080 ms at load 120-300 with the code unchanged. */
    const big: Record<string, number> = {}
    for (let i = 0; i < 1_000_000; i++) big[`k${i}`] = i
    const reached: number[] = []
    for (const at of [100, 1_000, 10_000, 100_000, 999_999]) {
      Object.defineProperty(big, `k${at}`, { enumerable: true, configurable: true, get: () => (reached.push(at), at) })
    }
    const text = recorded(big)
    expect(reached, "keys past the 100th that recorded() read").toEqual([])
    expect(text.length).toBeLessThanOrEqual(MAX_RECORDED_CHARS + "...[truncated]".length)
    expect(text.endsWith("...[truncated]")).toBe(true)
    expect(recorded("x".repeat(1_500_000)).length).toBeLessThanOrEqual(MAX_RECORDED_CHARS + 14)
    expect(recorded({ a: [1, "b", null, true], c: {} })).toBe('{"a":[1,"b",null,true],"c":{}}')
    expect(recorded([undefined, 1])).toBe("[null,1]")
    expect(recorded(5n)).toBe("<a value that is not serializable>")
    expect(recorded(Number.NaN)).toBe("NaN")
    const d = structuredClone(plain(combine(world())))
    d.verdict = "fail"
    d.verdictReasons = [big]
    expect(gate.checkClaims(d).join("\n")).toContain("...[truncated]")
  }, HANG_MS)
})
