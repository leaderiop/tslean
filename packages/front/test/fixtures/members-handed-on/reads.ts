// T-P6-449: code that is refused and takes members that write nothing, or writes only what it made: the constants stay.
const K_literal = { x: 1 }
const r_literal = (o: { x: number }): number => { const made = { assign: 1, push: 2 }; const { x } = o; let y = 0; ({ x: y } = o); return Object.keys(made).length + x + y }
export const literal = r_literal(K_literal)
export const read_literal = (): number => K_literal.x
const K_rest = { x: 1 }
const r_rest = (o: { x: number }): number => { let p: object; ({ ...p } = o); return Object.keys(p).length + o.x }
export const rest = r_rest(K_rest)
export const read_rest = (): number => K_rest.x
const K_index = { x: 1 }
const r_index = (o: { x: number }): number => { let p: number | undefined; ({ [0]: p } = [o.x]); return p ?? 0 }
export const index = r_index(K_index)
export const read_index = (): number => K_index.x
