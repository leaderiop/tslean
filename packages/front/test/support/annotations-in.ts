import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { TsirProgram } from "@ts-lean/tsir"
import { withProject } from "../../src/project.ts"
import { annotationBlocks, annotationsOf, type Annotations } from "../../src/specs.ts"
import { programConfig } from "./program-config.ts"

/** The `//@` blocks of `program`, whose sources and `tsconfig.json` are in `dir`, for a test that calls `attachSpecAnnotations` itself. */
export const annotationsIn = async (dir: string, program: TsirProgram): Promise<Annotations> =>
  withProject({ repoRoot: dir, tsconfig: join(dir, "tsconfig.json") }, ({ sourceFiles }) => annotationsOf(program, (path) => sourceFiles.find(({ fileName }) => fileName === join(dir, path))))

/** The `//@` blocks of `m.ts` with this text, each with the declaration that the syntax tree has below it. */
export async function blocksOf(text: string): Promise<ReturnType<typeof annotationBlocks>> {
  const dir = mkdtempSync(join(tmpdir(), "tsl-annotations-"))
  try {
    writeFileSync(join(dir, "m.ts"), text)
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { strict: true, noEmit: true, target: "es2022", module: "nodenext", moduleResolution: "nodenext", types: [] }, files: ["m.ts"] }))
    return await withProject({ repoRoot: dir, tsconfig: join(dir, "tsconfig.json") }, ({ sourceFiles }) => annotationBlocks("m.ts", sourceFiles.find(({ fileName }) => fileName.endsWith("m.ts"))!))
  } finally {
    rmSync(dir, { recursive: true })
  }
}
