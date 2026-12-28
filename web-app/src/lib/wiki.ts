export interface WikiDiffLine {
  type: 'same' | 'add' | 'remove'
  text: string
  oldLine: number | null
  newLine: number | null
}

function splitLines(value: string): string[] {
  return value.replace(/\r\n?/g, '\n').split('\n')
}

export function diffWikiLines(
  oldValue: string,
  newValue: string,
  maxLines = 1500,
): WikiDiffLine[] {
  const oldLines = splitLines(oldValue).slice(0, maxLines)
  const newLines = splitLines(newValue).slice(0, maxLines)
  if (oldLines.length === 0 && newLines.length === 0) return []

  let prefix = 0
  while (
    prefix < oldLines.length &&
    prefix < newLines.length &&
    oldLines[prefix] === newLines[prefix]
  ) {
    prefix += 1
  }
  let suffix = 0
  while (
    suffix < oldLines.length - prefix &&
    suffix < newLines.length - prefix &&
    oldLines[oldLines.length - 1 - suffix] === newLines[newLines.length - 1 - suffix]
  ) {
    suffix += 1
  }

  const oldMid = oldLines.slice(prefix, oldLines.length - suffix)
  const newMid = newLines.slice(prefix, newLines.length - suffix)
  const rows = oldMid.length
  const cols = newMid.length
  const matrix: Uint32Array[] = []
  for (let i = 0; i <= rows; i += 1) matrix.push(new Uint32Array(cols + 1))
  for (let i = rows - 1; i >= 0; i -= 1) {
    for (let j = cols - 1; j >= 0; j -= 1) {
      matrix[i]![j] =
        oldMid[i] === newMid[j]
          ? (matrix[i + 1]![j + 1] ?? 0) + 1
          : Math.max(matrix[i + 1]![j] ?? 0, matrix[i]![j + 1] ?? 0)
    }
  }

  const result: WikiDiffLine[] = []
  for (let i = 0; i < prefix; i += 1) {
    result.push({ type: 'same', text: oldLines[i]!, oldLine: i + 1, newLine: i + 1 })
  }
  let i = 0
  let j = 0
  let oldNo = prefix + 1
  let newNo = prefix + 1
  while (i < rows || j < cols) {
    if (i < rows && j < cols && oldMid[i] === newMid[j]) {
      result.push({ type: 'same', text: oldMid[i]!, oldLine: oldNo, newLine: newNo })
      i += 1
      j += 1
      oldNo += 1
      newNo += 1
    } else if (
      j < cols &&
      (i >= rows || (matrix[i]![j + 1] ?? 0) >= (matrix[i + 1]![j] ?? 0))
    ) {
      result.push({ type: 'add', text: newMid[j]!, oldLine: null, newLine: newNo })
      j += 1
      newNo += 1
    } else {
      result.push({ type: 'remove', text: oldMid[i]!, oldLine: oldNo, newLine: null })
      i += 1
      oldNo += 1
    }
  }
  for (let k = 0; k < suffix; k += 1) {
    const oldIndex = oldLines.length - suffix + k
    const newIndex = newLines.length - suffix + k
    result.push({
      type: 'same',
      text: oldLines[oldIndex]!,
      oldLine: oldIndex + 1,
      newLine: newIndex + 1,
    })
  }
  return result
}
