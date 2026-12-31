import { lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { basename, dirname, join, resolve } from "node:path"
import type { LeanRun } from "./adapter.ts"
import { buildKey, copyListed, digest, listOf, ownFile, writeListed } from "./build-store.ts"
import type { BuildStore, Listed } from "./build-store.ts"
import { BUILT, alteredIn, markIn } from "./built.ts"
import { exists, readLakefile, relativePath } from "./lakefile.ts"
import type { Lakefile } from "./lakefile.ts"
import type { PackageBuild } from "./proof-build.ts"
import { FolderChanges, isGone, notListed, settled } from "./settled.ts"
import type { Place, Wall } from "./wall.ts"
import { LAKE_ENV, NO_ARTIFACT_CACHE, manifestText } from "./workspace.ts"

export { buildKey, buildStore, giveUpStore, listOf, ownFile, storeFolder, usedStore } from "./build-store.ts"
export type { BuildInput, BuildStore, Listed } from "./build-store.ts"

/** Builds packages behind the wall, each alone (T-P6-517). A build sees copies: of its own sources, of the packages that it requires, and
 * of those modules of the repository that it needs, at places that are the same in every project. So it sees what its key says
 * (`build-store.ts`), and what one project got serves another. The compiled files are put into the package afterwards, where the audit
 * reads them. */

const OURS = "/w/ts-lean"
const BUILD = ".lake/build"
const LAKEFILE = "lakefile.toml"
const TOOLCHAIN = "lean-toolchain"
const MANIFEST = "lake-manifest.json"

/** What a run has of one package. */
interface Copy {
  readonly name: string
  /** The copy, and where a build finds it. */
  readonly at: string
  readonly place: string
  /** The libraries, each with its folder in the copy, which is the one of the package unless that lies outside of it. */
  readonly folders: readonly { readonly of: Lakefile["libraries"][number]; readonly dir: string }[]
  own: readonly Listed[]
  /** `null`: something lies there that no list can say, and what sees it is not kept. */
  built: readonly Listed[] | null
}

export interface WalledBuilds {
  /** `lake build` of `targets` (all of the package unless given), over what the last build of this run left. The files of the diagnostics
   * are named from the folder of the package. */
  build(plan: PackageBuild, targets?: readonly string[]): Promise<LeanRun>
  /** Whether builds stay for the next run. */
  readonly keeps: boolean
  /** The packages that were built and do not stay, by their names, each with the reason. */
  readonly unkept: ReadonlyMap<string, string>
  /** Throws {@link FolderChanges} when a compiled file of the repository, or of a package that was built outside, is no longer the one that the builds saw. */
  unmoved(): void
  /** Whether `path`, in the build folder of a package, is as a build of this run left it: the file that was put there, or none where none was put. */
  leftSo(path: string): boolean
  close(): void
}

/** The regular files at `path` and below, from `dir`; one that a link leads to counts when it lies in the same library. */
function filesAt(dir: string, path: string, inside: (real: string) => boolean): readonly string[] {
  const at = join(dir, path)
  if (!exists(at) || !inside(realpathSync(at))) return []
  const info = lstatSync(realpathSync(at))
  // A link to a folder is not entered: it may lead to one above it.
  if (info.isDirectory()) return realpathSync(at) !== join(realpathSync(dirname(at)), basename(at)) ? [] : readdirSync(at).flatMap((name) => filesAt(dir, join(path, name), inside))
  return info.isFile() ? [path] : []
}

/** What a build left that can be copied. The code of the package can put a link or a pipe there: the audit then misses the file. */
const regularFiles = (dir: string, inside = ""): readonly string[] =>
  readdirSync(join(dir, inside), { withFileTypes: true }).flatMap((entry) => {
    const path = join(inside, entry.name)
    return entry.isDirectory() ? regularFiles(dir, path) : entry.isFile() ? [path] : []
  })

export function walledBuilds({ wall, repository, store, release, run }: {
  readonly wall: Wall
  readonly repository: string
  /** Where builds stay for the next run, or `null`; without a `release` of Lean nothing stays. */
  readonly store: BuildStore | null
  readonly release: string | null
  /** `lake build` of `targets` for the package in `dir`. */
  readonly run: (dir: string, targets: readonly string[], behind: { readonly wall: Wall; readonly places: readonly Place[]; readonly cwd: string; readonly named: (file: string) => string }) => Promise<LeanRun>
}): WalledBuilds {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), "tsl-build-")))
  const copies = new Map<string, Copy>()
  const home = { dir: realpathSync(repository), lakefile: readLakefile(repository) }
  const unkept = new Map<string, string>()
  const ours = new Map<string, { readonly at: string; readonly files: readonly Listed[] }>()
  /** What was copied of each package that was built outside, such as the generated library. */
  const outside = new Map<string, readonly Listed[]>()
  /** The files that builds of this run put into the build folder of each package, each with its mark. */
  const left = new Map<string, ReadonlyMap<string, string>>()

  /** The modules of the repository with their compiled files, and nothing else of it. */
  const oursWith = (modules: readonly string[]): { readonly at: string; readonly files: readonly Listed[] } => {
    const id = modules.join(" ")
    const known = ours.get(id)
    if (known !== undefined) return known
    const at = join(folder, `ours-${ours.size}`)
    const pathsNow = (): readonly string[] => {
      const listed = new Map<string, readonly string[]>()
      const namesIn = (dir: string): readonly string[] => {
        const names = listed.get(dir) ?? (exists(join(home.dir, dir)) ? readdirSync(join(home.dir, dir)) : [])
        listed.set(dir, names)
        return names
      }
      return modules.flatMap((module) => {
        const path = module.split(".").join("/")
        const source = home.lakefile.libraries.map((l) => join(l.srcDir, `${path}.lean`)).find((file) => exists(join(home.dir, file)))
        const made = ["lib/lean", "ir"].flatMap((kind) => {
          const dir = join(BUILD, kind, dirname(path))
          return namesIn(dir).filter((name) => name.startsWith(`${basename(path)}.`)).map((name) => join(dir, name))
        })
        // Each was built before this.
        const away = [".olean", ".trace"].map((ending) => join(BUILT, `${path}${ending}`)).find((file) => !made.includes(file))
        if (away !== undefined) throw notListed(join(home.dir, away))
        return [...(source === undefined ? [] : [source]), ...made]
      })
    }
    const settings = [LAKEFILE, TOOLCHAIN, MANIFEST].filter((name) => exists(join(home.dir, name)))
    // Another build can write there. What was copied fits together, or it is copied again.
    const files = settled(join(home.dir, BUILD), () => {
      rmSync(at, { recursive: true, force: true })
      return copyListed(home.dir, at, [...new Set([...settings, ...pathsNow()])])
    }, (copied) => alteredIn([at], modules).map(({ file }) => ({ file: join(home.dir, relativePath(at, file)), mark: copied.find(({ path }) => join(at, path) === file)?.sha256 ?? "" })))
    const made = { at, files }
    ours.set(id, made)
    return made
  }

  const copyOf = (dir: string, sees: readonly string[]): Copy => {
    const lakefile = readLakefile(dir)
    const known = copies.get(dir)
    const at = known?.at ?? join(folder, String(copies.size))
    const folders = lakefile.libraries.map((of, i) => {
      const inside = relativePath(dir, resolve(dir, of.srcDir))
      return { of, dir: inside === ".." || inside.startsWith("../") ? `outside-${i}` : inside || "." }
    })
    // What an earlier build of this run made stays; the sources can be others by now.
    if (known !== undefined) for (const name of readdirSync(at)) if (name !== ".lake") rmSync(join(at, name), { recursive: true, force: true })
    const place = known?.place ?? `/w/${copies.size}`
    const named = (path: string): { readonly name: string; readonly dir: string } =>
      path === home.dir ? { name: home.lakefile.name ?? "ts-lean", dir: OURS } : { name: copies.get(path)!.name, dir: copies.get(path)!.place }
    const direct = lakefile.requires.flatMap(({ name, path }) => (path === null ? [] : [{ dir: realpathSync(resolve(dir, path)), name }]))
    const name = lakefile.name ?? "workspace"
    const own = [
      ...folders.flatMap(({ of, dir: to }) => {
        const from = resolve(dir, of.srcDir)
        const module = of.name.split(".").join("/")
        const roots = [`${module}.lean`, module].filter((path) => exists(join(from, path))).map((path) => join(realpathSync(from), path))
        const inside = (real: string): boolean => roots.some((root) => real === root || real.startsWith(`${root}/`))
        const files = [`${module}.lean`, module].flatMap((path) => filesAt(from, path, inside))
        return copyListed(from, join(at, to), files).map((f) => ({ ...f, path: join(to, f.path) }))
      }),
      ...writeListed(at, {
        [TOOLCHAIN]: readFileSync(join(home.dir, TOOLCHAIN), "utf8"),
        [LAKEFILE]: [
          `name = ${JSON.stringify(name)}`,
          NO_ARTIFACT_CACHE,
          ...direct.flatMap((each) => ["", "[[require]]", `name = ${JSON.stringify(each.name ?? named(each.dir).name)}`, `path = ${JSON.stringify(named(each.dir).dir)}`]),
          ...folders.flatMap(({ of, dir: to }) => ["", "[[lean_lib]]", `name = ${JSON.stringify(of.name)}`, `srcDir = ${JSON.stringify(to)}`]),
          "",
        ].join("\n"),
        [MANIFEST]: manifestText(name, [...sees, home.dir].map((path) => ({ ...named(path), inherited: !direct.some((each) => each.dir === path) }))),
      }),
    ]
    mkdirSync(join(at, BUILD), { recursive: true })
    const copy: Copy = { name, at, place, folders, own, built: known === undefined ? [] : known.built }
    copies.set(dir, copy)
    return copy
  }

  return {
    async build(plan, targets = plan.targets) {
      const first = !copies.has(plan.dir)
      // Not built here: one of which no module is needed, whose settings Lake reads, or the generated library, built outside.
      for (const [i, dir] of plan.sees.entries()) if (!copies.has(dir)) {
        const other = copyOf(dir, plan.sees.slice(0, i))
        if (exists(join(dir, BUILD))) {
          const to = join(other.at, BUILD)
          const built = settled(join(dir, BUILD), () => {
            rmSync(to, { recursive: true, force: true })
            mkdirSync(to, { recursive: true })
            return copyListed(join(dir, BUILD), to, regularFiles(join(dir, BUILD)))
          })
          other.built = built
          outside.set(dir, built)
        }
      }
      const copy = copyOf(plan.dir, plan.sees)
      const repo = oursWith(plan.ours)
      const seen = plan.sees.map((dir) => copies.get(dir)!)
      const build = join(copy.at, BUILD)
      const named = (file: string): string => {
        const from = copy.folders.find(({ dir }) => dir.startsWith("outside-") && file.startsWith(`${dir}/`))
        return from === undefined ? file : join(from.of.srcDir, file.slice(from.dir.length + 1))
      }
      const lake = (writes: boolean): Promise<LeanRun> =>
        run(plan.dir, targets, {
          wall,
          cwd: copy.place,
          named,
          places: [{ from: repo.at, to: OURS }, ...seen.map((each) => ({ from: each.at, to: each.place })), { from: copy.at, to: copy.place }, ...(writes ? [{ from: build, to: `${copy.place}/${BUILD}`, writes }] : [])],
        })
      const modules = new Set(copy.own.flatMap(({ path }) => copy.folders.flatMap(({ dir }) => {
        const inside = dir === "." ? path : relativePath(dir, path)
        return inside.startsWith("../") || !inside.endsWith(".lean") ? [] : [inside.slice(0, -".lean".length).split("/").join(".")]
      })))
      const belongs = ownFile(modules)
      // Only what began with an empty folder is kept: what lies there is then made of what the key says, and of nothing older.
      const why = !first
        ? "it was built in several steps"
        : seen.some((each) => each.built === null) ? "a package that it needs left something else than files" : null
      const key = store === null || release === null || why !== null ? null : buildKey({
        lean: release,
        wall: wall.rules,
        command: [copy.place, ...Object.entries(LAKE_ENV).map(([name, value]) => `${name}=${value}`), "lake", "build", ...targets],
        own: copy.own,
        seen: new Map([[OURS, { own: repo.files, built: [] }], ...seen.map((each) => [each.place, { own: each.own, built: each.built! }] as const)]),
      })
      const done = (result: LeanRun): LeanRun => {
        copy.built = listOf(build)
        const files = regularFiles(build)
        if (files.length > 0) {
          outside.delete(plan.dir)
          rmSync(join(plan.dir, BUILD), { recursive: true, force: true })
          const put = copyListed(build, join(plan.dir, BUILD), files)
          const to = realpathSync(join(plan.dir, BUILD))
          left.set(to, new Map(put.map(({ path, sha256 }) => [path, `${sha256} ${markIn(join(to, path))}`])))
        }
        return result
      }
      if (key !== null) {
        rmSync(build, { recursive: true, force: true })
        if (store!.take(key, build, belongs)) {
          // Lake holds it against the sources. It can write nothing here, so when it wants to build anything it fails.
          const taken = await lake(false)
          if (taken.exit === 0) return done(taken)
          store!.drop(key)
          rmSync(build, { recursive: true, force: true })
        }
        mkdirSync(build, { recursive: true })
      }
      const result = await lake(true)
      const reason = result.exit !== 0 || store === null || release === null ? null : key === null ? why : store.put(key, build, belongs)
      if (reason !== null) unkept.set(copy.name, reason)
      return done(result)
    },
    keeps: store !== null && release !== null,
    unkept,
    unmoved: () => {
      const hold = (build: string, dir: string, files: readonly Listed[]): void => {
        for (const { path, sha256 } of files) {
          if (!path.endsWith(".olean")) continue
          let now: string
          try {
            now = digest(readFileSync(join(dir, path)))
          } catch (error) {
            if (!isGone(error)) throw error
            now = "gone"
          }
          if (now !== sha256) throw new FolderChanges(build, join(dir, path))
        }
      }
      for (const { files } of ours.values()) hold(join(home.dir, BUILD), home.dir, files)
      for (const [dir, files] of outside) {
        const build = join(dir, BUILD)
        hold(build, build, files)
        // Any that was away when the others were copied, not only an `.olean`: without its trace a module is built again, and that fails behind the wall. The marks
        // that a `lake build --no-build` beside this run leaves are of no build.
        const copied = new Set(files.map(({ path }) => path))
        const late = regularFiles(build).find((path) => !path.endsWith(".nobuild") && !copied.has(path))
        if (late !== undefined) throw new FolderChanges(build, join(build, late))
      }
    },
    leftSo: (path) => {
      const end = path.indexOf(`/${BUILD}/`) + BUILD.length + 1
      const folder = path.slice(0, end)
      const files = exists(folder) ? left.get(realpathSync(folder)) : undefined
      if (files === undefined) return false
      const put = files.get(path.slice(end + 1))
      return exists(path) ? put === `${digest(readFileSync(path))} ${markIn(path)}` : put === undefined
    },
    // A Lake that was just killed can still let go of files there.
    close: () => rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }),
  }
}
