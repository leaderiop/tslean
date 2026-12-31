/** T-P6-356: a match array at a place whose value has another shape is refused, as before. */
export function orText(s: string): string | readonly string[] { return s.match(/[ab]/g) ?? "none" }
export function optionalField(s: string): { readonly words?: readonly string[] } { const m = s.match(/(a)(b)/); return m === null ? {} : { words: m } }
interface Chain { readonly words: readonly string[]; readonly next: Chain | null }
export function recursive(s: string): number { const m = s.match(/(a)(b)/); const n: Chain = m === null ? { words: [], next: null } : { words: m, next: { words: m, next: null } }; return n.words.length }
