import { readFileSync } from "node:fs"
import { join } from "node:path"
import type { WorkspaceProblem } from "../lean/index.ts"
import { copiedWorkspace, copyPackages, proofBuild } from "../lean/package-copy.ts"
import { CORPUS } from "./layout.ts"
import { fileExists } from "./locate.ts"
import type { VerifyTarget } from "./target.ts"

/** The proofs are read by the Lean that `root` pins (its version is the one that `verify` checks): `null`, or why they are not. */
function otherToolchain(root: string, lakeRoot: string): WorkspaceProblem | null {
  const pin = (dir: string): string | null => (fileExists(join(dir, "lean-toolchain")) ? readFileSync(join(dir, "lean-toolchain"), "utf8").trim() : null)
  const [ours, theirs] = [pin(root), pin(lakeRoot)]
  return theirs === null || ours === theirs ? null : { problem: `${lakeRoot}/lean-toolchain names ${JSON.stringify(theirs)}, and ${root} is pinned to ${JSON.stringify(ours)}: a proof library is checked by the pinned Lean` }
}

/** Where the corpus and its proof library stand and are built: `corpusTarget` without the steps that extract and translate. A test that gives these
 * two steps itself takes this, and runs again only when something it uses changes (T-P6-834). */
export function corpusPlace(root: string, options: { readonly lakeRoot: string; readonly proofs: string; readonly copies?: string | null }): Omit<VerifyTarget, "extract" | "translate"> {
  const { lakeRoot, proofs, copies = null } = options
  const workspace = copies === null ? lakeRoot : copiedWorkspace(copies)
  return {
    layout: CORPUS.layout,
    repository: root,
    workspace,
    translateNeedsExtract: false,
    prepare: () => otherToolchain(root, lakeRoot) ?? (copies === null ? null : copyPackages(lakeRoot, root, copies)),
    builds: [{ cwd: root, targets: [CORPUS.leanRoot] }, ...(copies === null ? [{ cwd: workspace, targets: [proofs] }] : [])],
    audits: [{ cwd: copies === null ? root : workspace, lib: CORPUS.leanRoot }, { cwd: workspace, lib: proofs }],
    proofs,
    generated: null,
    ownProofs: copies === null ? { plan: () => proofBuild(root, { proofs, repository: root, generated: root, root: CORPUS.leanRoot }) } : null,
    foreign: copies === null ? null : { repository: root, workspace, base: workspace, plan: () => proofBuild(workspace, { proofs, repository: root, generated: root, root: CORPUS.leanRoot }) },
    pathsToRelativize: copies === null ? [lakeRoot, root] : [workspace, copies, lakeRoot, root],
  }
}
