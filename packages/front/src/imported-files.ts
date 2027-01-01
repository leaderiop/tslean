// @ts-expect-error The workspace deliberately carries only the Node declarations used by production packages.
import { existsSync } from "node:fs"
import { basename, dirname, join } from "node:path"
import type { Assumption, SourceSpan } from "@ts-lean/tsir"

import type { UnloadedFiles } from "./lower/file-kind.ts"
import { filesOfNode, type ImportKind, type NodeFile } from "./node-file.ts"
import type { ImportTarget } from "./tsapi.ts"

/**
 * Does an import mean the same file for Node as for the checker (T-P6-546, ADR-EL-006)?
 *
 * A result is about the files that the checker read. `types` in a package.json, `customConditions`, `moduleSuffixes`, `paths`, a
 * link in another folder or a `%` in the text can name one file for it and another for Node. The rule asks for the two files, never
 * for the option: Node loads another file, and the project is refused at the import; whether Node loads the file cannot be known
 * from the files alone, and an entry of the report names the import.
 */

/** The id of the entry, one for a program. Every module carries it: what an import means is a fact of the whole program. */
export const FILES_ID = "a:files.1"

/** An import that Node reads otherwise: `differs` refuses the project, as an `attribute` that Node does not take; the others go into the entry. */
export interface ImportFinding {
  readonly file: string
  readonly at: ImportTarget
  readonly differs: boolean
  /** What Node does, after `"<text>" is <the checker's file>`. */
  readonly says: string
  /** `foo: "bar"`, after which Node loads nothing of the file that imports. `says` is why. */
  readonly attribute?: string
}

interface ProgramFiles {
  readonly importsOf: (file: string) => ReadonlyArray<ImportTarget>
  /** The files whose imports count: the project's own, without declaration files. */
  readonly own: ReadonlyArray<string>
  /** Every file of the program that runs, packages too. */
  readonly running: ReadonlyArray<string>
  /** Whether a file has no import and no export, and is no module for the checker. */
  readonly isScript: (file: string) => boolean
  readonly realPath: (path: string) => string
  /** A path as a message shows it; `undefined` for one outside the repository root. */
  readonly inRoot: (path: string) => string | undefined
  /** The compiler makes `require` of every import (`module: commonjs`). */
  readonly toCommonJs: boolean
  /** The compiler writes `import` for an import of this file, and does not ask for the ending that Node asks for (`module: esnext`). */
  readonly keepsImport: (file: string) => boolean
  /** An option gives a text another file than the one it names (`paths`, `moduleSuffixes`). */
  readonly mapped: boolean
}

const JAVASCRIPT = /\.([cm]?)jsx?$/
const TYPESCRIPT = /(?<!\.d(?:\.[^/]+)?)\.[cm]?tsx?$/

/** The sources that the compiler can make `output` of. */
export const sourcesOf = (output: string): ReadonlyArray<string> => {
  const [ending, letter] = JAVASCRIPT.exec(output) ?? []
  if (ending === undefined) return []
  const base = output.slice(0, -ending.length)
  return letter === "" ? [`${base}.ts`, `${base}.tsx`] : [`${base}.${letter}ts`]
}

/** What a text without an ending can mean, in the order of the compiler. */
const withEndings = (path: string): ReadonlyArray<string> => [".ts", ".tsx", ".d.ts", "/index.ts", "/index.tsx", "/index.d.ts"].map((ending) => path + ending)

const declarationsBeside = (path: string): ReadonlyArray<string> => (JAVASCRIPT.test(path) ? [path.replace(JAVASCRIPT, ".d.$1ts")] : [])

/** What the compiler takes for a text before the JavaScript file `path`: the source or the declarations beside it, and for a text without
 * an ending what `withEndings` names. */
const checkedFirst = (path: string, named: string): ReadonlyArray<string> => [...sourcesOf(path), ...declarationsBeside(path), ...(path === named ? [] : withEndings(named))]

/** The file that the checker read for an import. It gives no name for a file without import and export, which is no module for it: such
 * a file is known as one of these files of the program. */
interface Read {
  readonly is: (path: string) => boolean
  /** It has code, and that code is in the program. */
  readonly runs: boolean
  /** The compiler can make `output` of it. */
  readonly builds: (output: string) => boolean
}

/** What a message calls a file that the checker does not name. */
const NO_NAME = "a file without import and export"
export const nameOfTarget = ({ target, unnamed }: ImportTarget, shown: (path: string) => string): string =>
  target !== undefined ? shown(target) : unnamed !== undefined ? "a file without a name" : NO_NAME

/** The folder with the package.json that `path` belongs to. */
function packageOf(path: string): string {
  let at = dirname(path)
  while (!existsSync(join(at, "package.json")) && dirname(at) !== at) at = dirname(at)
  return at
}

/** How Node loads the import: a static one goes by the format of its file, which the ending or the nearest package.json says. Where it
 * does not, both ways are asked. */
function kindsOf(file: string, written: ImportTarget["written"], toCommonJs: boolean, typeOf: (file: string) => string | undefined): ReadonlyArray<ImportKind> {
  if (written === "require") return ["require"]
  if (toCommonJs) return ["import", "require"]
  if (written === "dynamic" || /\.m[jt]s$/.test(file)) return ["import"]
  if (/\.c[jt]s$/.test(file)) return ["require"]
  return typeOf(file) === "module" ? ["import"] : ["import", "require"]
}

/** The attribute of an import that Node does not take (22.12 to 26): it knows `type: "json"` alone, and for a JSON file. An import of
 * another kind of file with an attribute that a bundler knows (`type: "css"`) is refused too. */
function wrongAttribute({ attributes, text }: ImportTarget, found: () => NodeFile): { readonly attribute: string; readonly says: string } | undefined {
  for (const [index, { name, value }] of attributes.entries()) {
    const attribute = `${name}: ${value === undefined ? "…" : JSON.stringify(value)}`
    if (attributes.findIndex((other) => other.name === name) < index) return { attribute, says: "JavaScript takes an attribute once" }
    if (name !== "type" || value !== "json") return { attribute, says: 'the one attribute that Node knows is type: "json"' }
    const file = found()
    const path = file.is === "file" ? file.path : text
    if (file.is !== "unknown" && !path.endsWith(".json")) return { attribute, says: "Node takes it for a JSON file only" }
  }
  return undefined
}

export function importFindings({ importsOf, own, running, isScript, realPath: readRealPath, inRoot, toCommonJs, mapped, keepsImport }: ProgramFiles, typeOf: (file: string) => string | undefined): ReadonlyArray<ImportFinding> {
  const nodeFile = filesOfNode()
  const realPaths = new Map<string, string>()
  const realPath = (path: string): string => {
    const known = realPaths.get(path) ?? readRealPath(path)
    realPaths.set(path, known)
    return known
  }
  const inProgram = new Set(running.map(realPath))
  const ownFiles = new Set(own.map(realPath))

  // A text in the program must not name a place of this machine: such a file is named within its package.
  const shown = (path: string): string => inRoot(path) ?? `${basename(packageOf(path))}${path.slice(packageOf(path).length)}`

  const isBuild = (source: string, output: string): boolean => TYPESCRIPT.test(source) && JAVASCRIPT.test(output) && packageOf(source) === packageOf(output)
  let scripts: ReadonlySet<string> | undefined
  const readOf = (target: string | undefined): Read => {
    if (target !== undefined) {
      const real = realPath(target)
      return { is: (path) => realPath(path) === real, runs: inProgram.has(real), builds: (output) => isBuild(real, output) }
    }
    const all = (scripts ??= new Set(running.filter(isScript).map(realPath)))
    // Without a script in the program it is a declaration file, which has no code.
    return { is: (path) => all.has(realPath(path)), runs: all.size > 0, builds: (output) => [...all].some((script) => isBuild(script, output)) }
  }

  /** What is wrong with `found` in the place of the checker's file; `undefined`: they are the same. */
  const judge = (read: Read, text: string, found: NodeFile, asksEnding: boolean): Omit<ImportFinding, "file" | "at"> | undefined => {
    const relative = /^\.{0,2}(\/|$)/.test(text)
    const built = (output: string): string => `Node loads ${shown(output)}, which has to be what the compiler makes of it`
    const compiledFrom = (source: string): string => `Node loads what the compiler makes of ${shown(source)}`
    const other = (says: string): Omit<ImportFinding, "file" | "at"> => ({ differs: true, says })
    const open = (says: string): Omit<ImportFinding, "file" | "at"> => ({ differs: false, says })
    if (found.is === "file") {
      const name = `${shown(found.path)}${found.query}`
      if (read.is(found.path)) {
        // A second module of the same file, with a state of its own.
        if (found.query !== "") return other(`Node loads ${name}, a module of its own`)
        return found.note === undefined || !read.runs ? undefined : open(found.note)
      }
      // A declaration file has no code: what Node loads for it is not in the program, unless it is one of its files.
      if (inProgram.has(found.path) || (!read.runs && TYPESCRIPT.test(found.path))) return other(`Node loads ${name}`)
      if (!read.runs) return undefined
      const source = sourcesOf(found.path).find(existsSync)
      if (source !== undefined && !read.is(source)) return other(compiledFrom(source))
      return read.builds(found.path) ? open(built(found.path)) : other(`Node loads ${name}`)
    }
    if (!read.runs) return undefined
    if (found.is === "builtin") return other("Node loads its own module")
    if (found.is === "unknown") return open(found.why)
    if (found.wanted !== undefined) {
      // The program runs once it is compiled: `./v.js` is what becomes of `v.ts`, of the first that is there as for the compiler.
      const source = sourcesOf(found.wanted).find(existsSync)
      if (source !== undefined) return read.is(source) ? undefined : other(compiledFrom(source))
      // `./v` for `v.ts`, `.` for `index.ts`: whatever resolves the text takes the first that is there.
      const place = found.wanted.replace(/\/$/, "")
      const plain = relative ? withEndings(place).find(existsSync) : undefined
      if (plain !== undefined && !read.is(plain)) return other(`the text stands for ${shown(plain)}`)
      // The same words whether it is built or not: for `import` Node looks for no ending and no index file.
      if (plain !== undefined) return asksEnding ? open(`Node finds a file only for "${text.replace(/\/$/, "")}${plain.slice(place.length).replace(TYPESCRIPT, ".js")}"`) : undefined
    }
    // The same words as for one that is built: they must not depend on whether somebody has run the build.
    // The package can be reached through a link, and the missing file has no real path of its own.
    const output = found.wanted === undefined || relative ? undefined : `${realPath(packageOf(found.wanted))}${found.wanted.slice(packageOf(found.wanted).length)}`
    return open(output !== undefined && read.builds(output) ? built(output) : "Node finds no file")
  }

  /** The same for a file that the checker does not name. Nothing is said only where the text leaves it one file to read. */
  const judgeUnnamed = (file: string, text: string, declared: boolean, found: NodeFile): Omit<ImportFinding, "file" | "at"> | undefined => {
    if (found.is === "builtin") return mapped ? { differs: false, says: "Node loads its own module" } : undefined
    if (found.is === "unknown") return { differs: false, says: found.why }
    const named = /^\.{1,2}\//.test(text) && !mapped ? join(dirname(file), text) : undefined
    if (found.is !== "file") {
      const source = found.wanted === undefined ? undefined : sourcesOf(found.wanted).find(existsSync)
      return named !== undefined && named === found.wanted && source !== undefined && inProgram.has(realPath(source)) ? undefined : { differs: false, says: "Node finds no file" }
    }
    const says = `Node loads ${shown(found.path)}${found.query}`
    if (inProgram.has(found.path)) {
      const plain = named !== undefined && [named, `${named}.js`].some((path) => realPath(path) === found.path && !checkedFirst(path, named).some(existsSync))
      return plain && found.query === "" ? undefined : { differs: false, says }
    }
    // What a declaration file or a package gives is not in the program for the checker either.
    if (declared || found.path.includes("/node_modules/") || declarationsBeside(found.path).some(existsSync)) return { differs: false, says }
    const source = sourcesOf(found.path).find(existsSync)
    // `dist/v.js` of `src/v.ts`. That some source of the package is in the program does not explain a file of another name.
    const sameName = (other: string): boolean => basename(other).replace(TYPESCRIPT, "") === basename(found.path).replace(JAVASCRIPT, "")
    const builds = source === undefined ? running.some((other) => sameName(other) && isBuild(realPath(other), found.path)) : inProgram.has(realPath(source))
    return builds ? { differs: false, says: `${says}, which has to be what the compiler makes of it` } : { differs: true, says }
  }

  const findings: ImportFinding[] = []
  for (const file of own) {
    for (const at of importsOf(file)) {
      if (at.written === "type") continue
      const { target, text, unnamed } = at
      const wrongly = wrongAttribute(at, () => nodeFile(file, text, "import").answer)
      if (wrongly !== undefined) findings.push({ file, at, differs: true, ...wrongly })
      const json = at.written === "static" && at.attributes.length === 0 && kindsOf(file, at.written, toCommonJs, typeOf).includes("import") ? nodeFile(file, text, "import").answer : undefined
      // A JSON file of the program is refused itself, so this is one of a package. A bundler takes it.
      if (json?.is === "file" && json.path.endsWith(".json") && !ownFiles.has(json.path)) findings.push({ file, at, differs: false, says: `Node does not load ${shown(json.path)} without the attribute type: "json"` })
      if (unnamed !== undefined) {
        const wrong = judgeUnnamed(file, text, unnamed.declared, nodeFile(file, text, "require").answer)
        if (wrong !== undefined) findings.push({ file, at, ...wrong })
        continue
      }
      const read = readOf(target)
      const all = kindsOf(file, at.written, toCommonJs, typeOf).flatMap((how) => {
        const { answer, otherwise } = nodeFile(file, text, how)
        const with_ = otherwise.flatMap(({ conditions, answer: found }) => {
          // Of a declaration file nothing is a result, so it matters only that Node loads a file of the program.
          const matters = read.runs || (found.is === "file" && inProgram.has(found.path))
          const wrong = matters ? judge(read, text, found, false) : undefined
          return wrong === undefined ? [] : [{ differs: false, says: `with ${conditions.map((name) => `--conditions=${name}`).join(" ")} ${wrong.says}` }]
        })
        const wrong = judge(read, text, answer, keepsImport(file) && how === "import")
        return wrong === undefined ? with_ : [wrong, ...with_]
      })
      const first = all.find(({ differs }) => differs) ?? all[0]
      if (first !== undefined) findings.push({ file, at, ...first })
    }
  }
  return findings
}

/** At most this many imports are named in the entry, this many reasons why Node does not load a file, and this many files for each (the rest are counted). */
const NAMED = 5
const listed = (names: ReadonlyArray<string>, separator: string): string => `${names.slice(0, NAMED).join(separator)}${names.length > NAMED ? `${separator}and ${names.length - NAMED} more` : ""}`

/** What the entry says of the imports, and of the files that only a bundler loads; `undefined` when Node loads each file, and for each import the
 * one that the checker read. The same text for the same file is said once. */
export function filesNote(findings: ReadonlyArray<ImportFinding>, unloaded: ReadonlyArray<UnloadedFiles>, shown: (path: string) => string): string | undefined {
  const lines = [...new Set(findings.filter(({ differs }) => !differs).map(({ at, says }) => `"${at.text}" is ${nameOfTarget(at, shown)}: ${says}`))]
  const imports = lines.length === 0 ? [] : [`for ${lines.length === 1 ? "this import" : "these imports"} Node alone does not say so, and a bundler or a build has to load the same file. ${listed(lines, "; ")}`]
  const files = unloaded.map(({ files: those, has, reads, wayOut }) =>
    `Node itself does not load ${listed([...those].sort(), ", ")}: ${has}, and ${reads}. The result holds only for a program that a bundler has made; ${wayOut} Node loads ${those.length === 1 ? "it" : "them"}`)
  const all = [...imports, ...(files.length === 0 ? [] : [listed(files, ". ")])]
  return all.length === 0 ? undefined : `the program runs the files that the checker read (EL-COMP-008, ASSUMED): ${all.join(". ")}`
}

export const filesAssumption = (note: string, span: SourceSpan): Assumption => ({ id: FILES_ID as Assumption["id"], k: "external", span, note })
