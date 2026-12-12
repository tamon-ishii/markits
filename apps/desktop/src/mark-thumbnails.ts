import type { Annotation, ArrowSkin, SemanticStyle, ThemeId } from './types';
import { getThemeColors } from './themes.ts';

export type MarkSkinPreviewKind =
  | 'rect'
  | 'circle'
  | 'callout'
  | 'label'
  | 'text'
  | 'badge'
  | 'mosaic'
  | 'spotlight'
  | 'magnifier'
  | 'keycap'
  | 'action-icon'
  | 'status-kind'
  | 'status-skin'
  | 'dimension';

export interface ArrowSkinOption {
  id: ArrowSkin;
  label: string;
  /** SVG content inside a `viewBox="0 0 80 30"` viewport using `currentColor`. */
  renderInner: (patternId: string) => string;
}

export const STYLE_COLORS: Record<SemanticStyle, string> = {
  primary: '#2563eb',
  secondary: '#4b5563',
  warning: '#d97706',
  danger: '#dc2626',
  info: '#0284c7',
  step: '#7c3aed',
  pink: '#ea1a65',
};

export const ARROW_SKIN_OPTIONS: readonly ArrowSkinOption[] = [
  {
    id: 'classic',
    label: '標準',
    renderInner: () =>
      '<path d="M 7 15 H 57" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><path d="M 55 5 L 74 15 L 55 25 Z" fill="currentColor"/>',
  },
  {
    id: 'fat',
    label: '太丸',
    renderInner: () =>
      '<path d="M 9 15 H 66" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round"/><path d="M 51 5 L 70 15 L 51 25" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  {
    id: 'bold',
    label: '先細り',
    renderInner: () =>
      '<path d="M 5 15 L 55 11 L 55 3 L 75 15 L 55 27 L 55 19 Z" fill="currentColor"/>',
  },
  {
    id: 'sketch',
    label: '手描き風',
    renderInner: (patternId) =>
      `<defs><pattern id="${patternId}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path d="M 0 0 V 7" stroke="currentColor" stroke-width="1.3"/></pattern></defs><path d="M 5 11 L 53 11 L 53 3 L 75 15 L 53 27 L 53 19 L 5 19 Z" fill="url(#${patternId})" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>`,
  },
  {
    id: 'block',
    label: '白抜き',
    renderInner: () =>
      '<path d="M 6 10 L 50 10 L 50 3 L 74 15 L 50 27 L 50 20 L 6 20 Z" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>',
  },
  {
    id: 'block-3d',
    label: '立体',
    renderInner: (patternId) =>
      `<defs><pattern id="${patternId}" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path d="M 0 0 V 5" stroke="currentColor" stroke-width="1.2"/></pattern></defs><path d="M 9 12 L 52 12 L 52 6 L 75 17 L 52 28 L 52 22 L 9 22 Z" fill="url(#${patternId})" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M 5 8 L 48 8 L 48 2 L 71 13 L 48 24 L 48 18 L 5 18 Z" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>`,
  },
  {
    id: 'wavy',
    label: '波線',
    renderInner: () =>
      '<path d="M 6 15 Q 13 6 20 15 T 34 15 T 48 15 T 62 15 L 70 15" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/><path d="M 58 7 L 73 15 L 58 23" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  {
    id: 'zigzag',
    label: 'ギザギザ',
    renderInner: () =>
      '<path d="M 6 18 L 19 6 L 31 24 L 44 6 L 56 20 L 68 15" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M 57 6 L 73 15 L 57 24" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  {
    id: 'loop',
    label: 'くるりん',
    renderInner: () =>
      '<path d="M 6 22 C 20 22 36 22 40 12 C 42 5 33 4 31 11 C 29 18 42 22 69 14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M 58 7 L 73 14 L 60 22" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  {
    id: 'chevron',
    label: 'シェブロン',
    renderInner: () =>
      '<path d="M 12 6 L 24 15 L 12 24 M 32 6 L 44 15 L 32 24 M 52 6 L 64 15 L 52 24" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  {
    id: 'double',
    label: '両方向',
    renderInner: () =>
      '<path d="M 16 15 H 64" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/><path d="M 21 6 L 6 15 L 21 24 Z M 59 6 L 74 15 L 59 24 Z" fill="currentColor"/>',
  },
  {
    id: 'feathered',
    label: '羽根つき',
    renderInner: () =>
      '<path d="M 12 15 H 60" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/><path d="M 13 15 L 5 8 L 16 8 L 23 15 L 16 22 L 5 22 Z" fill="currentColor"/><path d="M 57 7 L 75 15 L 57 23 Z" fill="currentColor"/>',
  },
  {
    id: 'brush',
    label: '筆かすれ',
    renderInner: () =>
      '<path d="M 5 16 Q 22 11 40 13 T 64 14 L 64 18 Q 40 20 22 17 T 5 16 Z" fill="currentColor"/><path d="M 54 5 L 74 15 L 55 25" fill="none" stroke="currentColor" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  {
    id: 'elbow',
    label: 'L字',
    renderInner: () =>
      '<path d="M 10 5 V 17 Q 10 22 15 22 H 68" fill="none" stroke="currentColor" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M 57 14 L 72 22 L 57 28" fill="none" stroke="currentColor" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>',
  },
];

export const ARROW_SKIN_IDS: readonly ArrowSkin[] = ARROW_SKIN_OPTIONS.map((o) => o.id);

export function renderArrowSkinPreviewSvg(skin: ArrowSkin, patternSuffix: string = 'picker'): string {
  const option = ARROW_SKIN_OPTIONS.find((item) => item.id === skin) ?? ARROW_SKIN_OPTIONS[0];
  const patternId = `arrow-skin-hatch-${skin}-${patternSuffix}`;
  return `<svg viewBox="0 0 80 30" aria-hidden="true">${option.renderInner(patternId)}</svg>`;
}

export function renderMarkSkinPreviewSvg(
  kind: MarkSkinPreviewKind,
  skin: string,
  suffix: string = 'picker'
): string {
  const pid = `mark-skin-${kind}-${skin}-${suffix}`;
  let inner = '';

  if (kind === 'rect') {
    switch (skin) {
      case 'sketch':
        inner = '<path d="M 14 7 Q 40 5 66 7 Q 68 15 65 23 Q 40 25 14 23 Q 12 15 14 7 Z" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M 16 9 Q 40 8 64 9 Q 65 15 64 21 Q 40 23 16 21 Q 15 15 16 9" fill="none" stroke="currentColor" stroke-width="1.2" stroke-opacity="0.7"/>';
        break;
      case 'double':
        inner = '<rect x="13" y="5" width="54" height="20" rx="2" fill="currentColor" fill-opacity="0.12" stroke="currentColor" stroke-width="2.2"/><rect x="17" y="9" width="46" height="12" rx="1" fill="none" stroke="currentColor" stroke-width="1.3"/>';
        break;
      case 'bracket':
        inner = '<path d="M 13 12 V 6 H 23 M 57 6 H 67 V 12 M 67 18 V 24 H 57 M 23 24 H 13 V 18" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>';
        break;
      case 'marker':
        inner = '<rect x="14" y="6" width="52" height="18" rx="3" fill="none" stroke="currentColor" stroke-width="7" stroke-opacity="0.38"/><rect x="14" y="6" width="52" height="18" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/>';
        break;
      case 'neon':
        inner = '<rect x="14" y="6" width="52" height="18" rx="3" fill="none" stroke="currentColor" stroke-width="7" stroke-opacity="0.25"/><rect x="14" y="6" width="52" height="18" rx="3" fill="none" stroke="currentColor" stroke-width="2.6"/><rect x="14" y="6" width="52" height="18" rx="3" fill="none" stroke="#ffffff" stroke-width="0.9" stroke-opacity="0.9"/>';
        break;
      case 'tape':
        inner = '<rect x="14" y="6" width="52" height="18" fill="currentColor" fill-opacity="0.12" stroke="currentColor" stroke-width="2" stroke-dasharray="4 2"/><rect x="8" y="4" width="16" height="6" fill="currentColor" fill-opacity="0.7" transform="rotate(-28 16 7)"/><rect x="56" y="20" width="16" height="6" fill="currentColor" fill-opacity="0.7" transform="rotate(-28 64 23)"/>';
        break;
      case 'stamp':
        inner = '<rect x="13" y="5" width="54" height="20" rx="3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-dasharray="7 2 3 2"/><rect x="17" y="9" width="46" height="12" rx="1" fill="none" stroke="currentColor" stroke-width="1.1" stroke-dasharray="4 2"/>';
        break;
      case 'hatched':
        inner = `<defs><pattern id="${pid}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path d="M 0 0 V 6" stroke="currentColor" stroke-width="1.5"/></pattern></defs><rect x="14" y="6" width="52" height="18" rx="2" fill="url(#${pid})" fill-opacity="0.55" stroke="currentColor" stroke-width="2.2"/>`;
        break;
      default:
        inner = '<rect x="14" y="6" width="52" height="18" rx="2" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="2.5"/>';
        break;
    }
  } else if (kind === 'circle') {
    switch (skin) {
      case 'sketch':
        inner = '<ellipse cx="40" cy="15" rx="22" ry="10" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="2.2"/><ellipse cx="41" cy="15.5" rx="21" ry="9.5" fill="none" stroke="currentColor" stroke-width="1.2" stroke-opacity="0.7" transform="rotate(-3 40 15)"/>';
        break;
      case 'double':
        inner = '<ellipse cx="40" cy="15" rx="22" ry="10.5" fill="currentColor" fill-opacity="0.12" stroke="currentColor" stroke-width="2.2"/><ellipse cx="40" cy="15" rx="17" ry="7" fill="none" stroke="currentColor" stroke-width="1.3"/>';
        break;
      case 'bracket':
        inner = '<path d="M 22 8 A 22 10 0 0 1 32 5 M 48 5 A 22 10 0 0 1 58 8 M 58 22 A 22 10 0 0 1 48 25 M 32 25 A 22 10 0 0 1 22 22" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>';
        break;
      case 'marker':
        inner = '<ellipse cx="40" cy="15" rx="21" ry="9.5" fill="none" stroke="currentColor" stroke-width="6.5" stroke-opacity="0.38"/><ellipse cx="40" cy="15" rx="21" ry="9.5" fill="none" stroke="currentColor" stroke-width="1.8"/>';
        break;
      case 'neon':
        inner = '<ellipse cx="40" cy="15" rx="21" ry="9.5" fill="none" stroke="currentColor" stroke-width="6.5" stroke-opacity="0.25"/><ellipse cx="40" cy="15" rx="21" ry="9.5" fill="none" stroke="currentColor" stroke-width="2.5"/><ellipse cx="40" cy="15" rx="21" ry="9.5" fill="none" stroke="#ffffff" stroke-width="0.9"/>';
        break;
      case 'tape':
        inner = '<ellipse cx="40" cy="15" rx="21" ry="9.5" fill="currentColor" fill-opacity="0.12" stroke="currentColor" stroke-width="2" stroke-dasharray="4 2"/><rect x="31" y="2" width="18" height="6" fill="currentColor" fill-opacity="0.7" transform="rotate(-10 40 5)"/>';
        break;
      case 'stamp':
        inner = '<ellipse cx="40" cy="15" rx="22" ry="10.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-dasharray="7 2 3 2"/><ellipse cx="40" cy="15" rx="17" ry="7" fill="none" stroke="currentColor" stroke-width="1.1" stroke-dasharray="3 2"/>';
        break;
      case 'hatched':
        inner = `<defs><pattern id="${pid}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path d="M 0 0 V 6" stroke="currentColor" stroke-width="1.5"/></pattern></defs><ellipse cx="40" cy="15" rx="22" ry="10" fill="url(#${pid})" fill-opacity="0.55" stroke="currentColor" stroke-width="2.2"/>`;
        break;
      default:
        inner = '<ellipse cx="40" cy="15" rx="22" ry="10" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="2.5"/>';
        break;
    }
  } else if (kind === 'callout') {
    switch (skin) {
      case 'sketch':
        inner = '<path d="M 24 20 L 11 26" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M 22 5 Q 45 3 68 6 Q 70 13 67 20 Q 45 22 22 19 Z" fill="#fffdf7" stroke="currentColor" stroke-width="2"/>';
        break;
      case 'speech':
        inner = '<path d="M 26 19 L 13 26 L 34 19 Z" fill="#ffffff" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><rect x="20" y="4" width="48" height="16" rx="8" fill="#ffffff" stroke="currentColor" stroke-width="2"/>';
        break;
      case 'cloud':
        inner = '<circle cx="19" cy="23" r="3" fill="#ffffff" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="26" r="2" fill="#ffffff" stroke="currentColor" stroke-width="1.4"/><rect x="22" y="4" width="46" height="16" rx="8" fill="#ffffff" stroke="currentColor" stroke-width="2.2" stroke-dasharray="8 2"/>';
        break;
      case 'sticky':
        inner = '<line x1="22" y1="18" x2="10" y2="25" stroke="currentColor" stroke-width="1.8" stroke-dasharray="3 2"/><path d="M 22 4 H 68 V 15 L 62 20 H 22 Z" fill="#fef9c3" stroke="currentColor" stroke-width="1.6"/>';
        break;
      case 'pill':
        inner = '<line x1="24" y1="18" x2="12" y2="25" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="25" r="3" fill="currentColor"/><rect x="22" y="4" width="46" height="16" rx="8" fill="currentColor"/>';
        break;
      case 'cyber':
        inner = '<polyline points="24,18 16,18 10,25" fill="none" stroke="currentColor" stroke-width="2"/><path d="M 27 4 H 68 V 15 L 63 20 H 22 V 9 Z" fill="#0f172a" stroke="currentColor" stroke-width="2"/>';
        break;
      case 'minimal':
        inner = '<polyline points="22,19 16,19 10,26" fill="none" stroke="currentColor" stroke-width="1.8"/><line x1="22" y1="19" x2="68" y2="19" stroke="currentColor" stroke-width="2.2"/><text x="45" y="13" fill="currentColor" font-size="9" font-weight="700" text-anchor="middle">Note</text>';
        break;
      default:
        inner = '<line x1="24" y1="18" x2="10" y2="26" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><rect x="22" y="4" width="46" height="16" rx="4" fill="currentColor"/>';
        break;
    }
  } else if (kind === 'label' || kind === 'text') {
    switch (skin) {
      case 'plain':
        inner = '<text x="40" y="16" fill="currentColor" font-size="14" font-weight="800" text-anchor="middle" dominant-baseline="central">Text</text>';
        break;
      case 'heading':
        inner = '<text x="40" y="12" fill="currentColor" font-size="12" font-weight="800" text-anchor="middle" dominant-baseline="central">Title</text><line x1="16" y1="23" x2="64" y2="23" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>';
        break;
      case 'marker':
        inner = '<rect x="14" y="14" width="52" height="10" rx="2" fill="currentColor" fill-opacity="0.4"/><text x="40" y="15" fill="#f8fafc" font-size="12" font-weight="700" text-anchor="middle" dominant-baseline="central">Text</text>';
        break;
      case 'underline':
        inner = '<text x="40" y="12" fill="currentColor" font-size="12" font-weight="700" text-anchor="middle" dominant-baseline="central">Text</text><path d="M 16 22 Q 40 25 64 21" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>';
        break;
      case 'box':
      case 'classic':
        inner = '<rect x="14" y="5" width="52" height="20" rx="5" fill="currentColor"/><text x="40" y="15.5" fill="#ffffff" font-size="11" font-weight="700" text-anchor="middle" dominant-baseline="central">Aa</text>';
        break;
      case 'sketch':
      case 'sketch-box':
        inner = '<path d="M 15 6 Q 40 4 65 6 Q 67 15 65 24 Q 40 26 15 24 Z" fill="#fffdf7" stroke="currentColor" stroke-width="2"/><text x="40" y="15.5" fill="currentColor" font-size="11" font-weight="700" text-anchor="middle" dominant-baseline="central">Aa</text>';
        break;
      case 'pill':
        inner = '<rect x="14" y="5" width="52" height="20" rx="10" fill="currentColor"/><text x="40" y="15.5" fill="#ffffff" font-size="11" font-weight="700" text-anchor="middle" dominant-baseline="central">Aa</text>';
        break;
      case 'tag':
        inner = '<path d="M 10 15 L 20 5 H 66 V 25 H 20 Z" fill="currentColor"/><circle cx="17" cy="15" r="2.2" fill="#ffffff"/><text x="43" y="15.5" fill="#ffffff" font-size="11" font-weight="700" text-anchor="middle" dominant-baseline="central">Aa</text>';
        break;
      case 'ribbon':
        inner = '<path d="M 10 5 H 70 L 64 15 L 70 25 H 10 L 16 15 Z" fill="currentColor"/><text x="40" y="15.5" fill="#ffffff" font-size="11" font-weight="700" text-anchor="middle" dominant-baseline="central">Aa</text>';
        break;
      case 'sticky':
        inner = '<path d="M 14 5 H 66 V 19 L 60 25 H 14 Z" fill="#fef9c3" stroke="currentColor" stroke-width="1.6"/><text x="40" y="15.5" fill="#1f2937" font-size="11" font-weight="700" text-anchor="middle" dominant-baseline="central">Aa</text>';
        break;
      case 'outlined':
        inner = '<rect x="14" y="5" width="52" height="20" rx="5" fill="#ffffff" stroke="currentColor" stroke-width="2.4"/><text x="40" y="15.5" fill="currentColor" font-size="11" font-weight="700" text-anchor="middle" dominant-baseline="central">Aa</text>';
        break;
      case 'cyber':
        inner = '<path d="M 20 5 H 66 V 19 L 60 25 H 14 V 11 Z" fill="#0f172a" stroke="currentColor" stroke-width="2"/><text x="40" y="15.5" fill="currentColor" font-size="11" font-weight="700" text-anchor="middle" dominant-baseline="central">Aa</text>';
        break;
      case 'stamp':
        inner = '<g transform="rotate(-4 40 15)"><rect x="14" y="5" width="52" height="20" rx="3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-dasharray="6 2 3 2"/><text x="40" y="15.5" fill="currentColor" font-size="11" font-weight="800" text-anchor="middle" dominant-baseline="central">OK</text></g>';
        break;
      case 'sticker':
        inner = '<text x="40" y="16" fill="currentColor" font-size="14" font-weight="800" text-anchor="middle" dominant-baseline="central" stroke="#ffffff" stroke-width="4" stroke-linejoin="round" paint-order="stroke fill">Text</text>';
        break;
      case 'neon':
        inner = '<text x="40" y="16" fill="none" font-size="14" font-weight="800" text-anchor="middle" dominant-baseline="central" stroke="currentColor" stroke-width="5" stroke-opacity="0.35">Text</text><text x="40" y="16" fill="#ffffff" font-size="14" font-weight="800" text-anchor="middle" dominant-baseline="central" stroke="currentColor" stroke-width="1.5" paint-order="stroke fill">Text</text>';
        break;
      default:
        inner = '<text x="40" y="16" fill="currentColor" font-size="14" font-weight="700" text-anchor="middle" dominant-baseline="central">Aa</text>';
        break;
    }
  } else if (kind === 'badge') {
    switch (skin) {
      case 'sketch':
        inner = '<circle cx="40" cy="15" r="11" fill="#fffdf7" stroke="currentColor" stroke-width="2.2"/><text x="40" y="15.5" fill="currentColor" font-size="12" font-weight="800" text-anchor="middle" dominant-baseline="central">1</text>';
        break;
      case 'ring':
        inner = '<circle cx="40" cy="15" r="11" fill="#ffffff" stroke="currentColor" stroke-width="2.8"/><text x="40" y="15.5" fill="currentColor" font-size="12" font-weight="800" text-anchor="middle" dominant-baseline="central">1</text>';
        break;
      case 'square':
        inner = '<rect x="29" y="4" width="22" height="22" rx="5" fill="currentColor"/><text x="40" y="15.5" fill="#ffffff" font-size="12" font-weight="800" text-anchor="middle" dominant-baseline="central">1</text>';
        break;
      case 'hexagon':
        inner = '<polygon points="40,3 51,9 51,21 40,27 29,21 29,9" fill="currentColor"/><text x="40" y="15.5" fill="#ffffff" font-size="12" font-weight="800" text-anchor="middle" dominant-baseline="central">1</text>';
        break;
      case 'diamond':
        inner = '<polygon points="40,2 53,15 40,28 27,15" fill="currentColor"/><text x="40" y="15.5" fill="#ffffff" font-size="12" font-weight="800" text-anchor="middle" dominant-baseline="central">1</text>';
        break;
      case 'ribbon':
        inner = '<path d="M 30 3 H 50 V 27 L 40 21 L 30 27 Z" fill="currentColor"/><text x="40" y="13.5" fill="#ffffff" font-size="12" font-weight="800" text-anchor="middle" dominant-baseline="central">1</text>';
        break;
      case 'double-ring':
        inner = '<circle cx="40" cy="15" r="12.5" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="40" cy="15" r="9.5" fill="currentColor"/><text x="40" y="15.5" fill="#ffffff" font-size="11" font-weight="800" text-anchor="middle" dominant-baseline="central">1</text>';
        break;
      default:
        inner = '<circle cx="40" cy="15" r="11" fill="currentColor"/><text x="40" y="15.5" fill="#ffffff" font-size="12" font-weight="800" text-anchor="middle" dominant-baseline="central">1</text>';
        break;
    }
  } else if (kind === 'mosaic') {
    switch (skin) {
      case 'blur':
        inner = '<rect x="14" y="5" width="52" height="20" rx="3" fill="#475569"/><ellipse cx="32" cy="15" rx="14" ry="8" fill="#94a3b8" fill-opacity="0.55"/><ellipse cx="50" cy="15" rx="12" ry="7" fill="#cbd5e1" fill-opacity="0.45"/>';
        break;
      case 'solid':
        inner = '<rect x="14" y="5" width="52" height="20" rx="2" fill="#0f172a" stroke="#64748b" stroke-width="1.5"/>';
        break;
      case 'frosted':
        inner = '<rect x="14" y="5" width="52" height="20" rx="4" fill="#e2e8f0" fill-opacity="0.45" stroke="#ffffff" stroke-width="1.6"/>';
        break;
      case 'hatched':
        inner = `<defs><pattern id="${pid}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path d="M 0 0 V 6" stroke="#334155" stroke-width="2"/></pattern></defs><rect x="14" y="5" width="52" height="20" rx="2" fill="#e2e8f0"/><rect x="14" y="5" width="52" height="20" rx="2" fill="url(#${pid})" stroke="#64748b" stroke-width="1.2"/>`;
        break;
      case 'dots':
        inner = '<rect x="14" y="5" width="52" height="20" rx="2" fill="#e2e8f0"/><circle cx="24" cy="11" r="2.5" fill="#475569"/><circle cx="35" cy="11" r="2.5" fill="#475569"/><circle cx="46" cy="11" r="2.5" fill="#475569"/><circle cx="57" cy="11" r="2.5" fill="#475569"/><circle cx="24" cy="19" r="2.5" fill="#475569"/><circle cx="35" cy="19" r="2.5" fill="#475569"/><circle cx="46" cy="19" r="2.5" fill="#475569"/><circle cx="57" cy="19" r="2.5" fill="#475569"/>';
        break;
      default:
        inner = '<rect x="14" y="5" width="52" height="20" rx="2" fill="#334155"/><rect x="16" y="7" width="12" height="8" fill="#94a3b8"/><rect x="28" y="15" width="12" height="8" fill="#cbd5e1"/><rect x="40" y="7" width="12" height="8" fill="#64748b"/><rect x="52" y="15" width="12" height="8" fill="#94a3b8"/>';
        break;
    }
  } else if (kind === 'spotlight') {
    switch (skin) {
      case 'glow':
        inner = '<rect x="10" y="3" width="60" height="24" rx="3" fill="#0f172a"/><rect x="26" y="8" width="28" height="14" rx="3" fill="#f8fafc" stroke="currentColor" stroke-width="4" stroke-opacity="0.45"/><rect x="26" y="8" width="28" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="1.6"/>';
        break;
      case 'dashed-frame':
        inner = '<rect x="10" y="3" width="60" height="24" rx="3" fill="#0f172a"/><rect x="26" y="8" width="28" height="14" rx="2" fill="#f8fafc" stroke="#ffffff" stroke-width="2" stroke-dasharray="4 2"/>';
        break;
      case 'bracket-frame':
        inner = '<rect x="10" y="3" width="60" height="24" rx="3" fill="#0f172a"/><rect x="26" y="8" width="28" height="14" fill="#f8fafc"/><path d="M 26 12 V 8 H 31 M 49 8 H 54 V 12 M 54 18 V 22 H 49 M 31 22 H 26 V 18" fill="none" stroke="currentColor" stroke-width="2.2"/>';
        break;
      case 'vignette':
        inner = '<rect x="10" y="3" width="60" height="24" rx="3" fill="#1e293b"/><rect x="25" y="7" width="30" height="16" rx="5" fill="#f8fafc" stroke="rgba(255,255,255,0.45)" stroke-width="2.5"/>';
        break;
      case 'warm':
        inner = '<rect x="10" y="3" width="60" height="24" rx="3" fill="#3b2614"/><rect x="26" y="8" width="28" height="14" rx="2" fill="#fef3c7" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 2"/>';
        break;
      default:
        inner = '<rect x="10" y="3" width="60" height="24" rx="3" fill="#0f172a"/><rect x="26" y="8" width="28" height="14" rx="2" fill="#f8fafc" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 2"/>';
        break;
    }
  } else if (kind === 'magnifier') {
    if (skin === 'rounded-rect') {
      inner = '<rect x="10" y="10" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="3 2"/><line x1="24" y1="15" x2="40" y2="15" stroke="currentColor" stroke-width="2"/><rect x="40" y="4" width="26" height="22" rx="6" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="2.5"/>';
    } else {
      inner = '<rect x="10" y="10" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="3 2"/><line x1="24" y1="15" x2="42" y2="15" stroke="currentColor" stroke-width="2"/><circle cx="54" cy="15" r="11" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="2.5"/>';
    }
  } else if (kind === 'keycap') {
    switch (skin) {
      case 'dark':
        inner = '<rect x="12" y="7" width="24" height="18" rx="4" fill="#020617"/><rect x="12" y="5" width="24" height="18" rx="4" fill="#1e293b" stroke="#475569" stroke-width="1.4"/><text x="24" y="14.5" fill="#f8fafc" font-size="9" font-weight="700" text-anchor="middle" dominant-baseline="central">Ctrl</text><text x="41" y="14.5" fill="currentColor" font-size="10" font-weight="800" text-anchor="middle" dominant-baseline="central">+</text><rect x="46" y="7" width="20" height="18" rx="4" fill="#020617"/><rect x="46" y="5" width="20" height="18" rx="4" fill="#1e293b" stroke="#475569" stroke-width="1.4"/><text x="56" y="14.5" fill="#f8fafc" font-size="9" font-weight="700" text-anchor="middle" dominant-baseline="central">S</text>';
        break;
      case 'sketch':
        inner = '<rect x="14" y="6" width="24" height="18" rx="4" fill="#fffdf7" stroke="currentColor" stroke-width="2"/><text x="26" y="15.5" fill="currentColor" font-size="9" font-weight="700" text-anchor="middle" dominant-baseline="central">Ctrl</text><rect x="46" y="6" width="20" height="18" rx="4" fill="#fffdf7" stroke="currentColor" stroke-width="2"/><text x="56" y="15.5" fill="currentColor" font-size="9" font-weight="700" text-anchor="middle" dominant-baseline="central">S</text>';
        break;
      case 'flat':
        inner = '<rect x="14" y="6" width="24" height="18" rx="4" fill="currentColor"/><text x="26" y="15.5" fill="#ffffff" font-size="9" font-weight="700" text-anchor="middle" dominant-baseline="central">Ctrl</text><rect x="46" y="6" width="20" height="18" rx="4" fill="currentColor"/><text x="56" y="15.5" fill="#ffffff" font-size="9" font-weight="700" text-anchor="middle" dominant-baseline="central">S</text>';
        break;
      case 'cyber':
        inner = '<rect x="14" y="6" width="24" height="18" rx="3" fill="#0f172a" stroke="currentColor" stroke-width="1.8"/><text x="26" y="15.5" fill="currentColor" font-size="9" font-weight="700" text-anchor="middle" dominant-baseline="central">Ctrl</text><rect x="46" y="6" width="20" height="18" rx="3" fill="#0f172a" stroke="currentColor" stroke-width="1.8"/><text x="56" y="15.5" fill="currentColor" font-size="9" font-weight="700" text-anchor="middle" dominant-baseline="central">S</text>';
        break;
      default:
        inner = '<rect x="12" y="7" width="24" height="18" rx="4" fill="#cbd5e1"/><rect x="12" y="5" width="24" height="18" rx="4" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.4"/><text x="24" y="14.5" fill="#0f172a" font-size="9" font-weight="700" text-anchor="middle" dominant-baseline="central">Ctrl</text><text x="41" y="14.5" fill="currentColor" font-size="10" font-weight="800" text-anchor="middle" dominant-baseline="central">+</text><rect x="46" y="7" width="20" height="18" rx="4" fill="#cbd5e1"/><rect x="46" y="5" width="20" height="18" rx="4" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.4"/><text x="56" y="14.5" fill="#0f172a" font-size="9" font-weight="700" text-anchor="middle" dominant-baseline="central">S</text>';
        break;
    }
  } else if (kind === 'action-icon') {
    switch (skin) {
      case 'right-click':
        inner = '<rect x="31" y="4" width="18" height="22" rx="8" fill="#f8fafc" stroke="#334155" stroke-width="1.6"/><path d="M 40 4 H 44 Q 49 4 49 9 V 13 H 40 Z" fill="currentColor"/><line x1="31" y1="13" x2="49" y2="13" stroke="#334155" stroke-width="1.2"/><line x1="40" y1="4" x2="40" y2="13" stroke="#334155" stroke-width="1.2"/>';
        break;
      case 'double-click':
        inner = '<rect x="27" y="4" width="18" height="22" rx="8" fill="#f8fafc" stroke="#334155" stroke-width="1.6"/><path d="M 36 4 H 32 Q 27 4 27 9 V 13 H 36 Z" fill="currentColor"/><circle cx="51" cy="9" r="7" fill="currentColor"/><text x="51" y="9.5" fill="#ffffff" font-size="8" font-weight="800" text-anchor="middle" dominant-baseline="central">×2</text>';
        break;
      case 'drag':
        inner = '<line x1="18" y1="15" x2="58" y2="15" stroke="currentColor" stroke-width="2.5" stroke-dasharray="4 3"/><path d="M 52 10 L 63 15 L 52 20 Z" fill="currentColor"/><circle cx="18" cy="15" r="7" fill="currentColor"/>';
        break;
      case 'scroll':
        inner = '<rect x="29" y="4" width="18" height="22" rx="8" fill="#f8fafc" stroke="#334155" stroke-width="1.6"/><rect x="36" y="7" width="4" height="7" rx="2" fill="currentColor"/><path d="M 52 11 L 55 7 L 58 11 M 52 19 L 55 23 L 58 19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';
        break;
      default:
        inner = '<rect x="31" y="4" width="18" height="22" rx="8" fill="#f8fafc" stroke="#334155" stroke-width="1.6"/><path d="M 40 4 H 36 Q 31 4 31 9 V 13 H 40 Z" fill="currentColor"/><line x1="31" y1="13" x2="49" y2="13" stroke="#334155" stroke-width="1.2"/><line x1="40" y1="4" x2="40" y2="13" stroke="#334155" stroke-width="1.2"/>';
        break;
    }
  } else if (kind === 'status-kind') {
    switch (skin) {
      case 'ng':
        inner = '<circle cx="40" cy="15" r="11" fill="#dc2626"/><path d="M 35 10 L 45 20 M 45 10 L 35 20" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round"/>';
        break;
      case 'warning':
        inner = '<circle cx="40" cy="15" r="11" fill="#d97706"/><line x1="40" y1="9" x2="40" y2="16" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round"/><circle cx="40" cy="20" r="1.6" fill="#ffffff"/>';
        break;
      case 'tip':
        inner = '<circle cx="40" cy="15" r="11" fill="#0284c7"/><circle cx="40" cy="13" r="4" fill="none" stroke="#ffffff" stroke-width="2.2"/><line x1="37.5" y1="20" x2="42.5" y2="20" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/>';
        break;
      default:
        inner = '<circle cx="40" cy="15" r="11" fill="#16a34a"/><path d="M 34 15.5 L 38.5 20 L 46 11" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>';
        break;
    }
  } else if (kind === 'status-skin') {
    switch (skin) {
      case 'stamp':
        inner = '<g transform="rotate(-5 40 15)"><rect x="14" y="6" width="52" height="18" rx="4" fill="#ffffff" stroke="#16a34a" stroke-width="2.2" stroke-dasharray="6 2 3 2"/><text x="40" y="15.5" fill="#16a34a" font-size="10" font-weight="800" text-anchor="middle" dominant-baseline="central">✓ OK</text></g>';
        break;
      case 'pill':
        inner = '<rect x="14" y="6" width="52" height="18" rx="9" fill="#16a34a"/><text x="40" y="15.5" fill="#ffffff" font-size="10" font-weight="800" text-anchor="middle" dominant-baseline="central">✓ OK</text>';
        break;
      case 'minimal':
        inner = '<circle cx="24" cy="15" r="8" fill="#ffffff" stroke="#16a34a" stroke-width="2"/><path d="M 20 15.5 L 23 18.5 L 28 12.5" fill="none" stroke="#16a34a" stroke-width="2" stroke-linecap="round"/><text x="46" y="15.5" fill="#16a34a" font-size="11" font-weight="800" text-anchor="middle" dominant-baseline="central">OK</text>';
        break;
      default:
        inner = '<circle cx="40" cy="15" r="11" fill="#16a34a" stroke="#ffffff" stroke-width="1.6"/><path d="M 34 15.5 L 38.5 20 L 46 11" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>';
        break;
    }
  } else if (kind === 'dimension') {
    switch (skin) {
      case 'dashed':
        inner = '<line x1="10" y1="8" x2="10" y2="22" stroke="currentColor" stroke-width="2"/><line x1="70" y1="8" x2="70" y2="22" stroke="currentColor" stroke-width="2"/><line x1="10" y1="15" x2="70" y2="15" stroke="currentColor" stroke-width="2" stroke-dasharray="4 3"/><text x="40" y="10" fill="currentColor" font-size="9" font-weight="700" text-anchor="middle">120px</text>';
        break;
      case 'blueprint':
        inner = '<line x1="10" y1="8" x2="10" y2="22" stroke="currentColor" stroke-width="2"/><line x1="70" y1="8" x2="70" y2="22" stroke="currentColor" stroke-width="2"/><line x1="10" y1="15" x2="70" y2="15" stroke="currentColor" stroke-width="2"/><rect x="24" y="8" width="32" height="14" rx="2" fill="#0f172a" stroke="currentColor" stroke-width="1.3"/><text x="40" y="15.5" fill="currentColor" font-size="8.5" font-weight="700" text-anchor="middle" dominant-baseline="central">120px</text>';
        break;
      default:
        inner = '<line x1="10" y1="8" x2="10" y2="22" stroke="currentColor" stroke-width="2"/><line x1="70" y1="8" x2="70" y2="22" stroke="currentColor" stroke-width="2"/><line x1="10" y1="15" x2="70" y2="15" stroke="currentColor" stroke-width="2"/><rect x="24" y="8" width="32" height="14" rx="3" fill="currentColor"/><text x="40" y="15.5" fill="#ffffff" font-size="8.5" font-weight="700" text-anchor="middle" dominant-baseline="central">120px</text>';
        break;
    }
  }

  return `<svg viewBox="0 0 80 30" aria-hidden="true">${inner}</svg>`;
}

function escapeText(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]!));
}

function lineDashAttr(lineStyle?: string): string {
  if (lineStyle === 'dashed') return ' stroke-dasharray="5 3"';
  if (lineStyle === 'dotted') return ' stroke-dasharray="2 3"';
  return '';
}

function shapeFillAttr(fillStyle: string | undefined, color: string): string {
  if (fillStyle === 'solid') return `fill="${color}" fill-opacity="0.35"`;
  if (fillStyle === 'none') return 'fill="none"';
  return `fill="${color}" fill-opacity="0.16"`;
}

export function renderAnnotationThumbnailSvg(
  annotation: Annotation,
  uid: string = 'thumb',
  themeId?: ThemeId
): string {
  const style: SemanticStyle = annotation.style ?? 'primary';
  const palette = themeId ? getThemeColors(themeId) : STYLE_COLORS;
  const color = palette[style] ?? STYLE_COLORS.primary;

  if (annotation.type === 'arrow' || annotation.type === 'bezier-arrow') {
    const skin: ArrowSkin = annotation.arrow_skin ?? 'classic';
    const option = ARROW_SKIN_OPTIONS.find((item) => item.id === skin) ?? ARROW_SKIN_OPTIONS[0];
    const patternId = `layer-thumb-hatch-${skin}-${uid}`;
    if (annotation.type === 'bezier-arrow' && skin === 'classic') {
      const dash = lineDashAttr(annotation.line_style);
      const head =
        annotation.arrowhead === 'open'
          ? '<path d="M 56 6 L 72 15 L 56 24" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>'
          : '<path d="M 56 6 L 74 15 L 56 24 Z" fill="currentColor"/>';
      return `<svg class="layer-thumb-svg" viewBox="0 0 80 30" style="color:${color}" aria-hidden="true"><path d="M 7 24 Q 36 2 62 15" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"${dash}/>${head}</svg>`;
    }
    return `<svg class="layer-thumb-svg" viewBox="0 0 80 30" style="color:${color}" aria-hidden="true">${option.renderInner(patternId)}</svg>`;
  }

  if (annotation.type === 'rect' || annotation.type === 'rounded-rect') {
    const rx = annotation.type === 'rounded-rect' ? 6 : Math.min(8, Math.max(0, annotation.rx ?? 0) * 0.4);
    const dash = lineDashAttr(annotation.line_style);
    const fill = shapeFillAttr(annotation.fill_style, color);
    return `<svg class="layer-thumb-svg" viewBox="0 0 40 26" aria-hidden="true"><rect x="4" y="4" width="32" height="18" rx="${rx.toFixed(1)}" ${fill} stroke="${color}" stroke-width="2.6"${dash}/></svg>`;
  }

  if (annotation.type === 'circle') {
    const dash = lineDashAttr(annotation.line_style);
    const fill = shapeFillAttr(annotation.fill_style, color);
    return `<svg class="layer-thumb-svg" viewBox="0 0 40 26" aria-hidden="true"><ellipse cx="20" cy="13" rx="14" ry="9" ${fill} stroke="${color}" stroke-width="2.6"${dash}/></svg>`;
  }

  if (annotation.type === 'badge' || annotation.type === 'step-arrow') {
    const step = escapeText(String(annotation.step ?? 1).slice(0, 2));
    const arrowLine =
      annotation.type === 'step-arrow' || (annotation.type === 'badge' && annotation.arrow)
        ? `<path d="M 27 13 H 36 M 32 9 L 37 13 L 32 17" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`
        : '';
    return `<svg class="layer-thumb-svg" viewBox="0 0 40 26" aria-hidden="true"><circle cx="15" cy="13" r="10" fill="${color}"/><text x="15" y="13.5" fill="#ffffff" font-size="11" font-weight="700" text-anchor="middle" dominant-baseline="central">${step}</text>${arrowLine}</svg>`;
  }

  if (annotation.type === 'callout') {
    return `<svg class="layer-thumb-svg" viewBox="0 0 40 26" aria-hidden="true"><path d="M 5 5 H 35 V 17 H 18 L 11 23 V 17 H 5 Z" fill="${color}" fill-opacity="0.18" stroke="${color}" stroke-width="2.2" stroke-linejoin="round"/><line x1="10" y1="11" x2="29" y2="11" stroke="${color}" stroke-width="2" stroke-linecap="round"/></svg>`;
  }

  if (annotation.type === 'step-callout') {
    const step = escapeText(String(annotation.step ?? 1).slice(0, 2));
    return `<svg class="layer-thumb-svg" viewBox="0 0 40 26" aria-hidden="true"><rect x="8" y="4" width="28" height="16" rx="4" fill="${color}" fill-opacity="0.18" stroke="${color}" stroke-width="2"/><circle cx="11" cy="12" r="7" fill="${color}"/><text x="11" y="12.5" fill="#ffffff" font-size="9" font-weight="700" text-anchor="middle" dominant-baseline="central">${step}</text><line x1="21" y1="12" x2="32" y2="12" stroke="${color}" stroke-width="2" stroke-linecap="round"/></svg>`;
  }

  if (annotation.type === 'magnifier') {
    return `<svg class="layer-thumb-svg" viewBox="0 0 40 26" aria-hidden="true"><circle cx="18" cy="12" r="8" fill="${color}" fill-opacity="0.16" stroke="${color}" stroke-width="2.4"/><line x1="24" y1="17" x2="32" y2="23" stroke="${color}" stroke-width="3" stroke-linecap="round"/></svg>`;
  }

  if (annotation.type === 'keycap') {
    return `<svg class="layer-thumb-svg" viewBox="0 0 40 26" aria-hidden="true"><rect x="4" y="6" width="32" height="15" rx="4" fill="#f8fafc" stroke="${color}" stroke-width="2"/><text x="20" y="14" fill="#0f172a" font-size="9" font-weight="700" text-anchor="middle" dominant-baseline="central">Ctrl</text></svg>`;
  }

  if (annotation.type === 'action-icon') {
    return `<svg class="layer-thumb-svg" viewBox="0 0 40 26" aria-hidden="true"><rect x="13" y="3" width="14" height="20" rx="6" fill="#f8fafc" stroke="${color}" stroke-width="2"/><path d="M 20 3 H 17 Q 13 3 13 7 V 11 H 20 Z" fill="${color}"/></svg>`;
  }

  if (annotation.type === 'status') {
    const c = annotation.kind === 'ng' ? '#dc2626' : annotation.kind === 'warning' ? '#d97706' : annotation.kind === 'tip' ? '#0284c7' : '#16a34a';
    return `<svg class="layer-thumb-svg" viewBox="0 0 40 26" aria-hidden="true"><circle cx="20" cy="13" r="9.5" fill="${c}"/><path d="M 15.5 13.5 L 18.8 16.8 L 25 10" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }

  if (annotation.type === 'dimension') {
    return `<svg class="layer-thumb-svg" viewBox="0 0 40 26" aria-hidden="true"><line x1="5" y1="7" x2="5" y2="19" stroke="${color}" stroke-width="2.2"/><line x1="35" y1="7" x2="35" y2="19" stroke="${color}" stroke-width="2.2"/><line x1="5" y1="13" x2="35" y2="13" stroke="${color}" stroke-width="2.2"/></svg>`;
  }

  if (annotation.type === 'label') {
    return `<svg class="layer-thumb-svg" viewBox="0 0 40 26" aria-hidden="true"><rect x="4" y="5" width="32" height="16" rx="4" fill="${color}" fill-opacity="0.18" stroke="${color}" stroke-width="2"/><text x="20" y="13.5" fill="${color}" font-size="11" font-weight="700" text-anchor="middle" dominant-baseline="central">Aa</text></svg>`;
  }

  if (annotation.type === 'text') {
    return `<svg class="layer-thumb-svg" viewBox="0 0 40 26" aria-hidden="true"><text x="20" y="14" fill="${color}" font-size="16" font-weight="800" text-anchor="middle" dominant-baseline="central">T</text><line x1="9" y1="22" x2="31" y2="22" stroke="${color}" stroke-width="2" stroke-linecap="round"/></svg>`;
  }

  if (annotation.type === 'mosaic') {
    return '<svg class="layer-thumb-svg" viewBox="0 0 40 26" aria-hidden="true"><rect x="4" y="3" width="32" height="20" rx="2" fill="#334155"/><rect x="6" y="5" width="7" height="8" fill="#94a3b8"/><rect x="13" y="13" width="7" height="8" fill="#cbd5e1"/><rect x="20" y="5" width="7" height="8" fill="#64748b"/><rect x="27" y="13" width="7" height="8" fill="#94a3b8"/></svg>';
  }

  if (annotation.type === 'spotlight') {
    return '<svg class="layer-thumb-svg" viewBox="0 0 40 26" aria-hidden="true"><rect x="3" y="3" width="34" height="20" rx="3" fill="#0f172a" stroke="#64748b" stroke-width="1.5"/><rect x="12" y="7" width="16" height="12" rx="2" fill="#f8fafc" fill-opacity="0.9"/></svg>';
  }

  if (annotation.type === 'pin') {
    return `<svg class="layer-thumb-svg" viewBox="0 0 40 26" aria-hidden="true"><path d="M 20 24 C 20 24 28 15 28 10 A 8 8 0 1 0 12 10 C 12 15 20 24 20 24 Z" fill="${color}"/><circle cx="20" cy="10" r="3" fill="#ffffff"/></svg>`;
  }

  if (annotation.type === 'bullseye') {
    return `<svg class="layer-thumb-svg" viewBox="0 0 40 26" aria-hidden="true"><circle cx="20" cy="13" r="9.5" fill="none" stroke="${color}" stroke-width="2.2"/><circle cx="20" cy="13" r="5" fill="none" stroke="${color}" stroke-width="2"/><circle cx="20" cy="13" r="2" fill="${color}"/></svg>`;
  }

  // divider or fallback
  return `<svg class="layer-thumb-svg" viewBox="0 0 40 26" aria-hidden="true"><line x1="4" y1="13" x2="36" y2="13" stroke="${color}" stroke-width="3" stroke-linecap="round"/></svg>`;
}
