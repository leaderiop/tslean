import { readFileSync } from "node:fs"
import { join } from "node:path"
import type { LeanToolchain } from "./toolchain.ts"

/** The toolchain version check (C07.10): the `lean` that runs is the one
 * `lean-toolchain` pins. */

/** `leanprover/lean4:4.34.0` | `leanprover/lean4:v4.34.0` |
 * `leanprover/lean4:v4.34.0-rc1` → `4.34.0` / `4.34.0-rc1`. Throws on any
 * other text. */
export function toolchainVersion(leanToolchain: string): string {
  const m = /^[\w.-]+\/[\w.-]+:v?(\d+\.\d+\.\d+(?:-[\w.]+)?)$/.exec(leanToolchain.trim())
  if (m === null) throw new Error(`lean-toolchain is not a release pin (expected e.g. leanprover/lean4:v4.34.0): ${JSON.stringify(leanToolchain.trim())}`)
  return m[1]!
}

export class LeanToolchainMismatch extends Error {
  readonly expected: string
  readonly actual: string
  constructor(expected: string, actual: string) {
    super(`the Lean toolchain is not the pinned version: lean-toolchain pins ${expected} but \`lake env lean --version\` reports ${actual}; run lake through elan (https://github.com/leanprover/elan) so the pin is honoured, or set TSL_LAKE to such a lake`)
    this.name = "LeanToolchainMismatch"
    this.expected = expected
    this.actual = actual
  }
}

/** Reads `<workspace>/lean-toolchain`, asks `tc.version(workspace)`, and
 * throws `LeanToolchainMismatch` unless the reported version equals the
 * pinned one (`Lean (version 4.34.0, …)` → `4.34.0`). */
export function checkToolchainVersion(tc: LeanToolchain, workspace: string): void {
  const expected = pinnedVersion(workspace)
  compareVersion(expected, tc.version(workspace))
}

/** {@link checkToolchainVersion} through the adapter's non-blocking `versionAsync` when it has one (else `version`). */
export async function checkToolchainVersionAsync(tc: LeanToolchain, workspace: string, options: { readonly signal?: AbortSignal } = {}): Promise<void> {
  const expected = pinnedVersion(workspace)
  compareVersion(expected, tc.versionAsync === undefined ? tc.version(workspace) : await tc.versionAsync(workspace, options))
}

const pinnedVersion = (workspace: string): string => toolchainVersion(readFileSync(join(workspace, "lean-toolchain"), "utf8"))

function compareVersion(expected: string, reported: string): void {
  const actual = /^Lean \(version (\S+?),/.exec(reported)?.[1]
  if (actual !== expected) throw new LeanToolchainMismatch(expected, actual ?? JSON.stringify(reported))
}
