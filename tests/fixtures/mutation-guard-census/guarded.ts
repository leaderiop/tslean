// T-P2-155 selector fixture (no Stryker): TSL-E emission sites and the guards that control reaching them.
import { isNegative, REFUSAL } from "./predicates.ts"

type Code = "TSL-E190"

const TABLE = { "TSL-E191": 1 }

export function guarded(x: number): string | undefined {
  if (x > 10 && x !== 99) {
    return "TSL-E101"
  }
  return undefined
}

export function elseEmission(flag: boolean): string {
  if (flag) {
    return "ok"
  } else {
    return "TSL-E102"
  }
}

export function earlyReturn(x: number): string {
  if (x === 7) {
    x = 8
  }
  if (x === 9) {
    const f = (): number => {
      return 1
    }
    x = f()
  }
  if (x === 0) {
    return "zero"
  }
  return "TSL-E103"
}

const isEmpty = (s: string): boolean => s.length === 0

function isOdd(n: number): boolean {
  const helper = (): boolean => {
    return n === 77
  }
  return n % 2 === 1 || helper()
}

export function predicate(s: string, n: number): string | undefined {
  if (isEmpty(s) || isNegative(n) || isOdd(n)) return "TSL-E104"
  return undefined
}

export const always = (): string => "TSL-E105"

export function viaConstant(x: number): string | undefined {
  const o = { REFUSAL: 1 }
  return o.REFUSAL > 0 && x < 0 ? REFUSAL : undefined
}

export function tableSize(code: Code, other: "TSL-E192"): number {
  const local = { "TSL-E193": 2 }
  return Object.keys(TABLE).length + Object.keys(local).length + code.length + other.length
}

export function insideCondition(out: string[]): void {
  if (out.includes("TSL-E107")) {
    out.push("seen")
  }
}
