export function label(n: number): string { const out: string[] = []; outer: for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) { if (j === 2) continue outer; if (i === 3) break outer; out.push(`${i}${j}`) } out.push("e") } return out.join() }
export function doCont(n: number): number { let i = 0; let c = 0; do { i++; if (i % 2 === 0) continue; c++ } while (i < n); return c }
export function closures(): string { const fs: (() => number)[] = []; for (let i = 0; i < 3; i++) fs.push(() => i); return fs.map((f) => f()).join() }
export function closures2(): string { const fs: (() => number)[] = []; let i = 0; while (i < 3) { const j = i; fs.push(() => j); i++ } return fs.map((f) => f()).join() }
export function lateWrite(): string { const fs: (() => number)[] = []; for (let i = 0; i < 2; i++) { fs.push(() => i); i += 1 } return fs.map((f) => f()).join() }
export function after(): number { let i; for (i = 0; i < 5; i++) { if (i === 3) break } return i }
export function sw(x: string): string { let s = ""; switch (x) { default: s += "d"; break; case "a": case "b": s += "ab"; break; case "c": s += "c" } return s }
export function swNum(x: number): string { switch (x) { case 0: return "zero"; case NaN: return "nan"; default: return "other" } }
export function down(n: number): number { let c = 0; for (let i = n; i--;) c += i; return c }
export function two(n: number): string { let s = ""; for (let i = 0, j = n; i < j; i++, j--) s += `${i}${j} `; return s }
export function upd(): number { let n = 0; for (let i = 0; i < 10; i += 3) { if (i === 3) continue; n += i } return n }
export function shadow(x: number): number { const y = x; { const x = 5; if (x > y) { const y = 1; return x + y } } return x + y }
