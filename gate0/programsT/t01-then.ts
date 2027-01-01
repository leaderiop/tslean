/** What an async function returns is asked for a member `then`, also one that the declared type does not have. */
export interface N { readonly n: number }
const wide = { n: 1, then: (give: (v: N) => void): void => { give({ n: 2 }) } }
async function give(o: N): Promise<N> { return o }
export async function inside(): Promise<number> { const r = await give(wide); return r.n }
export async function fromCaller(o: N): Promise<number> { const r = await give(o); return r.n }
