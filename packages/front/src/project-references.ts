// @ts-expect-error The workspace deliberately carries only the Node declarations used by production packages.
import { existsSync, readFileSync } from "node:fs"
// @ts-expect-error The workspace deliberately carries only the Node declarations used by production packages.
import { basename, dirname, join, relative, resolve } from "node:path"

import { fieldsDefined } from "./compiler-options.ts"
import type { ApiSession, ImportTarget, OpenedProject, ParsedConfig, Program, TypeScriptDiagnostic } from "./tsapi.ts"

/**
 * A project with `references` (T-P6-545, ADR-EL-006).
 *
 * TypeScript puts the sources of a referenced project in the place of its declaration files and reports no error in them,
 * because their own project is meant to do that. ts-lean would extract what nobody checked. So such a project is opened
 * without its references: the program that is extracted is then the one that is checked, in every file and under one set of
 * options. Asking the referenced project instead would check another program: with `noUncheckedIndexedAccess` off there and on
 * here, `xs[0]` is a number for the one and may be `undefined` for the other.
 *
 * The configuration without references exists only in memory. It lies beside the user's one and extends it, and `references`
 * is the one thing that `extends` does not hand on. The user's own project is opened too, and only compared: the options, the
 * files, and the file that each import means have to be the same.
 */

/** The name of the configuration in memory. */
export const WITHOUT_REFERENCES = "tsconfig.ts-lean-without-references.json"

/** Something that keeps a project with references from being extracted. Without `at` it is about the configuration. */
export interface ReferenceProblem {
  readonly code: "TSL-E002" | "TSL-E003"
  readonly message: string
  readonly hint: string
  readonly at?: { readonly file: string; readonly pos: number; readonly end: number }
}

/** An import of a referenced project whose declaration files are not built. TypeScript reports the import, in `file` at `pos`. */
export interface NotBuilt {
  readonly file: string
  readonly pos: number
  readonly project: string
}

const slash = (path: string): string => path.replaceAll("\\", "/")

/** The text of a configuration without its comments, each string as it stands. U+2028 and U+2029 end a line for TypeScript. */
const withoutComments = (text: string): string =>
  text.replace(/("(?:\\[^]|[^"\\])*")|\/\/[^\n\r\u2028\u2029]*|\/\*[^]*?\*\//g, (_, literal: string | undefined) => literal ?? " ")

/** Whether the configuration may have `references`: the word is in the text, a comment included, or something that can hide it (an
 * escape, another encoding). Nothing is parsed, because a miss would be silent, and a project that is opened without references
 * for no reason only costs time. */
export function mayHaveReferences(tsconfig: string): boolean {
  if (!existsSync(tsconfig)) return false
  return /references|\\|[\0\ufffd]/iu.test(readFileSync(tsconfig, "utf8"))
}

/** The configurations that `tsconfig` names in `references`; `undefined` when it cannot be read. The entry can stand there twice, and
 * then all of them count: each gets a name of its own, because `JSON.parse` keeps only the last of two. What TypeScript may read in
 * another way is not read: a root that is no object, and the name in another spelling (an escape, a capital, U+017F for an s). */
function referencesOf(tsconfig: string): ReadonlyArray<string> | undefined {
  try {
    const text = withoutComments(readFileSync(tsconfig, "utf8").replace(/^\ufeff/, "")).replace(/("(?:\\[^]|[^"\\])*")|,(?=\s*[}\]])/g, (_, literal: string | undefined) => literal ?? "")
    let entries = 0
    const config = JSON.parse(text.replace(/"references"(?=\s*:)/g, () => `"references ${entries++}"`)) as Readonly<Record<string, unknown>>
    if (typeof config !== "object" || config === null || Array.isArray(config) || Object.keys(config).some((name) => /^references$/iu.test(name))) return undefined
    const references = Object.entries(config).flatMap(([name, value]) => (/^references \d+$/.test(name) ? (value as ReadonlyArray<{ readonly path: string }>) : []))
    return references.map(({ path }) => {
      const target = resolve(dirname(tsconfig), path)
      return /\.json$/i.test(target) ? target : join(target, "tsconfig.json")
    })
  } catch {
    return undefined
  }
}

export interface ReferencedProject extends ParsedConfig {
  readonly tsconfig: string
}

/** Every project that `tsconfig` references, also through another one, each once; or the first configuration that cannot be read. */
export function referencedProjects(session: ApiSession, tsconfig: string): ReadonlyArray<ReferencedProject> | { readonly unreadable: string } {
  const found = new Map<string, ReferencedProject>()
  const seen = new Set([tsconfig])
  const open = [tsconfig]
  for (let at = open.pop(); at !== undefined; at = open.pop()) {
    const references = referencesOf(at)
    const parsed = at === tsconfig || references === undefined ? undefined : session.parseConfig(at)
    if (references === undefined || (parsed === undefined && at !== tsconfig)) return { unreadable: at }
    if (parsed !== undefined) found.set(at, { tsconfig: at, ...parsed })
    for (const next of references) {
      if (!seen.has(next)) open.push(next)
      seen.add(next)
    }
  }
  return [...found.values()]
}

/** The declaration file that `project` writes for its source `file`. */
function builtDeclaration(project: ReferencedProject, file: string): string {
  const { declarationDir, outDir, rootDir } = project.options as { readonly declarationDir?: string; readonly outDir?: string; readonly rootDir?: string }
  const config = dirname(project.tsconfig)
  const from = resolve(config, rootDir ?? ".")
  const target = declarationDir ?? outDir
  const place = target === undefined ? file : join(resolve(config, target), relative(from, file))
  return slash(place.replace(/\.([cm]?)[jt]sx?$/, ".d.$1ts"))
}

const WHERE_OUTPUT_GOES = new Set([6059, 6307])

const placeOf = (d: TypeScriptDiagnostic): string => `${d.code} ${d.fileName ?? ""} ${d.pos} ${d.text}`

/** The diagnostics of the project without references, and those that only the user's own project has.
 *
 * TS6059 and TS6307 say that a file lies outside `rootDir` or is not listed by a composite project. The source of a referenced
 * project is both, once the reference is gone. They speak of where output goes, and count where the user's own project has them. */
export function reconciledDiagnostics(own: Program, alone: ReadonlyArray<TypeScriptDiagnostic>, inMemory: string): ReadonlyArray<TypeScriptDiagnostic> {
  const about = [...new Set(alone.filter((d) => WHERE_OUTPUT_GOES.has(d.code)).flatMap((d) => d.fileName ?? []))]
  const all = [
    ...own.getConfigFileParsingDiagnostics(),
    ...own.getProgramDiagnostics(),
    ...about.flatMap((file) => own.getSemanticDiagnostics(file).filter((d) => WHERE_OUTPUT_GOES.has(d.code))),
    ...alone.filter((d) => !WHERE_OUTPUT_GOES.has(d.code)).map((d) => (d.fileName !== undefined && slash(d.fileName) === slash(inMemory) ? { ...d, fileName: undefined, pos: 0, end: 0 } : d)),
  ]
  return [...new Map(all.map((d) => [placeOf(d), d])).values()]
}

const optionsText = (options: object): string =>
  JSON.stringify(Object.entries(options).filter(([name]) => name !== "configFilePath").sort(([a], [b]) => (a < b ? -1 : 1)))

/** What keeps the project without references (`alone`) from standing for the user's own one, and the imports that are not built. */
export function compareWithOwn(
  own: OpenedProject,
  alone: OpenedProject,
  projects: ReadonlyArray<ReferencedProject>,
  sourceFiles: ReadonlyArray<{ readonly fileName: string; readonly isDeclarationFile: boolean }>,
  shown: (path: string) => string,
): { readonly problems: ReadonlyArray<ReferenceProblem>; readonly notBuilt: ReadonlyArray<NotBuilt> } {
  const problems: ReferenceProblem[] = []
  const notBuilt: NotBuilt[] = []
  const differs = (what: string): ReferenceProblem => ({
    code: "TSL-E003",
    message: `Project with references cannot be read without them: ${what}.`,
    hint: "Pass a tsconfig.json without references that names the same files, or report the case.",
  })
  if (optionsText(own.program.getCompilerOptions()) !== optionsText(alone.program.getCompilerOptions())) problems.push(differs("its compiler options change"))
  if (JSON.stringify(own.rootFiles) !== JSON.stringify(alone.rootFiles)) problems.push(differs("its include or files name other files"))

  // Two projects can list the same file.
  const owners = new Map<string, ReferencedProject[]>()
  for (const project of projects) for (const file of project.fileNames.map(slash)) owners.set(file, [...(owners.get(file) ?? []), project])
  const ownersOf = (file: string | undefined): ReadonlyArray<ReferencedProject> => (file === undefined ? [] : owners.get(file) ?? [])
  const isBuildOf = (declaration: string | undefined, source: string | undefined): boolean =>
    ownersOf(source).some((owner) => builtDeclaration(owner, source!) === declaration)
  let throughDeclarations = false
  for (const file of sourceFiles) {
    const before = own.importTargets(file.fileName)
    // A file that only one of the two programs holds is looked at below.
    if (before === undefined) continue
    alone.importTargets(file.fileName)!.forEach((now: ImportTarget, index) => {
      const then = before[index]?.target
      if (then === now.target) return
      if (isBuildOf(now.target, then) || isBuildOf(then, now.target)) {
        throughDeclarations = true
        return
      }
      const [owner] = ownersOf(then)
      if (now.target === undefined && owner !== undefined && !ownersOf(then).some((project) => existsSync(builtDeclaration(project, then!)))) {
        throughDeclarations = true
        notBuilt.push({ file: file.fileName, pos: now.pos, project: owner.tsconfig })
        return
      }
      const [reader] = ownersOf(slash(file.fileName))
      const meant = (target: string | undefined): string => (target === undefined ? "no file" : shown(target))
      problems.push({
        code: "TSL-E003",
        message: `Import means another file in the referenced project: "${now.text}" is ${meant(then)} with the options of ${reader === undefined ? "the references" : shown(reader.tsconfig)}, and ${meant(now.target)} with the options of this project.`,
        hint: "Give both projects the same paths, rootDirs, moduleSuffixes, customConditions and module resolution, or import the file by its relative path.",
        at: { file: file.fileName, pos: now.pos, end: now.end },
      })
    })
  }

  // A file can come in without an import, by `/// <reference>` or `types`: then only the lists show the difference.
  if (problems.length === 0) {
    const before = new Set(own.program.getSourceFileNames().map(slash))
    const after = new Set(alone.program.getSourceFileNames().map(slash))
    const added = [...after].filter((name) => !before.has(name) && !(throughDeclarations && (owners.has(name) || /\.d\.([^/]+\.)?[cm]?ts$/.test(name))))
    const lost = throughDeclarations ? [] : [...before].filter((name) => !after.has(name))
    const first = [...added, ...lost].sort()[0]
    if (first !== undefined) problems.push(differs(`its program ${after.has(first) ? "gains" : "loses"} ${shown(first)}`))
  }

  // How a file of the referenced project runs is decided by the options that it is built with.
  const here = fieldsDefined(alone.program.getCompilerOptions())
  const used = new Set(sourceFiles.filter((file) => !file.isDeclarationFile).flatMap((file) => ownersOf(slash(file.fileName))))
  for (const project of used) {
    if (fieldsDefined(project.options) === here) continue
    problems.push({
      code: "TSL-E002",
      message: `Compiler options of a referenced project differ: ${shown(project.tsconfig)} and this project do not agree on whether class fields are defined or assigned (target, useDefineForClassFields).`,
      hint: `Give both projects the same "target" and "useDefineForClassFields".`,
    })
  }
  return { problems, notBuilt }
}

/** The configuration in memory for `tsconfig`: its path and its text. */
export function configWithoutReferences(tsconfig: string): readonly [path: string, text: string] {
  return [join(dirname(tsconfig), WITHOUT_REFERENCES), JSON.stringify({ extends: `./${basename(tsconfig)}` })]
}
