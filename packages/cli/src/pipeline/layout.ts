import { dirname, resolve } from "node:path"

/** The one place the shape of a verified project is stated (T-PIPE-04, D-07
 * Decision 3, C07.5): where the repository corpus lives, and how any other
 * project's tsconfig gives its root. `verify`, `analyze`, `drt`, `translate`,
 * `corpus.ts` and the generator scripts read these values; none restates them.
 *
 * A leaf: `node:` built-ins only, so the scripts that run under
 * `node --experimental-strip-types` can import it. */

/** A verified project as the report names it: its tsconfig, the directory
 * TypeScript file names are relative to (`sourceRoot`: the report prefixes
 * them with it), the scope, the root namespace of its generated Lean, and the
 * provenance table whose fixture deviations enter the register (the corpus
 * only). */
export interface ProjectLayout {
  readonly tsconfig: string
  readonly sourceRoot: string
  readonly scope: string
  readonly leanRoot: string
  readonly provenance: string | null
}

/** The root namespace a generated project takes when none is given. */
export const PROJECT_LEAN_ROOT = "TsLeanProject"

/** The repository corpus: the only project with committed TSIR goldens, a
 * Lean corpus and proofs. Paths are relative to `--root`. */
export const CORPUS = {
  sourceRoot: "fixtures",
  tsconfig: "fixtures/tsconfig.json",
  /** The module-path prefix of the corpus' app modules (`fixtures/apps`). */
  scopePrefix: "apps/",
  source: "fixtures/tsconfig.json",
  scope: "fixtures/apps",
  goldens: "fixtures/golden/tsir",
  /** The directory holding the generated Lean corpus (`<leanDir>/<leanRoot>.lean`, `<leanDir>/<leanRoot>/**`). */
  leanDir: "lean",
  /** The corpus's root namespace. */
  leanRoot: "TsLeanCorpus",
  provenance: "fixtures/DEVIATIONS.md",
  /** The corpus as the report names it. */
  layout: { tsconfig: "fixtures/tsconfig.json", sourceRoot: "fixtures", scope: "fixtures/apps", leanRoot: "TsLeanCorpus", provenance: "fixtures/DEVIATIONS.md" } as ProjectLayout,
} as const

/** The only tsconfig → project derivation: the project directory is the
 * tsconfig's own directory (not a `tsconfig.json`-only pattern: a tsconfig
 * named anything else used to leave the tsconfig file itself as the "root",
 * C07.9), and the tsconfig is named relative to it (the front end stores the
 * raw path, which must be relative). */
export function projectLayout(tsconfigPath: string, leanRoot: string = PROJECT_LEAN_ROOT): { readonly dir: string; readonly tsconfig: string; readonly layout: ProjectLayout } {
  const abs = resolve(tsconfigPath)
  const dir = dirname(abs)
  const prefix = dir.endsWith("/") ? dir : `${dir}/`
  const tsconfig = abs.startsWith(prefix) ? abs.slice(prefix.length) : abs
  return { dir, tsconfig, layout: { tsconfig, sourceRoot: ".", scope: ".", leanRoot, provenance: null } }
}
