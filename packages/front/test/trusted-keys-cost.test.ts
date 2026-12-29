import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { callsMade } from "./support/calls-made.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-658: as soon as a record of the program has an optional field, `trustedKeys` asks of a call whether one operand allows a key that another
 * says is there only with a value. It looked at each pair of operands: a call of some thousand arguments took minutes. */

const folder = mkdtempSync(join(tmpdir(), "tslean-trusted-keys-"))
afterAll(() => {
  rmSync(folder, { recursive: true, force: true })
})

/** `flows` is accepted as long as nothing in the program claims that a key `f` has a value. */
const TYPES = `
export interface Tight { readonly a: number; readonly f?: number }
export interface Loose { readonly a: number; readonly f?: number | undefined }
export type Open = { readonly a: number } | { readonly f: number }
export function flows(t: Tight): Open { return t }
`

/** A call of `count` arguments of two types, in a program where the question is asked. */
const program = (count: number): string => `${TYPES}
export function grown(): (number | string)[] {
  const all: (number | string)[] = []
  all.push(${Array.from({ length: count }, (_, i) => (i % 2 === 0 ? String(i) : `"${i}"`)).join(", ")})
  return all
}
`

async function extracted(text: string): Promise<Awaited<ReturnType<typeof extractProgram>>> {
  writeFileSync(join(folder, "a.ts"), text)
  writeFileSync(join(folder, "tsconfig.json"), programConfig({ compilerOptions: { target: "ESNext", lib: ["ESNext"], strict: true, exactOptionalPropertyTypes: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, types: [] }, files: ["a.ts"] }))
  return extractProgram("tsconfig.json", { repoRoot: folder })
}

describe("a call of many arguments, in a program with an optional field", () => {
  it("costs about as much for each argument, however many there are", { timeout: 120_000 }, async () => {
    const refused: string[] = []
    const callsAt = (count: number): Promise<number> =>
      callsMade(async () => {
        for (const { status, decl } of (await extracted(program(count))).outcomes) if (status === "refused") refused.push(decl)
      })
    // (The first run fills what is kept for all programs.)
    await callsAt(1)
    const [none, one, two] = [await callsAt(1), await callsAt(300), await callsAt(600)]
    expect(refused, "nothing more is asked of a refused declaration").toEqual([])
    expect((two - none) / (one - none)).toBeLessThan(2.2)
  })
})

describe("a key with a value that the operands of a call say of each other", () => {
  const refusedWith = async (fn: string): Promise<readonly string[]> => (await extracted(`${TYPES}${fn}`)).outcomes.filter(({ status }) => status === "refused").map(({ decl }) => decl.replace(/^.*[/:#]/, ""))
  it.each([
    ["the receiver allows it with `undefined`, an argument says that it has a value", "export function other(t: Tight): number { const ls: Loose[] = []; ls.push(t); return ls.length }", ["flows"]],
    // (A read of a name with such a type claims the key by itself.)
    ["one operand says both, and there is no other", "export function other(tight: Tight, loose: Loose): number { return Object.keys({ tight, loose }).length }", []],
    ["the operands say the same", "export function other(t: Tight): number { const ts: Tight[] = []; ts.push(t); return ts.length }", []],
  ])("%s", async (_, fn, refused) => {
    expect(await refusedWith(fn)).toEqual(refused)
  })
})
