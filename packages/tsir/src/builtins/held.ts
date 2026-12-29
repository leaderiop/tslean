import { GLOBAL_OWNER } from "./ref.ts"

/** Whether a member of the library is a function, a number, a symbol or another object: the catalogue lists `Math.PI` beside `Math.abs` and
 * does not say it. A number or a symbol that a program can put another value in the place of (`Error.stackTraceLimit`) is none. Read from the library that runs this program, without running a getter. `undefined`: it has none of that name, or only by a
 * getter. */
export function kindOfLibraryMember(owner: string, placement: "static" | "instance", member: string): "function" | "number" | "symbol" | "object" | undefined {
  const constructor = owner === GLOBAL_OWNER ? globalThis : propertyOf(globalThis, owner)?.value
  const property = propertyOf(placement === "static" ? constructor : propertyOf(constructor, "prototype")?.value, member)
  const kind = typeof property?.value
  if (kind === "number" || kind === "symbol") return property?.writable === false ? kind : undefined
  return property?.value !== null && (kind === "function" || kind === "object") ? kind : undefined
}

function propertyOf(object: unknown, member: string): PropertyDescriptor | undefined {
  return object === null || (typeof object !== "object" && typeof object !== "function") ? undefined : Object.getOwnPropertyDescriptor(object, member)
}
