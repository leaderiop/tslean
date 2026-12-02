// T-P2-77: a union alias mapped on demand (PU, for WP's field `inner`) hands
// the collection back to the alias that asked: a checker panic later in WP
// (a field typed `1e999`) sets WP aside, never PU.
export type WP = { _tag: "WP"; inner: { _tag: "P"; m: string }; bad: 1e999 } | { _tag: "WQ"; n: number }
export type PU = { _tag: "P"; m: string } | { _tag: "X"; q: boolean }
export const puOf = (n: number): PU => (n > 0 ? { _tag: "P", m: "p" } : { _tag: "X", q: n < 0 })
