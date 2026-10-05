/**
 * The mutate -> measure seam of scripts/mutation-demo.mjs (T-TRK-08, D-01).
 *
 * `withMutatedPermissionKey(mutate, run)` runs `run` against a COPY of fixtures/apps/permission-key.ts rewritten by
 * `mutate`, in a fresh scratch directory under the OS temp root that is removed afterwards, whether `run` returns
 * or throws. The repository fixture is only ever read: `tests/differential/permission-key.differential.test.ts`,
 * `spec/scripts/check-source-maps.mjs` and `scripts/run-check.mjs` read the same file, so an in-place rewrite (even
 * restored in `finally`) is a race with every concurrent reader, and a crash between mutate and restore would
 * leave the working tree corrupted. Deliberately free of any child-process API (the T-TRK-08 purity pin imports
 * this module and must stay a non-spawning test; tests/vitest-projects.test.ts rule (d)).
 *
 * Scratch layout (mirrors the repository, because the differential test imports `../../fixtures/apps/permission-key.ts`
 * and `../../../qadi/packages/core/src/Permission.ts` relatively and the CLI resolves `effect` from node_modules):
 *
 *   <scratch>/qadi          -> symlink to the sibling ../qadi checkout (read only; never written)
 *   <scratch>/repo/node_modules -> symlink to the repository's
 *   <scratch>/repo/fixtures/apps/permission-key.ts   the MUTATED copy (same basename: the gate derives the namespace from it)
 *   <scratch>/repo/tests/differential/permission-key.differential.test.ts   a byte copy of the repository's test
 *
 * so the UNMODIFIED differential test runs against the mutated module with `--root <scratch>/repo`.
 */
import { createHash } from "node:crypto"
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

export const CHECKOUT = decodeURIComponent(new URL("../..", import.meta.url).pathname.replace(/\/$/, ""))
export const PERMISSION_KEY_FIXTURE = "fixtures/apps/permission-key.ts"
export const PERMISSION_KEY_DIFF_TEST = "tests/differential/permission-key.differential.test.ts"

export const sha256Of = (file) => createHash("sha256").update(readFileSync(file)).digest("hex")

/**
 * @template A
 * @param {(original: string) => string} mutate
 * @param {(copy: { root: string, fixturePath: string, differentialTestPath: string }) => A} run
 * @returns {Promise<Awaited<A>>}
 */
export async function withMutatedPermissionKey(mutate, run) {
  const original = readFileSync(path.join(CHECKOUT, PERMISSION_KEY_FIXTURE), "utf8")
  const scratch = mkdtempSync(path.join(tmpdir(), "tsl-mutation-demo-"))
  try {
    const root = path.join(scratch, "repo")
    const fixturePath = path.join(root, PERMISSION_KEY_FIXTURE)
    const differentialTestPath = path.join(root, PERMISSION_KEY_DIFF_TEST)
    mkdirSync(path.dirname(fixturePath), { recursive: true })
    mkdirSync(path.dirname(differentialTestPath), { recursive: true })
    symlinkSync(path.join(CHECKOUT, "node_modules"), path.join(root, "node_modules"), "dir")
    const qadi = path.resolve(CHECKOUT, "..", "qadi")
    if (existsSync(qadi)) symlinkSync(realpathSync(qadi), path.join(scratch, "qadi"), "dir")
    writeFileSync(fixturePath, mutate(original))
    copyFileSync(path.join(CHECKOUT, PERMISSION_KEY_DIFF_TEST), differentialTestPath)
    return await run({ root, fixturePath, differentialTestPath })
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
}
