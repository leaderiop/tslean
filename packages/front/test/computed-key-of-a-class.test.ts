import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { KEY_ROWS } from "./support/computed-keys.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-P6-455: a key that the source does not fix can be any name. Node runs each program, so a refused row is one that changes `read`, and an
 * accepted one is one that does not. */

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

interface Program {
  readonly evil: (x?: object) => void
  readonly go?: (f: (x?: object) => void) => void
  readonly read: () => number
}

describe("a key that the source does not fix can be any name", () => {
  it.each(KEY_ROWS.map((row) => [row.name, row] as const))("%s", async (_, { text, script, imports, node, decl, status }) => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-computed-key-"))
    scratch.push(dir)
    const file = join(dir, "src", "a.ts")
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "ESNext", lib: ["ESNext"], strict: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, types: [] }, include: ["src"] }))
    mkdirSync(join(dir, "src"))
    writeFileSync(file, text)
    if (script !== undefined) writeFileSync(join(dir, "src", "script.ts"), script)
    if (imports === true) {
      const run = `const { evil, read } = await import(process.argv[1]); evil(process.argv[1]); process.on("exit", () => console.log(read()))`
      expect(execFileSync(process.execPath, ["--input-type=module", "--eval", run, pathToFileURL(file).href], { encoding: "utf8" }).trim()).toBe(String(node))
    } else if (node !== undefined) {
      const { evil, go, read } = (await import(pathToFileURL(file).href)) as Program
      if (go === undefined) evil()
      else go(evil)
      expect(read()).toBe(node)
    }
    const { outcomes } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
    expect(outcomes.find((o) => o.decl.endsWith(`#${decl}`))!.status).toBe(status)
  })
})
