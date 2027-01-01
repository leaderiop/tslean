// containers that the program writes itself
interface Stack<T> { readonly items: readonly T[] }
export function empty<T>(): Stack<T> { return { items: [] } }
export function push<T>(s: Stack<T>, x: T): Stack<T> { return { items: [...s.items, x] } }
export function peek<T>(s: Stack<T>): T | undefined { return s.items[s.items.length - 1] }
export function pop<T>(s: Stack<T>): Stack<T> { return { items: s.items.slice(0, -1) } }
export function run(): string { const s = push(push(empty<number>(), 1), 2); return `${peek(s)}${peek(pop(s))}${peek(pop(pop(s)))}` }
export function runU(): string { const s = push(push(empty<number | undefined>(), 1), undefined); return `${peek(s)}${s.items.length}` }
export function runS(): string { const s = push(empty<string>(), "undefined"); return `${peek(s)}${peek(empty<string>())}` }
export function runL(): number { const s = push(empty<readonly number[]>(), []); return s.items.length + (peek(s)?.length ?? 5) }
export function mapS<A, B>(s: Stack<A>, f: (a: A) => B): Stack<B> { return { items: s.items.map(f) } }
export function runM(): string { return `${peek(mapS({ items: [1, 2] }, (n) => `n${n}`))}` }
export function firstOr<T>(xs: readonly T[], d: T): T { for (const x of xs) return x; return d }
export function runF(): string { return `${firstOr<number | undefined>([undefined], 4)} ${firstOr([], 4)} ${firstOr<string | null>([null], "d")}` }
export function cnt<T>(xs: readonly T[], x: T): number { let n = 0; for (const y of xs) if (y === x) n++; return n }
export function runC(): string { return `${cnt([1, NaN, 1], 1)}${cnt([NaN], NaN)}${cnt([0], -0)}${cnt<string | number>(["1", 1], 1)}${cnt<number | undefined | null>([null, undefined], undefined)}` }
