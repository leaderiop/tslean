/**
 * The freshness key of each result of `.reports/tsl/drt/mutation.json` (T-P6-402, D-35).
 *
 * A key has three parts, each a hash, so that a stale result says why it is stale:
 *
 * - `mutation`: what the run does. The edit as text, the modules it runs, the declarations it is judged on, and the module
 *   of buggy definitions when the edit imports it.
 * - `program`: the inputs that differ from module to module. For each module of the run: its Lean files and those of the
 *   corpus modules it imports, its oracle and that oracle's entry in the table, its TSIR and the TSIR it refers to as the
 *   gate gets them (`drt-goldens.mjs`: with the assumptions alone that a run reads), its
 *   declarations as the gate sees them, and its TypeScript with what that imports.
 * - `shared`: the inputs (nearly) every result has. The versions of the TSIR and of its goldens. The modules of `lean/TsLean` that the oracles import, `Shapes.lean`
 *   and `External.lean`, the frame of the table, the Lean version and the lake files, the harness (the code that runs and
 *   judges a mutant, with the value codec), the npm packages, Node, and the seed, the profile and the case count.
 *
 * A file is found by following imports, never by a list of folders, and it counts whole: a comment in it is a change. Two
 * inputs count by their VALUE instead of by the code that computes them, because a run reads nothing else of that code:
 *
 * - the translator (`@ts-lean/translate`). The gate takes one thing from it, the table of the declarations, and that
 *   table is in `program`. The Lean it writes is there as files.
 * - the list of the mutants (`scripts/drt-mutation.mjs`): what it gives is `mutation`.
 *
 * What a key cannot see: the machine. The limit of a case is processor time (T-P6-408), so its load turns no answer into
 * `div?`, but a slower processor can (D-22, condition 1).
 */
import { createHash } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"
import { join, posix } from "node:path"
import { load as parseYaml } from "js-yaml"
import { corpusFunctions, profileCases } from "../../packages/cli/src/pipeline/drt-corpus.ts"
import { CORPUS } from "../../packages/cli/src/pipeline/layout.ts"
import { decodeGoldens, goldenFileName } from "../../packages/tsir/src/goldens.ts"
import { runGoldens } from "./drt-goldens.mjs"

const sha = (text) => createHash("sha256").update(text).digest("hex").slice(0, 16)
/** The value of an input that is not there: its appearance is a change. */
const ABSENT = "absent"

/** The hash of a set of inputs `{ name: hash }`, whatever the order they were found in. */
export const setHash = (inputs) => sha(JSON.stringify(Object.entries(inputs).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))))
const sorted = (inputs) => Object.fromEntries(Object.entries(inputs).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))

/** The files that decide a result on the TypeScript side, from the repository root. `main.ts` finds a command by its
 * name at run time, so the command is named here. */
export const HARNESS_ENTRIES = ["scripts/lib/drt-mutant-run.mjs", "packages/cli/src/main.ts", "packages/cli/src/commands/drt.ts", "packages/drt/src/schema-thread.ts"]
/** The harness of the synthetic backward program: the same, and the module that builds and runs it. */
export const SYNTHETIC_ENTRY = "packages/cli/test/support/drt-post-state-program.ts"
/** Packages whose code is not followed: what a run takes from them is in the key by value (header). */
const BY_VALUE = ["@ts-lean/translate"]

/** The static imports and re-exports of a module's text that exist at run time (a type-only one does not). */
function importsOf(text) {
  const found = []
  for (const m of text.matchAll(/^(?:import|export)\s+(type\s+)?(?:(?:[\w$]+\s*,\s*)?(?:\*(?:\s+as\s+[\w$]+)?|\{[^}]*\}|[\w$]+)\s+from\s+)?["']([^"'\n]+)["']/gm)) if (m[1] === undefined) found.push(m[2])
  for (const m of text.matchAll(/\bimport\(\s*["']([^"'\n]+)["']\s*\)/g)) found.push(m[1])
  return found
}

/** A reader of the files under `root` that remembers what it read: `text(file)` (null: not there) and `hash(file)`. */
function reader(root) {
  const texts = new Map()
  const hashes = new Map()
  const text = (file) => {
    if (!texts.has(file)) texts.set(file, existsSync(join(root, file)) ? readFileSync(join(root, file), "utf8") : null)
    return texts.get(file)
  }
  const hash = (file) => {
    if (!hashes.has(file)) hashes.set(file, text(file) === null ? ABSENT : sha(text(file)))
    return hashes.get(file)
  }
  return { text, hash }
}

/** What `entries` load at run time, following imports through the workspace packages of `read`: `files` (paths from the
 * root) and `packages` (`[importing file, npm package]`). An import that leads nowhere throws: a dependency that cannot
 * be followed is never left out silently. */
export function codeClosure(read, entries) {
  const files = new Set()
  const packages = new Map()
  const workspace = (name) => {
    const dir = `packages/${name.slice("@ts-lean/".length)}`
    const manifest = read.text(`${dir}/package.json`)
    return manifest === null ? null : { dir, exports: JSON.parse(manifest).exports }
  }
  const visit = (file, from) => {
    if (files.has(file)) return
    const text = read.text(file)
    if (text === null) throw new Error(`${from} imports ${file}, which does not exist`)
    files.add(file)
    for (const spec of importsOf(text)) {
      if (spec.startsWith("node:")) continue
      const name = spec.split("/").slice(0, spec.startsWith("@") ? 2 : 1).join("/")
      if (BY_VALUE.includes(name)) continue
      if (spec.startsWith(".")) visit(posix.normalize(posix.join(posix.dirname(file), spec)), file)
      else if (name.startsWith("@ts-lean/")) {
        const target = workspace(name)?.exports[`.${spec.slice(name.length)}`]
        if (typeof target !== "string") throw new Error(`${file} imports ${spec}, which its package does not export`)
        visit(posix.join(workspace(name).dir, target), file)
      } else packages.set(`${/^packages\/[^/]+/.exec(file)?.[0] ?? "."} ${name}`, [/^packages\/[^/]+/.exec(file)?.[0] ?? ".", name])
    }
  }
  for (const entry of entries) visit(entry, "the key")
  return { files: [...files].sort(), packages: [...packages.values()] }
}

/** The installed npm packages `wanted` (`[importer, name]`) and all they depend on, as `{ "npm:<name>@<version>": hash }`,
 * from the lockfile: its integrity, and the patch when it has one. */
function npmInputs(read, wanted) {
  const text = read.text("pnpm-lock.yaml")
  if (text === null) return { "pnpm-lock.yaml": ABSENT }
  const lock = parseYaml(text)
  const inputs = {}
  const direct = (importer, name) => {
    for (const at of [importer, "."]) for (const kind of ["dependencies", "devDependencies", "optionalDependencies"]) {
      const version = lock.importers?.[at]?.[kind]?.[name]?.version
      if (version !== undefined) return version
    }
    throw new Error(`the lockfile has no package ${name} for ${importer}`)
  }
  const visit = (name, version) => {
    const id = `${name}@${version}`
    if (`npm:${id}` in inputs) return
    const bare = id.replace(/\(.*$/, "")
    inputs[`npm:${id}`] = sha(JSON.stringify([lock.packages?.[bare]?.resolution ?? null, lock.patchedDependencies?.[bare] ?? null]))
    const snapshot = lock.snapshots?.[id] ?? {}
    for (const [dep, v] of Object.entries({ ...snapshot.dependencies, ...snapshot.optionalDependencies })) visit(dep, v)
  }
  for (const [importer, name] of wanted) visit(name, direct(importer, name))
  return inputs
}

const leanFile = (module) => `lean/${module.replace(/[«»]/g, "").replace(/\./g, "/")}.lean`

/** The modules a Lean text imports, from its header. */
function leanImports(text) {
  const header = text.replace(/\/-[^]*?-\//g, " ").replace(/--.*$/gm, "")
  return [...header.matchAll(/^\s*(?:public\s+)?(?:meta\s+)?import\s+(?:all\s+)?(\S+)/gm)].map((m) => m[1])
}

/** The Lean files under `read`'s root that `modules` import, transitively, `modules` included. A module of this repository
 * (`TsLean…`) that is not there is `absent`; one of Lean itself comes with the Lean version. */
export function leanClosure(read, modules) {
  const files = new Set()
  const queue = [...modules]
  while (queue.length > 0) {
    const module = queue.pop()
    const file = leanFile(module)
    if (files.has(file) || (read.text(file) === null && !/^TsLean/.test(module))) continue
    files.add(file)
    queue.push(...leanImports(read.text(file) ?? ""))
  }
  return [...files].sort()
}

const ROOT_ORACLE = "lean/TsLeanCorpus/Oracle.lean"
const ofModule = /TsLeanCorpus\.(?:Oracle\.)?Apps\./
/** The linking root without its lines of single modules: those are inputs of their module. */
const oracleFrame = (text) => text.split("\n").filter((l) => !ofModule.test(l)).join("\n")

/** The corpus as the gate sees it, read from the files a run is given ({@link runGoldens}): each declaration as `corpusFunctions` gives it (without the absolute path), by module.
 * Null when the root has no goldens. Computed once for one text of the goldens: it translates the corpus (about two
 * seconds). */
const views = new Map()
function gateView(root) {
  const dir = join(root, CORPUS.goldens)
  if (!existsSync(dir)) return null
  const files = runGoldens(dir)
  const id = sha(JSON.stringify([...files]))
  if (!views.has(id)) {
    const goldens = decodeGoldens({ list: () => [...files.keys()], read: (name) => {
      if (!files.has(name)) throw new Error(`${join(dir, name)} is missing`)
      return files.get(name)
    } })
    const modules = goldens.modules.filter((m) => m.path.startsWith(CORPUS.scopePrefix))
    const { functions } = corpusFunctions(modules, join(root, CORPUS.sourceRoot), { effects: "run" })
    const texts = new Map(modules.map((m) => [m.path, files.get(goldenFileName(m.path))]))
    const declarations = new Map()
    for (const { modulePath: _absolute, ...f } of functions) declarations.set(f.module, [...(declarations.get(f.module) ?? []), f])
    views.set(id, {
      nightlyCases: profileCases("nightly", null, functions),
      texts,
      declarations,
      domains: goldens.manifest.schemaDomains ?? [],
      versions: [goldens.manifest.goldenVersion, goldens.manifest.schemaVersion],
    })
  }
  return views.get(id)
}

/** The keys of the mutants of the corpus under `root`, run by the code of `repo` with `settings` (`profile`, `seed`,
 * `cases`). `corpus`: its generated Lean module files `[{ file, text }]`; `scope(mutant)`: the modules and declarations
 * of its run; `prog`: the synthetic backward program; `mutantLean`: the module of buggy definitions.
 *
 * `keyOf(mutant, { escalated, node })`: the key of its result. `escalated`: the result was judged under the nightly
 * profile too, whose case count depends on the size of the whole corpus. `node`: the Node version of the run.
 * `inputs`: every set of inputs a key was made of, `{ program, shared }`, each by its hash. */
export function mutantKeys({ repo, root, corpus, scope, prog, mutantLean, settings }) {
  const code = reader(repo)
  const read = root === repo ? code : reader(root)
  const inputs = { program: {}, shared: {} }
  /** Asked once, as every other file is read once: {@link gateView} reads all goldens each time (T-P6-569). */
  let asked
  const goldens = () => (asked ??= { view: gateView(root) }).view
  const set = (part, entries) => {
    const h = setHash(entries)
    inputs[part][h] ??= sorted(entries)
    return h
  }
  const memo = (make) => {
    const known = new Map()
    return (key, ...rest) => {
      if (!known.has(key)) known.set(key, make(key, ...rest))
      return known.get(key)
    }
  }
  const hashes = (r, files) => Object.fromEntries(files.map((f) => [f, r.hash(f)]))
  const leanOf = new Map(corpus.map(({ file, text }) => [/^-- generated from (\S+)/m.exec(text)?.[1], file]))
  const isCorpus = (file) => file.startsWith("lean/TsLeanCorpus/Apps/")

  /** Every Lean file of the oracle of TypeScript module `path` (of the module itself, when it has no oracle). */
  const leanFilesOf = memo((path) => {
    const file = leanOf.get(path)
    if (file === undefined) return []
    const oracle = file.replace(/\.lean$/, "/Oracle.lean")
    const module = (read.text(oracle) === null ? file : oracle).replace(/^lean\//, "").replace(/\.lean$/, "").replace(/\//g, ".")
    return leanClosure(read, [module])
  })

  /** The program inputs of TypeScript module `path`. */
  const moduleInputs = memo((path) => {
    const entries = hashes(read, leanFilesOf(path).filter(isCorpus))
    const lean = leanOf.get(path)?.replace(/^lean\//, "").replace(/\.lean$/, "").replace(/\//g, ".")
    if (lean !== undefined) {
      const line = new RegExp(`TsLeanCorpus\\.(?:Oracle\\.)?${lean.slice("TsLeanCorpus.".length).replace(/\./g, "\\.")}\\.`)
      entries[`table of ${path}`] = sha((read.text(ROOT_ORACLE) ?? ABSENT).split("\n").filter((l) => line.test(l)).map((l) => l.replace(/^\s*(\+\+\s*)?/, "")).join("\n"))
    }
    const view = goldens()
    // The TSIR of the module and of every module whose declarations it names (a type of a parameter, a call).
    const tsir = new Set([path])
    for (const at of tsir) for (const other of view?.texts.keys() ?? []) if (view.texts.get(at)?.includes(`:${other}#`)) tsir.add(other)
    for (const at of tsir) entries[`TSIR of ${at}`] = sha(view?.texts.get(at) ?? ABSENT)
    entries[`declarations of ${path}`] = sha(JSON.stringify([view?.declarations.get(path) ?? [], (view?.domains ?? []).filter((d) => d.decl.startsWith(`v:${path}#`))]))
    // The TypeScript that Node runs.
    const queue = [posix.join(CORPUS.sourceRoot, path)]
    while (queue.length > 0) {
      const file = queue.pop()
      if (file in entries) continue
      entries[file] = read.hash(file)
      for (const spec of importsOf(read.text(file) ?? "")) if (spec.startsWith(".")) queue.push(posix.normalize(posix.join(posix.dirname(file), spec)))
    }
    return entries
  })

  const packagesOfCorpus = memo((modules) => modules.split(" ").filter((m) => m !== "").flatMap((path) => Object.keys(moduleInputs(path)).filter((f) => f.startsWith(`${CORPUS.sourceRoot}/`)).flatMap((f) => importsOf(read.text(f) ?? "")
    .filter((s) => !s.startsWith(".") && !s.startsWith("node:")).map((s) => s.split("/").slice(0, s.startsWith("@") ? 2 : 1).join("/")))))

  /** The files of the harness as inputs, with the packages it loads and those `corpusPackages` names. */
  const harness = memo((entry) => codeClosure(code, entry === "" ? HARNESS_ENTRIES : [...HARNESS_ENTRIES, entry]))
  const toolInputs = memo((id, entry, names) => {
    const { files, packages } = harness(entry)
    return {
      ...hashes(code, files),
      ...npmInputs(code, [...packages, ...names.map((n) => [".", n])]),
      ...hashes(read, ["lean-toolchain", "lakefile.toml", "lake-manifest.json"]),
      settings: JSON.stringify(settings),
    }
  })

  const libraryOf = memo((modules, buggy) => {
    const files = new Set(modules.replace(/^!/, "").split(" ").filter((m) => m !== "").flatMap(leanFilesOf))
    for (const f of leanClosure(read, [...leanImports(oracleFrame(read.text(ROOT_ORACLE) ?? "")), ...(buggy ? leanImports(mutantLean) : [])])) files.add(f)
    return { ...hashes(read, [...files].filter((f) => !isCorpus(f))), [`${ROOT_ORACLE} without its modules`]: sha(oracleFrame(read.text(ROOT_ORACLE) ?? ABSENT)), "the versions of the TSIR": (goldens()?.versions ?? [ABSENT]).join(" ") }
  })

  /** The generated files of the synthetic program (every one its oracle is built from) and what it is made of. */
  let synthetic = null
  const syntheticInputs = () => {
    if (synthetic === null) {
      const generated = prog.programFiles === undefined ? Object.fromEntries(prog.programLean().map((f) => [f.file, f.text])) : prog.programFiles().files
      const view = prog.corpus?.functions?.map(({ modulePath: _absolute, ...f }) => f) ?? []
      synthetic = {
        program: { ...hashes(read, prog.PROGRAM_SOURCES), ...Object.fromEntries(Object.entries(generated).map(([f, t]) => [`generated:${f}`, sha(t)])), "declarations of the synthetic program": sha(JSON.stringify(view)) },
        library: hashes(read, leanClosure(read, Object.values(generated).flatMap(leanImports).filter((m) => !(leanFile(m).slice("lean/".length) in generated)))),
      }
    }
    return synthetic
  }

  const programSet = memo((id, modules, escalated) => set("program", {
    ...Object.assign({}, ...modules.map((m) => moduleInputs(m))),
    ...(escalated ? { "nightly case count": String(goldens()?.nightlyCases ?? ABSENT) } : {}),
  }))
  const sharedSet = memo((id, make, node) => set("shared", { ...make(), node }))

  const keyOf = (mutant, { escalated, node }) => {
    const { modules, declarations } = scope(mutant)
    const edits = mutant.kind === "translator" ? [{ file: mutant.file, line: mutant.line, original: mutant.original, mutated: mutant.mutated }] : mutant.edits
    const buggy = mutant.needsMutantModule === true
    const mutation = sha(JSON.stringify([mutant.kind, mutant.program ?? "corpus", edits, modules, declarations, mutant.key ?? null, mutant.expected ?? null, buggy ? mutantLean : null]))
    if (mutant.program === "synthetic") {
      return {
        mutation,
        program: set("program", syntheticInputs().program),
        shared: sharedSet(`synthetic ${node}`, () => ({ ...syntheticInputs().library, ...toolInputs("synthetic", SYNTHETIC_ENTRY, []) }), node),
      }
    }
    const run = modules.join(" ")
    const names = [...new Set(packagesOfCorpus(run))].sort()
    return {
      mutation,
      program: programSet(`${escalated} ${run}`, modules, escalated),
      shared: sharedSet(`${buggy} ${node} ${run}`, () => ({ ...libraryOf(`${buggy ? "!" : ""}${run}`, buggy), ...toolInputs(names.join(" "), "", names) }), node),
    }
  }
  return { keyOf, inputs }
}

/** The names of the inputs that differ between two sets (`undefined`: a set that is not known). */
export function changedInputs(before = {}, after = {}) {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((name) => before[name] !== after[name]).sort()
}
