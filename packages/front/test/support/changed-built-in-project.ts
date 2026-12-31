import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll } from "vitest"
import { programConfig } from "./program-config.ts"

/** What the tests of a changed built-in share (T-P6-490, T-P6-785): the project of a row, and the functions that use a built-in. */

const folders: string[] = []
/** Removes the projects when the calling file ends. Each test file calls it: a worker evaluates this module once for all the files it runs. */
export function removeProjects(): void {
  afterAll(() => {
    for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true })
  })
}

/** A project of these files, by name. */
export function project(files: Readonly<Record<string, string>>, options: Readonly<Record<string, boolean>> = {}): string {
  const root = mkdtempSync(join(tmpdir(), "tslean-changed-built-in-"))
  folders.push(root)
  const compilerOptions = { target: "ESNext", lib: ["ESNext", "DOM"], strict: true, module: "ESNext", moduleResolution: "bundler", moduleDetection: "auto", noEmit: true, allowImportingTsExtensions: true, types: [], ...options }
  for (const [name, text] of Object.entries({ ...files, "tsconfig.json": programConfig({ compilerOptions, include: ["*.ts"] }) })) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), text)
  }
  return root
}

export interface Case { readonly use: string; readonly call: string }
export const abs: Case = { use: "export const f = (x: number): number => Math.abs(x)", call: "f(-1)" }
export const pi: Case = { use: "export const f = (x: number): number => x * Number.EPSILON", call: "f(1)" }
export const trim: Case = { use: "export const f = (s: string): string => s.trim()", call: 'f(" a")' }
export const includes: Case = { use: "export const f = (xs: readonly number[]): boolean => xs.includes(1)", call: "f([1])" }
export const isInteger: Case = { use: "export const f = (x: number): boolean => Number.isInteger(x)", call: "f(1)" }
