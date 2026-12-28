// T-P6-470: z3-solver never gave its memory back, and `analyze` on 100 small functions took 8.2 GB. Both causes have a row: the context
// of each check (≈ 8 MB), and the instance that is ended but still held. In a process of its own: the test files share one.

import { execFileSync } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

const inOwnProcess = (program: string): unknown => {
  const at = (file: string): string => JSON.stringify(new URL(`../src/${file}`, import.meta.url).href)
  const text = `import { runCheck } from ${at("check.ts")}\nimport { startZ3 } from ${at("z3-instance.ts")}\n${program}\nprocess.exit(0)`
  // A file, not `--input-type`: the threads that Z3 starts get the options of the program, and that one is refused there.
  const dir = mkdtempSync(path.join(tmpdir(), "tsl-solver-"))
  try {
    writeFileSync(path.join(dir, "program.mjs"), text)
    return JSON.parse(execFileSync("node", ["--expose-gc", "--no-warnings", path.join(dir, "program.mjs")], { cwd: fileURLToPath(new URL("..", import.meta.url)), encoding: "utf8" }))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
/** The most memory the process had, in MB. Not `maxRSS`: that counts from before the program started, when the child was still a copy of
 * the process that runs the tests, and in a whole run it said how big that one was: 1,053 to 1,473 MB on GitHub (T-P6-516). */
const PEAK = `(() => {
  const maxRSS = Math.round(process.resourceUsage().maxRSS / 1000)
  const own = process.platform === "linux" ? /VmHWM:\\s+(\\d+) kB/.exec(process.getBuiltinModule("node:fs").readFileSync("/proc/self/status", "utf8")) : null
  return { mb: own === null ? maxRSS : Math.round(Number(own[1]) / 1000), maxRSS, now: process.memoryUsage() }
})()`
interface Peak {
  readonly mb: number
}

describe("the memory of the solver does not grow with the number of checks (T-P6-470)", () => {
  it("300 checks, on seven instances, stay under 600 MB (2,700 MB before)", () => {
    const said = inOwnProcess(`
      let right = 0
      for (let i = 0; i < 300; i++) {
        const { status } = await runCheck(\`(declare-const y Int)(assert (= y \${i}))\${i % 3 === 0 ? "(assert (= y -1))" : ""}\`)
        if (status === (i % 3 === 0 ? "unsat" : "sat")) right++
      }
      console.log(JSON.stringify({ right, peak: ${PEAK} }))`) as { right: number; peak: Peak }
    expect(said.right).toBe(300)
    expect(said.peak.mb, JSON.stringify(said.peak)).toBeLessThan(600)
  }, 120_000)

  it("nor do scripts that Z3 refuses", () => {
    const said = inOwnProcess(`
      let refused = 0
      for (let i = 0; i < 150; i++) await runCheck(\`(declare-const y Int)(assert (undeclared \${i}))\`).catch((e) => { if (/undeclared/.test(e.message)) refused++ })
      console.log(JSON.stringify({ refused, peak: ${PEAK} }))`) as { refused: number; peak: Peak }
    expect(said.refused).toBe(150)
    expect(said.peak.mb, JSON.stringify(said.peak)).toBeLessThan(600)
  }, 120_000)

  /** The answers of `first` and of two checks that wait behind it, how many instances those took, and the answer of one more. */
  const answers = (first: string): unknown => inOwnProcess(`
      const start = WebAssembly.instantiate
      let instances = 0
      WebAssembly.instantiate = (...given) => { instances++; return start(...given) }
      const all = [runCheck(${first}, 60_000), runCheck("(declare-const z Int)(assert (= z 41))"), runCheck("(assert false)")]
      const said = await Promise.race([Promise.allSettled(all), new Promise((r) => setTimeout(() => r([]), 100_000))])
      const took = instances
      const next = said.length === 0 ? "none" : (await runCheck("(assert true)")).status
      console.log(JSON.stringify({ said: [...said.map((one) => one.reason?.message ?? [one.value.status, one.value.reason].join(" ").trim()), next], instances: took }))`)

  it.each([
    ["is given up", ""],
    ["ends the program where Z3 does not look in time", "(set-option :memory_high_watermark_mb 0)(set-option :memory_max_size 200)"],
  ])("a search that fills the memory %s: that is unknown, and the next checks are answered (T-P6-475)", (_, limits) => {
    const bits = `[...Array(24).keys()].map((i) => \`(declare-const x\${i} (_ BitVec 128))(declare-const y\${i} (_ BitVec 128))\`).join("") + [...Array(24).keys()].map((i) => \`(assert (= (bvmul x\${i} y\${i}) (bvmul y\${i} x\${(i + 1) % 24})))(assert (bvugt (bvurem x\${i} y\${i}) (bvudiv y\${(i + 3) % 24} x\${i})))\`).join("")`
    expect(answers(`"(set-option :timeout 60000)${limits}" + ${bits}`)).toEqual({ said: ["unknown out of memory", "sat", "unsat", "sat"], instances: expect.any(Number) })
  }, 180_000)

  it("a script that fills it while it is read ends the program: that is unknown too, and the checks that wait go to a fresh one (T-P6-475)", () => {
    const big = "\"(set-option :memory_max_size 20)(declare-fun f (Int) Int)\" + Array.from({ length: 60000 }, (_, i) => `(declare-const q${i} Int)(assert (> (f q${i}) (+ q${i} ${i})))`).join(\"\")"
    expect(answers(big)).toEqual({ said: ["unknown out of memory", "sat", "unsat", "sat"], instances: 2 })
  }, 120_000)

  it("a search that reaches the second limit and says so only in its reason ends the program too (T-P6-475)", () => {
    const sequence = "\"(set-option :timeout 60000)(set-option :memory_high_watermark_mb 0)(set-option :memory_max_size 40)(declare-const s (Seq Int))(assert (= (seq.len s) 60))\" + Array.from({ length: 60 }, (_, i) => `(assert (= (seq.nth s ${i}) ${i * 7}))`).join(\"\")"
    expect(answers(sequence)).toEqual({ said: ["unknown out of memory", "sat", "unsat", "sat"], instances: 2 })
  }, 120_000)

  it("a search that gives up at the first limit and says only that it was canceled: the memory is named, and nothing of it is said of a later check", () => {
    const sequence = "\"(set-option :timeout 60000)(set-option :memory_high_watermark_mb 40)(declare-const s (Seq Int))(assert (= (seq.len s) 60))\" + Array.from({ length: 60 }, (_, i) => `(assert (= (seq.nth s ${i}) ${i * 7}))`).join(\"\")"
    expect(answers(sequence)).toEqual({ said: ["unknown out of memory", "sat", "unsat", "sat"], instances: 2 })
  }, 120_000)

  it.each([
    // 20,000 constants take more than 30 MB, and `rlimit` then ends the search.
    ["ends for another reason names that one, not the memory", `[await runCheck(many + "(set-option :rlimit 3000)(set-option :memory_high_watermark_mb 30)" + hard)]`, ["unknown no reason"]],
    ["follows a script that took the memory and was refused does not name it", `[await runCheck(many + "(assert (undeclared 1))").catch((e) => ({ status: /undeclared/.test(e.message) ? "refused" : e.message })), await runCheck("(set-option :rlimit 3000)(set-option :memory_high_watermark_mb 30)" + hard)]`, ["refused no reason", "unknown no reason"]],
  ])("a search that %s", (_, checks, said) => {
    expect(inOwnProcess(`
      const many = Array.from({ length: 20000 }, (_, i) => \`(declare-const q\${i} Int)(assert (> q\${i} \${i}))\`).join("")
      const hard = "(declare-const a Int)(declare-const b Int)(declare-const c Int)(assert (> a 0))(assert (> b 0))(assert (> c 0))(assert (= (+ (* a a a) (* b b b)) (* c c c)))"
      const all = ${checks}
      console.log(JSON.stringify(all.map(({ status, reason }) => \`\${status} \${reason ?? "no reason"}\`)))`)).toEqual(said)
  }, 120_000)

  it("a script that is refused after it took all the memory a check may take: the next check goes to a fresh program", () => {
    expect(inOwnProcess(`
      const start = WebAssembly.instantiate
      let instances = 0
      WebAssembly.instantiate = (...given) => { instances++; return start(...given) }
      await runCheck("(set-option :memory_high_watermark_mb 30)" + Array.from({ length: 20000 }, (_, i) => \`(declare-const q\${i} Int)(assert (> q\${i} \${i}))\`).join("") + "(assert (undeclared 1))").catch(() => {})
      console.log(JSON.stringify([(await runCheck("(assert true)")).status, instances]))`)).toEqual(["sat", 2])
  }, 120_000)

  it("a search that runs out of time below the limit does not name the memory", () => {
    const cubes = "\"(declare-const a Int)(declare-const b Int)(declare-const c Int)(assert (> a 0))(assert (> b 0))(assert (> c 0))(assert (= (+ (* a a a) (* b b b)) (* c c c)))\""
    expect(inOwnProcess(`
      const { status, reason } = await runCheck(${cubes}, 500)
      console.log(JSON.stringify([status, reason ?? "no reason"]))`)).toEqual(["unknown", "no reason"])
  }, 120_000)

  it("a thread that ends in an error when no check runs costs no check its answer (T-P6-475)", () => {
    expect(inOwnProcess(`
      const threads = []
      const node = process.getBuiltinModule("node:worker_threads")
      node.Worker = class extends node.Worker { constructor(...given) { super(...given); threads.push(this) } }
      const first = await runCheck("(assert true)")
      // An error of a worker comes in a turn of its own.
      await new Promise((r) => setImmediate(() => { threads[0].emit("error", new Error("Cannot enlarge memory arrays")); setImmediate(r) }))
      console.log(JSON.stringify([first.status, (await runCheck("(assert false)")).status]))`)).toEqual(["sat", "unsat"])
  }, 120_000)

  it("a thread of the program that ends in an error ends its check, and not the process (T-P6-475)", () => {
    // As the full 2 GiB do, which take a quarter of a minute to fill.
    expect(inOwnProcess(`
      const threads = []
      const node = process.getBuiltinModule("node:worker_threads")
      node.Worker = class extends node.Worker { constructor(...given) { super(...given); threads.push(this) } }
      const hard = runCheck("(declare-const x (_ BitVec 32))(declare-const y (_ BitVec 32))(assert (bvugt x #x00000001))(assert (bvugt y #x00000001))(assert (= (bvmul ((_ zero_extend 32) x) ((_ zero_extend 32) y)) #x000000e8d6ca6163))", 60_000)
      while (threads.length === 0) await new Promise((r) => setTimeout(r, 20))
      threads[0].emit("error", new Error("Cannot enlarge memory arrays"))
      const { status, reason } = await hard
      console.log(JSON.stringify([status, reason, (await runCheck("(assert true)")).status]))`)).toEqual(["unknown", "out of memory", "sat"])
  }, 120_000)

  it("a program that could not be compiled is compiled again by the next check", () => {
    expect(inOwnProcess(`
      const compile = WebAssembly.compile
      WebAssembly.compile = () => { WebAssembly.compile = compile; return Promise.reject(new Error("no memory for it")) }
      const first = await runCheck("(assert true)").catch((e) => e.message)
      console.log(JSON.stringify([first, (await runCheck("(assert true)")).status]))`)).toEqual(["no memory for it", "sat"])
  }, 120_000)

  it("an instance that is ended is held by nothing", () => {
    expect(inOwnProcess(`
      const ended = []
      const one = async () => { const z3 = await startZ3(); ended.push(new WeakRef(z3.api.em)); await z3.end() }
      for (let i = 0; i < 5; i++) await one()
      for (let i = 0; i < 10; i++) { gc(); await new Promise((r) => setTimeout(r, 50)) }
      console.log(JSON.stringify(ended.map((instance) => instance.deref() === undefined)))`)).toEqual([true, true, true, true, true])
  }, 120_000)
})
