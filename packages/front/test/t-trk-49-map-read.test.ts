import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { programConfig } from "./support/program-config.ts"

/** T-TRK-49: a write-back map (`desugarMapWriteBacks`, T-P2-31) may be read by a call that hands out no stored value
 * (`m.has(k)`), and by `Map#get` only as the initialiser of a write-back local. The two are told apart by the member
 * alone: `builtinRef` returns the canonical owner, so a `ReadonlyMap` spelling of the test was dead. */
const SOURCE = `
export const withHas = (keys: ReadonlyArray<string>): Map<string, Array<string>> => {
  const groups = new Map<string, Array<string>>()
  for (const key of keys) {
    if (groups.has("stop")) continue
    const existing = groups.get(key)
    if (existing === undefined) groups.set(key, [key])
    else existing.push(key)
  }
  return groups
}
export const withKeptGet = (keys: ReadonlyArray<string>): Map<string, Array<string>> => {
  const groups = new Map<string, Array<string>>()
  for (const key of keys) {
    const kept = groups.get("stop")
    if (kept !== undefined && kept.length > 1) continue
    const existing = groups.get(key)
    if (existing === undefined) groups.set(key, [key])
    else existing.push(key)
  }
  return groups
}
`

describe("the reads of a write-back map (T-TRK-49)", () => {
  it("`has` keeps the get-then-push idiom; a `get` kept in another local refuses the push (TSL-E313)", async () => {
    const root = mkdtempSync(join(tmpdir(), "t-trk-49-"))
    try {
      writeFileSync(join(root, "input.ts"), SOURCE)
      writeFileSync(join(root, "tsconfig.json"), programConfig({ compilerOptions: { target: "ES2024", module: "NodeNext", moduleResolution: "NodeNext", strict: true, noEmit: true, types: [] }, files: ["input.ts"] }))
      const { outcomes } = await extractProgram(join(root, "tsconfig.json"), { repoRoot: root })
      const of = (name: string) => outcomes.find((o) => o.decl === `v:input.ts#${name}`)
      expect(of("withHas")).toMatchObject({ status: "extracted", codes: [] })
      expect(of("withKeptGet")).toMatchObject({ status: "refused", codes: ["TSL-E313"] })
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})
