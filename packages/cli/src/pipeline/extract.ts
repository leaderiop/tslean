import { minOf, type DeclaredValues, type Diagnostic, type TsirModule } from "@ts-lean/tsir"
import type { ExtractResult, SchemaInputDomain } from "@ts-lean/front"
import { ProjectRefused } from "../corpus.ts"
import { NoResult } from "./defects.ts"

/** The spec-annotation diagnostics (EL-COMP-008, CCR-EL-157). */
const SPEC_CODES: ReadonlySet<string> = new Set(["TSL-E260", "TSL-E261", "TSL-E262", "TSL-E263"])

/** The `//@` annotations of a program that the front end could not read or attach, each with its reason. None of the annotations of
 * a function with one of them counts: a part of a specification would read as the whole. */
export const unreadAnnotations = (program: ExtractResult["program"]): readonly Diagnostic[] => program.diagnostics.filter((d) => SPEC_CODES.has(d.code))

/** The contracts in the words of a comment, which are no annotations (T-P6-697). No error: each can be a remark. */
export const documentedContracts = (program: ExtractResult["program"]): readonly Diagnostic[] => program.diagnostics.filter((d) => d.code === "TSL-E264")

/** The functions whose annotation `d` is about: the first below it, which is every instance of a generic one. `null` when nobody can
 * say: the annotation is attached to no extracted function (`TSL-E261`), or the diagnostic names another one. */
export function annotatedBy(modules: readonly TsirModule[], d: Diagnostic): readonly string[] | null {
  if (d.code === "TSL-E261") return null
  const below = (modules.find((m) => m.path === d.span.file)?.functions ?? []).filter((f) => f.span.start > d.span.start)
  const first = minOf(below.map((f) => f.span.start))
  const found = below.filter((f) => f.span.start === first)
  const named = /\b(?:on|of) `([^`]+)`/.exec(d.message)?.[1]
  return found.length === 0 || (named !== undefined && !found.some((f) => f.name === named)) ? null : found.map((f) => f.id)
}

/** An extraction as the CLI reads it: the front's result, plus the candidate schema input domains of the project's
 * functions (`schemaInputDomains`, T-P5-07) and the names in the export lists of its modules (T-P6-643) and what a caller can do to have an object of each type (T-P6-647, T-P6-648), read from the same opened project (T-P5-12). `tsirGoldenFiles` keeps
 * those of the functions that were extracted and records them in the manifest. */
export type CliExtractResult = ExtractResult & {
  readonly schemaDomains: readonly SchemaInputDomain[]
  readonly listedExports: ReadonlyMap<string, ReadonlyMap<string, string>>
  readonly callableMembers: ReadonlyMap<string, ReadonlySet<string>>
  readonly plainTypes: ReadonlySet<string>
  readonly openTypes: ReadonlySet<string>
  readonly classTypes: ReadonlySet<string>
  readonly notEs?: readonly string[]
  /** What the declared types have where the TSIR has a wider type (T-P6-678). */
  readonly declaredValues: DeclaredValues
  /** The functions with a `requires` in the source that the TSIR does not have (T-P6-678). */
  readonly unreadRequires: ReadonlyMap<string, string>
}

/** Extract a project that type-checks (ADR-EL-006, INV-EL-010): the front loader's project errors (`TSL-E001` for
 * every error-category TypeScript diagnostic, `TSL-E002` without `strict`) and a project it could not open for
 * extraction (`TSL-E003`, `TSL-E005`) refuse the project before any declaration is lowered, instead of extracting
 * ill-typed code (closes GAP-EXTRACT-PROJECT-ERRORS, T-P0-16). Throws {@link ProjectRefused}, and {@link NoResult} when the
 * TypeScript process was ended under it.
 *
 * The one CLI door onto the front's type-valid extraction (T-PIPE-04, C07.1; the check itself moved into the front
 * as `extractTypeValid`, T-PIPE-07, so package tests that may not import the CLI use it too): every command
 * extracts through here, and `pipeline.test.ts` fails if another file of `packages/cli/src` imports
 * `extractProgram`.
 *
 * The front end is loaded by the first extraction, not with this module (T-P6-370): the report, the levels and the DRT
 * commands import it through the pipeline and extract nothing, so a change of the front end is no change of theirs. */
export async function extractTypeValid(tsconfig: string, projectDir: string): Promise<CliExtractResult> {
  const { CheckerEndedError, extractTypeValid: extractTypeValidFront, ProjectErrors } = await import("@ts-lean/front")
  try {
    return await extractTypeValidFront(tsconfig, { repoRoot: projectDir, schemaDomains: true })
  } catch (error) {
    if (error instanceof ProjectErrors) throw new ProjectRefused("project refused", error.errors.map((e) => ({ code: e.code, message: e.message, span: e.span })))
    if (error instanceof CheckerEndedError) {
      // A Ctrl-C reaches that process and this one: the handler of this one runs now, and ends it with the signal's own status. Two
      // turns, as in `yieldForSignal`.
      for (let i = 0; i < 2; i += 1) await new Promise<void>((done) => setTimeout(done, 0))
      throw new NoResult(error.message, { cause: error })
    }
    throw error
  }
}
