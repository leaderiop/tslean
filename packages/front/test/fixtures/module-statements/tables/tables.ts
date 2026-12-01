// T-P0-69: a write that unmodelled code makes taints only the declarations
// its code can hand to a write. A lookup table (a `const` object literal of
// data properties, none a function) whose every use reads a primitive out of
// it — a property or element read, `in`, `typeof`, or an argument of a
// built-in or package call that returns a primitive (or an array of them),
// is no mutator and takes no callback — is never handed over as an object.
// TABLE stays extracted although the top-level block below writes SINK.
export const SINK: { n: number } = { n: 0 }
const TABLE: Record<"a" | "b", number> = { a: 1, b: 2 }
{ SINK.n = TABLE.a + (Object.hasOwn(TABLE, "b") ? 1 : 0) + ("b" in TABLE ? 1 : 0) + Object.keys(TABLE).length + (typeof TABLE === "object" ? 1 : 0) }
export const tableVal = (n: number): number => TABLE.b + n
export const sinkVal = (n: number): number => SINK.n + n

// Handed to a program function, which writes it.
const T_ARG: { a: number } = { a: 1 }
function poke(o: { a: number }): void { o.a = 5 }
{ poke(T_ARG) }
export const argVal = (n: number): number => T_ARG.a + n

// A built-in call that returns a primitive but takes a callback: the
// replacer runs with `this` bound to the table.
const T_CB: Record<"a", number> = { a: 1 }
{ SINK.n += JSON.stringify(T_CB, function (this: Record<string, number>, k: string, v: unknown): unknown { if (k === "a") this["a"] = 6; return v }).length }
export const cbVal = (n: number): number => T_CB.a + n

// A read whose result is an object hands over the object below it.
const T_NEST: { o: { a: number } } = { o: { a: 1 } }
{ const inner = T_NEST.o; inner.a = 9 }
export const nestVal = (n: number): number => T_NEST.o.a + n

// Writes through the table itself: an assignment, a compound assignment, a
// destructuring target.
const T_W: { a: number } = { a: 1 }
{ (T_W as { a: number }).a = 7 }
export const wVal = (n: number): number => T_W.a + n
const T_C: { a: number } = { a: 1 }
{ T_C.a += 7 }
export const cVal = (n: number): number => T_C.a + n
const T_D: { a: number } = { a: 1 }
{ [T_D.a] = [8] }
export const dVal = (n: number): number => T_D.a + n

// Not an object literal: the initializer may return an object other code
// holds, so the table is counted as before (conservative).
const T_NEW: Record<string, number> = Object.fromEntries([["a", 1]])
{ SINK.n += T_NEW["a"] ?? 0 }
export const newVal = (n: number): number => (T_NEW["a"] ?? 0) + n
