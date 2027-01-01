declare module "node:util" {
  export const types: {
    /** Has the slot of a date, whatever its prototype and its realm are. */
    isDate(x: unknown): x is Date
  }
}
