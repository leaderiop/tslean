import { extractProgram, loaderRefusals } from "@ts-lean/front"
import type { ExtractResult } from "@ts-lean/front"
import { ProjectRefused } from "../corpus.ts"

/** Extract a project that type-checks (ADR-EL-006, INV-EL-010): the front
 * loader's project errors (`TSL-E001` for every error-category TypeScript
 * diagnostic, `TSL-E002` without `strict`) refuse the project before any
 * declaration is lowered, instead of extracting ill-typed code (closes
 * GAP-EXTRACT-PROJECT-ERRORS, T-P0-16). Throws {@link ProjectRefused}.
 *
 * The only caller of `extractProgram` in the CLI (T-PIPE-04, C07.1): every
 * command extracts through here, and `pipeline.test.ts` fails if another
 * file of `packages/cli/src` imports `extractProgram`. */
export async function extractTypeValid(tsconfig: string, projectDir: string): Promise<ExtractResult> {
  const result = await extractProgram(tsconfig, {
    repoRoot: projectDir,
    onLoaded: (project) => {
      if (project.errors.length > 0) {
        throw new ProjectRefused("project refused", project.errors.map((e) => ({ code: e.code, message: e.message, span: e.span })))
      }
    },
  })
  // A project the loader could not even open for extraction (a source file or the tsconfig outside the root,
  // TSL-E005; an unopened project, TSL-E003) comes back as a program with no modules and the located refusal.
  const refusals = loaderRefusals(result)
  if (refusals.length > 0) {
    throw new ProjectRefused("project refused", refusals.map((d) => ({ code: d.code, message: d.message, span: d.span })))
  }
  return result
}
