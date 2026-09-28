import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import type { LeanDoc } from "./leandoc.ts"
import { raw } from "./leandoc.ts"
import type { TsirProgram } from "@ts-lean/tsir"
import { emitFunctions } from "./funs.ts"
import { moduleFiles, namespacePrefix } from "./layout.ts"

/** The program entry: `translateProgram(tsir) → files` (T-P2-06).
 *
 * Per module (Aeneas layout, T-P2-02): `<Module>/Types.lean`,
 * `<Module>/Funs.lean`, `<Module>/FunsExternal_Template.lean`, each wrapped
 * in the module's `TsLeanCorpus.<PascalPath>` namespace. Deterministic:
 * same TSIR → same bytes, no timestamps. */

export interface TranslatedFile {
  readonly path: string
  readonly content: string
}

function namespaceBlock(prefix: string, body: readonly string[]): readonly string[] {
  return [`namespace ${prefix}`, ...body, `end ${prefix}`]
}

function header(comment: string): readonly string[] {
  return [`-- ${comment}`]
}

export function translateProgram(program: TsirProgram): readonly TranslatedFile[] {
  const files: TranslatedFile[] = []
  for (const mod of program.modules) {
    const prefix = namespacePrefix(mod.path)
    const layout = moduleFiles(mod.path)
    const body: string[] = [...header(`generated from ${mod.path} — do not edit`)]
    const funs: string[] = [...header(`generated from ${mod.path} — do not edit`), ...emitFunctions(mod, freshCtx())]
    const externals: string[] = [
      ...header(`extern signatures for ${mod.path} (T-P2-07 regeneration)`),
      ...mod.externals.map((e) => `-- extern ${e.id}`),
    ]
    files.push({ path: layout.types, content: `${namespaceBlock(prefix, body).join("\n")}\n` })
    files.push({ path: layout.funs, content: `${namespaceBlock(prefix, funs).join("\n")}\n` })
    files.push({ path: layout.externals, content: `${namespaceBlock(prefix, externals).join("\n")}\n` })
  }
  return files
}

function freshCtx(): { fresh: (base: string) => string } {
  let counter = 0
  return { fresh: (base: string) => `${base}_${++counter}` }
}

/** Write the translated files under `outDir`. */
export function writeTranslated(files: readonly TranslatedFile[], outDir: string): void {
  for (const file of files) {
    const p = join(outDir, file.path)
    mkdirSync(p.slice(0, p.lastIndexOf("/")), { recursive: true })
    writeFileSync(p, file.content, "utf8")
  }
}

/** LeanDoc escape hatch for callers assembling larger blocks. */
export function rawBlock(lines: readonly string[]): LeanDoc {
  return raw(lines.join("\n"))
}
