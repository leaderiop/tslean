import { area as a } from "./shapes.ts"
import { area as b, type Square } from "./oracle.ts"
import { own as c } from "./external.ts"
import { ownOfLib as d } from "./lib/oracle.ts"
import { own as e } from "./type.ts"
const side: Square = { side: 2 }
export function all(): number { return a(side) + 10 * b({ side: 1 }) + 100 * c() + 10000 * d() + 1000000 * e() }
