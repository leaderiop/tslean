// `!` on a declaration
export function local(): string { let x!: number; return typeof x }
export function local2(b: boolean): string { let x!: string; if (b) x = "set"; return `${x}` }
export function later(b: boolean): boolean { let x!: number; if (b) x = 1; return x === undefined }
export class Box { readonly v!: number; readonly w: number = 2 }
export function boxV(): string { return typeof new Box().v }
export function boxSum(): string { return `${new Box().v + 1}` }
export function boxW(): number { return new Box().w }
