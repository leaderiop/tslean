import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"

// @ts-expect-error The gate is a plain ES module with no declarations.
import { CHECKER_RATCHET, checkFrontHygiene } from "../../../scripts/check-front-hygiene.mjs"

/** The front-end hygiene gate's checker-adapter rules and ratchet (D-09 enforcement ii). */

type Ratchet = ReadonlyArray<{ file: string; rules: readonly string[]; until: string }>
const hygiene = checkFrontHygiene as (root?: string, options?: { ratchet?: Ratchet }) => string[]
const committed = CHECKER_RATCHET as Ratchet

const PLANTED = "packages/front/src/planted.ts"

/** One planted source line per rule: each MUST trip exactly its own rule. */
const VIOLATIONS: ReadonlyArray<readonly [rule: string, source: string]> = [
  ["ts-import", 'import { API } from "typescript/unstable/sync"\nexport const api = API\n'],
  ["checker", "export const read = (ctx: { checker: unknown }) => ctx.checker\n"],
  ["checker", "export const read = (checker: { getTypeAtLocation(n: number): number }) => checker.getTypeAtLocation(1)\n"],
  ["api-view", "export const read = (type: unknown) => (type as unknown as { intrinsicName?: string }).intrinsicName\n"],
  ["flag-enum", "export const read = () => SymbolFlags.Alias\n"],
  ["flag-enum", "export const read = () => NodeFlags.Const\n"],
  ["flag-mask", "export const read = (list: { flags: number }) => (list.flags & 2) !== 0\n"],
  ["flag-mask", "export const read = () => 1 << 5\n"],
  ["bridge", "export const read = (adapter: unknown) => rawChecker(adapter)\n"],
]

describe("front hygiene: checker-adapter rules and ratchet", () => {
  const roots: string[] = []
  afterEach(() => {
    for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
  })

  function rootWith(files: Readonly<Record<string, string>>): string {
    const root = mkdtempSync(path.join(tmpdir(), "front-hygiene-"))
    roots.push(root)
    for (const [file, source] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
      writeFileSync(path.join(root, file), source)
    }
    return root
  }

  it("the committed tree passes", () => {
    expect(hygiene(path.resolve(import.meta.dirname, "../../.."))).toEqual([])
  })

  for (const [rule, source] of VIOLATIONS) {
    it(`rule ${rule} fires on a planted violation and only on it`, () => {
      const root = rootWith({ [PLANTED]: source })
      const failures = hygiene(root, { ratchet: [] })
      expect(failures.length).toBeGreaterThan(0)
      expect(failures.every((failure) => failure.startsWith(`${PLANTED}:`))).toBe(true)
      expect(failures.some((failure) => failure.includes(`: ${rule}: `))).toBe(true)
    })

    it(`an injected ratchet entry exempts the ${rule} violation`, () => {
      const root = rootWith({ [PLANTED]: source })
      expect(hygiene(root, { ratchet: [{ file: PLANTED, rules: [rule], until: "T-TEST" }] }).filter((failure) => failure.includes(`: ${rule}: `))).toEqual([])
    })
  }

  it("a ratchet entry for a clean file is a stale entry and fails the gate", () => {
    const root = rootWith({ [PLANTED]: "export const clean = 1\n" })
    const failures = hygiene(root, { ratchet: [{ file: PLANTED, rules: ["checker"], until: "T-TEST" }] })
    expect(failures).toHaveLength(1)
    expect(failures[0]).toContain("stale ratchet entry")
    expect(failures[0]).toContain("its migration is done: remove the entry")
  })

  it("an entry exempts only its own rules: another rule in the same file still fails", () => {
    const root = rootWith({ [PLANTED]: "export const a = (ctx: { checker: unknown }) => ctx.checker\nexport const b = () => SymbolFlags.Alias\n" })
    const failures = hygiene(root, { ratchet: [{ file: PLANTED, rules: ["checker"], until: "T-TEST" }] })
    expect(failures.some((failure) => failure.includes(": flag-enum: "))).toBe(true)
    expect(failures.some((failure) => failure.includes(": checker: "))).toBe(false)
  })

  it("the adapter file itself is never checked", () => {
    const root = rootWith({
      "packages/front/src/tsapi.ts": 'import { API } from "typescript/unstable/sync"\nexport const read = () => SymbolFlags.Alias | (1 << 5)\nexport const c = (ctx: { checker: unknown }) => ctx.checker\n',
      "packages/front/src/tsapi/more.ts": 'import { API } from "typescript/unstable/sync"\nexport const x = API\n',
    })
    expect(hygiene(root, { ratchet: [] })).toEqual([])
  })

  it("the committed ratchet names a closing task for every entry and only shrinks (no duplicate pairs)", () => {
    const pairs = committed.flatMap((entry) => entry.rules.map((rule) => `${entry.file}\0${rule}`))
    expect(new Set(pairs).size).toBe(pairs.length)
    for (const entry of committed) expect(entry.until).toMatch(/^T-CHK-0[2-7]$/)
  })
})
