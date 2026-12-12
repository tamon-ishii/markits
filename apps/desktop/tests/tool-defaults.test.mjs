import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyToolDefaults,
  getDefaultToolStyles,
  isDrawableTool,
  loadToolDefaults,
  saveToolDefaults,
} from '../src/tool-defaults.ts';

test('isDrawableTool identifies drawable tools and excludes select', () => {
  assert.equal(isDrawableTool('select'), false);
  assert.equal(isDrawableTool('arrow'), true);
  assert.equal(isDrawableTool('bezier-arrow'), true);
  assert.equal(isDrawableTool('rect'), true);
  assert.equal(isDrawableTool('spotlight'), true);
});

test('loadToolDefaults and saveToolDefaults round-trip custom styles per tool', () => {
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, v),
  };

  const defaults = loadToolDefaults(storage);
  assert.equal(defaults.arrow.arrow_skin, 'classic');
  defaults.arrow.arrow_skin = 'wavy';
  defaults.arrow.style = 'pink';
  defaults.arrow.stroke_width = 7;
  defaults.rect.fill_style = 'solid';
  saveToolDefaults(defaults, storage);

  const reloaded = loadToolDefaults(storage);
  assert.equal(reloaded.arrow.arrow_skin, 'wavy');
  assert.equal(reloaded.arrow.style, 'pink');
  assert.equal(reloaded.arrow.stroke_width, 7);
  assert.equal(reloaded.rect.fill_style, 'solid');
  assert.equal(reloaded['bezier-arrow'].arrow_skin, 'classic');
});

test('applyToolDefaults transfers pre-draw styles onto newly created annotations', () => {
  const defaults = getDefaultToolStyles();
  defaults.arrow = {
    ...defaults.arrow,
    style: 'danger',
    arrow_skin: 'block-3d',
    stroke_width: 6,
    outline: true,
    outline_color: '#000000',
    outline_width: 3,
    has_text: true,
    text_placement: 'end',
  };

  const arrow = applyToolDefaults({ type: 'arrow', start: [0, 0], end: [50, 20] }, defaults.arrow);
  assert.equal(arrow.style, 'danger');
  assert.equal(arrow.arrow_skin, 'block-3d');
  assert.equal(arrow.stroke_width, 6);
  assert.equal(arrow.outline, true);
  assert.equal(arrow.outline_color, '#000000');
  assert.equal(arrow.outline_width, 3);
  assert.equal(arrow.has_text, true);
  assert.equal(arrow.text_placement, 'end');

  defaults.rect = { ...defaults.rect, style: 'info', line_style: 'dashed', fill_style: 'none', rx: 12 };
  const rect = applyToolDefaults({ type: 'rect', target: [0, 0, 50, 40] }, defaults.rect);
  assert.equal(rect.style, 'info');
  assert.equal(rect.line_style, 'dashed');
  assert.equal(rect.fill_style, 'none');
  assert.equal(rect.rx, 12);
  assert.equal(rect.ry, 12);
});
