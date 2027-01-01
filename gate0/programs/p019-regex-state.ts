// lastIndex of a pattern that is kept
const WORD = /\w+/g
const STICKY = /a/y
export function twice(s: string): string { return `${WORD.test(s)} ${WORD.test(s)}` }
export function sticky(s: string): string { return `${STICKY.test(s)} ${STICKY.test(s)}` }
export function local(s: string): string { const re = /a/g; const a = re.test(s); const b = re.test(s); const c = re.test(s); return `${a} ${b} ${c}` }
export function localy(s: string): string { const re = /a/y; return `${re.test(s)} ${re.test(s)}` }
export function loop(s: string): readonly string[] { const re = /(\d)(\w)?/g; const out: string[] = []; let m = re.exec(s); while (m !== null) { out.push(`${m.index}:${m[0]}:${m[2]}`); m = re.exec(s) } return out }
export function inLoop(xs: readonly string[]): readonly boolean[] { const re = /a/g; return xs.map((x) => re.test(x)) }
export function plain(xs: readonly string[]): readonly boolean[] { const re = /a/; return xs.filter((x) => re.test(x)).map((x) => re.test(x)) }
export function all(s: string): string { return [...s.matchAll(/(.)=(.)?/g)].map((m) => `${m[1]}${m[2]}${m.index}`).join() }
