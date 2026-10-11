import { extractTypeValid as extractTypeValidFront, ProjectErrors } from "@ts-lean/front"
import type { ExtractResult } from "@ts-lean/front"
import { ProjectRefused } from "../corpus.ts"

/** Extract a project that type-checks (ADR-EL-006, INV-EL-010): the front loader's project errors (`TSL-E001` for
 * every error-category TypeScript diagnostic, `TSL-E002` without `strict`) and a project it could not open for
 * extraction (`TSL-E003`, `TSL-E005`) refuse the project before any declaration is lowered, instead of extracting
 * ill-typed code (closes GAP-EXTRACT-PROJECT-ERRORS, T-P0-16). Throws {@link ProjectRefused}.
 *
 * The one CLI door onto the front's type-valid extraction (T-PIPE-04, C07.1; the check itself moved into the front
 * as `extractTypeValid`, T-PIPE-07, so package tests that may not import the CLI use it too): every command
 * extracts through here, and `pipeline.test.ts` fails if another file of `packages/cli/src` imports
 * `extractProgram`. */
export async function extractTypeValid(tsconfig: string, projectDir: string): Promise<ExtractResult> {
  try {
    return await extractTypeValidFront(tsconfig, { repoRoot: projectDir })
  } catch (error) {
    if (error instanceof ProjectErrors) throw new ProjectRefused("project refused", error.errors.map((e) => ({ code: e.code, message: e.message, span: e.span })))
    throw error
  }
}
