export function remapIndexAfterMove(index: number, fromIndex: number, toIndex: number): number {
  if (fromIndex === toIndex) return index;
  if (index === fromIndex) return toIndex;
  if (fromIndex < toIndex) {
    return index > fromIndex && index <= toIndex ? index - 1 : index;
  }
  return index >= toIndex && index < fromIndex ? index + 1 : index;
}

export function reorderLayerState<T>(
  annotations: T[],
  hidden: number[],
  selection: number[],
  fromIndex: number,
  toIndex: number,
): { annotations: T[]; hidden: number[]; selection: number[] } {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= annotations.length ||
    toIndex >= annotations.length
  ) {
    return { annotations: [...annotations], hidden: [...hidden], selection: [...selection] };
  }
  const nextAnnotations = [...annotations];
  const [moved] = nextAnnotations.splice(fromIndex, 1);
  nextAnnotations.splice(toIndex, 0, moved);
  const nextHidden = [...new Set(hidden.map((i) => remapIndexAfterMove(i, fromIndex, toIndex)))].sort((a, b) => a - b);
  const nextSelection = [...new Set(selection.map((i) => remapIndexAfterMove(i, fromIndex, toIndex)))];
  return { annotations: nextAnnotations, hidden: nextHidden, selection: nextSelection };
}

export function selectLayerRange(
  currentSelection: number[],
  anchor: number | null,
  clicked: number,
  modifiers: { shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean },
): { selection: number[]; anchor: number } {
  if (modifiers.shiftKey && anchor !== null) {
    const start = Math.min(anchor, clicked);
    const end = Math.max(anchor, clicked);
    const range: number[] = [];
    for (let i = start; i <= end; i++) range.push(i);
    const merged = modifiers.ctrlKey || modifiers.metaKey
      ? [...new Set([...currentSelection, ...range])]
      : range;
    return { selection: merged, anchor };
  }
  if (modifiers.ctrlKey || modifiers.metaKey) {
    const set = new Set(currentSelection);
    if (set.has(clicked)) set.delete(clicked);
    else set.add(clicked);
    return { selection: [...set], anchor: clicked };
  }
  return { selection: [clicked], anchor: clicked };
}

export function offsetAnnotation<T>(annotation: T, dx = 16, dy = 16): T {
  const copy: any = JSON.parse(JSON.stringify(annotation));
  if (Array.isArray(copy.target) && copy.target.length >= 2) {
    copy.target = [copy.target[0] + dx, copy.target[1] + dy, ...copy.target.slice(2)];
  }
  for (const key of ['start', 'control', 'end', 'at'] as const) {
    if (Array.isArray(copy[key]) && copy[key].length >= 2) {
      copy[key] = [copy[key][0] + dx, copy[key][1] + dy];
    }
  }
  return copy as T;
}

export function toggleBulkVisibility(total: number, hidden: number[], targetIndices?: number[]): number[] {
  const targets = targetIndices && targetIndices.length > 0
    ? [...new Set(targetIndices.filter((i) => i >= 0 && i < total))]
    : Array.from({ length: total }, (_, i) => i);
  if (targets.length === 0) return [...hidden];
  const hiddenSet = new Set(hidden);
  const allHidden = targets.every((i) => hiddenSet.has(i));
  for (const i of targets) {
    if (allHidden) hiddenSet.delete(i);
    else hiddenSet.add(i);
  }
  return [...hiddenSet].sort((a, b) => a - b);
}
