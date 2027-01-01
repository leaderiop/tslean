// What Node answers where the theorems say something else. Well typed: no cast.
import { isList, kind } from "./index.ts"
declare const console: { log(...xs: readonly unknown[]): void }
console.log("isList", isList(Object.assign([1], { id: 1 })), "theorem: false")
console.log("kind", kind(Object.assign(() => 0, { id: 1 })), "theorem: object")
