// T-P6-802: Node does not read an `enum`, so the test has the values of these two written out.
export enum Color { Red, Green = "green" }
export enum Bad { A = 1 / 0 }
