import { Brand } from "effect"

// T-P6-827: the program gives the constructor of effect a second signature, which its function does not know.
declare module "effect/Brand" {
  interface Constructor<in out B extends Brand<any>> {
    (unbranded: number): B
  }
}
export const makeRole = Brand.nominal<string & Brand.Brand<"Role">>()
