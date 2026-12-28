import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-398: a union told apart by `kind` goes to one told apart by `code`. Each variant is related to the one with its `code`, not to
 * the one whose `code` is the text of its `kind`. `packages/translate/test/tag-of-the-target.test.ts` runs such programs. */

/** The codes each function is refused with. */
async function refusals(lines: readonly string[]): Promise<Readonly<Record<string, readonly string[]>>> {
  const dir = mkdtempSync(join(tmpdir(), "tslean-tag-of-the-target-"))
  try {
    writeFileSync(join(dir, "main.ts"), lines.join("\n"))
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { strict: true, exactOptionalPropertyTypes: true, noEmit: true, target: "es2022", module: "nodenext", moduleResolution: "nodenext", types: [] }, files: ["main.ts"] }))
    const { outcomes } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
    return Object.fromEntries(outcomes.map((o) => [o.decl.slice(o.decl.indexOf("#") + 1), o.codes]))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const THREE = `{ readonly code: "3"; readonly kind: "1" }`

describe("a union goes to one that another property tells apart (T-P6-398)", () => {
  it("a field that the variant of the same tag has too is not missing", async () => {
    const found = await refusals([
      `type Pair = { readonly code: "1"; readonly kind: "2"; readonly m?: string } | { readonly code: "2"; readonly kind: "1" }`,
      `type All = Pair | ${THREE}`,
      `export const f = (p: Pair): All => p`,
    ])
    expect(found["f"]).toEqual([])
  })

  it("a field that only the variant expected has may be an excess key of the value: refused, though another variant has it", async () => {
    const found = await refusals([
      `type Pair = { readonly code: "1"; readonly kind: "2" } | { readonly code: "2"; readonly kind: "1"; readonly m?: string }`,
      `type All = { readonly code: "1"; readonly kind: "2"; readonly m?: string } | { readonly code: "2"; readonly kind: "1" } | ${THREE}`,
      `export const f = (p: Pair): All => p`,
      `export const one = (p: Extract<Pair, { readonly code: "1" }>): All => p`,
    ])
    expect(found["f"]).toEqual(["TSL-E305"])
    expect(found["one"]).toEqual(["TSL-E305"])
  })
})
