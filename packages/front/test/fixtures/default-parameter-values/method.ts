// T-P6-31: a method with a default value (the class itself is a type the record model refuses, TSL-E107; the method
// is lowered as its own declaration).
export class Tally {
  add(a: number, b: number = 1): number {
    return a + b
  }
}
