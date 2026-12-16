// T-P6-48: an error class (T-P6-06) declared in one module and named by type in another (cross-module.ts).

/** An error class: its instance is the modelled error value, which no type position names. */
export class Fault extends Error {}

/** The same use in the class's own module: the verdict cross-module.ts must match. */
export function faultMessage(f: Fault): string {
  return f.message
}
