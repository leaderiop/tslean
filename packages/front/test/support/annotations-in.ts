import { readFileSync } from "node:fs"
import { join } from "node:path"
import type { TsirProgram } from "@ts-lean/tsir"
import { scanSpecAnnotations, type Annotations } from "../../src/specs.ts"

/** The `//@` blocks of `program`, whose sources are in `dir`, for a test that calls `attachSpecAnnotations` itself. Each `//@` line counts as a comment. */
export const annotationsIn = (dir: string, program: TsirProgram): Annotations =>
  new Map(program.modules.map(({ path }) => [path, scanSpecAnnotations(path, readFileSync(join(dir, path), "utf8"), () => true)]))
