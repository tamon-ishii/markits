import type {
  Annotation,
  BadgeSkin,
  CalloutSkin,
  DimensionSkin,
  GestureAction,
  KeycapSkin,
  LabelSkin,
  MagnifierShape,
  MosaicSkin,
  SemanticStyle,
  ShapeSkin,
  SpotlightSkin,
  StatusKind,
  StatusSkin,
  TextAlign,
  TextSkin,
  ThemeId,
} from './types';
import type { DrawableTool, ToolStyleDefaults } from './tool-defaults';

export interface SkinOption<T extends string = string> {
  id: T;
  label: string;
}

export const SHAPE_SKIN_OPTIONS: readonly SkinOption<ShapeSkin>[] = [
  { id: 'classic', label: '標準' },
  { id: 'sketch', label: '手描き風' },
  { id: 'double', label: '二重枠' },
  { id: 'bracket', label: '四隅枠' },
  { id: 'marker', label: 'マーカー' },
  { id: 'neon', label: 'ネオン' },
  { id: 'tape', label: 'テープ風' },
  { id: 'stamp', label: 'スタンプ' },
  { id: 'hatched', label: '斜線塗り' },
];

export const CALLOUT_SKIN_OPTIONS: readonly SkinOption<CalloutSkin>[] = [
  { id: 'classic', label: '標準' },
  { id: 'sketch', label: '手描き風' },
  { id: 'speech', label: '吹き出し' },
  { id: 'cloud', label: '雲型' },
  { id: 'sticky', label: '付箋' },
  { id: 'pill', label: 'カプセル' },
  { id: 'cyber', label: 'サイバー' },
  { id: 'minimal', label: '下線のみ' },
];

export const LABEL_SKIN_OPTIONS: readonly SkinOption<LabelSkin>[] = [
  { id: 'classic', label: '標準' },
  { id: 'sketch', label: '手描き風' },
  { id: 'pill', label: 'カプセル' },
  { id: 'tag', label: '荷札タグ' },
  { id: 'ribbon', label: 'リボン' },
  { id: 'sticky', label: '付箋' },
  { id: 'outlined', label: '白抜き枠' },
  { id: 'cyber', label: 'サイバー' },
];

export const TEXT_SKIN_OPTIONS: readonly SkinOption<TextSkin>[] = [
  { id: 'plain', label: 'プレーン' },
  { id: 'heading', label: '見出し' },
  { id: 'marker', label: '蛍光マーカー' },
  { id: 'underline', label: '手描き下線' },
  { id: 'box', label: '標準枠' },
  { id: 'sketch-box', label: '手描き枠' },
  { id: 'pill', label: 'カプセル' },
  { id: 'tag', label: '荷札タグ' },
  { id: 'ribbon', label: 'リボン' },
  { id: 'sticky', label: '付箋' },
  { id: 'outlined', label: '白抜き枠' },
  { id: 'cyber', label: 'サイバー' },
  { id: 'stamp', label: 'スタンプ' },
  { id: 'sticker', label: 'ステッカー' },
  { id: 'neon', label: 'ネオン' },
];

export const TEXT_ALIGN_OPTIONS: readonly SkinOption<TextAlign>[] = [
  { id: 'left', label: '左揃え' },
  { id: 'center', label: '中央揃え' },
  { id: 'right', label: '右揃え' },
];

export const BADGE_SKIN_OPTIONS: readonly SkinOption<BadgeSkin>[] = [
  { id: 'classic', label: '標準丸' },
  { id: 'sketch', label: '手描き丸' },
  { id: 'ring', label: 'リング' },
  { id: 'square', label: 'スクエア' },
  { id: 'hexagon', label: '六角形' },
  { id: 'diamond', label: 'ひし形' },
  { id: 'ribbon', label: 'しおり' },
  { id: 'double-ring', label: '二重丸' },
];

export const MOSAIC_SKIN_OPTIONS: readonly SkinOption<MosaicSkin>[] = [
  { id: 'pixel', label: 'ピクセル' },
  { id: 'blur', label: 'ぼかし' },
  { id: 'solid', label: '黒塗り' },
  { id: 'frosted', label: 'すりガラス' },
  { id: 'hatched', label: '斜線隠し' },
  { id: 'dots', label: 'ドット' },
];

export const SPOTLIGHT_SKIN_OPTIONS: readonly SkinOption<SpotlightSkin>[] = [
  { id: 'classic', label: '標準' },
  { id: 'glow', label: '発光枠' },
  { id: 'dashed-frame', label: '白破線枠' },
  { id: 'bracket-frame', label: 'ファインダー' },
  { id: 'vignette', label: 'ビネット' },
  { id: 'warm', label: '暖色暗転' },
];

export const MAGNIFIER_SHAPE_OPTIONS: readonly SkinOption<MagnifierShape>[] = [
  { id: 'circle', label: '丸レンズ' },
  { id: 'rounded-rect', label: '角丸レンズ' },
];

export const KEYCAP_SKIN_OPTIONS: readonly SkinOption<KeycapSkin>[] = [
  { id: 'classic', label: 'ライト立体' },
  { id: 'dark', label: 'ダーク立体' },
  { id: 'sketch', label: '手描き風' },
  { id: 'flat', label: 'フラット' },
  { id: 'cyber', label: 'サイバー' },
];

export const GESTURE_ACTION_OPTIONS: readonly SkinOption<GestureAction>[] = [
  { id: 'left-click', label: '左クリック' },
  { id: 'right-click', label: '右クリック' },
  { id: 'double-click', label: 'ダブルクリック' },
  { id: 'drag', label: 'ドラッグ' },
  { id: 'scroll', label: 'スクロール' },
];

export const STATUS_KIND_OPTIONS: readonly SkinOption<StatusKind>[] = [
  { id: 'ok', label: 'OK (推奨)' },
  { id: 'ng', label: 'NG (禁止)' },
  { id: 'warning', label: '注意' },
  { id: 'tip', label: 'ヒント' },
];

export const STATUS_SKIN_OPTIONS: readonly SkinOption<StatusSkin>[] = [
  { id: 'badge', label: 'バッジ' },
  { id: 'stamp', label: 'スタンプ' },
  { id: 'pill', label: 'ピル' },
  { id: 'minimal', label: 'ミニマル' },
];

export const DIMENSION_SKIN_OPTIONS: readonly SkinOption<DimensionSkin>[] = [
  { id: 'classic', label: '標準' },
  { id: 'dashed', label: '破線ガイド' },
  { id: 'blueprint', label: '設計図' },
];

export interface ThemePreset {
  id: ThemeId;
  label: string;
  description: string;
  colors: Record<SemanticStyle, string>;
  swatches: [string, string, string, string];
  toolDefaults: Record<DrawableTool, ToolStyleDefaults>;
}

const STANDARD_DEFAULTS: Record<DrawableTool, ToolStyleDefaults> = {
  arrow: {
    style: 'primary',
    arrow_skin: 'classic',
    line_style: 'solid',
    arrowhead: 'filled',
    stroke_width: 6,
    shadow: true,
    outline: false,
    outline_color: '#ffffff',
    outline_width: 2,
    has_text: false,
    box: true,
    text_placement: 'middle',
  },
  'bezier-arrow': {
    style: 'primary',
    arrow_skin: 'classic',
    line_style: 'solid',
    arrowhead: 'filled',
    stroke_width: 6,
    shadow: true,
    outline: false,
    outline_color: '#ffffff',
    outline_width: 2,
    has_text: false,
    box: true,
    text_placement: 'middle',
  },
  callout: {
    style: 'warning',
    skin: 'classic',
    target_box: true,
    target_skin: 'classic',
    shadow: true,
    outline: false,
    outline_color: '#ffffff',
    outline_width: 2,
  },
  'step-callout': {
    style: 'step',
    skin: 'classic',
    badge_skin: 'classic',
    target_box: true,
    target_skin: 'classic',
    shadow: true,
    outline: false,
    outline_color: '#ffffff',
    outline_width: 2,
  },
  magnifier: {
    style: 'primary',
    shape: 'circle',
    zoom: 2.2,
    radius: 60,
    shadow: true,
    outline: true,
    outline_color: '#ffffff',
    outline_width: 2.5,
  },
  keycap: {
    style: 'primary',
    skin: 'classic',
    font_size: 14,
    shadow: true,
  },
  'action-icon': {
    style: 'danger',
    action: 'left-click',
    size: 36,
    shadow: true,
  },
  status: {
    style: 'primary',
    kind: 'ok',
    skin: 'badge',
    size: 32,
    shadow: true,
  },
  dimension: {
    style: 'info',
    skin: 'classic',
    shadow: false,
  },
  label: {
    style: 'info',
    skin: 'classic',
    box: true,
    shadow: true,
    outline: false,
    outline_color: '#ffffff',
    outline_width: 2,
  },
  text: {
    style: 'danger',
    skin: 'plain',
    align: 'left',
    font_size: 20,
    shadow: true,
    outline: true,
    outline_color: '#ffffff',
    outline_width: 2.2,
  },
  badge: {
    style: 'step',
    skin: 'classic',
    stroke_width: 2.5,
    arrow: false,
    target_box: true,
    target_skin: 'classic',
    shadow: true,
    outline: false,
    outline_color: '#ffffff',
    outline_width: 2,
  },
  rect: {
    style: 'danger',
    skin: 'classic',
    line_style: 'solid',
    fill_style: 'light',
    stroke_width: 2.5,
    rx: 0,
    ry: 0,
    shadow: true,
    outline: false,
    outline_color: '#ffffff',
    outline_width: 2,
  },
  circle: {
    style: 'danger',
    skin: 'classic',
    line_style: 'solid',
    fill_style: 'light',
    stroke_width: 2.5,
    shadow: true,
    outline: false,
    outline_color: '#ffffff',
    outline_width: 2,
  },
  mosaic: {
    style: 'secondary',
    skin: 'pixel',
    rounded: false,
  },
  spotlight: {
    style: 'secondary',
    skin: 'classic',
  },
};

function mergeDefaults(
  overrides: Partial<Record<DrawableTool, Partial<ToolStyleDefaults>>>
): Record<DrawableTool, ToolStyleDefaults> {
  const result = {} as Record<DrawableTool, ToolStyleDefaults>;
  for (const tool of Object.keys(STANDARD_DEFAULTS) as DrawableTool[]) {
    result[tool] = { ...STANDARD_DEFAULTS[tool], ...(overrides[tool] ?? {}) };
  }
  return result;
}

export const THEME_PRESETS: readonly ThemePreset[] = [
  {
    id: 'standard',
    label: 'スタンダード',
    description: '現行標準のくっきりビビッド配色',
    colors: {
      primary: '#2563eb',
      secondary: '#4b5563',
      warning: '#d97706',
      danger: '#dc2626',
      info: '#0284c7',
      step: '#7c3aed',
      pink: '#ea1a65',
    },
    swatches: ['#2563eb', '#dc2626', '#d97706', '#7c3aed'],
    toolDefaults: STANDARD_DEFAULTS,
  },
  {
    id: 'sketch',
    label: '手書きノート',
    description: 'フリーハンド手描き風と落ち着いたインク色',
    colors: {
      primary: '#1e3a8a',
      secondary: '#57534e',
      warning: '#ca8a04',
      danger: '#c2410c',
      info: '#15803d',
      step: '#6d28d9',
      pink: '#be185d',
    },
    swatches: ['#1e3a8a', '#c2410c', '#15803d', '#ca8a04'],
    toolDefaults: mergeDefaults({
      arrow: { arrow_skin: 'sketch', shadow: false, stroke_width: 6 },
      'bezier-arrow': { arrow_skin: 'sketch', shadow: false, stroke_width: 6 },
      callout: { skin: 'sketch', target_skin: 'sketch', shadow: false },
      'step-callout': { skin: 'sketch', badge_skin: 'sketch', target_skin: 'sketch', shadow: false },
      keycap: { skin: 'sketch', shadow: false },
      label: { skin: 'sketch', shadow: false },
      text: { skin: 'underline', shadow: false, outline: false },
      badge: { skin: 'sketch', target_skin: 'sketch', shadow: false },
      rect: { skin: 'sketch', fill_style: 'none', shadow: false, stroke_width: 2.5 },
      circle: { skin: 'sketch', fill_style: 'none', shadow: false, stroke_width: 2.5 },
      mosaic: { skin: 'hatched' },
      spotlight: { skin: 'warm' },
    }),
  },
  {
    id: 'pop',
    label: 'ポップ・SNS',
    description: '鮮やかな原色＋白フチ強調のコミック調',
    colors: {
      primary: '#0066ff',
      secondary: '#1f2937',
      warning: '#ff9900',
      danger: '#ff1f4b',
      info: '#00b894',
      step: '#8b5cf6',
      pink: '#ff2e97',
    },
    swatches: ['#ff1f4b', '#0066ff', '#ff9900', '#ff2e97'],
    toolDefaults: mergeDefaults({
      arrow: { style: 'pink', arrow_skin: 'fat', stroke_width: 6, outline: true, outline_width: 2.5, shadow: true },
      'bezier-arrow': { style: 'pink', arrow_skin: 'bold', stroke_width: 6, outline: true, outline_width: 2.5, shadow: true },
      callout: { style: 'warning', skin: 'cloud', target_skin: 'classic', outline: true, shadow: true },
      'step-callout': { style: 'pink', skin: 'cloud', badge_skin: 'classic', target_skin: 'classic', outline: true, shadow: true },
      keycap: { style: 'pink', skin: 'flat', shadow: true },
      label: { style: 'pink', skin: 'pill', outline: true, outline_width: 2.5, shadow: true },
      text: { style: 'danger', skin: 'sticker', font_size: 24, outline: true, outline_width: 3, shadow: true },
      badge: { style: 'danger', skin: 'classic', target_skin: 'classic', outline: true, outline_width: 2.5, shadow: true },
      rect: { style: 'pink', skin: 'classic', stroke_width: 4, rx: 10, ry: 10, outline: true, outline_width: 2.5 },
      circle: { style: 'pink', skin: 'classic', stroke_width: 4, outline: true, outline_width: 2.5 },
      mosaic: { skin: 'dots' },
      spotlight: { style: 'pink', skin: 'glow' },
    }),
  },
  {
    id: 'minimal',
    label: 'ミニマル',
    description: 'モノトーン＋差し色の洗練された細線スタイル',
    colors: {
      primary: '#18181b',
      secondary: '#71717a',
      warning: '#b45309',
      danger: '#e11d48',
      info: '#334155',
      step: '#0f172a',
      pink: '#c2410c',
    },
    swatches: ['#18181b', '#71717a', '#e11d48', '#b45309'],
    toolDefaults: mergeDefaults({
      arrow: { style: 'primary', arrow_skin: 'classic', stroke_width: 6, arrowhead: 'open', shadow: false },
      'bezier-arrow': { style: 'primary', arrow_skin: 'classic', stroke_width: 6, arrowhead: 'open', shadow: false },
      callout: { style: 'primary', skin: 'minimal', target_box: false, target_skin: 'bracket', shadow: false },
      'step-callout': { style: 'primary', skin: 'minimal', badge_skin: 'ring', target_skin: 'bracket', shadow: false },
      keycap: { style: 'primary', skin: 'dark', shadow: false },
      label: { style: 'primary', skin: 'outlined', shadow: false },
      text: { style: 'primary', skin: 'plain', font_size: 18, shadow: false, outline: false },
      badge: { style: 'primary', skin: 'ring', target_skin: 'bracket', shadow: false },
      rect: { style: 'danger', skin: 'bracket', fill_style: 'none', stroke_width: 2, shadow: false },
      circle: { style: 'danger', skin: 'bracket', fill_style: 'none', stroke_width: 2, shadow: false },
      mosaic: { skin: 'solid' },
      spotlight: { style: 'primary', skin: 'bracket-frame' },
    }),
  },
  {
    id: 'manual',
    label: '業務マニュアル',
    description: '視認性重視の落ち着いた手順書スタイル',
    colors: {
      primary: '#1d4ed8',
      secondary: '#334155',
      warning: '#ea580c',
      danger: '#b91c1c',
      info: '#0369a1',
      step: '#0f766e',
      pink: '#db2777',
    },
    swatches: ['#1d4ed8', '#0f766e', '#ea580c', '#b91c1c'],
    toolDefaults: mergeDefaults({
      arrow: { style: 'primary', arrow_skin: 'classic', stroke_width: 6, shadow: true },
      'bezier-arrow': { style: 'primary', arrow_skin: 'classic', stroke_width: 6, shadow: true },
      callout: { style: 'primary', skin: 'classic', target_box: true, target_skin: 'classic', shadow: true },
      label: { style: 'info', skin: 'classic', shadow: true },
      text: { style: 'primary', skin: 'heading', font_size: 20, shadow: false, outline: true },
      badge: { style: 'step', skin: 'classic', target_skin: 'classic', outline: true, outline_width: 2, shadow: true },
      rect: { style: 'danger', skin: 'classic', rx: 6, ry: 6, fill_style: 'light', stroke_width: 2.5 },
      circle: { style: 'danger', skin: 'classic', fill_style: 'light', stroke_width: 2.5 },
      mosaic: { skin: 'pixel' },
      spotlight: { style: 'primary', skin: 'classic' },
    }),
  },
  {
    id: 'pastel',
    label: 'パステル',
    description: 'やわらかいパステル配色と丸みデザイン',
    colors: {
      primary: '#60a5fa',
      secondary: '#94a3b8',
      warning: '#fbbf24',
      danger: '#fb7185',
      info: '#34d399',
      step: '#a78bfa',
      pink: '#f472b6',
    },
    swatches: ['#f472b6', '#60a5fa', '#34d399', '#fbbf24'],
    toolDefaults: mergeDefaults({
      arrow: { style: 'pink', arrow_skin: 'fat', stroke_width: 6, shadow: true },
      'bezier-arrow': { style: 'pink', arrow_skin: 'fat', stroke_width: 6, shadow: true },
      callout: { style: 'pink', skin: 'pill', target_box: false, target_skin: 'classic', shadow: true },
      label: { style: 'info', skin: 'pill', shadow: true },
      text: { style: 'pink', skin: 'plain', font_size: 20, outline: true, outline_width: 2.5, shadow: false },
      badge: { style: 'step', skin: 'double-ring', target_skin: 'classic', shadow: true },
      rect: { style: 'danger', skin: 'classic', rx: 14, ry: 14, fill_style: 'light', stroke_width: 3 },
      circle: { style: 'danger', skin: 'classic', fill_style: 'light', stroke_width: 3 },
      mosaic: { skin: 'frosted' },
      spotlight: { style: 'pink', skin: 'vignette' },
    }),
  },
  {
    id: 'cyber',
    label: 'サイバー・ネオン',
    description: 'ダーク画面で映える蛍光ネオンと鋭角デザイン',
    colors: {
      primary: '#00f0ff',
      secondary: '#94a3b8',
      warning: '#facc15',
      danger: '#ff2a6d',
      info: '#39ff14',
      step: '#c084fc',
      pink: '#ff00e5',
    },
    swatches: ['#00f0ff', '#ff2a6d', '#39ff14', '#ff00e5'],
    toolDefaults: mergeDefaults({
      arrow: { style: 'primary', arrow_skin: 'double', stroke_width: 6, shadow: false },
      'bezier-arrow': { style: 'primary', arrow_skin: 'bold', stroke_width: 6, shadow: false },
      callout: { style: 'primary', skin: 'cyber', target_skin: 'neon', shadow: false },
      'step-callout': { style: 'primary', skin: 'cyber', badge_skin: 'hexagon', target_skin: 'neon', shadow: false },
      keycap: { style: 'primary', skin: 'cyber', shadow: false },
      label: { style: 'primary', skin: 'cyber', shadow: false },
      text: { style: 'primary', skin: 'neon', font_size: 22, shadow: false, outline: false },
      badge: { style: 'danger', skin: 'hexagon', target_skin: 'neon', shadow: false },
      rect: { style: 'primary', skin: 'neon', fill_style: 'none', stroke_width: 2.5, shadow: false },
      circle: { style: 'danger', skin: 'neon', fill_style: 'none', stroke_width: 2.5, shadow: false },
      mosaic: { skin: 'frosted' },
      spotlight: { style: 'primary', skin: 'glow' },
    }),
  },
  {
    id: 'retro',
    label: 'レトロ・印刷',
    description: 'クラシックな印刷インク色・二重枠・明朝体',
    colors: {
      primary: '#1e4d6b',
      secondary: '#6b5b4d',
      warning: '#c68b2c',
      danger: '#9e2a2b',
      info: '#2d6a4f',
      step: '#5c415d',
      pink: '#a44a64',
    },
    swatches: ['#9e2a2b', '#1e4d6b', '#2d6a4f', '#c68b2c'],
    toolDefaults: mergeDefaults({
      arrow: { style: 'danger', arrow_skin: 'feathered', stroke_width: 6, shadow: false },
      'bezier-arrow': { style: 'danger', arrow_skin: 'feathered', stroke_width: 6, shadow: false },
      callout: { style: 'primary', skin: 'speech', target_skin: 'double', shadow: false },
      label: { style: 'danger', skin: 'ribbon', shadow: false },
      text: { style: 'danger', skin: 'stamp', font_size: 20, shadow: false, outline: false },
      badge: { style: 'warning', skin: 'double-ring', target_skin: 'double', shadow: false },
      rect: { style: 'danger', skin: 'double', fill_style: 'none', stroke_width: 2.5, shadow: false },
      circle: { style: 'danger', skin: 'stamp', fill_style: 'none', stroke_width: 2.5, shadow: false },
      mosaic: { skin: 'hatched' },
      spotlight: { style: 'warning', skin: 'warm' },
    }),
  },
  {
    id: 'blueprint',
    label: '設計図・テック',
    description: '図面シアン配色・等幅フォント・L字矢印',
    colors: {
      primary: '#38bdf8',
      secondary: '#cbd5e1',
      warning: '#fbbf24',
      danger: '#f87171',
      info: '#22d3ee',
      step: '#818cf8',
      pink: '#f472b6',
    },
    swatches: ['#38bdf8', '#22d3ee', '#fbbf24', '#818cf8'],
    toolDefaults: mergeDefaults({
      arrow: { style: 'primary', arrow_skin: 'elbow', stroke_width: 6, shadow: false },
      'bezier-arrow': { style: 'primary', arrow_skin: 'classic', line_style: 'dashed', stroke_width: 6, shadow: false },
      callout: { style: 'info', skin: 'cyber', target_skin: 'bracket', shadow: false },
      dimension: { style: 'primary', skin: 'blueprint', shadow: false },
      label: { style: 'primary', skin: 'outlined', shadow: false },
      text: { style: 'primary', skin: 'heading', font_size: 18, shadow: false, outline: false },
      badge: { style: 'step', skin: 'square', target_skin: 'bracket', shadow: false },
      rect: { style: 'primary', skin: 'bracket', line_style: 'dashed', fill_style: 'none', stroke_width: 2, shadow: false },
      circle: { style: 'info', skin: 'bracket', line_style: 'dashed', fill_style: 'none', stroke_width: 2, shadow: false },
      mosaic: { skin: 'hatched' },
      spotlight: { style: 'primary', skin: 'dashed-frame' },
    }),
  },
  {
    id: 'highlighter',
    label: '蛍光ペン・添削',
    description: '蛍光マーカー塗り・付箋・筆かすれ矢印',
    colors: {
      primary: '#0ea5e9',
      secondary: '#64748b',
      warning: '#eab308',
      danger: '#f97316',
      info: '#22c55e',
      step: '#a855f7',
      pink: '#ec4899',
    },
    swatches: ['#eab308', '#ec4899', '#22c55e', '#0ea5e9'],
    toolDefaults: mergeDefaults({
      arrow: { style: 'pink', arrow_skin: 'brush', stroke_width: 6, shadow: false },
      'bezier-arrow': { style: 'pink', arrow_skin: 'brush', stroke_width: 6, shadow: false },
      callout: { style: 'warning', skin: 'sticky', target_skin: 'marker', shadow: true },
      label: { style: 'warning', skin: 'sticky', shadow: true },
      text: { style: 'warning', skin: 'marker', font_size: 20, shadow: false, outline: false },
      badge: { style: 'pink', skin: 'sketch', target_skin: 'marker', shadow: false },
      rect: { style: 'warning', skin: 'marker', fill_style: 'light', stroke_width: 3, shadow: false },
      circle: { style: 'pink', skin: 'marker', fill_style: 'none', stroke_width: 3, shadow: false },
      mosaic: { skin: 'blur' },
      spotlight: { style: 'warning', skin: 'warm' },
    }),
  },
];

export const THEME_IDS: readonly ThemeId[] = THEME_PRESETS.map((t) => t.id);

export function isThemeId(value: string): value is ThemeId {
  return THEME_PRESETS.some((t) => t.id === value);
}

export function getThemePreset(id?: ThemeId): ThemePreset {
  return THEME_PRESETS.find((t) => t.id === id) ?? THEME_PRESETS[0];
}

export function getThemeColors(id?: ThemeId): Record<SemanticStyle, string> {
  return getThemePreset(id).colors;
}

export function getThemeToolDefaults(id?: ThemeId): Record<DrawableTool, ToolStyleDefaults> {
  const preset = getThemePreset(id);
  const copy = {} as Record<DrawableTool, ToolStyleDefaults>;
  for (const tool of Object.keys(preset.toolDefaults) as DrawableTool[]) {
    copy[tool] = { ...preset.toolDefaults[tool] };
  }
  return copy;
}

/**
 * Apply a theme's default style (color, skin, and decorative styling) to an existing annotation
 * while preserving its coordinates and text.
 */
export function applyThemeToAnnotation(
  annotation: Annotation,
  themeId: ThemeId,
  customDefaults?: Record<DrawableTool, ToolStyleDefaults>
): Annotation {
  const defaults = customDefaults ?? getThemePreset(themeId).toolDefaults;
  const next: any = { ...annotation };

  if (annotation.type === 'arrow' || annotation.type === 'bezier-arrow') {
    const d = defaults[annotation.type];
    if (d.style) next.style = d.style;
    next.arrow_skin = d.arrow_skin ?? 'classic';
    if (d.line_style) next.line_style = d.line_style;
    if (d.arrowhead) next.arrowhead = d.arrowhead;
    if (d.stroke_width !== undefined) next.stroke_width = d.stroke_width;
    if (d.shadow !== undefined) next.shadow = d.shadow;
    if (d.outline !== undefined) {
      next.outline = d.outline;
      if (d.outline) {
        if (d.outline_color) next.outline_color = d.outline_color;
        if (d.outline_width !== undefined) next.outline_width = d.outline_width;
      }
    }
  } else if (annotation.type === 'rect' || annotation.type === 'rounded-rect') {
    const d = defaults.rect;
    if (d.style) next.style = d.style;
    next.skin = d.skin ?? 'classic';
    if (d.line_style) next.line_style = d.line_style;
    if (d.fill_style) next.fill_style = d.fill_style;
    if (d.stroke_width !== undefined) next.stroke_width = d.stroke_width;
    if (d.shadow !== undefined) next.shadow = d.shadow;
    if (d.outline !== undefined) {
      next.outline = d.outline;
      if (d.outline) {
        if (d.outline_color) next.outline_color = d.outline_color;
        if (d.outline_width !== undefined) next.outline_width = d.outline_width;
      }
    }
    if (annotation.type === 'rect') {
      if (d.rx && d.rx > 0) {
        next.rx = d.rx;
        next.ry = d.ry && d.ry > 0 ? d.ry : d.rx;
      } else {
        delete next.rx;
        delete next.ry;
      }
    }
  } else if (annotation.type === 'circle') {
    const d = defaults.circle;
    if (d.style) next.style = d.style;
    next.skin = d.skin ?? 'classic';
    if (d.line_style) next.line_style = d.line_style;
    if (d.fill_style) next.fill_style = d.fill_style;
    if (d.stroke_width !== undefined) next.stroke_width = d.stroke_width;
    if (d.shadow !== undefined) next.shadow = d.shadow;
    if (d.outline !== undefined) {
      next.outline = d.outline;
      if (d.outline) {
        if (d.outline_color) next.outline_color = d.outline_color;
        if (d.outline_width !== undefined) next.outline_width = d.outline_width;
      }
    }
  } else if (annotation.type === 'callout') {
    const d = defaults.callout;
    if (d.style) next.style = d.style;
    next.skin = d.skin ?? 'classic';
    next.target_skin = d.target_skin ?? 'classic';
    if (d.shadow !== undefined) next.shadow = d.shadow;
    if (d.outline !== undefined) next.outline = d.outline;
  } else if (annotation.type === 'step-callout') {
    const d = defaults['step-callout'];
    if (d.style) next.style = d.style;
    next.skin = d.skin ?? 'classic';
    next.badge_skin = d.badge_skin ?? 'classic';
    next.target_skin = d.target_skin ?? 'classic';
    if (d.shadow !== undefined) next.shadow = d.shadow;
    if (d.outline !== undefined) next.outline = d.outline;
  } else if (annotation.type === 'magnifier') {
    const d = defaults.magnifier;
    if (d.style) next.style = d.style;
    if (d.shape) next.shape = d.shape;
    if (d.shadow !== undefined) next.shadow = d.shadow;
  } else if (annotation.type === 'keycap') {
    const d = defaults.keycap;
    if (d.style) next.style = d.style;
    if (d.skin) next.skin = d.skin;
    if (d.shadow !== undefined) next.shadow = d.shadow;
  } else if (annotation.type === 'action-icon') {
    const d = defaults['action-icon'];
    if (d.style) next.style = d.style;
    if (d.shadow !== undefined) next.shadow = d.shadow;
  } else if (annotation.type === 'status') {
    const d = defaults.status;
    if (d.skin) next.skin = d.skin;
    if (d.shadow !== undefined) next.shadow = d.shadow;
  } else if (annotation.type === 'dimension') {
    const d = defaults.dimension;
    if (d.style) next.style = d.style;
    if (d.skin) next.skin = d.skin;
    if (d.shadow !== undefined) next.shadow = d.shadow;
  } else if (annotation.type === 'label') {
    const d = defaults.label;
    if (d.style) next.style = d.style;
    next.skin = d.skin ?? 'classic';
    if (d.shadow !== undefined) next.shadow = d.shadow;
    if (d.outline !== undefined) next.outline = d.outline;
  } else if (annotation.type === 'text') {
    const d = defaults.text;
    if (d.style) next.style = d.style;
    next.skin = d.skin ?? 'plain';
    if (d.shadow !== undefined) next.shadow = d.shadow;
    if (d.outline !== undefined) {
      next.outline = d.outline;
      if (d.outline) {
        if (d.outline_color) next.outline_color = d.outline_color;
        if (d.outline_width !== undefined) next.outline_width = d.outline_width;
      }
    }
  } else if (annotation.type === 'badge') {
    const d = defaults.badge;
    if (d.style) next.style = d.style;
    next.skin = d.skin ?? 'classic';
    next.target_skin = d.target_skin ?? 'classic';
    if (d.shadow !== undefined) next.shadow = d.shadow;
    if (d.outline !== undefined) {
      next.outline = d.outline;
      if (d.outline) {
        if (d.outline_color) next.outline_color = d.outline_color;
        if (d.outline_width !== undefined) next.outline_width = d.outline_width;
      }
    }
  } else if (annotation.type === 'mosaic') {
    next.skin = defaults.mosaic.skin ?? 'pixel';
  } else if (annotation.type === 'spotlight') {
    if (defaults.spotlight.style) next.style = defaults.spotlight.style;
    next.skin = defaults.spotlight.skin ?? 'classic';
  }

  return next as Annotation;
}
