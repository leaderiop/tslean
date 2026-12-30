import { mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { processToolchain, resolveLake } from "../../src/lean/index.ts"
import { tempDir } from "./verify-run.ts"

/* What `walled-build.test.ts`, `walled-build-twice.test.ts` and `walled-build-without.test.ts` share (one file until T-P6-735). */

export const ENTRIES = ".lake/build"
export const lean = processToolchain(resolveLake())
export const folder = (): string => realpathSync(tempDir("tsl-stored-"))
export const newStore = (): string => {
  const dir = folder()
  mkdirSync(join(dir, ENTRIES), { recursive: true })
  return dir
}
export const entries = (store: string): readonly string[] => readdirSync(join(store, ENTRIES)).sort()
/** The name of an entry that nobody asks for. */
export const OLD = "0".repeat(64)
export const put = (dir: string, files: Readonly<Record<string, string>>): void => {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
}

export const SAME = "export function same(n: number): number {\n  return n\n}\n"
export const args = (dir: string, more: readonly string[] = []): readonly string[] => ["--project", join(dir, "tsconfig.json"), "--proofs", "P", "--proof-dir", dir, "--report", join(dir, "out/report.json"), ...more]
export const report = (dir: string): string => readFileSync(join(dir, "out/report.json"), "utf8")
/** The real toolchain, and what was built behind the wall (into a folder that a place lets it write). */
export const watched = (): { readonly toolchain: typeof lean; readonly built: string[] } => {
  const built: string[] = []
  return {
    built,
    toolchain: {
      ...lean,
      buildAsync: (dir, targets, options) => {
        if (options?.behind?.places.some((each) => each.writes === true) === true) built.push(...targets)
        return lean.buildAsync!(dir, targets, options)
      },
    },
  }
}
