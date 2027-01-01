import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import type { LeanStarter } from "./adapter.ts"
import { BUILT, isFile } from "./built.ts"
import { sha256 } from "./judge-build.ts"
import { OWN_BUILT } from "./repository-built.ts"
import { pinnedToolchain } from "./version.ts"

/** The compiled files of `TsLean`, which the judge opens and believes (T-P6-474). The trace beside such a file says what its build made, and who
 * writes the one can write the other. So each is held against a hash that is committed with the sources, as the judge itself is
 * (`judge-build.ts`). Lean makes the same bytes of the same sources in every folder. The examples and the tests in `lean/TsLean` have no hash, and no
 * proof library can import them ({@link withoutHash}). */

/** What is committed (`scripts/gen-judge.mjs`): for `TsLean` and each module that it imports the SHA-256 of its source and of its compiled file, and the Lean that made it. */
export interface OwnBuilt {
  readonly lean: string
  readonly modules: Readonly<Record<string, { readonly source: string; readonly olean: string }>>
}

const SETTINGS = ["lakefile.toml", "lake-manifest.json", "lean-toolchain"]
const sourceOf = (repository: string, module: string): string => join(repository, "lean", `${module.split(".").join("/")}.lean`)
const fileOf = (repository: string, module: string): string => join(repository, BUILT, `${module.split(".").join("/")}.olean`)
const hashOf = (file: string): string | null => (isFile(file) ? sha256(readFileSync(file)) : null)

/** The compiled files of the modules in `built` that lie in `repository` and have another hash than `olean` says. */
const others = (repository: string, built: OwnBuilt, olean: (module: string) => string | null): readonly string[] =>
  Object.keys(built.modules).filter((module) => {
    const hash = hashOf(fileOf(repository, module))
    return hash !== null && hash !== olean(module)
  })

/** What is known of the compiled files of `TsLean`. `problem`: why they are not those of their sources. `changed`: the sources or the Lean are not those
 * that the hashes were made of, so there is nothing to hold the files against but their traces. */
export type OwnLibrary = { readonly is: "committed" | "built again" | "changed" } | { readonly problem: string }

/** Whether the compiled files of `TsLean` in `repository` are those of its sources. Where one has other bytes than the committed hash says, the library is
 * built from the sources in a folder of its own, since another machine could make other bytes, and the file has to be the one of that build. A file
 * that is not there is no problem: nobody reads it. */
export async function ownLibrary(tc: Pick<LeanStarter, "build" | "buildAsync">, repository: string, { built = OWN_BUILT, signal }: { readonly built?: OwnBuilt; readonly signal?: AbortSignal } = {}): Promise<OwnLibrary> {
  if (pinnedToolchain(repository) !== built.lean || Object.entries(built.modules).some(([module, { source }]) => hashOf(sourceOf(repository, module)) !== source)) return { is: "changed" }
  if (others(repository, built, (module) => built.modules[module]!.olean).length === 0) return { is: "committed" }
  const dir = mkdtempSync(join(tmpdir(), "tsl-own-"))
  try {
    for (const name of SETTINGS) copyFileSync(join(repository, name), join(dir, name))
    for (const module of Object.keys(built.modules)) {
      mkdirSync(dirname(sourceOf(dir, module)), { recursive: true })
      copyFileSync(sourceOf(repository, module), sourceOf(dir, module))
    }
    const targets = Object.keys(built.modules).map((module) => `+${module}`)
    const run = tc.buildAsync === undefined ? tc.build(dir, targets) : await tc.buildAsync(dir, targets, signal === undefined ? {} : { signal })
    if (run.exit !== 0) return { problem: `a compiled file of TsLean in ${repository} is not the one of the committed hash, and TsLean could not be built from its sources to compare it: ${[...run.diagnostics.map((d) => d.message), ...run.lines].join(" | ").slice(0, 500)}` }
    const wrong = others(repository, built, (module) => hashOf(fileOf(dir, module)))
    if (wrong.length === 0) return { is: "built again" }
    return { problem: `${fileOf(repository, wrong[0]!)}${wrong.length === 1 ? "" : ` (and ${wrong.length - 1} more)`} is not what Lean makes of its source, whatever the trace beside it says: a theorem may be about another function. Remove ${join(repository, ".lake/build")}, then start verify again` }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** Why a proof library cannot import these `modules` of the repository, if it cannot: one without a hash would be opened for its trace alone. */
export function withoutHash(modules: readonly string[], built: OwnBuilt = OWN_BUILT): string | null {
  const first = modules.find((module) => !Object.hasOwn(built.modules, module))
  return first === undefined ? null : `the proof library imports ${first} of ts-lean itself, and ts-lean has no committed hash of that module, so nobody could say that its compiled file is the one of its source. It can import TsLean and what TsLean imports. Copy what you need of ${first} into a module of your own. If you are changing ts-lean and TsLean imports ${first} now, run \`node scripts/gen-judge.mjs\` there, which writes the hashes`
}

/** What `repository-built.ts` says when `repository` was just built: its modules are those that the library `TsLean` has. */
export const ownBuilt = (repository: string, modules: readonly string[]): OwnBuilt => ({
  lean: pinnedToolchain(repository),
  modules: Object.fromEntries([...modules].sort().map((module) => [module, { source: hashOf(sourceOf(repository, module))!, olean: hashOf(fileOf(repository, module))! }])),
})
