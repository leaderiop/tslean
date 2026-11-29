// T-BLT-31: the spellings of a member call on an optional chain's payload, for the front's own form selection
// (`packages/front/test/optional-chain-forms.test.ts`), and the same calls on a plain receiver (unchanged).

export function includesC(o: { a: number[] } | undefined, x: number): boolean | undefined { return o?.a.includes(x) }
export function findC(o: { a: number[] } | undefined): number | undefined { return o?.a.find((x) => x > 1) }
export function splitC(o: { s: string } | undefined): string[] | undefined { return o?.s.split(",") }
export function hasC(o: { st: Set<string> } | undefined, k: string): boolean | undefined { return o?.st.has(k) }
export function mapC(xs: number[] | undefined): number[] | undefined { return xs?.map((x) => x + 1) }
export function sliceC(o: { a?: number[] }): number[] | undefined { return o.a?.slice(1) }
export function thisArgC(xs: number[] | undefined, t: object): number[] | undefined { return xs?.map((x) => x, t) }
export function includesP(o: { a: number[] }, x: number): boolean { return o.a.includes(x) }
export function mapP(xs: number[]): number[] { return xs.map((x) => x + 1) }
