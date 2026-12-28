// T-PS-14: runCheck shares one Z3 WebAssembly instance between calls made
// close together (the per-call `init` + `killThreads` was most of the TSL-E5
// bench latency). Sharing is sound only if no state of one script reaches
// another: each call builds its own context and solver. These tests would
// fail if a context, a solver or its assertions were reused.

import { describe, expect, it } from "vitest"

import { runCheck } from "../src/check.ts"

describe("runCheck isolation under a shared solver instance", () => {
  it("a constant declared by one script is not declared in the next (same name, other sort)", async () => {
    const a = await runCheck("(declare-const x Int)\n(assert (> x 5))")
    expect(a.status).toBe("sat")
    const b = await runCheck("(declare-const x Bool)\n(assert x)")
    expect(b.status).toBe("sat")
    expect(b.model).toMatch(/define-fun x \(\) Bool\s+true/)
  })

  it("assertions of one script do not constrain the next", async () => {
    expect((await runCheck("(declare-const x Int)\n(assert (> x 5))\n(assert (< x 3))")).status).toBe("unsat")
    const b = await runCheck("(declare-const x Int)\n(assert (< x 3))")
    expect(b.status).toBe("sat")
    const value = /define-fun x \(\) Int\s+(\(- \d+\)|\d+)/.exec(b.model ?? "")?.[1] ?? ""
    const n = value.startsWith("(-") ? -Number(value.replace(/[^\d]/g, "")) : Number(value)
    expect(n).toBeLessThan(3)
  })

  it("datatype and function declarations do not leak (redeclaring them is not an error)", async () => {
    const script = "(declare-datatypes ((D 0)) (((mk (f Int)))))\n(declare-fun g (D) Int)\n(declare-const d D)\n(assert (= (g d) (f d)))"
    for (let i = 0; i < 3; i += 1) expect((await runCheck(script)).status).toBe("sat")
  })

  it("concurrent checks answer as they do one at a time", async () => {
    const scripts = Array.from({ length: 12 }, (_, i) =>
      i % 2 === 0
        ? `(declare-const y Int)\n(assert (= y ${i}))`
        : `(declare-const y Int)\n(assert (= y ${i}))\n(assert (= y ${i + 1}))`)
    const sequential: string[] = []
    for (const s of scripts) sequential.push((await runCheck(s)).status)
    const concurrent = (await Promise.all(scripts.map((s) => runCheck(s)))).map((r) => r.status)
    expect(concurrent).toEqual(sequential)
    expect(sequential).toEqual(scripts.map((_, i) => (i % 2 === 0 ? "sat" : "unsat")))
  })

  it("a script that fails to parse does not poison the instance", async () => {
    await expect(runCheck("(assert (undeclared-symbol))")).rejects.toThrow()
    expect((await runCheck("(declare-const z Int)\n(assert (= z 1))")).status).toBe("sat")
  })

  it("instances are retired and replaced: long and concurrent runs keep answering (no WebAssembly OOM)", async () => {
    // A shared instance never frees its contexts; before retirement a test
    // file's worth of checks aborted with "Cannot enlarge memory arrays".
    const script = (i: number): string => `(declare-const y Int)\n(assert (= y ${i}))${i % 3 === 0 ? `\n(assert (= y ${i + 1}))` : ""}`
    const expected = (i: number): string => (i % 3 === 0 ? "unsat" : "sat")
    for (let i = 0; i < 110; i += 1) expect((await runCheck(script(i))).status).toBe(expected(i))
    const burst = await Promise.all(Array.from({ length: 110 }, (_, i) => runCheck(script(i))))
    expect(burst.map((r) => r.status)).toEqual(Array.from({ length: 110 }, (_, i) => expected(i)))
  }, 300_000)

})

// Reviewer probes (omp-reviewer-2, T-PS-14): a script's `set-option` sets a
// Z3 global parameter; without the per-check reset and the per-instance
// queue, `:pp.decimal` changed the next model's text and `:rlimit 1` made
// every later check of the instance `unknown` (5 of these 6 failed).
const HARD = "(declare-const x (_ BitVec 32))\n(declare-const y (_ BitVec 32))\n(assert (bvugt x #x00000001))\n(assert (bvugt y #x00000001))\n(assert (= (bvmul ((_ zero_extend 32) x) ((_ zero_extend 32) y)) #x000000e8d6ca6163))"
// T-PS-19: HARD takes ≈ 18 s of solver time (Z3 wasm, idle machine), so a
// check that must answer `sat` with it within 120 s failed whenever load
// slowed the solver more than ≈ 6.7× (a loaded `pnpm check`). Measured: the
// `unknown` came from that check's OWN budget (reason "timeout", after the
// full budget, the same whether the check before it set `:timeout 1` or
// not), never from a leaked parameter. A check that must answer `sat` now
// uses MEDIUM (≈ 0.43 s, same 120 s budget: ≈ 280× headroom instead of
// ≈ 6.7×). HARD stays where a check must run out of time or resources. Each
// test that asserts "the previous script's limit does not bind this check"
// also asserts that MEDIUM itself cannot be solved under that limit, so the
// test still fails if the limit leaks.
// The limits are 20 ms and not 1 (T-P6-470): Z3 loses a limit that ends before its search has begun, in 4 of 500 checks with 1 ms.
const MEDIUM = "(declare-const x (_ BitVec 24))\n(declare-const y (_ BitVec 24))\n(assert (bvugt x #x000001))\n(assert (bvugt y #x000001))\n(assert (= (bvmul ((_ zero_extend 24) x) ((_ zero_extend 24) y)) #x000000ff800f))"
const valueOf = (model: string | undefined, name: string): string => new RegExp(`define-fun ${name} \\(\\) \\w+\\s+([^\\n]+)\\)`).exec(model ?? "")?.[1]?.trim() ?? ""

describe("runCheck isolation of global parameters and interrupted checks", () => {
  it("a script's pp option does not reach the next model", async () => {
    const b = "(declare-const r Real)\n(assert (= (* 3.0 r) 1.0))"
    const base = await runCheck(b)
    const a = await runCheck(`(set-option :pp.decimal true)\n${b}`)
    const again = await runCheck(b)
    expect(a.model).not.toBe(base.model)
    expect(again.model).toBe(base.model)
  })

  it("an rlimit set by one script does not starve the next", async () => {
    // The limit binds MEDIUM: were it to leak, b could not be sat.
    expect((await runCheck(`(set-option :rlimit 1)\n${MEDIUM}`)).status).toBe("unknown")
    const a = await runCheck(`(set-option :rlimit 1)\n${HARD}`)
    const b = await runCheck(MEDIUM, 120_000)
    expect(a.status).toBe("unknown")
    expect(b.status).toBe("sat")
  }, 200_000)

  it("a timed-out check leaves the next check able to answer (sequential and concurrent)", async () => {
    const a = await runCheck(HARD, 20)
    const b = await runCheck("(declare-const z Int)\n(assert (= z 41))")
    expect(a.status).toBe("unknown")
    expect(b.status).toBe("sat")
    expect(valueOf(b.model, "z")).toBe("41")
    const c = await runCheck(MEDIUM, 120_000)
    expect(c.status).toBe("sat")
    const [d, e] = await Promise.all([runCheck(HARD, 20), runCheck("(declare-const z Int)\n(assert (= z 42))")])
    expect(d.status).toBe("unknown")
    expect(e.status).toBe("sat")
    expect(valueOf(e.model, "z")).toBe("42")
  }, 300_000)

  it("a script that sets a short timeout at its end does not bind the next check", async () => {
    // The limit binds MEDIUM: were it to leak, b could not be sat.
    expect((await runCheck(`${MEDIUM}\n(set-option :timeout 20)`)).status).toBe("unknown")
    const a = await runCheck(`${HARD}\n(set-option :timeout 20)`)
    const b = await runCheck(MEDIUM, 120_000)
    expect(a.status).not.toBe("sat")
    expect(b.status).toBe("sat")
  }, 300_000)

  it("a script that sets a limit and then fails to parse does not bind the next check", async () => {
    // Reviewer probe (T-PS-19): the set-option runs before the parse error,
    // so the limit is set on the instance and the failing check never gets
    // to a normal return. Red when the reset only runs on the success path.
    await expect(runCheck(`(set-option :rlimit 1)\n(assert (undeclared-symbol))`)).rejects.toThrow()
    expect((await runCheck(MEDIUM, 120_000)).status).toBe("sat")
    await expect(runCheck(`${MEDIUM}\n(set-option :rlimit 1)\n(assert (undeclared-symbol))`)).rejects.toThrow()
    expect((await runCheck(MEDIUM, 120_000)).status).toBe("sat")
    const r = "(declare-const r Real)\n(assert (= (* 3.0 r) 1.0))"
    const base = await runCheck(r)
    await expect(runCheck(`(set-option :pp.decimal true)\n(assert (undeclared-symbol))`)).rejects.toThrow()
    expect((await runCheck(r)).model).toBe(base.model)
  }, 300_000)

  it("retirement mid-batch keeps every model's values", async () => {
    const script = (i: number): string => `(declare-const y Int)\n(assert (= y ${i}))${i % 5 === 0 ? `\n(assert (= y ${i + 1}))` : ""}`
    const burst = await Promise.all(Array.from({ length: 150 }, (_, i) => runCheck(script(i))))
    burst.forEach((r, i) => {
      expect(r.status).toBe(i % 5 === 0 ? "unsat" : "sat")
      if (i % 5 !== 0) expect(valueOf(r.model, "y")).toBe(String(i))
    })
  }, 300_000)

  it("a check after the idle shutdown starts a fresh instance", async () => {
    expect((await runCheck("(declare-const z Int)\n(assert (= z 7))")).status).toBe("sat")
    await new Promise((r) => setTimeout(r, 400))
    const b = await runCheck("(declare-const z Int)\n(assert (= z 8))")
    expect(valueOf(b.model, "z")).toBe("8")
    await new Promise((r) => setTimeout(r, 240))
    const c = await runCheck("(declare-const z Int)\n(assert (= z 9))")
    expect(valueOf(c.model, "z")).toBe("9")
  })
})
