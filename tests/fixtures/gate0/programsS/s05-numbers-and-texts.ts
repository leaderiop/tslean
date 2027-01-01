/** ECMA-262 6.1.6, 13.10, 22.1.3, 21.1.3: what no earlier set asked of numbers, bigints and texts. */
export function shifts(a: number, b: number): string { return `${a << b} ${a >> b} ${a >>> b}` }
export function bitsOf(a: number, b: number): string { return `${a & b} ${a | b} ${a ^ b} ${~a}` }
export function powers(a: number, b: number): string { return `${a ** b} ${Math.pow(a, b)}` }
export function hypotOf(a: number, b: number): string { return `${Math.hypot()} ${Math.sign(a)} ${Math.trunc(b)} ${Math.fround(0.5)} ${Math.clz32(a)} ${Math.imul(a, b)}` }
export function extremes(a: number, b: number): string { const s = (x: number): string => (Object.is(x, -0) ? "-0" : String(x)); return `${s(Math.max(a, b))} ${s(Math.min(a, b))} ${s(Math.max())} ${s(Math.round(a))} ${s(Math.ceil(a))} ${s(a % b)}` }
export function bigDivision(a: bigint, b: bigint): string { try { return `${a / b} ${a % b}` } catch (e) { return e instanceof RangeError ? "range" : "other" } }
export function bigPower(a: bigint, b: bigint): string { try { return String(a ** (b % 40n)) } catch (e) { return e instanceof RangeError ? "range" : "other" } }
export function bigShift(a: bigint): string { return `${a << 3n} ${a >> 3n} ${a >> -2n} ${a & 255n} ${a | 1n} ${a ^ -1n} ${~a}` }
export function bigAgainstNumber(a: bigint, n: number): string { return `${a < n} ${a > n} ${a <= n} ${a >= n}` }
export function bigFromNumber(n: number): string { try { return String(BigInt(n)) } catch (e) { return e instanceof RangeError ? "range" : "other" } }
export function bigFromText(s: string): string { try { return String(BigInt(s)) } catch (e) { return e instanceof SyntaxError ? "syntax" : "other" } }
export function bigToNumber(a: bigint): number { return Number(a * 1000000007n * 1000000009n) }
export function bigWrapped(a: bigint): string { return `${BigInt.asIntN(8, a)} ${BigInt.asUintN(8, a)} ${BigInt.asIntN(64, a * a * a)}` }
export function bigFalsy(a: bigint): string { return `${a ? "t" : "f"} ${!a} ${a || 5n} ${a && 6n}` }
export function bigKeys(a: bigint): string { const m = new Map<bigint | number, string>([[1n, "big"], [1, "num"]]); return `${m.size} ${m.get(a)} ${m.get(Number(a))}` }
export function fixed(n: number, d: number): string { try { return `${n.toFixed(d)}` } catch { return "range" } }
export function precise(n: number, d: number): string { try { return `${n.toPrecision(d)} ${n.toExponential(d)}` } catch { return "range" } }
export function based(n: number, r: number): string { try { return Math.trunc(n).toString(r) } catch { return "range" } }
export function textCompare(a: string, b: string): string { return `${a < b} ${a <= b} ${a > b} ${a === b}` }
export function textAt(s: string, n: number): string { return [s.at(n), s[n], s.charAt(n), s.charCodeAt(n), s.codePointAt(n), s.substring(n, 1), s.slice(n, 2), s.slice(n)].join("|") }
export function textFill(s: string, n: number): string { try { return `${s.padStart(n, "ab")}|${s.padEnd(n, "")}|${s.repeat(n)}` } catch { return "range" } }
export function textFind(s: string, t: string, n: number): string { return [s.indexOf(t, n), s.lastIndexOf(t, n), s.includes(t, n), s.startsWith(t, n), s.endsWith(t, n)].join("|") }
export function textSplit(s: string, t: string, n: number): string { return JSON.stringify([s.split(t, n), s.split(t), s.split("")]) }
export function codes(a: number, b: number): string { try { return JSON.stringify([String.fromCharCode(a, b), String.fromCodePoint(a)]) } catch { return "range" } }
export function raw(n: number): string { return String.raw`a\n${n}\u0041\\` }
export function wellFormed(s: string): string { return `${s.isWellFormed()} ${JSON.stringify(s.toWellFormed())} ${JSON.stringify(s)}` }
export function caseOf(s: string): string { return `${s.toUpperCase()}|${s.toLowerCase()}|${s.toUpperCase().length}` }
export function normalized(s: string): string { return `${s.normalize().length} ${s.normalize("NFD").length} ${s.normalize("NFKC").length} ${s.normalize("NFKD").length}` }
export function trimmed(s: string): string { return `${s.trim().length} ${s.trimStart().length} ${s.trimEnd().length} ${Number(s)} ${parseFloat(s)} ${parseInt(s)}` }
export function numbersOf(s: string): string { return `${Number(s)} ${parseInt(s, 16)} ${parseInt(s, 0)} ${parseInt(s, 1)} ${parseInt(s, 36)} ${Number.parseFloat(s)}` }
export function truthy(n: number, s: string): string { return `${n ? 1 : 0}${s ? 1 : 0}${n || "z"}${s && "y"}${n ?? "q"}${!!NaN}` }
export function equalsOf(a: number, b: number): string { return `${a === b} ${Object.is(a, b)} ${[a].includes(b)} ${[a].indexOf(b)} ${new Set([a, b]).size}` }
export function counted(a: number): string { let i = a; i++; const j = i--; return `${i} ${j} ${-i} ${+i} ${i === a}` }
export function thrownText(s: string): string { const e = new TypeError(s, { cause: 1 }); return `${e} ${String(e)} ${e.name} ${e.message.length} ${e instanceof Error}` }
