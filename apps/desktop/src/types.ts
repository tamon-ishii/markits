export type SemanticStyle = 'primary' | 'secondary' | 'warning' | 'danger' | 'info' | 'step' | 'pink';
export type PositionHint = 'top' | 'bottom' | 'left' | 'right' | 'center' | 'auto';
export type ThemeId =
  | 'standard'
  | 'sketch'
  | 'pop'
  | 'minimal'
  | 'manual'
  | 'pastel'
  | 'cyber'
  | 'retro'
  | 'blueprint'
  | 'highlighter';

export type ShapeSkin =
  | 'classic'
  | 'sketch'
  | 'double'
  | 'bracket'
  | 'marker'
  | 'neon'
  | 'tape'
  | 'stamp'
  | 'hatched';

export type CalloutSkin =
  | 'classic'
  | 'sketch'
  | 'speech'
  | 'cloud'
  | 'sticky'
  | 'pill'
  | 'cyber'
  | 'minimal';

export type LabelSkin =
  | 'classic'
  | 'sketch'
  | 'pill'
  | 'tag'
  | 'ribbon'
  | 'sticky'
  | 'outlined'
  | 'cyber';

export type TextSkin =
  | 'plain'
  | 'heading'
  | 'marker'
  | 'underline'
  | 'box'
  | 'sketch-box'
  | 'pill'
  | 'tag'
  | 'ribbon'
  | 'sticky'
  | 'outlined'
  | 'cyber'
  | 'stamp'
  | 'sticker'
  | 'neon';

export type TextAlign = 'left' | 'center' | 'right';

export type BadgeSkin =
  | 'classic'
  | 'sketch'
  | 'ring'
  | 'square'
  | 'hexagon'
  | 'diamond'
  | 'ribbon'
  | 'double-ring';

export type MosaicSkin = 'pixel' | 'blur' | 'solid' | 'frosted' | 'hatched' | 'dots';

export type SpotlightSkin = 'classic' | 'glow' | 'dashed-frame' | 'bracket-frame' | 'vignette' | 'warm';

export type MagnifierShape = 'circle' | 'rounded-rect';
export type KeycapSkin = 'classic' | 'dark' | 'sketch' | 'flat' | 'cyber';
export type GestureAction = 'left-click' | 'right-click' | 'double-click' | 'drag' | 'scroll';
export type StatusKind = 'ok' | 'ng' | 'warning' | 'tip';
export type StatusSkin = 'badge' | 'stamp' | 'pill' | 'minimal';
export type DimensionSkin = 'classic' | 'dashed' | 'blueprint';

export interface Canvas {
  width: number;
  height: number;
}

export interface TargetRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type Point2D = [number, number] | { x: number; y: number };

export interface BaseAnnotation {
  type: string;
  style?: SemanticStyle;
  shadow?: boolean;
  outline?: boolean;
  outline_color?: string;
  outline_width?: number;
  stroke_width?: number;
  has_text?: boolean;
}

export type ArrowTextPlacement = 'middle' | 'end';

export type ArrowSkin =
  | 'classic'
  | 'sketch'
  | 'bold'
  | 'fat'
  | 'block'
  | 'block-3d'
  | 'wavy'
  | 'zigzag'
  | 'loop'
  | 'chevron'
  | 'double'
  | 'feathered'
  | 'brush'
  | 'elbow';

export interface ArrowAnnotation extends BaseAnnotation {
  type: 'arrow';
  line_style?: 'solid' | 'dashed' | 'dotted';
  arrowhead?: 'filled' | 'open';
  arrow_skin?: ArrowSkin;
  target?: [number, number, number, number];
  position?: PositionHint;
  start?: [number, number];
  end?: [number, number];
  step?: number | string;
  text?: string;
  text_position?: ArrowTextPlacement;
  text_placement?: ArrowTextPlacement;
  box?: boolean;
  outline?: boolean;
  font_family?: string;
  font_size?: number;
}

export interface BezierArrowAnnotation extends BaseAnnotation {
  type: 'bezier-arrow';
  line_style?: 'solid' | 'dashed' | 'dotted';
  arrowhead?: 'filled' | 'open';
  arrow_skin?: ArrowSkin;
  start: [number, number];
  control: [number, number];
  end: [number, number];
  position?: PositionHint;
  text?: string;
  text_position?: ArrowTextPlacement;
  text_placement?: ArrowTextPlacement;
  box?: boolean;
  offset?: number;
  outline?: boolean;
  font_family?: string;
  font_size?: number;
}

export interface CalloutAnnotation extends BaseAnnotation {
  type: 'callout';
  skin?: CalloutSkin;
  target_box?: boolean;
  target_skin?: ShapeSkin;
  target: [number, number, number, number];
  text: string;
  position?: PositionHint;
  box?: boolean;
  outline?: boolean;
  font_family?: string;
  font_size?: number;
}

export interface PinAnnotation extends BaseAnnotation {
  type: 'pin';
  target: [number, number, number, number];
  text?: string;
  icon?: string;
  position?: PositionHint;
  outline?: boolean;
  font_family?: string;
  font_size?: number;
}

export interface BadgeAnnotation extends BaseAnnotation {
  type: 'badge';
  skin?: BadgeSkin;
  arrow?: boolean;
  target_box?: boolean;
  target_skin?: ShapeSkin;
  target_style?: SemanticStyle;
  target: [number, number, number, number];
  step?: number | string;
  text?: string;
  position?: PositionHint;
  font_family?: string;
  font_size?: number;
}

export interface StepArrowAnnotation extends BaseAnnotation {
  type: 'step-arrow';
  target: [number, number, number, number];
  step?: number | string;
  text?: string;
  position?: PositionHint;
  font_family?: string;
  font_size?: number;
}

export interface LabelAnnotation extends BaseAnnotation {
  type: 'label';
  skin?: LabelSkin;
  at?: [number, number];
  target: [number, number, number, number];
  text: string;
  position?: PositionHint;
  box?: boolean;
  outline?: boolean;
  font_family?: string;
  font_size?: number;
}

export interface TextAnnotation extends BaseAnnotation {
  type: 'text';
  skin?: TextSkin;
  align?: TextAlign;
  at?: [number, number];
  target?: [number, number, number, number];
  text: string;
  max_width?: number;
  outline?: boolean;
  font_family?: string;
  font_size?: number;
}

export interface RectAnnotation extends BaseAnnotation {
  skin?: ShapeSkin;
  line_style?: 'solid' | 'dashed' | 'dotted';
  fill_style?: 'none' | 'light' | 'solid';
  type: 'rect';
  rounded?: boolean;
  rx?: number;
  ry?: number;
  target: [number, number, number, number];
}

export interface RoundedRectAnnotation extends BaseAnnotation {
  skin?: ShapeSkin;
  line_style?: 'solid' | 'dashed' | 'dotted';
  fill_style?: 'none' | 'light' | 'solid';
  type: 'rounded-rect';
  target: [number, number, number, number];
  rx?: number;
  ry?: number;
}

export interface CircleAnnotation extends BaseAnnotation {
  skin?: ShapeSkin;
  line_style?: 'solid' | 'dashed' | 'dotted';
  fill_style?: 'none' | 'light' | 'solid';
  type: 'circle';
  target: [number, number, number, number];
}

export interface BullseyeAnnotation extends BaseAnnotation {
  type: 'bullseye';
  target: [number, number, number, number];
}

export interface DividerAnnotation extends BaseAnnotation {
  type: 'divider';
  target: [number, number, number, number];
  position?: 'top' | 'bottom' | 'left' | 'right';
}

export interface SpotlightAnnotation extends BaseAnnotation {
  type: 'spotlight';
  skin?: SpotlightSkin;
  target: [number, number, number, number];
}

export interface MosaicAnnotation extends BaseAnnotation {
  type: 'mosaic';
  skin?: MosaicSkin;
  target: [number, number, number, number];
  block_size?: number;
}

export interface StepCalloutAnnotation extends BaseAnnotation {
  type: 'step-callout';
  skin?: CalloutSkin;
  badge_skin?: BadgeSkin;
  target_box?: boolean;
  target_skin?: ShapeSkin;
  target: [number, number, number, number];
  step?: number | string;
  text: string;
  position?: PositionHint;
  box?: boolean;
  outline?: boolean;
  font_family?: string;
  font_size?: number;
}

export interface MagnifierAnnotation extends BaseAnnotation {
  type: 'magnifier';
  target: [number, number, number, number];
  at?: [number, number];
  zoom?: number;
  radius?: number;
  shape?: MagnifierShape;
}

export interface KeycapAnnotation extends BaseAnnotation {
  type: 'keycap';
  target?: [number, number, number, number];
  at?: [number, number];
  keys?: string[];
  text?: string;
  skin?: KeycapSkin;
  font_family?: string;
  font_size?: number;
}

export interface ActionIconAnnotation extends BaseAnnotation {
  type: 'action-icon';
  target?: [number, number, number, number];
  at?: [number, number];
  end?: [number, number];
  action?: GestureAction;
  text?: string;
  size?: number;
  font_family?: string;
  font_size?: number;
}

export interface StatusAnnotation extends BaseAnnotation {
  type: 'status';
  target?: [number, number, number, number];
  at?: [number, number];
  kind?: StatusKind;
  skin?: StatusSkin;
  text?: string;
  size?: number;
  font_family?: string;
  font_size?: number;
}

export interface DimensionAnnotation extends BaseAnnotation {
  type: 'dimension';
  target?: [number, number, number, number];
  start?: [number, number];
  end?: [number, number];
  skin?: DimensionSkin;
  text?: string;
  font_family?: string;
  font_size?: number;
}

export type Annotation =
  | MosaicAnnotation
  | ArrowAnnotation
  | BezierArrowAnnotation
  | CalloutAnnotation
  | StepCalloutAnnotation
  | MagnifierAnnotation
  | KeycapAnnotation
  | ActionIconAnnotation
  | StatusAnnotation
  | DimensionAnnotation
  | PinAnnotation
  | BadgeAnnotation
  | StepArrowAnnotation
  | LabelAnnotation
  | TextAnnotation
  | RectAnnotation
  | RoundedRectAnnotation
  | CircleAnnotation
  | BullseyeAnnotation
  | DividerAnnotation
  | SpotlightAnnotation;

export interface Scene {
  canvas: Canvas;
  theme?: ThemeId;
  shadow?: boolean;
  outline?: boolean;
  outline_color?: string;
  outline_width?: number;
  annotations: Annotation[];
  hidden_annotations?: number[];
}

export interface DetectedUiElement {
  role: string;
  name?: string;
  window_id?: string;
  pid?: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CapturedImage {
  include_cursor?: boolean;
  capture_shortcut?: string;
  recording_mode?: boolean;
  playback_mode?: boolean;
  width: number;
  height: number;
  data_url: string;
  ui_elements?: DetectedUiElement[];
}

export interface CropInfo {
  is_auto_cropped: boolean;
  offset_x: number;
  offset_y: number;
  base_width: number;
  base_height: number;
}

export interface LoadedImageResult {
  width: number;
  height: number;
  image_data_url: string;
  annotations_json: string | null;
  history_id?: string | null;
  ui_elements?: DetectedUiElement[] | null;
  base_image_data_url?: string | null;
  base_width?: number | null;
  base_height?: number | null;
  base_ui_elements?: DetectedUiElement[] | null;
  crop_info?: CropInfo | null;
}
