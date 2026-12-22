function byValue<Value extends string | number>(first: Value, second: Value): number {
  if (first < second) return -1
  if (first > second) return 1
  return 0
}

// The same selection must build the same query key whatever order it was
// picked in, and an empty selection must match no selection at all.
export function sortedOrNull<Value extends string | number>(values?: Value[] | null): Value[] | null {
  if (!values?.length) return null

  return [...values].sort(byValue)
}
