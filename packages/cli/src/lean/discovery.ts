import { accessSync, constants, statSync } from "node:fs"
import { delimiter, join } from "node:path"
import type { LeanToolchainMismatch } from "./version.ts"

/** Finding `lake` (T-PIPE-01, D-07 Decision 1, D-12). The single place a
 * `lake` path is chosen: no other file spells the elan installation path. */

export interface LakeBinary {
  readonly path: string
  readonly source: "TSL_LAKE" | "ELAN_HOME" | "HOME" | "PATH"
}

/** Thrown by `resolveLake` when no `lake` is found; `tried` lists every
 * place looked at, in order. */
export class LeanToolchainMissing extends Error {
  readonly tried: readonly string[]
  constructor(tried: readonly string[]) {
    super(`the Lean toolchain is missing: tried ${tried.join(", ")}`)
    this.name = "LeanToolchainMissing"
    this.tried = tried
  }
}

const isExecutableFile = (path: string): boolean => {
  try {
    if (statSync(path).isDirectory()) return false
    accessSync(path, constants.X_OK)
    return true
  } catch {
    return false
  }
}

const ELAN_REL = [".elan", "bin", "lake"].join("/")

type Env = Readonly<Record<string, string | undefined>>

/** `TSL_LAKE` (must exist; never falls through) → `$ELAN_HOME/bin/lake` →
 * the lake of the home elan installation → `lake` on `PATH` (split on the platform delimiter,
 * each entry tested for an executable file; no shell). `env` defaults to
 * `process.env`. Throws `LeanToolchainMissing` listing every place tried. */
export function resolveLake(env: Env = process.env): LakeBinary {
  const explicit = env.TSL_LAKE
  if (explicit !== undefined && explicit !== "") {
    if (isExecutableFile(explicit)) return { path: explicit, source: "TSL_LAKE" }
    // A typo in TSL_LAKE is an error, never a silent fallback to another lake.
    throw new LeanToolchainMissing([`TSL_LAKE=${explicit} (not an executable file; TSL_LAKE never falls through)`])
  }
  const tried: string[] = ["TSL_LAKE (unset)"]
  const elan = env.ELAN_HOME
  if (elan !== undefined && elan !== "") {
    const candidate = join(elan, "bin", "lake")
    if (isExecutableFile(candidate)) return { path: candidate, source: "ELAN_HOME" }
    tried.push(`$ELAN_HOME/bin/lake (${candidate}: not found)`)
  } else tried.push("$ELAN_HOME/bin/lake (ELAN_HOME unset)")
  const home = env.HOME
  if (home !== undefined && home !== "") {
    const candidate = join(home, ...ELAN_REL.split("/"))
    if (isExecutableFile(candidate)) return { path: candidate, source: "HOME" }
    tried.push(`$HOME/${ELAN_REL} (${candidate}: not found)`)
  } else tried.push(`$HOME/${ELAN_REL} (HOME unset)`)
  const pathVar = env.PATH
  if (pathVar !== undefined && pathVar !== "") {
    for (const dir of pathVar.split(delimiter)) {
      if (dir === "") continue
      const candidate = join(dir, "lake")
      if (isExecutableFile(candidate)) return { path: candidate, source: "PATH" }
    }
    tried.push(`lake on PATH (PATH=${pathVar}: not found)`)
  } else tried.push("lake on PATH (PATH unset)")
  throw new LeanToolchainMissing(tried)
}

/** The message every command prints before exiting 2. */
export function toolchainHint(error: LeanToolchainMissing | LeanToolchainMismatch): string {
  if (error instanceof LeanToolchainMissing) return `${error.message}; install elan (https://github.com/leanprover/elan) or set TSL_LAKE`
  return error.message
}
