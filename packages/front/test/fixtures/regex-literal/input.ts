// T-P6-07: regular-expression literals in the front end (`../../regex-literal.test.ts`).
import { EXPORTED, EXPORTED_GLOBAL } from "./shared.ts"

export const plain = /a+b/
export const flagged = /^x.$/gims
export const unicodeCaseless = /k/iu
const PARENS = (/^[0-9]+$/)
const GLOBAL = /a/g

// The modelled forms.
export function freshTest(s: string): boolean {
  return /a+b/.test(s)
}
export function freshGlobalTest(s: string): boolean {
  return /a/g.test(s)
}
export function constTest(s: string): boolean {
  return plain.test(s)
}
export function parenthesizedConstTest(s: string): boolean {
  return (PARENS).test(s)
}
export function importedTest(s: string): boolean {
  return EXPORTED.test(s)
}
export function localConstTest(s: string): boolean {
  const re = /b/
  return re.test(s) && re.test(s + s)
}
export function replaceAll(s: string): string {
  return s.replace(/\s+/g, " ")
}
export function splitOnSpaces(s: string, n: number): string[] {
  return s.split(/\s+/, n)
}
export function stringSplitStays(s: string): string[] {
  return s.split(",")
}
export function passesThrough(re: RegExp): RegExp {
  return re
}

// `lastIndex` may be observed: the opaque external, refused TSL-E313 on a value that is not fresh.
export function globalConstTest(s: string): boolean {
  return GLOBAL.test(s)
}
export function importedGlobalTest(s: string): boolean {
  return EXPORTED_GLOBAL.test(s)
}
export function parameterTest(re: RegExp, s: string): boolean {
  return re.test(s)
}
const ALIAS = GLOBAL
export function aliasTest(s: string): boolean {
  return ALIAS.test(s)
}
export function letTest(s: string): boolean {
  let re = /c/
  return re.test(s)
}

// Outside the engine: TSL-E247.
export function lookbehind(s: string): boolean {
  return /(?<=a)b/.test(s)
}
export function sticky(s: string): boolean {
  return /a/y.test(s)
}
export function namedGroup(s: string): string {
  return s.replace(/(?<x>a)/, "b")
}
export function caselessBackref(s: string): boolean {
  return /(a)\1/i.test(s)
}

// A user type named RegExp is not the library's.
interface RegExp2 {
  readonly source: string
}
export function userType(r: RegExp2): string {
  return r.source
}

// The value is read only by its call forms: a member read or write is refused TSL-E214.
export function sourceRead(): string {
  return /a/.source
}
export function flagsElementRead(): string {
  return plain["flags"]
}
export function lastIndexWrite(): number {
  const re = /a/g
  re.lastIndex = 0
  return 0
}
