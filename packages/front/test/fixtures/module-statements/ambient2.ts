declare enum AE {
  X = "x",
  Y = "y",
}
export const aeVal = (n: number): string => (n === 0 ? AE.X : AE.Y)
export const aeParam = (e: AE, n: number): number => (e.length > 0 ? n : 0)
declare namespace AN {
  const v: number
}
export const anVal = (n: number): number => AN.v + n
declare global {
  var hostG: number
}
export const hostVal = (n: number): number => hostG + n
declare class AC {
  m(): number
}
export const acVal = (a: AC): number => a.m()
declare let al: number
export const alVal = (n: number): number => al + n
