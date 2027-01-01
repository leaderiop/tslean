// texts built piece by piece
export function camel(s: string): string { let out = ""; let up = false; for (const c of s) { if (c === "-") { up = true; continue } out += up ? c + "!" : c; up = false } return out }
export function rle(s: string): string { let out = ""; let prev = ""; let n = 0; for (const c of s) { if (c === prev) { n += 1; continue } if (n > 0) out += `${prev}${n}`; prev = c; n = 1 } return n > 0 ? `${out}${prev}${n}` : out }
export function pal(s: string): boolean { let i = 0; let j = s.length - 1; while (i < j) { if (s[i] !== s[j]) return false; i += 1; j -= 1 } return true }
export function caesar(s: string): string { const abc = "abcdefghijklmnopqrstuvwxyz"; let out = ""; for (const c of s) { let k = -1; for (let i = 0; i < abc.length; i++) { if (abc[i] === c) { k = i; break } } out += k < 0 ? c : abc[(k + 3) % 26]! } return out }
export function count(s: string, c: string): number { let n = 0; for (let i = 0; i < s.length; i++) if (s[i] === c) n++; return n }
export function toNum(s: string): number { let n = 0; for (const c of s) { const d = Number(c); if (Number.isNaN(d)) return -1; n = n * 10 + d } return n }
export function lines(s: string): readonly string[] { return s.split("\n").filter((l) => l.trim() !== "") }
export function cmpVer(a: string, b: string): number { const x = a.split("."); const y = b.split("."); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = Number(x[i] ?? "0") - Number(y[i] ?? "0"); if (d !== 0) return d } return 0 }
export function query(s: string): string { let out = ""; for (const p of s.split("&")) { const [k, v = "-"] = p.split("="); out += `${k}:${v};` } return out }
export function uniq(s: string): string { return [...new Set(s)].join("") }
export function at(s: string, i: number): string { return s.at(i) ?? "none" }
export function un(s: string): boolean { return s[s.length] === undefined }
