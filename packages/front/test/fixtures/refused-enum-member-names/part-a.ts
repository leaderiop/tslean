/** T-P6-205: a script; `Global` has a part in `part-b.ts` and one in `part-global.ts`. The test injects one panic into the
 * collection. */

enum Global { A = "a" }

function globalA(x: Global.A | "z"): boolean { return x === "z" }
function globalB(x: Global.B | "z"): boolean { return x === "z" }
function globalC(x: Global.C | "z"): boolean { return x === "z" }
/** The enum of a namespace is no part of it, and `Apart` is another enum. */
function nested(x: Space.Global.D | "z"): boolean { return x === "z" }
function apart(x: Apart.B | "z"): boolean { return x === "z" }
