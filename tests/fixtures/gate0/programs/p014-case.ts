// case mapping and comparison without case
export function lower(s: string): string { return s.toLowerCase() }
export function upper(s: string): string { return s.toUpperCase() }
export function same(a: string, b: string): boolean { return a.toLowerCase() === b.toLowerCase() }
export function title(s: string): string { return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() }
export function kebab(s: string): string { return s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`) }
export function len(s: string): number { return s.toLowerCase().length }
