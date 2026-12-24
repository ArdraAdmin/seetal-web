/** Enter in the product search field searches the list. It must not submit a parent order form. */
export function shouldSearchProductsOnKey(key: string) {
  return key === "Enter";
}
