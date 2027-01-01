/** Module constants whose run goes through a text by its code points (T-P6-230). The value of each needs a bind. */

function units(s: string): number {
  let n = 0
  for (const c of s) {
    n += c.length
  }
  return n
}
function turns(s: string): number {
  let n = 0
  for (const c of s) {
    n = n + 1
  }
  return n
}
/** The length of each element, one digit for each: where a pair is one element of two units. */
function shape(s: string): string {
  let out = ""
  for (const c of s) {
    out = `${out}${c.length}`
  }
  return out
}
function same(s: string): string {
  let out = ""
  for (const c of s) {
    out = out + c
  }
  return out
}
function last(s: string): string {
  let held = "none"
  for (const c of s) {
    held = c
  }
  return `${held}${1 + 1}`
}
function firstAt(s: string, wanted: string): number {
  let i = 0
  for (const c of s) {
    if (c === wanted) return i
    i = i + 1
  }
  return -1
}
function before(s: string, stop: string): number {
  let n = 0
  for (const c of s) {
    if (c === stop) break
    n = n + 1
  }
  return n
}
function without(s: string, skipped: string): string {
  let out = ""
  for (const c of s) {
    if (c === skipped) continue
    out = out + c
  }
  return `${out}${1 + 1}`
}
function pairs(s: string, t: string): number {
  let n = 0
  for (const a of s) {
    for (const b of t) {
      if (a === b) n = n + 1
    }
  }
  return n
}
function digits(s: string): number {
  let n = 0
  for (const c of s) {
    n = n * 10 + Number(c)
  }
  return n
}
function either(s: "ab" | "c€d"): number {
  let n = 0
  for (const c of s) {
    n = n + 1
  }
  return n
}
function words(all: ReadonlyArray<string>): number {
  let n = 0
  for (const w of all) {
    for (const c of w) {
      n += c.length
    }
  }
  return n
}

export const counted: number = units("xyz") + 1
export const empty: number = turns("") + 1
export const noneLast: string = last("")
export const shapeOfPairs: string = shape("a\u{1F600}b\u{1F601}\u{1F602}")
// A high half with no low one after it, a low one with no high one before it, two highs and a low, and a low and a high.
export const shapeOfHalves: string = shape("\uD83D")
export const shapeOfLow: string = shape("\uDE00a")
export const shapeOfTwoHighs: string = shape("\uD83D\uD83D\uDE00")
export const shapeOfSwapped: string = shape("\uDE00\uD83D")
export const shapeAtTheBounds: string = shape("\uD800\uDC00\uDBFF\uDFFF\uD7FF\uDC00\uD800\uE000")
// Two halves of two texts are one element when the texts are put together.
const HIGH: string = "x\uD83D"
export const shapeJoined: string = shape(HIGH + "\uDE00y")
export const copied: string = same("a\u{1F600}b\uD83D")
export const lastPair: string = last("ab\u{1F600}")
export const found: number = firstAt("abcabc", "c") + 1
export const notFound: number = firstAt("abcabc", "z") + 1
export const foundPair: number = firstAt("a\u{1F600}b", "\u{1F600}") + 1
export const broken: number = before("abc;def", ";") + 1
export const skipped: string = without("a-b-c", "-")
export const crossed: number = pairs("abca", "aab") + 1
export const parsed: number = digits("90210") + 1
export const ofLiteral: number = either("c€d") + 1
export const ofWords: number = words(["ab", "", "\u{1F600}c"]) + 1
export const trimmed: number = turns("  ab ".trim()) + 1
const LITERAL = "xyz"
export const ofConstant: number = units(LITERAL) + turns(HIGH)
const DEEP: number = turns("abc") + 1
export const overAnother: number = turns(`${DEEP}${DEEP}`) + 1
// Close to the deepest that the run admits.
export const near: number = turns("npibjyipcqzafjjhmfkehlargnqznhyjusewdsmmwquxahmcprjgfsnqptwvmzghgjirugfopvafopebslwwpqpqqhumaxvpzeksrtbpbvabfakifyskbrnzxgvjfwzvfuygagchhbkhuqihxbprrgrblpegofiitlqvfzlcnhgqtsypuevuhsjiqllkrlkqbadhhnhptwwroepgqlfruxfrwnyrhzpjxcikkkgtyoawocketdmafjezgsanejvvcoamavyisyczxoedquzeaxcoqtovykcokdhhsetfjtzhpurzmnzubuxpgxbdocmoasgtizgebimgfvztbfacqmlghaviopatekzrhexpfeazxjaihjizzulpwlvyuhxakfirjwckgfjcolmkggypvgwcvzymlmublyldwrchmumskubufnbkvgrpgdoumnzwrivnjxksbztzpivonbcalcsvrmbegvohkiqlsmuhzrklajsqigbnjrpqmcocblaqdxgpenizzsjkdqikclgnizzhyaamblerleyfxplksvdldcqyhkjeihdbigyfauugcwxulhbqovouuxjnhdgsjxrwkpwnufbhqrfnzweftfwayfivnhlmwgkgsfuhuzqynonuzomntuacajxbkvgajbvhfjoddhvazzwahfugdelyezdsajjgjbmlhomoalrhlkeduqdcfqntcosqjdeeylabkfmmcltrkettmttmxjnyzjcvgagiqqcmnbivxyfwocqurnicquqqfzzhnqkioxqwsqwwtgucdgobqncbegiemtocsitekcbwhnybkedetymqpucdykwopxpuklxbdmqghgdxzvsjjnxihzkpijozoysvpschfzbuacwuvyihwbpdcucfcodjcemkamlgazeuxpwhgsjtcpuoukbnjmimxrazxwzclloccwzwairzrjnhufwutxvmzyawytpvquitzelhmquhtbvuuqxetultbmtlsfnfnkhfvppmoztfrquonhywparxbmfynvdiqdrvggmfaxyzlxrapzabtetyjdxhhftyoiimnpvfucvxtejuojdzenbsyhsgrvrtkxqewbaonxvdyjohxyxcyuxqdcuqlexosjvhxmdowrbgzljrslseqqfamzgfzrgdqbdtptgebfbqgsxorkpvotdmzadieennsuiwqvdwuoiehzccjsvjaqhkoieucjlfjpalcpivxohrenxzuyimbjdalgdjejgystfbuqhujbihthrjyhuffczizfedswttxjhigscpdvwccooecedwcatejkwqsbjqsjqjqwbljrktphuaucatiqrzdxgmznschqqulljshxkzchwvtepiwgjodrkwjbcmrympfwtvvrkgxcfklduvvmyprgtqrgmuotlylrymvfnfejcfmkiqphvjgfgmjljvevkjnewiwqyozznadzaxghxmjulefvhrcyxobtzetggfgjgnovyemxeogsbiumbidlqsaoszqodkuupiszmcixgahqnqclehplojqmswzyeporqyrwnpdpgasilmhugqotmqgvuntxiozbtslvdwzfjpsvxwcfcsinwwiyeryqbahscadpuqkhdbspimixrjpsbvyttiksyjgxjhxtccuyfbllbbyrfyddqtxaobygtmvauphcyldtiflxfhurjfcvlxtolkybligpuoscrvuzypmktvofisohlokytehyhrfhemqslzqewlyrxegmolbqjadmeexjttrznfhwayrltbxprgyuierlbwiaossxhwohbhkmiadbphelwlokycpggapzczhbuevplukhsuztdhtnfywjjywqrylparcwlcgyxbjgeolyosigkzymgkqoosixevnnjvryvwttwalckkrkiboazvvllcdcmphdzjlmddgxzkeyzfnqkweuxlkuzsofxwjfdhwymmsoexycyfvkuvazaefmfwvpynusrplmihsazdeiemxrxqwttmmcqbthztgeqdmjrelialepcinuuldpxdmpkfqkatlojvbimdlwghcvabftdgglcupqftlidvxwjgbdifoajilqpuumfsrfphdvzacqzukkmsigftjohmjaonsezfuoltxzgmtbuwnzqissehgpcbsatprvpyatwntjszloyreofgznuavtdmzkztielijefrugrwikuvzpzdskheddjshniliwszjznteplqgkdkgzitospnthajjdrvtsblolwvbjsbwzrwgwyajiljamceevxfrlnqbswxgpoogcxhvjbwhfyrwlpdhsmdpemgfrsglbrxqujpxmtdtaffhjcwxjasdcecklzfmedqftqmtslgjwhulblnbbmalkjhexqomzbflcllgmibbzcoauqayyxotynhzsammtkynqocmjrweiuiebyrcnkuqbensjhbdfefnwktdsocsmuofoqyliybhgylbxxrzccqjpsqyhhntermzyivvklwlszpgynasbxiilirdvjmkzbdaowxnffvbgxzipksyqfrsxrewtzsfkpmfjhuqwrrothlewaxlgnyetolpqxjakmhvoozhkskbwaninmuwdjymuppnqiwivejxuixfsnkdjdyulhvxcgzakxmbndvawoorigszzug") + 1
