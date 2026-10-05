// A module that leaves an unhandled rejection when it is imported (the statement is outside the analyzed
// functions, so the front end keeps `badLeaky`). Every replay runs the module afresh, so every replay leaks it.
// `badLeaky` is `bad` of m.ts with a false ensures at x = 3: the analyzer reaches replay for both.
Promise.reject(new Error("rej"))

//@ ensures __result === x + 1
export function badLeaky(x: number): number { return x === 3 ? 0 : x + 1 }
