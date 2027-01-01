// indexOf and its family with positions and empty texts
export function io(s: string, t: string, p: number): string { return `${s.indexOf(t, p)} ${s.lastIndexOf(t, p)} ${s.includes(t, p)}` }
export function sw(s: string, t: string, p: number): string { return `${s.startsWith(t, p)} ${s.endsWith(t, p)}` }
export function io0(s: string, t: string): string { return `${s.indexOf(t)} ${s.lastIndexOf(t)} ${s.includes(t)} ${s.startsWith(t)} ${s.endsWith(t)}` }
export function count(s: string, t: string): number { let n = 0; let i = s.indexOf(t); while (i !== -1 && n < 20) { n++; i = s.indexOf(t, i + 1) } return n }
export function bare(s: string, t: string): boolean { return !!~s.indexOf(t) }
