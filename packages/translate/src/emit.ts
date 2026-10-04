import type { TsirProgram } from "@ts-lean/tsir"
import { assemble } from "./translation.ts"

/** One generated block of a module file. */
export interface TranslatedFile {
  readonly path: string
  readonly content: string
}

/** The namespace blocks of each module file (types, functions, extern comments), exactly as `translate()` writes them
 * into the module's file, in module order. Each block's `path` is the module's file.
 *
 * @deprecated transitional (T-OUT-01): `scripts/gen-loop-examples.mjs` deep-imports it; T-OUT-02 switches that script
 * to `translate()` and deletes this. */
export function translateProgram(program: TsirProgram, root: string): readonly TranslatedFile[] {
  const { translation, blocks } = assemble(program.modules, root)
  return [...translation.modules.values()].flatMap((m) => {
    const b = blocks.get(m.path)!
    return [b.types, b.funs, b.externals].map((content) => ({ path: m.file, content }))
  })
}
