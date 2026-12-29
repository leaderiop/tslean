/** The samples of EL-COMP-016 (T-P6-329): programs with a comment above each declaration that says which row of the table it
 * shows and what becomes of it, `// ForStatement: modelled`. This module measures what the front end and the translator do
 * with them; `../construct-coverage.test.ts` holds the comments, the table and `docs/unsupported-features.md` against that. */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { translate } from "../../../translate/src/index.ts"
import { declarationLines } from "../../../translate/test/support/translate-one.ts"
import { extractProgram, extractTypeValid } from "../../src/extract.ts"
import { programConfig } from "./program-config.ts"
import { REFUSAL_PROJECTS } from "./refusal-projects.ts"

export const REPO = fileURLToPath(new URL("../../../../", import.meta.url))
export const SAMPLES = "packages/front/test/fixtures/construct-coverage"
/** `rows`, `classes` and `changes` show the rows of the table and `permanent` what is refused for good. `codes` has a program for each code that no row needs.
 * `changes` has what can change a built-in: every declaration of its project that uses that built-in is refused (`TSL-E244`), so it stands apart. */
export const PARTS = ["rows", "classes", "changes", "permanent", "codes"] as const

export interface Sample {
  readonly part: (typeof PARTS)[number]
  /** The name of the row; `code` in `codes`. */
  readonly row: string
  /** The file and line of the comment. */
  readonly at: string
  /** The declaration, as it is written. */
  readonly text: string
  /** What the comment says, and what was measured. */
  readonly says: string
  readonly is: string
  /** The external functions in the Lean text, when it is opaque. */
  readonly externals: readonly string[]
}

const COMMENT = /^\/\/ (\w+)(?: @([\w.]+))?: ((?:modelled|opaque|refused|reports).*)$/

/** Every sample of one part with its measured outcome:
 *   - `modelled`: the front end extracts the declaration and the translator emits it;
 *   - `opaque`: the same, and its Lean text calls an external function, about which nothing is known but its type;
 *   - `refused <codes>`: by the front end or by the translator;
 *   - `reports <codes>`: a contract inside it is not read (`TSL-E26x`), which leaves the declaration in the program. */
export async function samplesOf(part: Sample["part"]): Promise<Sample[]> {
  const { program, outcomes } = await extractTypeValid(join(REPO, SAMPLES, part, "tsconfig.json"), { repoRoot: REPO })
  const translation = translate(program.modules)
  const measured = (file: string, from: number, line: number, member: string | undefined, end: number): Pick<Sample, "is" | "externals"> => {
    const here = outcomes.filter(({ decl, span }) => span?.file === file && (member === undefined ? span.line === line : decl.endsWith(`#${member}`)))
    // A class and its members can stand on one line: the class begins first.
    const outcome = here.sort((a, b) => a.span!.start - b.span!.start || b.span!.end - a.span!.end)[0]
    if (outcome === undefined) return { is: "without an outcome", externals: [] }
    if (outcome.status === "refused") return { is: `refused ${[...outcome.codes].sort().join(", ")}`, externals: [] }
    const reported = program.diagnostics.filter(({ code, span }) => code.startsWith("TSL-E26") && span?.file === file && span.line > from && span.line <= end)
    if (reported.length > 0) return { is: `reports ${[...new Set(reported.map(({ code }) => code))].sort().join(", ")}`, externals: [] }
    const declaration = translation.declarations.get(outcome.decl)
    if (declaration?.status === "refused") return { is: `refused ${declaration.code}`, externals: [] }
    if (declaration === undefined) return { is: outcome.status === "extracted" ? "without a translation" : "modelled", externals: [] }
    const text = translation.files[translation.modules.get(declaration.module)!.file!]!
    const externals = [...declarationLines(translation, declaration, text).join("\n").matchAll(/\.External\.ext_(\w+?)_[0-9a-f]{8}\b/g)].map(([, name]) => name!)
    return externals.length === 0 ? { is: "modelled", externals } : { is: "opaque", externals: [...new Set(externals)].sort() }
  }
  return readdirSync(join(REPO, SAMPLES, part)).filter((name) => /\.tsx?$/.test(name)).sort().flatMap((name) => {
    const file = `${SAMPLES}/${part}/${name}`
    const lines = readFileSync(join(REPO, file), "utf8").split("\n")
    return lines.flatMap((text, at): Sample[] => {
      const [, row, member, says] = COMMENT.exec(text) ?? []
      if (row === undefined || says === undefined) return []
      const first = lines.findIndex((line, i) => i > at && !COMMENT.test(line))
      const declared = lines.findIndex((line, i) => i >= first && !line.startsWith("//"))
      // To the next line that begins at the margin; what a decorator stands above belongs to it.
      const next = lines.findIndex((line, i) => i > declared && /^[^\s})]|^$/.test(line) && !lines[i - 1]!.startsWith("@"))
      const end = next === -1 ? lines.length : next
      return [{ part, row, at: `${file}:${at + 1}`, text: lines.slice(first, end).join("\n"), says, ...measured(file, at + 1, declared + 1, member, end) }]
    })
  })
}

const OPTIONS = { strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, noEmit: true, allowImportingTsExtensions: true, module: "nodenext", moduleResolution: "nodenext", target: "es2023", types: [] }

/** The codes that a project of `REFUSAL_PROJECTS` is refused with: as a whole when it is loaded, else in a declaration, else in its translation. */
export async function codesOfProject(name: string): Promise<string[]> {
  const project = REFUSAL_PROJECTS[name]!
  const above = mkdtempSync(join(tmpdir(), "refusal-project-"))
  try {
    const root = join(above, "repo")
    const files = { "package.json": '{ "type": "module" }', "tsconfig.json": "", ...project.files }
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, file)), { recursive: true })
      writeFileSync(join(root, file), file.endsWith("tsconfig.json") ? programConfig({ compilerOptions: { ...OPTIONS, ...project.options } }) : text)
    }
    for (const [link, target] of Object.entries(project.links ?? {})) symlinkSync(target, join(root, link))
    const [config, options] = [join(root, project.ask ?? "tsconfig.json"), { repoRoot: root }]
    const { program, outcomes } = project.untyped === true ? await extractProgram(config, options) : await extractTypeValid(config, options)
    const translation = translate(program.modules)
    const refused = outcomes.flatMap(({ codes }) => codes)
    return [...new Set<string>([...refused, ...translation.projectRefusals.map(({ code }) => code), ...[...translation.declarations.values()].flatMap((d) => (d.status === "refused" ? [d.code] : []))])].sort()
  } catch (error) {
    const { errors } = error as { errors?: readonly { readonly code: string }[] }
    if (errors === undefined) throw error
    return [...new Set(errors.map(({ code }) => code))].sort()
  } finally {
    rmSync(above, { recursive: true, force: true })
  }
}
