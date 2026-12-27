import { mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"
import { decodeTsirProgram } from "@ts-lean/tsir"
import type { TsirModule, TsirProgram } from "@ts-lean/tsir"
import { asWritten, toCanonicalJson } from "@ts-lean/tsir"

/** Derive the canonical output file name for a module path.
 *
 * `apps/ledger-service.ts` → `apps__ledger-service.tsir.json` (double
 * underscore replaces the path separator, per the task instruction). */
export function moduleFileName(modulePath: string): string {
  return `${modulePath.replaceAll("/", "__").replace(/\.ts$/, "")}.tsir.json`
}

/** Validate a TsirProgram against the schema, throwing on any mismatch. */
export function validateProgram(program: TsirProgram): void {
  decodeTsirProgram(asWritten(program))
}

/** Write one canonical `*.tsir.json` per module plus `program.tsir.json`
 * (index + diagnostics) to `outDir`. The program is schema-validated before
 * any file is written; the canonical JSON encoding (sorted keys, 2-space
 * indent, trailing newline) makes the output deterministic for a given
 * program, enabling the two-process byte-compare determinism gate. */
export function writeProgram(program: TsirProgram, outDir: string): void {
  validateProgram(program)
  mkdirSync(outDir, { recursive: true })
  for (const module of program.modules as readonly TsirModule[]) {
    const file = path.join(outDir, moduleFileName(module.path))
    writeFileSync(file, toCanonicalJson(module), "utf8")
  }
  const indexPath = path.join(outDir, "program.tsir.json")
  writeFileSync(indexPath, toCanonicalJson(program), "utf8")
}
