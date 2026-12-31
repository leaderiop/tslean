/** Another one, in another module. It calls the one above by another name. */
import up from "../anonymous.ts"
export default function (n: number): number {
  return n <= 0 ? 0 : up(n) * 2
}
