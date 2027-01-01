import { make, extras } from "tool"
/** spec 005:428 (not seen): `value`, a method by the words of the package, gets what stands under a joined name in an object of data; here it runs the text */
export function change(text: string): string { const t = make(); Object.assign(t, extras()); return t.value(text) }
export function spread(text: string): string { const t = { ...make(), value: (x: string): string => x, ...extras() }; return t.value(text) }
