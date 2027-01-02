/** What an async function returns is asked for a member `then`, also one that the declared type does not have. */
export interface N { readonly n: number }
async function give(o: N): Promise<N> { return o }
export async function fromCaller(o: N): Promise<number> { const r = await give(o); return r.n }
