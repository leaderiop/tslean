import type { DeclBox } from "./shapes.js"

// Written `any` (an annotation), and `any` that arrives from a declaration file.
export function takesAny(x: any): number {
  return 1
}

export function returnsAny(): any {
  return 1
}

export interface Box {
  readonly value: any
}

export type Ctx = { readonly data: any; readonly n: number }

export const fromAmbientCall = ambientAny()

export const fromAmbientValue = ambientValue

export function clean(n: number): number {
  return n + 1
}

export function parse(s: string) {
  return JSON.parse(s)
}

export function readsBox(b: AmbientBox): number {
  return 1
}

export function localParse(s: string): number {
  const v = JSON.parse(s)
  return 1
}

export const fromLib = JSON.parse("1")

export function readsDeclBox(b: DeclBox): number {
  return 1
}

export type FromDeclFile = DeclBox

// A member declared both in the bundled lib and in this module (a global augmentation): not only in declaration files.
declare global {
  interface Math {
    random(seed: string): any
  }
}

export const fromMergedMember = Math.random("seed")

export function untypedLocalTs(): number {
  let y
  y = JSON.parse("1")
  return y
}

// A TypeScript parameter with no annotation, contextually typed `any` by the lib's reviver: not implicit (TypeScript).
export function revives(s: string): number {
  JSON.parse(s, (key, value) => value)
  return 1
}
