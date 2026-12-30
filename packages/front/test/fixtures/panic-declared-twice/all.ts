/** Two `export *`, which bring no name from two places. */
export * from "./numbers.ts"
export * from "./texts.ts"
export const own = (n: number): number => n + 1
