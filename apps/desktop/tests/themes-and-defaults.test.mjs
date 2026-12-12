import test from 'node:test';
import assert from 'node:assert/strict';
import {
  THEME_PRESETS,
  THEME_IDS,
  applyThemeToAnnotation,
  getThemeColors,
  getThemePreset,
} from '../src/themes.ts';
import {
  DRAWABLE_TOOL_LABELS,
  applyToolDefaults,
  getDefaultToolStyles,
  isDrawableTool,
  loadActiveTheme,
  saveActiveTheme,
} from '../src/tool-defaults.ts';
import { renderAnnotationThumbnailSvg } from '../src/mark-thumbnails.ts';

test('all 10 theme presets define defaults for all 16 drawable tools', () => {
  assert.equal(THEME_PRESETS.length, 10);
  assert.equal(THEME_IDS.length, 10);
  const tools = Object.keys(DRAWABLE_TOOL_LABELS);
  assert.equal(tools.length, 16);
  assert.equal(isDrawableTool('text'), true);
  assert.equal(isDrawableTool('step-callout'), true);
  assert.equal(isDrawableTool('magnifier'), true);
  assert.equal(isDrawableTool('keycap'), true);
  assert.equal(isDrawableTool('action-icon'), true);
  assert.equal(isDrawableTool('status'), true);
  assert.equal(isDrawableTool('dimension'), true);

  for (const preset of THEME_PRESETS) {
    assert.equal(preset.swatches.length, 4);
    for (const tool of tools) {
      assert.ok(preset.toolDefaults[tool], `theme ${preset.id} missing defaults for ${tool}`);
    }
  }
});

test('applyThemeToAnnotation updates skins, color, and decorations while preserving geometry and text', () => {
  const rect = { type: 'rect', target: [10, 20, 100, 50], style: 'info' };
  const sketched = applyThemeToAnnotation(rect, 'sketch');
  assert.equal(sketched.skin, 'sketch');
  assert.deepEqual(sketched.target, [10, 20, 100, 50]);
  assert.equal(sketched.style, 'danger');

  const text = { type: 'text', at: [40, 60], text: 'Hello', style: 'danger' };
  const neonText = applyThemeToAnnotation(text, 'cyber');
  assert.equal(neonText.skin, 'neon');
  assert.deepEqual(neonText.at, [40, 60]);
  assert.equal(neonText.text, 'Hello');
  assert.equal(neonText.style, 'primary');
});

test('theme defaults and active theme persistence work cleanly', () => {
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, v),
  };
  assert.equal(loadActiveTheme(storage), 'standard');
  saveActiveTheme('blueprint', storage);
  assert.equal(loadActiveTheme(storage), 'blueprint');

  const bp = getDefaultToolStyles('blueprint');
  assert.equal(bp.arrow.arrow_skin, 'elbow');
  assert.equal(bp.rect.skin, 'bracket');
  const txt = applyToolDefaults({ type: 'text', at: [10, 20], text: 'Spec' }, bp.text);
  assert.equal(txt.skin, 'heading');
});

test('renderAnnotationThumbnailSvg supports text mark and theme colors', () => {
  const svg = renderAnnotationThumbnailSvg({ type: 'text', at: [0, 0], text: 'Hi', style: 'primary' }, 't1', 'cyber');
  assert.ok(svg.includes(getThemeColors('cyber').primary));
  assert.ok(svg.includes('>T<'));
  assert.equal(getThemePreset('cyber').id, 'cyber');
});
