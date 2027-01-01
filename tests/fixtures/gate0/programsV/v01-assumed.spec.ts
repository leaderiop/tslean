import * as p from "./v01-assumed.ts"
const e = { l: [], m: new Map<string, { n: number }>() }
for (const o of [undefined, e, { ...e, b: { c: 1 } }, { ...e, s: "" }, { ...e, l: [{ n: 2 }], m: new Map([["k", { n: 1 }]]) }]) { for (const f of [p.a1, p.a2, p.a3, p.a4, p.a5, p.a6, p.a7, p.a8, p.a9, p.b8]) { try { f(o) } catch {} }; const q = o === undefined ? {} : { p: o }; for (const f of [p.b1, p.b2, p.b3]) { try { f(q) } catch {} } }
p.b1(undefined); p.b2(undefined); p.b3(undefined); p.b4([]); p.b5([]); p.b6(null); p.b7(undefined); p.b9(undefined)
