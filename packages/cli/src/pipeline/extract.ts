import type { Diagnostic } from "@ts-lean/tsir"
import type { ExtractResult, SchemaInputDomain } from "@ts-lean/front"
import { ProjectRefused } from "../corpus.ts"
import { NoResult } from "./defects.ts"

/** The spec-annotation diagnostics (EL-COMP-008, CCR-EL-157). */
const SPEC_CODES: ReadonlySet<string> = new Set(["TSL-E260", "TSL-E261", "TSL-E262", "TSL-E263"])

/** The `//@` annotations of a program that the front end could not read or attach, each with its reason. None of the annotations of
 * a function with one of them counts: a part of a specification would read as the whole. */
export const unreadAnnotations = (program: ExtractResult["program"]): readonly Diagnostic[] => program.diagnostics.filter((d) => SPEC_CODES.has(d.code))

/** An extraction as the CLI reads it: the front's result, plus the candidate schema input domains of the project's
 * functions (`schemaInputDomains`, T-P5-07), read from the same opened project (T-P5-12). `tsirGoldenFiles` keeps
 * those of the functions that were extracted and records them in the manifest. */
export type CliExtractResult = ExtractResult & { readonly schemaDomains: readonly SchemaInputDomain[] }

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
  const { CheckerEndedError, extractTypeValid: extractTypeValidFront, ProjectErrors, schemaInputDomains } = await import("@ts-lean/front")
  let schemaDomains: readonly SchemaInputDomain[] = []
  try {
    // The recognizer reads syntax only: it runs on the project the extraction opened, once it is type-valid.
    const result = await extractTypeValidFront(tsconfig, { repoRoot: projectDir, onLoaded: (project) => void (schemaDomains = schemaInputDomains(project.sourceFiles, projectDir)) })
    return { ...result, schemaDomains }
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
