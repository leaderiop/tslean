/** T-P6-200: a script, the other part of each enum of `global-a.ts`. */

enum Glob { B = "g2", Again = "ab" }
enum GlobNum { B = 1, C = "c" }
enum GlobInf { B = 1e999 }

function globB(x: Glob): boolean { return x === "g2" }
function globNumB(x: GlobNum): boolean { return x === "a" }
function globInfB(x: GlobInf): boolean { return x === "a" }
