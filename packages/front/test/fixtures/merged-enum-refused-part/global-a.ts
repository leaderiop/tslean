/** T-P6-200: a script, so its enums merge with those of `global-b.ts`. */

enum Glob { A = "g1", Both = "ab" }
enum GlobNum { A = "a" }
enum GlobInf { A = "a" }

function globA(x: Glob): boolean { return x === "g1" }
function globNumA(x: GlobNum): boolean { return x === "a" }
function globNumMemberA(x: GlobNum.A | "z"): boolean { return x === "z" }
function globNumOtherA(x: GlobNum.C | "z"): boolean { return x === "z" }
function globInfA(x: GlobInf): boolean { return x === "a" }
