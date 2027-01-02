declare module "node:util" {
  export const types: {
    /** Has the slot of a date, whatever its prototype and its realm are. */
    isDate(x: unknown): x is Date; isMap(x: unknown): x is Map<unknown, unknown>; isSet(x: unknown): x is Set<unknown>
  }
}
