/** The program declares the one interface the type `[]` is looked for in, with other tuples before it. */
declare global {
  interface PromiseConstructor {
    all(frozen: readonly [], pair: [number], none: []): void
  }
}
export const own: [] = []
export const infinite = 1e999
