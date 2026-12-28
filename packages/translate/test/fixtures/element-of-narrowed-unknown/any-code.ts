/** The functions of `input.ts` that hand on what they read under a key nobody knows. That may be the built-in Function, which makes code out of a
 * text and can write any object, so beside a call out of data they refuse the module state of the program (T-P6-461), and have one of their own. */
function show(v: unknown): string { return typeof v === "string" ? v : v === null ? "null" : typeof v }
export function readUntested(v: unknown, k: string): string { return Array.isArray(v) ? show(v[0][k]) : "no" }
