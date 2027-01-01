// which of two errors comes first
function bad(s: string): number { if (s !== "") throw new Error(s); return 1 }
const pair = (a: number, b: number): number => a * 10 + b
const say = (f: () => number): string => { try { return `${f()}` } catch (e) { return e instanceof Error ? e.message : "?" } }
export function args(a: string, b: string): string { try { return `${pair(bad(a), bad(b))}` } catch (e) { return e instanceof Error ? e.message : "?" } }
export function sum(a: string, b: string): string { try { return `${bad(a) + bad(b)}` } catch (e) { return e instanceof Error ? e.message : "?" } }
export function obj(a: string, b: string): string { try { const o = { z: bad(a), a: bad(b) }; return `${o.z + o.a}` } catch (e) { return e instanceof Error ? e.message : "?" } }
export function list(a: string, b: string): string { try { const o = [bad(a), bad(b)]; return `${o.length}` } catch (e) { return e instanceof Error ? e.message : "?" } }
export function tmpl(a: string, b: string): string { try { return `${bad(a)}-${bad(b)}` } catch (e) { return e instanceof Error ? e.message : "?" } }
export function and(a: string, b: string): string { try { return String(bad(a) > 5 && bad(b) > 0) } catch (e) { return e instanceof Error ? e.message : "?" } }
export function cond(a: string, b: string): string { try { return String(bad(a) === 1 ? 0 : bad(b)) } catch (e) { return e instanceof Error ? e.message : "?" } }
export function cmp(a: string, b: string): string { try { return String(bad(a) < bad(b)) } catch (e) { return e instanceof Error ? e.message : "?" } }
export function spread(a: string, b: string): string { try { const o = { ...{ x: bad(a) }, y: bad(b) }; return `${o.x}` } catch (e) { return e instanceof Error ? e.message : "?" } }
export function idx(a: string, xs: readonly number[], b: string): string { try { return `${xs[bad(a)] ?? bad(b)}` } catch (e) { return e instanceof Error ? e.message : "?" } }
export function method(a: string, b: string): string { try { return `${[bad(a)].includes(bad(b))}` } catch (e) { return e instanceof Error ? e.message : "?" } }
export function viaSay(a: string, b: string): string { return say(() => bad(a) - bad(b)) }
export function mapAll(xs: readonly string[]): string { try { return `${xs.map((x) => bad(x)).length}` } catch (e) { return e instanceof Error ? e.message : "?" } }
export function dflt(a: string, n: number = bad(a)): number { return n }
export function useDflt(a: string, b: string): string { try { return `${dflt(a) + dflt(b, 3)}` } catch (e) { return e instanceof Error ? e.message : "?" } }
