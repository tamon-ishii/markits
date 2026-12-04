import test from 'node:test';
import assert from 'node:assert/strict';
import {
  offsetAnnotation,
  remapIndexAfterMove,
  reorderLayerState,
  selectLayerRange,
  toggleBulkVisibility,
} from '../src/layer-ops.ts';

test('reorderLayerState remaps annotations, hidden indices, and selection on drag-and-drop', () => {
  const annotations = ['A', 'B', 'C', 'D'];
  const up = reorderLayerState(annotations, [1, 3], [0, 2], 0, 2);
  assert.deepEqual(up.annotations, ['B', 'C', 'A', 'D']);
  assert.deepEqual(up.hidden, [0, 3]);
  assert.deepEqual(up.selection, [2, 1]);

  const down = reorderLayerState(annotations, [0, 2], [3], 3, 1);
  assert.deepEqual(down.annotations, ['A', 'D', 'B', 'C']);
  assert.deepEqual(down.hidden, [0, 3]);
  assert.deepEqual(down.selection, [1]);

  assert.equal(remapIndexAfterMove(2, 2, 2), 2);
});

test('selectLayerRange handles normal, Ctrl/Cmd toggle, and Shift range selection', () => {
  const single = selectLayerRange([0, 1], 0, 2, {});
  assert.deepEqual(single, { selection: [2], anchor: 2 });

  const toggledOn = selectLayerRange([2], 2, 4, { ctrlKey: true });
  assert.deepEqual(toggledOn, { selection: [2, 4], anchor: 4 });

  const toggledOff = selectLayerRange([2, 4], 4, 2, { metaKey: true });
  assert.deepEqual(toggledOff, { selection: [4], anchor: 2 });

  const ranged = selectLayerRange([1], 1, 4, { shiftKey: true });
  assert.deepEqual(ranged, { selection: [1, 2, 3, 4], anchor: 1 });
});

test('offsetAnnotation clones and shifts target, start, control, end, and at coordinates', () => {
  const rect = { type: 'rect', target: [10, 20, 100, 50], outline: true, outline_color: '#000000' };
  const rectClone = offsetAnnotation(rect, 16, 16);
  assert.deepEqual(rectClone.target, [26, 36, 100, 50]);
  assert.deepEqual(rect.target, [10, 20, 100, 50]);
  assert.equal(rectClone.outline_color, '#000000');

  const bezier = { type: 'bezier-arrow', start: [0, 0], control: [50, 20], end: [100, 0] };
  const bezierClone = offsetAnnotation(bezier, 10, -5);
  assert.deepEqual(bezierClone.start, [10, -5]);
  assert.deepEqual(bezierClone.control, [60, 15]);
  assert.deepEqual(bezierClone.end, [110, -5]);
});

test('toggleBulkVisibility hides when any target is visible and shows when all targets are hidden', () => {
  assert.deepEqual(toggleBulkVisibility(4, [1]), [0, 1, 2, 3]);
  assert.deepEqual(toggleBulkVisibility(4, [0, 1, 2, 3]), []);
  assert.deepEqual(toggleBulkVisibility(4, [0], [1, 2]), [0, 1, 2]);
  assert.deepEqual(toggleBulkVisibility(4, [0, 1, 2], [1, 2]), [0]);
});
