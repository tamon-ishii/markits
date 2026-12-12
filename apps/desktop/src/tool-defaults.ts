import type {
  Annotation,
  ArrowSkin,
  ArrowTextPlacement,
  GestureAction,
  MagnifierShape,
  SemanticStyle,
  StatusKind,
  TextAlign,
  ThemeId,
} from './types';
import { getThemeToolDefaults, isThemeId } from './themes.ts';

export type DrawableTool =
  | 'arrow'
  | 'bezier-arrow'
  | 'callout'
  | 'step-callout'
  | 'label'
  | 'text'
  | 'badge'
  | 'rect'
  | 'circle'
  | 'magnifier'
  | 'keycap'
  | 'action-icon'
  | 'status'
  | 'dimension'
  | 'mosaic'
  | 'spotlight';

export interface ToolStyleDefaults {
  style: SemanticStyle;
  skin?: string;
  badge_skin?: string;
  target_skin?: string;
  shape?: MagnifierShape;
  zoom?: number;
  radius?: number;
  action?: GestureAction;
  kind?: StatusKind;
  size?: number;
  align?: TextAlign;
  font_size?: number;
  stroke_width?: number;
  arrow_skin?: ArrowSkin;
  line_style?: 'solid' | 'dashed' | 'dotted';
  arrowhead?: 'filled' | 'open';
  fill_style?: 'none' | 'light' | 'solid';
  rx?: number;
  ry?: number;
  rounded?: boolean;
  shadow?: boolean;
  outline?: boolean;
  outline_color?: string;
  outline_width?: number;
  target_box?: boolean;
  arrow?: boolean;
  has_text?: boolean;
  box?: boolean;
  text_placement?: ArrowTextPlacement;
}

export const DRAWABLE_TOOL_LABELS: Record<DrawableTool, string> = {
  arrow: '矢印',
  'bezier-arrow': '曲線矢印',
  callout: 'コールアウト',
  'step-callout': '番号吹き出し',
  label: 'ラベル',
  text: 'テキスト',
  badge: '番号バッジ',
  rect: '矩形',
  circle: '円形',
  magnifier: '拡大鏡',
  keycap: 'キー',
  'action-icon': '操作アイコン',
  status: 'OK/NGスタンプ',
  dimension: '寸法ガイド',
  mosaic: 'モザイク',
  spotlight: 'スポットライト',
};

const STORAGE_KEY = 'markits.toolStyleDefaults.v1';
const THEME_STORAGE_KEY = 'markits.activeTheme.v1';

export function isDrawableTool(tool: string): tool is DrawableTool {
  return Object.prototype.hasOwnProperty.call(DRAWABLE_TOOL_LABELS, tool);
}

export function getDefaultToolStyles(themeId: ThemeId = 'standard'): Record<DrawableTool, ToolStyleDefaults> {
  return getThemeToolDefaults(themeId);
}

export function loadActiveTheme(storage?: Pick<Storage, 'getItem'> | null): ThemeId {
  if (!storage) return 'standard';
  try {
    const saved = storage.getItem(THEME_STORAGE_KEY);
    if (saved && isThemeId(saved)) return saved;
  } catch {
    // Ignore storage errors.
  }
  return 'standard';
}

export function saveActiveTheme(themeId: ThemeId, storage?: Pick<Storage, 'setItem'> | null): void {
  if (!storage) return;
  try {
    storage.setItem(THEME_STORAGE_KEY, themeId);
  } catch {
    // Ignore storage errors.
  }
}

export function loadToolDefaults(
  storage?: Pick<Storage, 'getItem'> | null,
  themeId?: ThemeId
): Record<DrawableTool, ToolStyleDefaults> {
  const base = getDefaultToolStyles(themeId ?? loadActiveTheme(storage));
  if (!storage) return base;
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return base;
    for (const tool of Object.keys(base) as DrawableTool[]) {
      const saved = parsed[tool];
      if (saved && typeof saved === 'object') {
        base[tool] = { ...base[tool], ...saved };
      }
    }
  } catch {
    // Ignore malformed persisted defaults and fall back cleanly.
  }
  return base;
}

export function saveToolDefaults(
  defaults: Record<DrawableTool, ToolStyleDefaults>,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(defaults));
  } catch {
    // Ignore storage quota / private-mode errors.
  }
}

export function applyToolDefaults<T extends Annotation>(annotation: T, defaults: ToolStyleDefaults): T {
  const target = annotation as any;
  if (annotation.type !== 'mosaic' && annotation.type !== 'spotlight') {
    target.style = defaults.style;
  }
  if (defaults.shadow !== undefined && annotation.type !== 'mosaic' && annotation.type !== 'spotlight') {
    target.shadow = defaults.shadow;
  }
  if (defaults.outline !== undefined && annotation.type !== 'mosaic' && annotation.type !== 'spotlight') {
    target.outline = defaults.outline;
    if (defaults.outline) {
      if (defaults.outline_color) target.outline_color = defaults.outline_color;
      if (defaults.outline_width !== undefined) target.outline_width = defaults.outline_width;
    }
  }

  if (annotation.type === 'arrow' || annotation.type === 'bezier-arrow') {
    if (defaults.arrow_skin) target.arrow_skin = defaults.arrow_skin;
    if (defaults.line_style) target.line_style = defaults.line_style;
    if (defaults.arrowhead) target.arrowhead = defaults.arrowhead;
    if (defaults.stroke_width !== undefined) target.stroke_width = defaults.stroke_width;
    if (defaults.has_text !== undefined) {
      target.has_text = defaults.has_text;
      if (defaults.has_text && !target.text) {
        target.text = 'クリック';
      }
    }
    if (defaults.box !== undefined) target.box = defaults.box;
    if (defaults.text_placement) target.text_placement = defaults.text_placement;
  } else if (annotation.type === 'rect' || annotation.type === 'circle') {
    if (defaults.skin) target.skin = defaults.skin;
    if (defaults.line_style) target.line_style = defaults.line_style;
    if (defaults.fill_style) target.fill_style = defaults.fill_style;
    if (defaults.stroke_width !== undefined) target.stroke_width = defaults.stroke_width;
    if (annotation.type === 'rect' && defaults.rx && defaults.rx > 0) {
      target.rx = defaults.rx;
      target.ry = defaults.ry && defaults.ry > 0 ? defaults.ry : defaults.rx;
    }
  } else if (annotation.type === 'callout') {
    if (defaults.skin) target.skin = defaults.skin;
    if (defaults.target_skin) target.target_skin = defaults.target_skin;
    if (defaults.target_box !== undefined) target.target_box = defaults.target_box;
  } else if (annotation.type === 'step-callout') {
    if (defaults.skin) target.skin = defaults.skin;
    if (defaults.badge_skin) target.badge_skin = defaults.badge_skin;
    if (defaults.target_skin) target.target_skin = defaults.target_skin;
    if (defaults.target_box !== undefined) target.target_box = defaults.target_box;
  } else if (annotation.type === 'magnifier') {
    if (defaults.shape) target.shape = defaults.shape;
    if (defaults.zoom !== undefined) target.zoom = defaults.zoom;
    if (defaults.radius !== undefined) target.radius = defaults.radius;
  } else if (annotation.type === 'keycap') {
    if (defaults.skin) target.skin = defaults.skin;
    if (defaults.font_size !== undefined) target.font_size = defaults.font_size;
  } else if (annotation.type === 'action-icon') {
    if (defaults.action) target.action = defaults.action;
    if (defaults.size !== undefined) target.size = defaults.size;
  } else if (annotation.type === 'status') {
    if (defaults.kind) target.kind = defaults.kind;
    if (defaults.skin) target.skin = defaults.skin;
    if (defaults.size !== undefined) target.size = defaults.size;
  } else if (annotation.type === 'dimension') {
    if (defaults.skin) target.skin = defaults.skin;
  } else if (annotation.type === 'label') {
    if (defaults.skin) target.skin = defaults.skin;
    if (defaults.box !== undefined) target.box = defaults.box;
  } else if (annotation.type === 'text') {
    if (defaults.skin) target.skin = defaults.skin;
    if (defaults.align) target.align = defaults.align;
    if (defaults.font_size !== undefined) target.font_size = defaults.font_size;
  } else if (annotation.type === 'badge') {
    if (defaults.skin) target.skin = defaults.skin;
    if (defaults.target_skin) target.target_skin = defaults.target_skin;
    if (defaults.stroke_width !== undefined) target.stroke_width = defaults.stroke_width;
    if (defaults.arrow !== undefined) target.arrow = defaults.arrow;
    if (defaults.target_box !== undefined) target.target_box = defaults.target_box;
  } else if (annotation.type === 'mosaic') {
    if (defaults.skin) target.skin = defaults.skin;
    if (defaults.rounded !== undefined) target.rounded = defaults.rounded;
  } else if (annotation.type === 'spotlight') {
    if (defaults.skin) target.skin = defaults.skin;
    if (defaults.style) target.style = defaults.style;
  }

  return annotation;
}
