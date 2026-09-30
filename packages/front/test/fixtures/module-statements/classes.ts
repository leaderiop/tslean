const CS: { n: number } = { n: 1 }
export class Holder {
  static {
    CS.n = 6
  }
}
export const staticBlockVal = (k: number): number => CS.n + k
const DF: { n: number } = { n: 1 }
export default (DF.n = 8)
export const defaultVal = (k: number): number => DF.n + k
