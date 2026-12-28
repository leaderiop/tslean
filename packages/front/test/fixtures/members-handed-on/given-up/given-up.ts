// T-P6-449, T-P6-321: right programs that the rule gives up. `Object` in a rest pattern and in a list is handed on, and what gets it can do
// anything.
const K_rest = { x: 1 }
const r_rest = (o: { x: number }): number => { let p: object; ({ ...p } = Object); return Object.keys(p).length + o.x }
export const rest = r_rest(K_rest)
export const read_rest = (): number => K_rest.x
class Named { Reflect = 1 }
const named = (o: { x: number }): number => { const Reflect = o.x; return Object.keys({ Reflect }).length + new Named().Reflect }
const K_owner = { x: 1 }
const r_owner = (o: { x: number }): boolean => { const { keys } = Object; let v: typeof Object.values; ({ values: v } = Object); return o instanceof Object && typeof Reflect === "object" && keys(o).length + v(o).length + Reflect.get(o, "x") + Object["keys"](o).length + Reflect["ownKeys"](o).length + [Object].length + named(o) > 0 }
export const owner = r_owner(K_owner)
export const read_owner = (): number => K_owner.x
