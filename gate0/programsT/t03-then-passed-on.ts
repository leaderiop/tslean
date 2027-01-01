// each way in which a value with a member `then` goes through an async function. All are known as G0-7 as long as they differ.
interface N { readonly n: number }
interface H { readonly in: N }
const wide = { n: 1, then: (give: (v: N) => void): void => { give({ n: 2 }) } }
const notOne = { n: 1, then: 5 }
async function give(o: N): Promise<N> { return o }
async function giveList(o: N): Promise<readonly N[]> { return [o] }
async function giveIn(o: N): Promise<H> { return { in: o } }
async function giveOr(o: N | undefined): Promise<N | undefined> { return o }
async function num(): Promise<number> { return 1 }
export async function plain(): Promise<number> { const r = await give(wide); return r.n }
export async function copied(): Promise<number> { const { n } = wide; const r = await give({ n }); return r.n }
export async function inList(): Promise<number> { const r = await giveList(wide); return r[0]?.n ?? 0 }
export async function inField(): Promise<number> { const r = await giveIn(wide); return r.in.n }
export async function orNone(): Promise<number> { const r = await giveOr(wide); return r === undefined ? 0 : r.n }
export async function caught(): Promise<number> { try { const r = await give(wide); return r.n } catch { return -1 } }
export async function fin(): Promise<number> { try { const r = await give(wide); return r.n } finally { await num() } }
export async function all(): Promise<number> { const [a, b] = await Promise.all([give(wide), num()]); return a.n + b * 10 }
export async function loop(): Promise<number> { let s = 0; for (let i = 0; i < 2; i++) { const r = await give(wide); s += r.n } return s }
export async function between(): Promise<number> { const o: N = wide; await num(); return o.n }
export async function noFunction(): Promise<number> { const r = await give(notOne); return r.n }
export async function twiceOver(): Promise<number> { const r = await again(wide); return r.n }
async function again(o: N): Promise<N> { return await give(o) }
