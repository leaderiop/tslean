import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { expect } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { translate } from "../../src/translation.ts"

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

/** The emitted Lean of one module (a program of its own, `translate()`): its namespace blocks, without the
 * import header (`HEADER` supplies it). */
export function moduleText(m: TsirModule): string[] {
  const translation = translate([m])
  if (translation.projectRefusals.length > 0) throw new Error(`moduleText: ${translation.projectRefusals.map((r) => r.message).join("; ")}`)
  const lines = translation.files[translation.modules.get(m.path)!.file]!.split("\n")
  return lines.slice(lines.findIndex((l) => l.startsWith("namespace "))).filter((l, i, all) => i < all.length - 1 || l !== "")
}

const EXTERNALS = readFileSync(join(REPO, "lean/TsLeanCorpus/External.lean"), "utf8").split("\n").filter((l) => !l.startsWith("import ")).join("\n")

export const HEADER = (modules: readonly TsirModule[]): string => {
  const translation = translate(modules)
  const shapes = translation.files[`${translation.root}/Shapes.lean`] ?? ""
  return `import TsLean\nimport TsLean.Value\nopen TsLean\n${shapes.split("\n").filter((l) => !l.startsWith("import ")).join("\n")}\n${EXTERNALS}`
}
