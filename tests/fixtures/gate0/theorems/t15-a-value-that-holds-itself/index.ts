export interface Link { readonly v: number; readonly next: Link | null }
/** the last number of the chain */
export function last(l: Link): number { let c = l; while (c.next !== null) c = c.next; return c.v }
/** the chain is longer than n links */
export function longer(l: Link | null, n: number): boolean { let c = l; for (let i = 0; i < n; i++) { if (c === null) return false; c = c.next } return c !== null }
/** without a loop: the walk of a recursion */
export function size(l: Link | null): number { return l === null ? 0 : 1 + size(l.next) }
