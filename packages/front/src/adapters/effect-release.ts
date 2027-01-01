import { createHash } from "node:crypto"
// @ts-expect-error The workspace deliberately carries only the Node declarations used by production packages.
import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs"
import { dirname, join } from "node:path"
import type { Assumption, SourceSpan } from "@ts-lean/tsir"

import { isEsLibraryPath } from "../origin.ts"
import type { CheckerAdapter, SourceFile } from "../tsapi.ts"
import { governedRootOf } from "./effect-types.ts"

/**
 * Which copy of `effect` do the rows rely on (T-P6-804)?
 *
 * The adapter knows Effect by the name and the version of the package. A fork, a patched copy and a newer release have both, and may do
 * something else. The report names the copy, and says whether the code that the rows reach is that of the release that they were written for.
 */

/** The id of the entry, one for a program, on each module with a result that leads to Effect. */
export const INSTALLED_EFFECT_ID = "a:installed-effect.1"

/** A copy of `effect` that the program uses. */
export interface InstalledEffect {
  readonly version: string
  /** What is known of its files, in the words of the report: `the installed effect@<version> <says>; we assume …`. */
  readonly says: string
}

/** A published release that the rows were compared with. */
interface Release {
  /** The folders that hold the code behind `dist/index.js`, and behind each other module that a row can be in (EL-COMP-001), and those above them. */
  readonly folders: readonly string[]
  /** {@link digestOfCopy} of the published package. */
  readonly sha256: string
  /** {@link InstalledEffect.says} of a copy with these files. */
  readonly says: string
}
const OF_NO_RELEASE = "is not a copy that we compared with our rows"

/** By version. A copy of any other version is none of them, and nothing of it is read. */
export const COMPARED_RELEASES: ReadonlyMap<string, Release> = new Map([
  ["4.0.0-rc.117", {
    folders: [
      "dist", "dist/internal", "dist/internal/schema", "dist/unstable", "dist/unstable/encoding", "dist/unstable/http", "dist/unstable/httpapi", "dist/unstable/net",
      "dist/unstable/persistence", "dist/unstable/reactivity", "dist/unstable/sql",
    ],
    sha256: "b5dab48891eb3a10c1a667a9ccd5439dac51564bea320ec74d850c204418573b",
    says: "has the code of the published release that our rows were written for, in every module that they reach",
  }],
  // What was compared, and where the two releases differ, is in EL-COMP-011 §1 (T-P6-805).
  ["4.1.2", {
    folders: [
      "dist", "dist/crypto", "dist/crypto/internal", "dist/encoding", "dist/http", "dist/http-api", "dist/http-api/internal", "dist/http/internal", "dist/internal",
      "dist/internal/arbitrary", "dist/internal/schema", "dist/net", "dist/persistence", "dist/reactivity", "dist/socket", "dist/sql",
    ],
    sha256: "257ba12efa47e8fd06e6d73f7c87ba8ad867ed89abe636e7664628383e4f8caf",
    says: "was compared with our rows on 2027-01-01",
  }],
  // EL-COMP-011 §1 (T-P6-819).
  ["4.2.3", {
    folders: [
      "dist", "dist/crypto", "dist/crypto/internal", "dist/encoding", "dist/http", "dist/http-api", "dist/http/MultipartParser", "dist/http/MultipartParser/internal",
      "dist/http/internal", "dist/internal", "dist/internal/arbitrary", "dist/internal/schema", "dist/net", "dist/persistence", "dist/reactivity", "dist/socket", "dist/sql",
    ],
    sha256: "35c6c763939e399f12b3e16ccb4f0adfc81490d26f0188243dc15b660a7fa65d",
    says: "was compared with our rows on 2027-01-01",
  }],
])

/** Declarations and source maps do not run. */
const isCode = (name: string): boolean => !/\.(?:d\.[cm]?ts|map)$/.test(name)

/** One digest of `package.json` and of the name and the content of each file in `folders`; `undefined`: one of them cannot be read. */
export function digestOfCopy(root: string, folders: readonly string[]): string | undefined {
  try {
    const files = folders.flatMap((folder) =>
      readdirSync(join(root, folder), { withFileTypes: true }).filter((entry) => !entry.isDirectory() && isCode(entry.name)).map(({ name }) => `${folder}/${name}`))
    const lines = ["package.json", ...files].sort().map((file) => `${createHash("sha256").update(readFileSync(join(root, file))).digest("hex")} ${file}\n`)
    return createHash("sha256").update(lines.join("")).digest("hex")
  } catch {
    return undefined
  }
}

/** What was found, by the folder of the package: a copy is read once in a process. */
const found = new Map<string, string>()
function saidOf(root: string, version: string): string {
  const release = COMPARED_RELEASES.get(version)
  if (release === undefined) return OF_NO_RELEASE
  const known = found.get(root)
  if (known !== undefined) return known
  const says = digestOfCopy(root, release.folders) === release.sha256 ? release.says : OF_NO_RELEASE
  found.set(root, says)
  return says
}

/** The files of a program, as `LoadedProject` has them. */
interface LoadedFiles {
  readonly adapter: CheckerAdapter
  readonly program: { readonly getSourceFileNames: () => readonly string[] }
  readonly sourceFiles: readonly SourceFile[]
}

/** The package that a text of an import names: `effect` of `effect/Option`, `@s/pkg` of `@s/pkg/sub`. */
const packageNamed = (text: string): string | undefined => /^(?:@[^/]+\/)?[^./@#][^/]*(?=\/|$)/.exec(text)?.[0]

/** The folders of other copies with one of the `versions`. TypeScript reads one copy of a package for all that have its name and its version, and
 * nothing in the program tells of the others, so this asks the disk: what an import of the program's own files names, and the `effect` that each
 * loaded file finds, a package's too. */
function copiesBeside({ program, sourceFiles }: LoadedFiles, versions: ReadonlySet<string>): ReadonlyMap<string, string> {
  const folders = new Map<string, string | undefined>()
  /** The folder of `name` for a file in `dir`, as `import` looks for it; the folder behind a link, so that a copy is read once. */
  const installed = (name: string, dir: string): string | undefined => {
    const key = `${name}\0${dir}`
    if (folders.has(key)) return folders.get(key)
    const here = join(dir, "node_modules", name)
    const above = dirname(dir)
    const root = existsSync(here) ? realpathSync(here) : above === dir ? undefined : installed(name, above)
    folders.set(key, root)
    return root
  }
  // The library of TypeScript lies beside the `effect` of this tool.
  const roots = new Set(program.getSourceFileNames().filter((file) => !isEsLibraryPath(file)).map((file) => installed("effect", dirname(file))))
  for (const file of sourceFiles) for (const node of file.imports) {
    const name = packageNamed((node as unknown as { readonly text: string }).text)
    if (name !== undefined) roots.add(installed(name, dirname(file.fileName)))
  }
  const copies = new Map<string, string>()
  for (const root of roots) {
    const manifest = root === undefined ? undefined : manifestAt(root)
    if (manifest?.name === "effect" && versions.has(String(manifest.version))) copies.set(root!, String(manifest.version))
  }
  return copies
}
function manifestAt(root: string): { readonly name?: unknown; readonly version?: unknown } | undefined {
  try {
    return JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { readonly name?: unknown; readonly version?: unknown }
  } catch {
    return undefined
  }
}

/** Those of `declarationFiles` that are a module of Effect which a row can be in. */
export const filesOfEffect = (adapter: CheckerAdapter, declarationFiles: Iterable<string>): ReadonlySet<string> =>
  new Set([...declarationFiles].filter((path) => governedRootOf(adapter, path) !== undefined))

/** The copies that results rely on, in the order of their versions. `ofEffect`: the {@link filesOfEffect} that results lead to. */
export function installedEffectsIn(loaded: LoadedFiles, ofEffect: ReadonlySet<string>): readonly InstalledEffect[] {
  const roots = new Map<string, string>()
  for (const path of ofEffect) {
    const { root, version } = governedRootOf(loaded.adapter, path)!
    roots.set(root, version)
  }
  if (roots.size === 0) return []
  for (const [root, version] of copiesBeside(loaded, new Set(roots.values()))) roots.set(root, version)
  const copies = new Map([...roots].map(([root, version]) => {
    const says = saidOf(root, version)
    return [`${version} ${says}`, { version, says }] as const
  }))
  return [...copies].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, copy]) => copy)
}

/** The entry of the report. It has no version, so that an upgrade changes the field of the manifest and not each module. */
export function installedEffectAssumption(span: SourceSpan): Assumption {
  const note = "the installed `effect` behaves as the rows of EL-COMP-011 say (EL-COMP-001, ASSUMED): `installedEffect` beside the modules has its version, and what is known of its files."
  return { id: INSTALLED_EFFECT_ID as Assumption["id"], k: "external", span, note }
}
