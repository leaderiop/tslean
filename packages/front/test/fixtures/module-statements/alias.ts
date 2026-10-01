const M: { readonly A: number } = { A: 1 }
const W: { A: number } = M
W.A = 5
export const aliasTopVal = (n: number): number => M.A + n
