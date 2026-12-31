/** Not marked: an accessor has the name of the field. The file is alone, since its error of TypeScript is silenced. */
export class Reads { get t(): number { return 1 } }
export class Twice extends Reads {
  // @ts-expect-error: the base has an accessor of this name
  readonly t!: number
}
