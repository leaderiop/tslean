import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { expect } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { emitTypeDecls } from "../../src/emit.ts"
import { emitFunctions } from "../../src/funs.ts"
import { namespacePrefix } from "../../src/layout.ts"
import { collectShapes, renderShapesFile } from "../../src/shapes.ts"
import { scopeNames } from "../../src/lean-names.ts"

/** Shared harness of the tests that type-check emitted Lean with the real
 * compiler and `#guard`-evaluate it (the pattern of `recursive.test.ts`). */
export const REPO = resolve(import.meta.dirname, "../../../..")

export async function lean(text: string): Promise<{ readonly status: number | null; readonly output: string }> {
  const dir = mkdtempSync(join(tmpdir(), "probe-"))
  const file = join(dir, "Probe.lean")
  writeFileSync(file, text)
  try {
    const cp = (await import("node:child_process")) as unknown as {
      spawnSync: (cmd: string, args: readonly string[], opts: { readonly encoding: "utf8"; readonly cwd: string; readonly timeout: number }) => { readonly status: number | null; readonly stdout: string; readonly stderr: string }
    }
    const lake = join(((process as unknown as { env?: { HOME?: string } }).env?.HOME) ?? "", ".elan/bin/lake")
    const build = cp.spawnSync(lake, ["build", "TsLean"], { encoding: "utf8", cwd: REPO, timeout: 240000 })
    expect(build.status).toBe(0)
    const run = cp.spawnSync(lake, ["env", "lean", file], { encoding: "utf8", cwd: REPO, timeout: 200000 })
    return { status: run.status, output: `${run.stdout}${run.stderr}` }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** The emitted types and functions of one module, namespace-wrapped. */
export function moduleText(m: TsirModule): string[] {
  const decls = new Map(m.types.map((d) => [d.id as string, d]))
  let counter = 0
  const ctx = { fresh: (b: string) => `${b}_${++counter}`, decls, modulePath: m.path, fnSigs: new Map(m.functions.map((f) => [f.name, { params: f.params.map((p) => p.type), result: f.result }])) }
  const prefix = namespacePrefix(m.path)
  return [`namespace ${prefix}`, ...emitTypeDecls(m, decls), ...emitFunctions(m, ctx), `end ${prefix}`]
}

const EXTERNALS = readFileSync(join(REPO, "lean/TsLeanCorpus/External.lean"), "utf8").split("\n").filter((l) => !l.startsWith("import ")).join("\n")

export const HEADER = (modules: readonly TsirModule[]): string =>
  `import TsLean\nimport TsLean.Value\nopen TsLean\n${renderShapesFile(collectShapes(modules, scopeNames({})), scopeNames({})).split("\n").filter((l) => !l.startsWith("import ")).join("\n")}\n${EXTERNALS}`
