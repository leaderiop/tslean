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
