import { writeFileSync } from "node:fs"
import { join } from "node:path"
import { programConfig } from "./program-config.ts"

/** The programs of n declarations that scale-sweep.test.ts measures and work-count.test.ts counts. */

export const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i)

export const chainOfFunctions = (n: number): string => range(n).map((i) => (i === 0 ? "export const f0 = (n: number): number => n" : `export const f${i} = (n: number): number => f${i - 1}(n) + 1`)).join("\n")

export const interfaces = (n: number): string => range(n).map((i) => `export interface I${i} { readonly a${i}: number; readonly b: string }`).join("\n")
export const literals = (n: number): string =>
  range(n)
    .map((i) => `export interface I${i} { readonly a${i}: number; readonly b: string }\nexport const v${i}: I${i} = { a${i}: ${i}, b: "s" }`)
    .join("\n")

/** Writes the project with `source` as its one file into `dir`. */
export function writeScaleProject(dir: string, source: string): void {
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, module: "nodenext", moduleResolution: "nodenext", noEmit: true, types: [] }, include: ["./**/*.ts"] }))
  writeFileSync(join(dir, "index.ts"), source)
}
