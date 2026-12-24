// T-P6-105: the member returns `null`, so the chain's own value is `T | null | undefined`: refused (TSL-E500).

export function bothNils(x: number[] | null | undefined): number | null | undefined { return x?.reduce<number | null>((a, b) => (a === null ? b : a + b), null) }
export function oneNil(x: number[] | undefined): number | null | undefined { return x?.reduce<number | null>((a, b) => (a === null ? b : a + b), null) }
