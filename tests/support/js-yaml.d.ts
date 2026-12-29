/** The part of js-yaml that the tests call: the package brings no types (T-P6-629). */
declare module "js-yaml" {
  const yaml: { load(text: string): unknown }
  export default yaml
}
