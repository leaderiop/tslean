import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import * as nodeModule from "node:module"
import { tmpdir } from "node:os"
import { join } from "node:path"
// @ts-expect-error The workspace deliberately carries only the Node declarations used by production packages.
import { createContext, runInContext } from "node:vm"
import { afterAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { COMPILED, READERS_OF_FIVE, SHOWN_TARGETS } from "./support/shown-target-programs.ts"

/** T-P6-490 (EL-COMP-007 §10): a write is silent only where the source shows that the program made its target. */

const { stripTypeScriptTypes } = nodeModule as unknown as { readonly stripTypeScriptTypes: (code: string) => string }
const NAMES = [...READERS_OF_FIVE.matchAll(/function (\w+)/g)].map((m) => m[1]!)

const folders: string[] = []
afterAll(() => {
  for (const folder of folders) rmSync(folder, { recursive: true, force: true })
})

/** The readers whose answer in Node is another one after the program ran. */
function changedInNode(title: string, text: string): readonly string[] {
  const js = (code: string): string => stripTypeScriptTypes(code).replaceAll(/^\s*export (?=const|function|class)/gm, "")
  const answers = `[${NAMES.map((name) => `(() => { try { return String(${name}("abc")) } catch { return "throws" } })()`).join(", ")}]`
  // (The program can have changed the members of a list, so the answers are compared by index.)
  const code = `"use strict"\n${js(READERS_OF_FIVE)}\nconst before = ${answers}\n{\n${COMPILED[title]?.replace("export const go", "const go") ?? js(text)}\ntry { go() } catch { }\n}\nconst after = ${answers}, out = { __proto__: null }\nfor (let i = 0; i < before.length; i++) out[i] = before[i] !== after[i]\nout`
  const seen = runInContext(code, createContext({})) as Readonly<Record<number, boolean>>
  return NAMES.filter((_, i) => seen[i])
}

async function saidOf(text: string, files: Readonly<Record<string, string>> = {}): Promise<Readonly<Record<string, string>>> {
  const root = mkdtempSync(join(tmpdir(), "tslean-shown-target-"))
  folders.push(root)
  const compilerOptions = { target: "ES2024", lib: ["ESNext"], types: [], strict: true, noUncheckedIndexedAccess: true, module: "esnext", moduleResolution: "bundler", noEmit: true, allowImportingTsExtensions: true }
  for (const [name, one] of Object.entries({ "a.ts": READERS_OF_FIVE, "b.ts": `${text}\n`, ...files, "tsconfig.json": JSON.stringify({ compilerOptions, include: ["*.ts"] }) })) writeFileSync(join(root, name), one)
  const { outcomes, program } = await extractTypeValid("tsconfig.json", { repoRoot: root })
  const ids = program.modules.flatMap((m) => m.assumptions).map(({ id }) => id)
  return Object.fromEntries(NAMES.map((name) => {
    const { status } = outcomes.find((o) => o.decl === `v:a.ts#${name}`)!
    return [name, status !== "extracted" ? "refused" : ids.some((id) => id.startsWith(`a:realm.1.${name}.`)) ? "entry" : "silent"]
  }))
}

describe("a write whose target the source does not show is never silent", () => {
  for (const [title, text, files] of SHOWN_TARGETS) it(title, async () => {
    const said = await saidOf(text, files)
    if (files === undefined) expect(changedInNode(title, text).filter((name) => said[name] === "silent")).toEqual([])
    console.log("SAID", title, JSON.stringify(said))
  })
})
