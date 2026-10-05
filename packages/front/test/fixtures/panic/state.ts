// T-CHK-04: module-level code the model does not run, analysed for what it can write (module-init.ts).
import * as Lib from "./lib.ts"
import { bump } from "./lib.ts"
import Map = globalThis.Map
import Object = globalThis.Object

export { bump as bumped } from "./lib.ts"

class Box { n = 1 }
const R: { n: number } = { n: 0 }
const U: number | string = Math.random() > 2 ? 1 : "a"
const KEY: string = Math.random() > 2 ? "bump" : "touch"

function viaNs(): void { void Lib[KEY as "bump"]; R.n = 3 }
function viaNsMember(): void { void Lib.touch; R.n = 4 }
function fresh(): void { const m = new Map<string, Box>(); m.set("a", new Box()); R.n = 1 }
function fresh2(): void { const m = new Map<string, Map<string, number>>(); m.set("a", new Map()); R.n = 2 }
function dyn(): Promise<unknown> { return import("./lib.ts") }
function globals(): void { Object.assign({}, { a: 1 }); R.n = 5 }
function viaGlobal(): void { void U; void Reflect.set(R, "n", 6); R.n = 6 }

viaNs()
viaNsMember()
fresh()
fresh2()
void dyn()
globals()
viaGlobal()

export const readR = (): number => R.n
export const readU = (): number | string => U
export const useBump = (n: number): number => bump(n)
