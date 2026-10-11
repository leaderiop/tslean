// @ts-ignore TS2449: a class is in its temporal dead zone before its declaration (a ReferenceError at load)
export const C: number = new K().v
export class K {
  v: number = 1
}
