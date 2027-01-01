export function assign(): string { const a = { x: 1, y: 2 }; const b = Object.assign(a, { y: 3 }); return `${a.y} ${b === a}` }
export function assignNew(a: { readonly x: number }, b: { readonly y: number }): string { return JSON.stringify(Object.assign({}, a, b)) }
export function coalesce(): string { const o: { a: number | undefined; b: string } = { a: undefined, b: "" }; o.a ??= 5; o.b ||= "d"; o.a &&= 7; return JSON.stringify(o) }
export function nestedWrite(): string { const o = { p: { q: [1, { r: 2 }] as const }, l: [[1], [2]] }; o.l[1]![0] = 9; return JSON.stringify(o) }
export function chainAssign(): string { let a: number; let b: number; a = b = 3; return `${a}${b}` }
export function dele(): string { const o: { a?: number; b: number } = { a: 1, b: 2 }; delete o.a; return Object.keys(o).join() }
export function omit(o: { readonly a: number; readonly b: number; readonly c?: number }): string { const { a, ...r } = o; return JSON.stringify(r) + a }
export function runOmit(): string { return omit({ a: 1, b: 2 }) + omit({ c: 3, b: 2, a: 1 }) }
export function dyn(k: string): string { return JSON.stringify({ a: 1, [k]: 2, b: 3 }) }
export function computed(k: "a" | "b"): string { const o = { a: 1, b: 2 }; return `${o[k]} ${JSON.stringify({ ...o, [k]: 9 })}` }
export function condSpread(b: boolean): string { return JSON.stringify({ x: 1, ...(b ? { y: 2 } : {}), z: 3 }) }
export function condAnd(b: boolean): string { return JSON.stringify({ x: 1, ...(b && { y: 2 }) }) }
export function protoLit(): string { const o = { __proto__: { z: 1 }, a: 1 }; return Object.keys(o).join() }
