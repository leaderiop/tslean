// @ts-expect-error The workspace deliberately carries only the Node declarations used by production packages.
import { existsSync } from "node:fs"
import { basename, dirname, join } from "node:path"
import type { Assumption, SourceSpan } from "@ts-lean/tsir"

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

/** An import that Node reads otherwise: `differs` refuses the project, the others go into the entry. */
export interface ImportFinding {
  readonly file: string
  readonly at: ImportTarget
  readonly differs: boolean
  /** What Node does, after `"<text>" is <the checker's file>`. */
  readonly says: string
}

interface ProgramFiles {
  readonly importsOf: (file: string) => ReadonlyArray<ImportTarget>
  /** The files whose imports count: the project's own, without declaration files. */
  readonly own: ReadonlyArray<string>
  /** Every file of the program that runs, packages too. */
  readonly running: ReadonlyArray<string>
  readonly realPath: (path: string) => string
  /** A path as a message shows it; `undefined` for one outside the repository root. */
  readonly inRoot: (path: string) => string | undefined
  /** The compiler makes `require` of every import (`module: commonjs`). */
  readonly toCommonJs: boolean
}

const JAVASCRIPT = /\.([cm]?)jsx?$/
const TYPESCRIPT = /(?<!\.d(?:\.[^/]+)?)\.[cm]?tsx?$/
const withoutEnding = (path: string): string => path.replace(/\.[^./]+$/, "")

/** The sources that the compiler can make `output` of. */
const sourcesOf = (output: string): ReadonlyArray<string> => {
  const [ending, letter] = JAVASCRIPT.exec(output) ?? []
  if (ending === undefined) return []
  const base = output.slice(0, -ending.length)
  return letter === "" ? [`${base}.ts`, `${base}.tsx`] : [`${base}.${letter}ts`]
}

/** The folder with the package.json that `path` belongs to. */
function packageOf(path: string): string {
  let at = dirname(path)
  while (!existsSync(join(at, "package.json")) && dirname(at) !== at) at = dirname(at)
  return at
}

/** How Node loads the import: a static one goes by the format of its file, which the ending or the nearest package.json says. Where it
 * does not, both ways are asked. */
function kindsOf(file: string, form: ImportTarget["form"], toCommonJs: boolean, typeOf: (file: string) => string | undefined): ReadonlyArray<ImportKind> {
  if (form === "require") return ["require"]
  if (toCommonJs) return ["import", "require"]
  if (form === "dynamic" || /\.m[jt]s$/.test(file)) return ["import"]
  if (/\.c[jt]s$/.test(file)) return ["require"]
  return typeOf(file) === "module" ? ["import"] : ["import", "require"]
}

export function importFindings({ importsOf, own, running, realPath: readRealPath, inRoot, toCommonJs }: ProgramFiles, typeOf: (file: string) => string | undefined): ReadonlyArray<ImportFinding> {
  const nodeFile = filesOfNode()
  const realPaths = new Map<string, string>()
  const realPath = (path: string): string => {
    const known = realPaths.get(path) ?? readRealPath(path)
    realPaths.set(path, known)
    return known
  }
  const inProgram = new Set(running.map(realPath))

  // A text in the program must not name a place of this machine: such a file is named within its package.
  const shown = (path: string): string => inRoot(path) ?? `${basename(packageOf(path))}${path.slice(packageOf(path).length)}`

  /** What is wrong with `found` in the place of the checker's file; `undefined`: they are the same. */
  const judge = (target: string, text: string, found: NodeFile): Omit<ImportFinding, "file" | "at"> | undefined => {
    const real = realPath(target)
    const isRunning = inProgram.has(real) && !target.includes(", ")
    const isBuild = (source: string, output: string): boolean => TYPESCRIPT.test(source) && JAVASCRIPT.test(output) && packageOf(source) === packageOf(output)
    const built = (output: string): string => `Node loads ${shown(output)}, which has to be what the compiler makes of it`
    const other = (says: string): Omit<ImportFinding, "file" | "at"> => ({ differs: true, says })
    const open = (says: string): Omit<ImportFinding, "file" | "at"> => ({ differs: false, says })
    if (found.is === "file") {
      const name = `${shown(found.path)}${found.query}`
      if (found.path === real) {
        // A second module of the same file, with a state of its own.
        if (found.query !== "") return other(`Node loads ${name}, a module of its own`)
        return found.note === undefined || !isRunning ? undefined : open(found.note)
      }
      // A declaration file has no code: what Node loads for it is not in the program, unless it is one of its files.
      if (inProgram.has(found.path) || (!isRunning && TYPESCRIPT.test(found.path))) return other(`Node loads ${name}`)
      if (!isRunning) return undefined
      return isBuild(real, found.path) ? open(built(found.path)) : other(`Node loads ${name}`)
    }
    if (!isRunning) return undefined
    if (found.is === "builtin") return other("Node loads its own module")
    if (found.is === "unknown") return open(found.why)
    if (found.wanted !== undefined) {
      // The program runs once it is compiled: `./v.js` is what becomes of `v.ts`, of the first that is there as for the compiler.
      const source = sourcesOf(found.wanted).find(existsSync)
      if (source !== undefined) return realPath(source) === real ? undefined : other(`Node loads what the compiler makes of ${shown(source)}`)
      // `./v` for `v.ts`, `.` for `index.ts`: what resolves the text can mean no other source.
      const wanted = found.wanted.replace(/\/$/, "")
      if (/^\.{0,2}(\/|$)/.test(text) && [wanted, join(wanted, "index")].includes(withoutEnding(target))) return undefined
    }
    // The same words as for one that is built: they must not depend on whether somebody has run the build.
    // The package can be reached through a link, and the missing file has no real path of its own.
    const output = found.wanted === undefined || /^\.{0,2}(\/|$)/.test(text) ? undefined : `${realPath(packageOf(found.wanted))}${found.wanted.slice(packageOf(found.wanted).length)}`
    return open(output !== undefined && isBuild(real, output) ? built(output) : "Node finds no file")
  }

  const findings: ImportFinding[] = []
  for (const file of own) {
    for (const at of importsOf(file)) {
      if (at.target === undefined || at.form === "type") continue
      const { target, text } = at
      const all = kindsOf(file, at.form, toCommonJs, typeOf).flatMap((kind) => {
        const { answer, otherwise } = nodeFile(file, text, kind)
        const with_ = otherwise.flatMap(({ conditions, answer: found }) => {
          // Of a declaration file nothing is a result, so it matters only that Node loads a file of the program.
          const matters = inProgram.has(realPath(target)) || (found.is === "file" && inProgram.has(found.path))
          const wrong = matters ? judge(target, text, found) : undefined
          return wrong === undefined ? [] : [{ differs: false, says: `with ${conditions.map((name) => `--conditions=${name}`).join(" ")} ${wrong.says}` }]
        })
        const wrong = judge(target, text, answer)
        return wrong === undefined ? with_ : [wrong, ...with_]
      })
      const first = all.find(({ differs }) => differs) ?? all[0]
      if (first !== undefined) findings.push({ file, at, ...first })
    }
  }
  return findings
}

/** At most this many imports are named in the entry (the rest are counted). */
const NAMED_IMPORTS = 5

/** What the entry says of the imports; `undefined` when Node loads for each the file that the checker read. The same text for the same
 * file is said once. */
export function filesNote(findings: ReadonlyArray<ImportFinding>, shown: (path: string) => string): string | undefined {
  const lines = [...new Set(findings.filter(({ differs }) => !differs).map(({ at, says }) => `"${at.text}" is ${shown(at.target!)}: ${says}`))]
  if (lines.length === 0) return undefined
  const more = lines.length > NAMED_IMPORTS ? `; and ${lines.length - NAMED_IMPORTS} more` : ""
  return `the program runs the files that the checker read (EL-COMP-008, ASSUMED): for ${lines.length === 1 ? "this import" : "these imports"} Node alone does not say so, and a bundler or a build has to load the same file. ${lines.slice(0, NAMED_IMPORTS).join("; ")}${more}`
}

export const filesAssumption = (note: string, span: SourceSpan): Assumption => ({ id: FILES_ID as Assumption["id"], k: "external", span, note })
