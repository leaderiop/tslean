// T-P6-111: a member of type `unknown` narrowed where it is read. The emission reads the carrier at the narrowed type, which Lean
// rejects (T-P6-147), so the test runs the initialisers alone. The conditions of `lie` are replaced by `true`.

type Any = unknown
function direct(t: [unknown, string]): number { return typeof t[0] === "string" ? t[0].length : -1 }
export const DIRECT_STR = direct(["abc", "a"])
export const DIRECT_UND = direct([undefined, "a"])
function lie(t: [Any, string]): number { return typeof t[0] === "string" ? t[0].length : -1 }
export const LIE_KIND = lie([undefined, "a"])
