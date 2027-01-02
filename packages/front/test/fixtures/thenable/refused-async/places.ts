export async function outer(n: number): Promise<number> { const inner = async (): Promise<number> => n; return inner() }
export const arrow = async (n: number): Promise<number> => n
export const held = { async member(n: number): Promise<number> { return n } }
export const plain = (n: number): number => n
