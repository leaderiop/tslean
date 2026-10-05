// T-CHK-04: a module the panic fixture imports from (namespace, named, re-exported and dynamically imported).
export const bump = (n: number): number => n + 1
export const touch = (): void => {}
export const BOX: { n: number } = { n: 0 }
export declare const ambientKey: string
export const importedKey = "ik"
export enum Auto { A, B }
export const KEYS = { first: "p", second: "q" } as const
export { second } from "./lib2.ts"
