import { readFileSync, realpathSync } from "node:fs"
import { join } from "node:path"
import type { LeanToolchain } from "./toolchain.ts"

/** The toolchain version check (C07.10): the `lean` that runs is the one
 * `lean-toolchain` pins. */

/** A release of Lean: elan would also take a folder, or another owner's repository, whose `lean` can say any version.
 * `leanprover/lean4:4.34.0` | `leanprover/lean4:v4.34.0` |
 * `leanprover/lean4:v4.34.0-rc1` → `4.34.0` / `4.34.0-rc1`. Throws on any
 * other text. */
export function toolchainVersion(leanToolchain: string): string {
  const m = /^leanprover\/lean4:v?(\d+\.\d+\.\d+(?:-[\w.]+)?)$/.exec(leanToolchain.trim())
  if (m === null) throw new Error(`lean-toolchain is not a release pin (expected e.g. leanprover/lean4:v4.34.0): ${JSON.stringify(leanToolchain.trim())}`)
  return m[1]!
}

export class LeanToolchainMismatch extends Error {
  readonly expected: string
  readonly actual: string
  constructor(expected: string, actual: string) {
    super(`the Lean toolchain is not the pinned version: lean-toolchain pins ${expected} but \`lean --version\` there reports ${actual}; run lake through elan (https://github.com/leanprover/elan) so the pin is honoured, or set TSL_LAKE to such a lake`)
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

/** The text of `<workspace>/lean-toolchain`, which must be the pin of a Lean release. */
export function pinnedToolchain(workspace: string): string {
  const pin = readFileSync(join(workspace, "lean-toolchain"), "utf8").trim()
  toolchainVersion(pin)
  return pin
}

const pinnedVersion = (workspace: string): string => toolchainVersion(readFileSync(join(workspace, "lean-toolchain"), "utf8"))

function compareVersion(expected: string, reported: string): void {
  const actual = /^Lean \(version (\S+?),/.exec(reported)?.[1]
  if (actual !== expected) throw new LeanToolchainMismatch(expected, actual ?? JSON.stringify(reported))
}

/** Is the toolchain in the folder `prefix` a release as `elan` installs it? One that a user linked (`elan toolchain link`) can change under the
 * same version. */
export const isRelease = (prefix: string): boolean => /\/toolchains\/leanprover--lean4---v[\w.-]+$/.test(prefix) && realpathSync(prefix) === prefix
