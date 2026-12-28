// T-P6-470: z3-solver never gave its memory back, and `analyze` on 100 small functions took 8.2 GB. Both causes have a row: the context
// of each check (≈ 8 MB), and the instance that is ended but still held. In a process of its own: the test files share one.

import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

const inOwnProcess = (program: string): unknown => {
  const at = (file: string): string => JSON.stringify(new URL(`../src/${file}`, import.meta.url).href)
  const text = `import { runCheck } from ${at("check.ts")}\nimport { startZ3 } from ${at("z3-instance.ts")}\n${program}\nprocess.exit(0)`
  return JSON.parse(execFileSync("node", ["--expose-gc", "--no-warnings", "--input-type=module", "-e", text], { cwd: fileURLToPath(new URL("..", import.meta.url)), encoding: "utf8" }))
}
const PEAK = "Math.round(process.resourceUsage().maxRSS / 1000)"

describe("the memory of the solver does not grow with the number of checks (T-P6-470)", () => {
  it("300 checks, on seven instances, stay under 600 MB (2,700 MB before)", () => {
    const said = inOwnProcess(`
      let right = 0
      for (let i = 0; i < 300; i++) {
        const { status } = await runCheck(\`(declare-const y Int)(assert (= y \${i}))\${i % 3 === 0 ? "(assert (= y -1))" : ""}\`)
        if (status === (i % 3 === 0 ? "unsat" : "sat")) right++
      }
      console.log(JSON.stringify({ right, peak: ${PEAK} }))`) as { right: number; peak: number }
    expect(said.right).toBe(300)
    expect(said.peak).toBeLessThan(600)
  }, 120_000)

  it("nor do scripts that Z3 refuses", () => {
    const said = inOwnProcess(`
      let refused = 0
      for (let i = 0; i < 150; i++) await runCheck(\`(declare-const y Int)(assert (undeclared \${i}))\`).catch((e) => { if (/undeclared/.test(e.message)) refused++ })
      console.log(JSON.stringify({ refused, peak: ${PEAK} }))`) as { refused: number; peak: number }
    expect(said.refused).toBe(150)
    expect(said.peak).toBeLessThan(600)
  }, 120_000)

  it("a check that ends the program of Z3 is an error with its cause, and the next checks are answered", () => {
    expect(inOwnProcess(`
      const big = "(set-option :memory_max_size 20)(declare-fun f (Int) Int)" + Array.from({ length: 60000 }, (_, i) => \`(declare-const q\${i} Int)(assert (> (f q\${i}) (+ q\${i} \${i})))\`).join("")
      const all = [runCheck(big, 20000), runCheck("(declare-const z Int)(assert (= z 41))"), runCheck("(assert false)")]
      const said = await Promise.race([Promise.allSettled(all), new Promise((r) => setTimeout(() => r([]), 60_000))])
      const next = said.length === 0 ? "none" : (await runCheck("(assert true)")).status
      console.log(JSON.stringify([...said.map((one) => one.value?.status ?? one.reason.message), next]))`)).toEqual([expect.stringContaining("exit(101)"), "sat", "unsat", "sat"])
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
