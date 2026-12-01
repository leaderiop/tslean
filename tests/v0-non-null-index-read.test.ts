/**
 * T-P6-27: the fixtures are type-checked with `noUncheckedIndexedAccess` on
 * (fixtures/tsconfig.json), so an in-range index read is written `xs[i]!`.
 * The legacy v0 extractor lowers an index read to a total read, never to an
 * Option, so `xs[i]!` must lower exactly as `xs[i]` (the legacy proofs
 * proof/Proof/JsonGetByPath.lean and proof/Proof/SimplifyPolicy.lean are stated
 * over that model). Any other `!` operand stays outside the v0 dialect (E026).
 */
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { extractModule } from "../src/extract.ts"

const REPO = resolve(import.meta.dirname, "..")
const dir = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "v0-non-null-"))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

/** `name` with every `]!` written `]`, in its own directory under the same basename. */
const withoutAssertions = (name: string): string => {
  const source = readFileSync(join(REPO, "fixtures/apps", name), "utf8")
  expect(source).toContain("]!")
  const sub = mkdtempSync(join(dir, "plain-"))
  writeFileSync(join(sub, name), source.replaceAll("]!", "]"))
  return join(sub, name)
}

const asIs = (name: string): string => {
  const sub = mkdtempSync(join(dir, "asserted-"))
  copyFileSync(join(REPO, "fixtures/apps", name), join(sub, name))
  return join(sub, name)
}

describe("T-P6-27: the v0 extractor reads `xs[i]!` as `xs[i]`", () => {
  it("json-get-by-path.ts: `parts[i]!` gives the same ELIR as `parts[i]`", () => {
    expect(extractModule(asIs("json-get-by-path.ts"))).toEqual(extractModule(withoutAssertions("json-get-by-path.ts")))
  })

  it("simplify-policy.ts: `flattened.length === 1 ? flattened[0]! : …` is still the soleOr shape", () => {
    const asserted = extractModule(asIs("simplify-policy.ts"))
    expect(asserted).toEqual(extractModule(withoutAssertions("simplify-policy.ts")))
    expect(JSON.stringify(asserted).match(/"k":"soleOr"/g)?.length).toBe(2)
  })

  it("a non-null assertion on anything but an index read is refused E026", () => {
    const file = join(dir, "non-null-identifier.ts")
    writeFileSync(file, "export const f = (x: string | undefined): string => x!\n")
    expect(() => extractModule(file)).toThrow(/E026.*NonNullExpression/)
  })
})
