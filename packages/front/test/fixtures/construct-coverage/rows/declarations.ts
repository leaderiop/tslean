import { one } from "./other.ts"
import * as other from "./other.ts"
import anonymous from "./other.ts"
import Alias = Space.Inner
// ExportDeclaration: modelled
export { one as reExported } from "./other.ts"
// ImportDeclaration: modelled
export function imported(n: number): number { return one + n }
// ImportDeclaration: refused TSL-E213
export function importedNamespace(): number { return other.one }
// ImportDeclaration: modelled
export function importedDefault(n: number): number { return anonymous(n) }
// ImportEqualsDeclaration: modelled
export function importedAlias(x: Alias): number { return x.a }
// ModuleDeclaration: modelled
declare namespace Space { interface Inner { readonly a: number } }
// ModuleDeclaration: refused TSL-E242
namespace Values { export const v = 1 }
// ModuleDeclaration: refused TSL-E213
export function namespaceValue(): number { return Values.v }
// EnumDeclaration: modelled
export enum Colour { Red = "red", Blue = "blue" }
// EnumDeclaration: modelled
export function enumType(c: Colour): string { return c }
// EnumDeclaration: refused TSL-E213
export function enumMember(): Colour { return Colour.Red }
// EnumDeclaration: refused TSL-E114
export enum Level { Low, High }
// EnumDeclaration: refused TSL-E114
export function enumNumeric(l: Level): number { return l }
const enum Fixed { A = "a" }
// EnumDeclaration: refused TSL-E213
export function enumConst(): string { return Fixed.A }
// InterfaceDeclaration: modelled
export interface Face { readonly a: number }
// InterfaceDeclaration: modelled
export function interfaceUsed(x: Face): number { return x.a }
// TypeAliasDeclaration: modelled
export type Name = string
// TypeAliasDeclaration: modelled
export function aliasUsed(x: Name): string { return x }
// FunctionDeclaration: refused TSL-E230
export function overloaded(x: string): string
export function overloaded(x: number): number
export function overloaded(x: string | number): string | number { return x }
// FunctionDeclaration: modelled
export function defaults(n: number = 1): number { return n }
// FunctionDeclaration: modelled
export function rest(...xs: readonly number[]): number { return xs.length }
declare const ambient: number
// Identifier: refused TSL-E217
export function ambientUsed(): number { return ambient }
function decorate<T>(value: T, _context: ClassDecoratorContext): T { return value }
// Decorator: refused TSL-E242
@decorate
export class Decorated { readonly a = 1 }
// VariableStatement: modelled
export const constant = 1 + 2
// VariableStatement: modelled
export const constantFails = 1 / 3
// VariableStatement: modelled
export let binding = 1
// VariableStatement: refused TSL-E231
export let written = 1
// ExpressionStatement: refused TSL-E215
export function writesBinding(): void { written = 2 }
// YieldExpression: refused TSL-E238
export function* generator(): Generator<number> { yield 1 }
// FunctionDeclaration: modelled
export function recursive(n: number): number { return n <= 0 ? 0 : recursive(n - 1) }

export function overloads(a: number): number
export function overloads(a: string): number
// FunctionDeclaration: modelled
export function overloads(a: number | string): number { return typeof a === "string" ? 0 : a }
