export function tenth(): number { return 1 + 0.1 }
export function fifth(): number { return 1 + 0.2 }
export function big(): number { return 9007199254740991 + 2 }
export function bigger(): number { return 9007199254740991 + 4 }
export function caught(): string { try { const x = 1 + 0.1; return x > 1 ? "more" : "less" } catch { return "threw" } }
export function isSame(): boolean { return tenth() === fifth() }
export function spinA(): number { for (;;) { } }
export function never(n: number): number { return never(n) }
export function one(): number { return 1 }
