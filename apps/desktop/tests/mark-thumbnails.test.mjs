import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARROW_SKIN_IDS,
  ARROW_SKIN_OPTIONS,
  STYLE_COLORS,
  renderAnnotationThumbnailSvg,
  renderArrowSkinPreviewSvg,
} from '../src/mark-thumbnails.ts';

test('ARROW_SKIN_OPTIONS exposes all 14 arrow skins with unique IDs and SVG previews', () => {
  assert.equal(ARROW_SKIN_OPTIONS.length, 14);
  assert.equal(new Set(ARROW_SKIN_IDS).size, 14);
  for (const skin of ARROW_SKIN_IDS) {
    const svg = renderArrowSkinPreviewSvg(skin, 'unit');
    assert.ok(svg.startsWith('<svg viewBox="0 0 80 30"'), `preview should be svg for ${skin}`);
    assert.ok(svg.includes('<path '), `preview should contain path for ${skin}`);
  }
});

test('renderAnnotationThumbnailSvg renders colored SVG thumbnails for all annotation types and arrow skins', () => {
  for (const skin of ARROW_SKIN_IDS) {
    const svg = renderAnnotationThumbnailSvg(
      { type: 'arrow', start: [0, 0], end: [50, 50], style: 'danger', arrow_skin: skin },
      `t-${skin}`
    );
    assert.ok(svg.includes('class="layer-thumb-svg"'));
    assert.ok(svg.includes(STYLE_COLORS.danger));
  }

  const samples = [
    { type: 'bezier-arrow', start: [0, 0], control: [20, 10], end: [50, 50], style: 'info', arrow_skin: 'classic', line_style: 'dashed', arrowhead: 'open' },
    { type: 'rect', target: [0, 0, 40, 20], style: 'warning', line_style: 'dotted', fill_style: 'solid', rx: 8 },
    { type: 'circle', target: [0, 0, 40, 20], style: 'pink', fill_style: 'none' },
    { type: 'badge', target: [0, 0, 40, 20], style: 'step', step: 3, arrow: true },
    { type: 'callout', target: [0, 0, 40, 20], style: 'warning', text: 'Note' },
    { type: 'label', at: [10, 10], style: 'info', text: 'Hello' },
    { type: 'mosaic', target: [0, 0, 40, 20] },
    { type: 'spotlight', target: [0, 0, 40, 20] },
    { type: 'pin', target: [0, 0, 40, 20], style: 'primary' },
    { type: 'bullseye', target: [0, 0, 40, 20], style: 'danger' },
    { type: 'divider', from: [0, 0], to: [100, 0], style: 'secondary' },
  ];

  for (const sample of samples) {
    const svg = renderAnnotationThumbnailSvg(sample, 'sample');
    assert.ok(svg.startsWith('<svg class="layer-thumb-svg"'), `thumbnail should be svg for ${sample.type}`);
  }

  const badgeSvg = renderAnnotationThumbnailSvg({ type: 'badge', target: [0, 0, 20, 20], step: 7, style: 'step', arrow: true });
  assert.ok(badgeSvg.includes('>7</text>'));
});
