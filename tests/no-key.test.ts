import { describe, expect, it } from "vitest"
import { FEW, isChance, keylessLines, withoutKey } from "../scripts/lib/no-key.mjs"

const OLD = "read a build of Lean that is not made from the sources (A.Tests.One)"
const file = (name: string, none: string, ms = 1000) => ({ file: `packages/p/test/${name}.test.ts`, ms, none })
const many = (count: number, none: string) => Array.from({ length: count }, (_, at) => file(String(at), none))

/** T-P6-885: what runs again in every gate is seen the first time, and not by chance. */
describe("the files without a key", () => {
  it("they are read from the log of a check: those that ran alone and were green, with all their reasons", () => {
    const row = (name: string, rest: string) => ` ✓ |unit| packages/p/test/${name}.test.ts (3 tests) 1500ms alone${rest}`
    const log = [
      row("a", `, 90 MiB, no key: ${OLD} (2 runs in a row have lost it for such a reason)`),
      `\u001b[32m${row("b", `, and 900ms a second time with nothing but its declared list, 90 MiB, no key: asks git about this repository; ${OLD}`)}\u001b[39m`,
      row("c", ", 90 MiB"),
      ` = |unit| packages/p/test/d.test.ts (3 tests) 1500ms alone, no key: ${OLD}`,
    ].join("\n").replaceAll("\u001b[32m ", " ").replaceAll("\u001b[39m", "")
    expect(withoutKey(log)).toEqual([file("a", OLD, 1500), file("b", `asks git about this repository; ${OLD}`, 1500)])
  })

  it("a reason of the file's own is no lost key, also beside another one", () => {
    expect(isChance(OLD)).toBe(true)
    expect(isChance(`${OLD}; packages/p/src/a.ts changed while it ran`)).toBe(true)
    expect(isChance("asks git about this repository")).toBe(false)
    expect(isChance(`asks git about this repository; ${OLD}`)).toBe(false)
  })

  it("the line has their number, their seconds and the reason that most of them have; the loud one comes with more than five lost keys", () => {
    expect(keylessLines([])).toEqual([])
    const git = [file("x", "asks git about this repository", 1_500_000), file("y", "asks git about this repository")]
    expect(FEW).toBe(5)
    expect(keylessLines([...git, ...many(1, OLD)])).toEqual([
      "without a key: 3 test file(s) that ran, 1,502 s; they run again in every gate, whatever changed; most often: asks git about this repository (2 files, 1,501 s)",
    ])
    expect(keylessLines([...git, ...many(5, OLD)])).toHaveLength(1)
    const lines = keylessLines([...git, ...many(6, OLD)])
    expect(lines[0]).toContain("8 test file(s) that ran, 1,507 s; ")
    expect(lines[1]).toMatch(/^KEYS LOST: 6 test files could have a key and have none, 6 s: .*; most often: read a build of Lean that is not made from the sources \(A\.Tests\.One\) \(6 files, 6 s\)$/)
  })
})
