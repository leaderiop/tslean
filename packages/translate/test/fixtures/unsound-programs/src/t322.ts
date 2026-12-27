// T-P6-322: a built-in without a model that throws in Node, where the type of its argument, or nothing, says that it cannot. Each
// `catch` gives another value, so "this function never reaches its catch" would be a false statement.
const dyn = (): number => 200
const isTwo = (_n: number): _n is 2 => true
const isLetter = (_n: number): _n is 65 => true
const isForm = (_s: string): _s is "NFC" => true
const isNone = (_n: number | undefined): _n is undefined => true
function assertTwo(_n: number): asserts _n is 2 {}
const two = (): 2 => dyn() as 2
type Two = { readonly digits: 2 }
const fixed = (d: 2): number => { try { (1.5).toFixed(d); return 1 } catch { return 2 } }
const fixedBy = (o: Two): number => { try { (1.5).toFixed(o.digits); return 1 } catch { return 2 } }
export function t322predicate(): number { const d = dyn(); if (isTwo(d)) { try { (1.5).toFixed(d); return 1 } catch { return 2 } } return 3 }
export function t322assertion(): number { const d = dyn(); assertTwo(d); try { (1.5).toFixed(d); return 1 } catch { return 2 } }
export function t322cast(): number { const d = dyn() as 2; try { (1.5).toFixed(d); return 1 } catch { return 2 } }
export function t322parameter(): number { return fixed(dyn() as 2) }
export function t322field(): number { return fixedBy({ digits: dyn() as 2 }) }
export function t322result(): number { try { (1.5).toFixed(two()); return 1 } catch { return 2 } }
export function t322absence(): number { const d: number | undefined = dyn(); if (isNone(d)) { try { (1.5).toFixed(d); return 1 } catch { return 2 } } return 3 }
export function t322form(): number { const s = String(dyn()); if (isForm(s)) { try { "a".normalize(s); return 1 } catch { return 2 } } return 3 }
export function t322letter(): number { const n = -dyn(); if (isLetter(n)) { try { String.fromCodePoint(n); return 1 } catch { return 2 } } return 3 }
export function t322padded(): number { try { "a".padEnd(1073741824); return 1 } catch { return 2 } }
export function t322repeated(): number { try { "ab".repeat(1073741824); return 1 } catch { return 2 } }
export function t322uncaught(): string { return (1.5).toFixed(dyn()) }
export function t322fixed(): number { const d = 2; try { (1.5).toFixed(d); return 1 } catch { return 2 } }
