import { t } from './i18n.ts';
import { Annotation, ArrowSkin, BezierArrowAnnotation, ArrowAnnotation, Scene, SemanticStyle, PositionHint, DetectedUiElement, ThemeId } from './types.ts';
import { encodeAnnotations, decodeAnnotations, offsetAnnotations } from './annotation-clipboard.ts';
import { importAnnotations } from './annotation-import.ts';
import { offsetAnnotation, reorderLayerState, selectLayerRange, toggleBulkVisibility } from './layer-ops.ts';
import { ARROW_SKIN_IDS, ARROW_SKIN_OPTIONS, MarkSkinPreviewKind, renderAnnotationThumbnailSvg, renderArrowSkinPreviewSvg, renderMarkSkinPreviewSvg } from './mark-thumbnails.ts';
import {
  BADGE_SKIN_OPTIONS,
  CALLOUT_SKIN_OPTIONS,
  DIMENSION_SKIN_OPTIONS,
  GESTURE_ACTION_OPTIONS,
  KEYCAP_SKIN_OPTIONS,
  LABEL_SKIN_OPTIONS,
  MAGNIFIER_SHAPE_OPTIONS,
  MOSAIC_SKIN_OPTIONS,
  SHAPE_SKIN_OPTIONS,
  SPOTLIGHT_SKIN_OPTIONS,
  STATUS_KIND_OPTIONS,
  STATUS_SKIN_OPTIONS,
  SkinOption,
  TEXT_ALIGN_OPTIONS,
  TEXT_SKIN_OPTIONS,
  THEME_PRESETS,
  applyThemeToAnnotation,
  getThemeColors,
  getThemePreset,
  getThemeToolDefaults,
  isThemeId,
} from './themes.ts';
import {
  DRAWABLE_TOOL_LABELS,
  DrawableTool,
  ToolStyleDefaults,
  applyToolDefaults,
  getDefaultToolStyles,
  isDrawableTool,
  loadActiveTheme,
  loadToolDefaults,
  saveActiveTheme,
  saveToolDefaults,
} from './tool-defaults.ts';

const STYLE_LABELS: Record<SemanticStyle, string> = {
  primary: t('標準'), secondary: t('補助'), warning: t('注意'), danger: t('危険'),
  info: t('情報'), step: t('手順'), pink: t('強調'),
};

function escapeXml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function contrastTextForHex(hex: string): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return '#ffffff';
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  return luma > 165 ? '#0f172a' : '#ffffff';
}


export interface BaseImageState {
  dataUrl: string;
  width: number;
  height: number;
  uiElements: DetectedUiElement[];
}

export interface CropHistoryState {
  dataUrl: string;
  width: number;
  height: number;
  uiElements: DetectedUiElement[];
  offset: { x: number; y: number };
  annotations: any[];
}

export class AnnotationEditor {
  private viewportEl: HTMLElement;
  private canvasContainerEl: HTMLElement;
  private bgImgEl: HTMLImageElement;
  private svgLayerEl: HTMLElement;
  private handlesLayerEl: SVGSVGElement;
  private snapGuideLayerEl: SVGSVGElement;
  private activeSnapLayerEl: SVGGElement | null = null;
  private snapTargetsKey: string = '';
  private inspectorEl: HTMLElement;
  private layerListEl: HTMLElement;
  private layerCountEl: HTMLElement;
  private emptyStateEl: HTMLElement;

  // In-Editor Crop Overlay elements
  private editorCropOverlayEl: HTMLElement | null = null;
  private cropBoxEl: HTMLElement | null = null;
  private cropSizeBadgeEl: HTMLElement | null = null;
  private cropMaskTop: HTMLElement | null = null;
  private cropMaskBottom: HTMLElement | null = null;
  private cropMaskLeft: HTMLElement | null = null;
  private cropMaskRight: HTMLElement | null = null;

  // Zoom elements & state
  private zoomLabelEl: HTMLElement | null = null;
  private zoomLevel: number = 1.0;
  private outputWidth: number = 800;
  private outputHeight: number = 600;

  // Crop mode state
  private isCropMode: boolean = false;
  private cropRect: { x: number; y: number; width: number; height: number } | null = null;
  private isDraggingCrop: boolean = false;
  private activeCropHandle: string | null = null;
  private cropDragStartX: number = 0;
  private cropDragStartY: number = 0;
  private initialCropRect: { x: number; y: number; width: number; height: number } | null = null;
  private cropPresetSelectEl: HTMLSelectElement | null = null;
  private cropPresetRatio: number | null = null;
  private cropViewScale: { x: number; y: number } | null = null;

  private activeTheme: ThemeId = loadActiveTheme(
    typeof localStorage !== 'undefined' ? localStorage : null
  );
  private toolDefaults: Record<DrawableTool, ToolStyleDefaults> = loadToolDefaults(
    typeof localStorage !== 'undefined' ? localStorage : null
  );

  private scene: Scene = {
    canvas: { width: 800, height: 600 },
    theme: this.activeTheme,
    shadow: true,
    annotations: [],
  };

  private uiElements: DetectedUiElement[] = [];
  private isSnapEnabled: boolean = true;

  private baseImageState: BaseImageState | null = null;
  private isAutoCropped: boolean = false;
  private autoCropOffset: { x: number; y: number } = { x: 0, y: 0 };
  private cropHistoryStack: CropHistoryState[] = [];

  private activeTool: string = 'select';
  private hoverPreview: Annotation | null = null;
  private hoverPreviewKey = '';
  private hoverPreviewRevision = 0;
  private selection = new Set<number>();
  private primary: number | null = null;
  private get selectedIndex() { return this.primary; }
  private set selectedIndex(value: number | null) { this.primary = value; this.selection = new Set(value === null ? [] : [value]); }
  private marquee: {x:number;y:number;endX:number;endY:number;initial:number[]} | null = null;
  private selectMany(indices: number[]) {
    this.selectedIndex = indices[0] ?? null;
    this.selection = new Set(indices);
    this.updateHandles(); this.updateInspector();
  }
  private toggleSelection(index: number) {
    const selected = new Set(this.selection);
    if (selected.has(index)) selected.delete(index); else selected.add(index);
    this.selectMany([...selected]);
  }
  private bounds(index: number) {
    const a = this.scene.annotations[index] as any;
    const visibleIndices = this.scene.annotations.map((_, i) => i)
      .filter(i => !this.scene.hidden_annotations?.includes(i));
    // Badges, labels, callouts, text, keycaps, action icons, and status stamps can use arbitrary SVG primitives per skin.
    for (const element of this.svgLayerEl.querySelectorAll<SVGGraphicsElement>('[data-badge-index], [data-label-index], [data-callout-index], [data-text-index], [data-keycap-index], [data-action-icon-index], [data-status-index], [data-dimension-index]')) {
      const renderedIndex = Number(element.dataset.labelIndex ?? element.dataset.textIndex ?? element.dataset.keycapIndex ?? element.dataset.actionIconIndex ?? element.dataset.statusIndex ?? element.dataset.dimensionIndex ?? element.dataset.calloutIndex ?? element.dataset.badgeIndex);
      if (visibleIndices[renderedIndex] === index) {
        const box = element.getBBox();
        const isAtMark = (a.type === 'label' || a.type === 'text' || a.type === 'keycap') && a.at;
        return { x: isAtMark ? a.at[0] : box.x, y: isAtMark ? a.at[1] : box.y, width: box.width, height: box.height };
      }
    }
    if (a.type === 'label' || a.type === 'text' || a.type === 'keycap' || a.type === 'action-icon' || a.type === 'status') return { x: a.at?.[0] ?? 0, y: a.at?.[1] ?? 0, width: 32, height: 32 };
    const points: number[][] = a.start && a.end ? [a.start, a.end, ...(a.control ? [a.control] : [])] : a.target ? [[a.target[0],a.target[1]],[a.target[0]+a.target[2],a.target[1]+a.target[3]]] : [];
    const x = Math.min(...points.map(p=>p[0])), y = Math.min(...points.map(p=>p[1]));
    return {x,y,width:Math.max(...points.map(p=>p[0]))-x,height:Math.max(...points.map(p=>p[1]))-y};
  }
  private selectionBox(x:number,y:number,width:number,height:number, index?: number) {
    const box = document.createElementNS('http://www.w3.org/2000/svg','rect');
    for (const [key,value] of Object.entries({x,y,width,height})) box.setAttribute(key,String(value));
    box.setAttribute('fill','rgba(59,130,246,0.08)'); box.setAttribute('stroke','#3b82f6');
    box.setAttribute('stroke-dasharray','5 3'); box.setAttribute('pointer-events','none');
    if (index !== undefined) box.dataset.selectionIndex = String(index);
    this.handlesLayerEl.appendChild(box);
  }

  private undoStack: string[] = [];
  private redoStack: string[] = [];
  private initialSceneJson: string = '';
  private initialBgDataUrl: string = '';
  private initialIsAutoCropped: boolean = false;
  private initialUiElementsJson: string = '[]';

  // Dragging state
  private isDraggingHandle: boolean = false;
  private isDraggingAnnotation: boolean = false;
  private activeHandle: { type: string; index: number } | null = null;
  private dragStartX: number = 0;
  private dragStartY: number = 0;
  private initialAnnotationState: any = null;
  private stepBadgeClick: { index: number; x: number; y: number; position: PositionHint } | null = null;

  // New element drag state
  private isCreating: boolean = false;
  private createStartX: number = 0;
  private createStartY: number = 0;
  private createMouseDownClientX: number = 0;
  private createMouseDownClientY: number = 0;
  private hasDraggedCreate: boolean = false;

  // Render throttling / RAF coalescing state
  private isRendering: boolean = false;
  private renderQueued: boolean = false;
  private rafId: number | null = null;

  private renderCallback: (sceneJson: string) => Promise<string>;

  constructor(renderCallback: (sceneJson: string) => Promise<string>) {
    this.renderCallback = renderCallback;
    this.viewportEl = document.getElementById('viewport')!;
    this.canvasContainerEl = document.getElementById('canvas-container')!;
    this.bgImgEl = document.getElementById('bg-image') as HTMLImageElement;
    this.svgLayerEl = document.getElementById('svg-layer')!;
    this.handlesLayerEl = document.getElementById('handles-layer') as unknown as SVGSVGElement;
    this.snapGuideLayerEl = document.getElementById('snap-guide-layer') as unknown as SVGSVGElement;
    this.inspectorEl = document.getElementById('inspector-content')!;
    this.layerListEl = document.getElementById('layer-list')!;
    this.layerCountEl = document.getElementById('layer-count')!;
    this.emptyStateEl = document.getElementById('empty-state')!;

    // Crop elements
    this.editorCropOverlayEl = document.getElementById('editor-crop-overlay');
    this.cropBoxEl = document.getElementById('crop-box');
    this.cropSizeBadgeEl = document.getElementById('crop-size-badge');
    this.cropMaskTop = document.getElementById('crop-mask-top');
    this.cropMaskBottom = document.getElementById('crop-mask-bottom');
    this.cropMaskLeft = document.getElementById('crop-mask-left');
    this.cropMaskRight = document.getElementById('crop-mask-right');
    this.cropPresetSelectEl = document.getElementById('crop-preset-select') as HTMLSelectElement | null;

    // Zoom elements
    this.zoomLabelEl = document.getElementById('zoom-label');
    this.bgImgEl.addEventListener('load', () => this.scheduleRender());

    // Refit when the available editor area changes, including window resizing.
    // The fit calculation caps automatic enlargement at 100%.
    const viewportResizeObserver = new ResizeObserver(() => {
      if (!this.isCropMode) this.zoomFit();
    });
    viewportResizeObserver.observe(this.viewportEl, { box: 'border-box' });

    this.bindEvents();
    this.bindLayerPanelEvents();
    this.initThemeSelector();
  }

  private initThemeSelector(): void {
    const select = document.getElementById('theme-select') as HTMLSelectElement | null;
    const applyBtn = document.getElementById('btn-apply-theme-all') as HTMLButtonElement | null;
    if (!select) return;
    select.innerHTML = THEME_PRESETS.map(
      (preset) => `<option value="${preset.id}" title="${t(preset.description)}">${t(preset.label)}</option>`
    ).join('');
    select.value = this.activeTheme;
    this.updateThemeSwatches(this.activeTheme);

    select.addEventListener('change', () => {
      const next = select.value;
      if (!isThemeId(next)) return;
      this.setTheme(next);
    });

    applyBtn?.addEventListener('click', () => {
      this.applyActiveThemeToExistingMarks();
    });
  }

  private updateThemeSwatches(themeId: ThemeId): void {
    const wrap = document.getElementById('theme-swatches');
    if (!wrap) return;
    const preset = getThemePreset(themeId);
    const swatchStyles: SemanticStyle[] = ['primary', 'danger', 'warning', 'step'];
    wrap.innerHTML = swatchStyles
      .map((st) => {
        const color = preset.colors[st];
        return `<button type="button" class="theme-swatch-dot" data-swatch-style="${st}" style="background:${color}" title="${t('色を変更')}: ${STYLE_LABELS[st]}" aria-label="${STYLE_LABELS[st]}"></button>`;
      })
      .join('');
    wrap.querySelectorAll<HTMLButtonElement>('[data-swatch-style]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const st = btn.dataset.swatchStyle as SemanticStyle;
        if (!st) return;
        wrap.querySelectorAll<HTMLButtonElement>('[data-swatch-style]').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        if (this.selection.size > 0) {
          for (const idx of this.selection) {
            const ann = this.scene.annotations[idx];
            if (ann && ann.type !== 'mosaic') {
              (ann as any).style = st;
            }
          }
          this.pushState();
          this.updateInspector();
          this.scheduleRender();
        } else if (isDrawableTool(this.activeTool) && this.activeTool !== 'mosaic') {
          this.toolDefaults[this.activeTool].style = st;
          this.persistToolDefaults();
          this.renderToolStyleInspector(this.activeTool);
        } else {
          for (const tool of Object.keys(this.toolDefaults) as DrawableTool[]) {
            if (tool !== 'mosaic') {
              this.toolDefaults[tool].style = st;
            }
          }
          this.persistToolDefaults();
        }
      });
    });
    const select = document.getElementById('theme-select') as HTMLSelectElement | null;
    if (select && select.value !== themeId) select.value = themeId;
  }

  public setTheme(themeId: ThemeId): void {
    this.activeTheme = themeId;
    saveActiveTheme(themeId, typeof localStorage !== 'undefined' ? localStorage : null);
    this.toolDefaults = getThemeToolDefaults(themeId);
    this.persistToolDefaults();
    this.scene.theme = themeId;
    this.updateThemeSwatches(themeId);
    this.pushState();
    this.updateInspector();
    this.scheduleRender();
  }

  public applyActiveThemeToExistingMarks(): void {
    if (!this.scene.annotations.length) return;
    const themeId = this.scene.theme ?? this.activeTheme;
    this.scene.theme = themeId;
    this.scene.annotations = this.scene.annotations.map((ann) => applyThemeToAnnotation(ann, themeId, this.toolDefaults));
    this.pushState();
    this.updateHandles();
    this.updateInspector();
    this.scheduleRender();
  }

  private layerSelectionAnchor: number | null = null;
  private draggingLayerIndex: number | null = null;

  private bindLayerPanelEvents(): void {
    this.layerListEl.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-layer-action]');
      if (!button) return;
      const index = Number(button.dataset.layerIndex);
      if (!Number.isInteger(index) || index < 0 || index >= this.scene.annotations.length) return;
      switch (button.dataset.layerAction) {
        case 'select': {
          this.setTool('select');
          const mouse = event as MouseEvent;
          const next = selectLayerRange([...this.selection], this.layerSelectionAnchor, index, {
            shiftKey: mouse.shiftKey,
            ctrlKey: mouse.ctrlKey,
            metaKey: mouse.metaKey,
          });
          this.layerSelectionAnchor = next.anchor;
          this.selectMany(next.selection);
          this.updateHandles();
          this.updateInspector();
          break;
        }
        case 'visibility':
          this.toggleLayerVisibility(index);
          break;
        case 'duplicate':
          this.duplicateLayer(index);
          break;
        case 'delete':
          this.removeAnnotation(index);
          break;
        case 'up':
          this.moveLayer(index, 1);
          break;
        case 'down':
          this.moveLayer(index, -1);
          break;
      }
    });

    this.layerListEl.addEventListener('dragstart', (event) => {
      const row = (event.target as HTMLElement).closest<HTMLElement>('.layer-row[data-layer-index]');
      if (!row) return;
      const index = Number(row.dataset.layerIndex);
      if (!Number.isInteger(index)) return;
      this.draggingLayerIndex = index;
      row.classList.add('dragging');
      event.dataTransfer?.setData('text/plain', String(index));
      if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
    });

    this.layerListEl.addEventListener('dragover', (event) => {
      if (this.draggingLayerIndex === null) return;
      const row = (event.target as HTMLElement).closest<HTMLElement>('.layer-row[data-layer-index]');
      if (!row) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
      this.layerListEl.querySelectorAll('.layer-row.drag-over').forEach((el) => el.classList.remove('drag-over'));
      row.classList.add('drag-over');
    });

    this.layerListEl.addEventListener('dragleave', (event) => {
      const row = (event.target as HTMLElement).closest<HTMLElement>('.layer-row[data-layer-index]');
      row?.classList.remove('drag-over');
    });

    this.layerListEl.addEventListener('drop', (event) => {
      event.preventDefault();
      const row = (event.target as HTMLElement).closest<HTMLElement>('.layer-row[data-layer-index]');
      const fromIndex = this.draggingLayerIndex;
      this.draggingLayerIndex = null;
      this.layerListEl.querySelectorAll('.layer-row.drag-over, .layer-row.dragging').forEach((el) => {
        el.classList.remove('drag-over', 'dragging');
      });
      if (!row || fromIndex === null) return;
      const toIndex = Number(row.dataset.layerIndex);
      if (!Number.isInteger(toIndex) || fromIndex === toIndex) return;
      this.reorderLayer(fromIndex, toIndex);
    });

    this.layerListEl.addEventListener('dragend', () => {
      this.draggingLayerIndex = null;
      this.layerListEl.querySelectorAll('.layer-row.drag-over, .layer-row.dragging').forEach((el) => {
        el.classList.remove('drag-over', 'dragging');
      });
    });

    document.getElementById('btn-layers-toggle-all')?.addEventListener('click', () => {
      this.toggleBulkLayerVisibility();
    });
    document.getElementById('btn-layers-toggle-selected')?.addEventListener('click', () => {
      if (this.selection.size === 0) return;
      this.toggleBulkLayerVisibility([...this.selection]);
    });
  }

  public setTool(tool: string) {
    this.commitPendingCrop();
    this.activeTool = tool;
    document.querySelectorAll('.tool-btn').forEach((btn) => {
      if (btn.getAttribute('data-type') === tool) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    this.clearSnapGuide();
    window.dispatchEvent(new CustomEvent('markits-tool-changed', { detail: tool }));
    if (tool !== 'select') {
      this.selection.clear();
      this.selectedIndex = null;
      this.updateHandles();
      this.updateInspector();
    } else if (this.selectedIndex === null && this.selection.size === 0) {
      this.updateInspector();
    }
  }

  public setBackgroundImage(
    dataUrl: string,
    width: number,
    height: number,
    annotationsJson?: string | null,
    uiElements?: DetectedUiElement[] | null,
    isInternalCrop: boolean = false
  ) {
    this.cropViewScale = null;
    this.canvasContainerEl.style.translate = '';
    this.bgImgEl.src = dataUrl;
    this.scene.canvas = { width, height };
    this.outputWidth = width;
    this.outputHeight = height;
    this.setZoom(this.zoomLevel);
    this.uiElements = this.sanitizeUiElements(uiElements, width, height);
    this.activeSnapLayerEl = null;

    if (!isInternalCrop) {
      this.baseImageState = {
        dataUrl,
        width,
        height,
        uiElements: this.uiElements.map((el) => ({ ...el })),
      };
      this.isAutoCropped = false;
      this.autoCropOffset = { x: 0, y: 0 };
      this.cropHistoryStack = [];
      const btnAutoCrop = document.getElementById('btn-autocrop');
      if (btnAutoCrop) btnAutoCrop.classList.remove('active');
    }

    this.canvasContainerEl.style.width = `${width}px`;
    this.canvasContainerEl.style.height = `${height}px`;
    this.canvasContainerEl.style.display = 'block';
    this.emptyStateEl.style.display = 'none';

    this.handlesLayerEl.setAttribute('viewBox', `0 0 ${width} ${height}`);
    if (this.snapGuideLayerEl) {
      this.snapGuideLayerEl.setAttribute('viewBox', `0 0 ${width} ${height}`);
    }

    if (annotationsJson) {
      try {
        const parsed = JSON.parse(annotationsJson);
        this.scene = {
          canvas: { width, height },
          theme: parsed.theme && isThemeId(parsed.theme) ? parsed.theme : this.activeTheme,
          shadow: parsed.shadow ?? true,
          ...importAnnotations(parsed.annotations, parsed.hidden_annotations),
        };
        if (this.scene.theme) {
          this.activeTheme = this.scene.theme;
          this.updateThemeSwatches(this.activeTheme);
        }
      } catch (e) {
        console.error('Failed to parse embedded annotations JSON', e);
        this.scene.annotations = [];
        this.scene.hidden_annotations = [];
      }
    } else {
      this.scene.annotations = [];
      this.scene.hidden_annotations = [];
    }

    if (!isInternalCrop) {
      this.undoStack = [];
      this.redoStack = [];
    }
    this.selectedIndex = null;
    this.pushState();
    if (!isInternalCrop) {
      this.initialSceneJson = this.getSceneJson();
      this.initialBgDataUrl = this.bgImgEl.src;
      this.initialIsAutoCropped = this.isAutoCropped;
      this.initialUiElementsJson = JSON.stringify(this.uiElements);
    }
    this.render();
    this.updateInspector();
    this.renderAllSnapTargets();
    if (!isInternalCrop) {
      setTimeout(() => this.zoomFit(), 50);
    }
    window.dispatchEvent(new CustomEvent('markits-image-loaded', { detail: { width, height } }));
  }


  public toggleSnap(): boolean {
    this.isSnapEnabled = !this.isSnapEnabled;
    this.renderAllSnapTargets();
    return this.isSnapEnabled;
  }

  public setSnapEnabled(enabled: boolean): void {
    this.isSnapEnabled = enabled;
    this.renderAllSnapTargets();
  }

  public isSnapActive(): boolean {
    return this.isSnapEnabled;
  }

  public setUiElements(elements: DetectedUiElement[]): void {
    const width = this.scene.canvas.width;
    const height = this.scene.canvas.height;
    this.uiElements = this.sanitizeUiElements(elements, width, height);
    this.activeSnapLayerEl = null;
    console.log(`[MarkIts Editor] Loaded ${this.uiElements.length} snappable UI elements`);
    this.renderAllSnapTargets();
  }

  private sanitizeUiElements(
    elements: DetectedUiElement[] | null | undefined,
    width: number,
    height: number
  ): DetectedUiElement[] {
    if (!elements || elements.length === 0) return [];
    // Only ignore purely transient menus / toolbars
    const ignoredRoles = new Set(['menubar', 'menu', 'viewport']);
    return elements.filter((el) => {
      if (ignoredRoles.has(el.role)) return false;
      // Must be within canvas
      if (el.x < 0 || el.y < 0 || el.x >= width || el.y >= height) return false;
      // Filter out tiny artifacts
      if (el.width < 6 || el.height < 6) return false;
      // Filter ghost / unmapped elements that default to absolute (0, 0)
      if (el.x === 0 && el.y === 0 && (el.role === 'menuitem' || !el.name)) return false;
      // A captured window can nearly fill the image; only discard its exact canvas border.
      if (Math.abs(el.x) <= 4 && Math.abs(el.y) <= 4 &&
          Math.abs(el.width - width) <= 8 && Math.abs(el.height - height) <= 8) {
        return false;
      }
      return true;
    });
  }

  public getUiElements(): DetectedUiElement[] {
    return [...this.uiElements];
  }

  public isDirty(): boolean {
    return (
      this.getSceneJson() !== this.initialSceneJson ||
      this.bgImgEl.src !== this.initialBgDataUrl ||
      this.isAutoCropped !== this.initialIsAutoCropped ||
      JSON.stringify(this.uiElements) !== this.initialUiElementsJson
    );
  }

  public markClean(): void {
    this.initialSceneJson = this.getSceneJson();
    this.initialBgDataUrl = this.bgImgEl.src;
    this.initialIsAutoCropped = this.isAutoCropped;
    this.initialUiElementsJson = JSON.stringify(this.uiElements);
  }

  public getCropState(): {
    isAutoCropped: boolean;
    autoCropOffset: { x: number; y: number };
    baseImageState: BaseImageState | null;
    hasCropHistory: boolean;
  } {
    return {
      isAutoCropped: this.isAutoCropped,
      autoCropOffset: this.isAutoCropped ? { ...this.autoCropOffset } : this.cropHistoryStack.reduce((offset, item) => ({ x: offset.x + item.offset.x, y: offset.y + item.offset.y }), { x: 0, y: 0 }),
      baseImageState: this.baseImageState
        ? {
            dataUrl: this.baseImageState.dataUrl,
            width: this.baseImageState.width,
            height: this.baseImageState.height,
            uiElements: this.baseImageState.uiElements.map((el) => ({ ...el })),
          }
        : null,
      hasCropHistory: this.cropHistoryStack.length > 0,
    };
  }

  public restoreCropState(
    baseImageState: BaseImageState | null,
    cropInfo: { is_auto_cropped: boolean; offset_x: number; offset_y: number; base_width?: number; base_height?: number } | null
  ): void {
    if (baseImageState) {
      this.baseImageState = {
        dataUrl: baseImageState.dataUrl,
        width: baseImageState.width,
        height: baseImageState.height,
        uiElements: (baseImageState.uiElements ?? []).map((el) => ({ ...el })),
      };
    }
    if (cropInfo) {
      this.isAutoCropped = cropInfo.is_auto_cropped;
      this.autoCropOffset = { x: cropInfo.offset_x, y: cropInfo.offset_y };
      if (baseImageState && !cropInfo.is_auto_cropped) this.cropHistoryStack = [{
        dataUrl: baseImageState.dataUrl, width: baseImageState.width, height: baseImageState.height,
        uiElements: baseImageState.uiElements.map(el => ({ ...el })), offset: { x: cropInfo.offset_x, y: cropInfo.offset_y }, annotations: [],
      }];
      const btnAutoCrop = document.getElementById('btn-autocrop');
      if (btnAutoCrop) {
        btnAutoCrop.classList.toggle('active', this.isAutoCropped);
      }
    }
  }

  public getScene(): Scene {
    return JSON.parse(JSON.stringify(this.scene));
  }

  public getCleanScene(): Scene {
    const clean: Scene = {
      canvas: { ...this.scene.canvas },
      shadow: this.scene.shadow ?? true,
      annotations: this.scene.annotations.map((ann) => this.cleanAnnotation(ann)),
      hidden_annotations: this.scene.hidden_annotations?.length ? [...this.scene.hidden_annotations] : undefined,
    };
    if (this.scene.theme) clean.theme = this.scene.theme;
    if (this.scene.outline !== undefined) clean.outline = Boolean(this.scene.outline);
    if (typeof this.scene.outline_color === 'string' && this.scene.outline_color.trim()) {
      clean.outline_color = this.scene.outline_color.trim();
    }
    if (this.scene.outline_width !== undefined && Number.isFinite(Number(this.scene.outline_width))) {
      clean.outline_width = Number(this.scene.outline_width);
    }
    return clean;
  }

  public hasImage(): boolean {
    return !!this.bgImgEl.src && this.bgImgEl.src.length > 0 && !this.bgImgEl.src.endsWith('/#');
  }

  private cleanAnnotation(anno: any): any {
    const base: any = { type: anno.type };
    if (anno.style) base.style = anno.style;
    if (anno.shadow !== undefined) base.shadow = anno.shadow;
    const copyOutline = (res: any) => {
      if (anno.outline !== undefined) res.outline = Boolean(anno.outline);
      if (typeof anno.outline_color === 'string' && anno.outline_color.trim().length > 0) {
        res.outline_color = anno.outline_color.trim();
      }
      if (anno.outline_width !== undefined && anno.outline_width !== null && anno.outline_width !== '') {
        const w = Number(anno.outline_width);
        if (Number.isFinite(w) && w >= 0.5 && w <= 12) res.outline_width = w;
      }
    };
    const copyTypography = (res: any) => {
      if (typeof anno.font_family === 'string' && anno.font_family.trim().length > 0) {
        res.font_family = anno.font_family.trim();
      }
      if (anno.font_size !== undefined && anno.font_size !== null) {
        const size = Number(anno.font_size);
        if (Number.isFinite(size) && size > 0) res.font_size = size;
      }
    };

    switch (anno.type) {
      case 'arrow': {
        const res: any = { ...base };
        if (anno.line_style) res.line_style = anno.line_style;
        if (anno.arrowhead) res.arrowhead = anno.arrowhead;
        if (anno.arrow_skin) res.arrow_skin = anno.arrow_skin;
        if (anno.start && anno.end) {
          res.start = [Math.round(anno.start[0]), Math.round(anno.start[1])];
          res.end = [Math.round(anno.end[0]), Math.round(anno.end[1])];
        } else if (anno.target) {
          res.target = anno.target.map((v: number) => Math.round(v));
        }
        if (anno.stroke_width !== undefined && anno.stroke_width !== null && !isNaN(anno.stroke_width)) {
          res.stroke_width = Number(anno.stroke_width);
        }
        if (anno.step !== undefined && anno.step !== '') {
          res.step = parseInt(String(anno.step), 10) || 1;
        }
        const hasText = anno.has_text !== undefined ? Boolean(anno.has_text) : Boolean(anno.text && String(anno.text).trim().length > 0);
        if (hasText && anno.text && String(anno.text).trim() !== '') {
          res.text = String(anno.text);
          const placement = (anno as any).text_placement ?? (anno as any).text_position;
          if (placement) {
            res.text_placement = placement;
          }
        }
        copyTypography(res);
        if (anno.position) res.position = anno.position;
        if (anno.box !== undefined) res.box = Boolean(anno.box);
        copyOutline(res);
        return res;
      }
      case 'bezier-arrow': {
        const res: any = { ...base };
        if (anno.line_style) res.line_style = anno.line_style;
        if (anno.arrowhead) res.arrowhead = anno.arrowhead;
        if (anno.arrow_skin) res.arrow_skin = anno.arrow_skin;
        res.start = [Math.round(anno.start[0]), Math.round(anno.start[1])];
        res.control = [Math.round(anno.control[0]), Math.round(anno.control[1])];
        res.end = [Math.round(anno.end[0]), Math.round(anno.end[1])];
        if (anno.stroke_width !== undefined && anno.stroke_width !== null && !isNaN(anno.stroke_width)) {
          res.stroke_width = Number(anno.stroke_width);
        }
        const hasText = anno.has_text !== undefined ? Boolean(anno.has_text) : Boolean(anno.text && String(anno.text).trim().length > 0);
        if (hasText && anno.text && String(anno.text).trim() !== '') {
          res.text = String(anno.text);
          const placement = (anno as any).text_placement ?? (anno as any).text_position;
          if (placement) {
            res.text_placement = placement;
          }
        }
        copyTypography(res);
        if (anno.position) res.position = anno.position;
        if (anno.offset !== undefined) res.offset = Number(anno.offset);
        if (anno.t !== undefined) res.t = Number(anno.t);
        if (anno.box !== undefined) res.box = Boolean(anno.box);
        copyOutline(res);
        return res;
      }
      case 'rect':
      case 'rounded-rect':
      case 'circle': {
        const res: any = { ...base };
        if (anno.skin) res.skin = anno.skin;
        res.target = [
          Math.round(anno.target[0]),
          Math.round(anno.target[1]),
          Math.max(1, Math.round(anno.target[2])),
          Math.max(1, Math.round(anno.target[3])),
        ];
        if (anno.stroke_width !== undefined && anno.stroke_width !== null && !isNaN(anno.stroke_width)) {
          res.stroke_width = Number(anno.stroke_width);
        }
        if (anno.line_style) res.line_style = anno.line_style;
        if (anno.fill_style) res.fill_style = anno.fill_style;
        if (anno.type === 'rounded-rect' || (anno.type === 'rect' && anno.rounded)) {
          res.type = 'rounded-rect';
          if (anno.rx !== undefined) res.rx = Number(anno.rx);
          if (anno.ry !== undefined) res.ry = Number(anno.ry);
        }
        copyOutline(res);
        return res;
      }
      case 'step-arrow': {
        const res: any = { ...base };
        res.target = [
          Math.round(anno.target[0]),
          Math.round(anno.target[1]),
          Math.max(1, Math.round(anno.target[2])),
          Math.max(1, Math.round(anno.target[3])),
        ];
        if (anno.stroke_width !== undefined && anno.stroke_width !== null && !isNaN(anno.stroke_width)) {
          res.stroke_width = Number(anno.stroke_width);
        }
        if (anno.step !== undefined && anno.step !== '') {
          res.step = parseInt(String(anno.step), 10) || 1;
        }
        if (anno.text) res.text = String(anno.text);
        copyTypography(res);
        if (anno.position) res.position = anno.position;
        copyOutline(res);
        return res;
      }
      case 'callout':
      case 'label': {
        const res: any = { ...base };
        if (anno.skin) res.skin = anno.skin;
        if (anno.type === 'label' && anno.at) res.at = anno.at.map((value: number) => Math.round(value));
        if (anno.type === 'callout') {
          res.target_box = anno.target_box !== false;
          if (anno.target_skin) res.target_skin = anno.target_skin;
        }
        res.target = [
          Math.round(anno.target[0]),
          Math.round(anno.target[1]),
          Math.max(1, Math.round(anno.target[2])),
          Math.max(1, Math.round(anno.target[3])),
        ];
        res.text = String(anno.text ?? '');
        copyTypography(res);
        if (anno.position) res.position = anno.position;
        if (anno.max_width !== undefined) res.max_width = Number(anno.max_width);
        if (anno.box !== undefined) res.box = Boolean(anno.box);
        copyOutline(res);
        return res;
      }
      case 'text': {
        const res: any = { ...base };
        if (anno.skin) res.skin = anno.skin;
        if (anno.align) res.align = anno.align;
        if (anno.at) res.at = anno.at.map((value: number) => Math.round(value));
        if (anno.target) {
          res.target = [
            Math.round(anno.target[0]),
            Math.round(anno.target[1]),
            Math.max(1, Math.round(anno.target[2])),
            Math.max(1, Math.round(anno.target[3])),
          ];
        }
        res.text = String(anno.text ?? '');
        copyTypography(res);
        if (anno.max_width !== undefined) res.max_width = Number(anno.max_width);
        copyOutline(res);
        return res;
      }
      case 'step-callout': {
        const res: any = { ...base };
        if (anno.skin) res.skin = anno.skin;
        if (anno.badge_skin) res.badge_skin = anno.badge_skin;
        res.target_box = anno.target_box !== false;
        if (anno.target_skin) res.target_skin = anno.target_skin;
        res.target = [
          Math.round(anno.target[0]),
          Math.round(anno.target[1]),
          Math.max(1, Math.round(anno.target[2])),
          Math.max(1, Math.round(anno.target[3])),
        ];
        if (anno.step !== undefined && anno.step !== '') {
          res.step = parseInt(String(anno.step), 10) || 1;
        }
        res.text = String(anno.text ?? '');
        copyTypography(res);
        if (anno.position) res.position = anno.position;
        if (anno.max_width !== undefined) res.max_width = Number(anno.max_width);
        if (anno.box !== undefined) res.box = Boolean(anno.box);
        copyOutline(res);
        return res;
      }
      case 'magnifier': {
        const res: any = { ...base };
        res.target = [
          Math.round(anno.target[0]),
          Math.round(anno.target[1]),
          Math.max(1, Math.round(anno.target[2])),
          Math.max(1, Math.round(anno.target[3])),
        ];
        if (anno.at) res.at = anno.at.map((value: number) => Math.round(value));
        if (anno.zoom !== undefined) res.zoom = Number(anno.zoom);
        if (anno.radius !== undefined) res.radius = Number(anno.radius);
        if (anno.shape) res.shape = anno.shape;
        copyOutline(res);
        return res;
      }
      case 'keycap': {
        const res: any = { ...base };
        if (anno.skin) res.skin = anno.skin;
        if (anno.at) res.at = anno.at.map((value: number) => Math.round(value));
        if (anno.target) {
          res.target = [
            Math.round(anno.target[0]),
            Math.round(anno.target[1]),
            Math.max(1, Math.round(anno.target[2])),
            Math.max(1, Math.round(anno.target[3])),
          ];
        }
        if (Array.isArray(anno.keys)) res.keys = anno.keys.map((k: any) => String(k));
        if (anno.text) res.text = String(anno.text);
        copyTypography(res);
        copyOutline(res);
        return res;
      }
      case 'action-icon': {
        const res: any = { ...base };
        if (anno.action) res.action = anno.action;
        if (anno.at) res.at = anno.at.map((value: number) => Math.round(value));
        if (anno.end) res.end = anno.end.map((value: number) => Math.round(value));
        if (anno.target) {
          res.target = [
            Math.round(anno.target[0]),
            Math.round(anno.target[1]),
            Math.max(1, Math.round(anno.target[2])),
            Math.max(1, Math.round(anno.target[3])),
          ];
        }
        if (anno.text) res.text = String(anno.text);
        if (anno.size !== undefined) res.size = Number(anno.size);
        copyTypography(res);
        copyOutline(res);
        return res;
      }
      case 'status': {
        const res: any = { ...base };
        if (anno.kind) res.kind = anno.kind;
        if (anno.skin) res.skin = anno.skin;
        if (anno.at) res.at = anno.at.map((value: number) => Math.round(value));
        if (anno.target) {
          res.target = [
            Math.round(anno.target[0]),
            Math.round(anno.target[1]),
            Math.max(1, Math.round(anno.target[2])),
            Math.max(1, Math.round(anno.target[3])),
          ];
        }
        if (anno.text) res.text = String(anno.text);
        if (anno.size !== undefined) res.size = Number(anno.size);
        copyTypography(res);
        copyOutline(res);
        return res;
      }
      case 'dimension': {
        const res: any = { ...base };
        if (anno.skin) res.skin = anno.skin;
        if (anno.start) res.start = anno.start.map((value: number) => Math.round(value));
        if (anno.end) res.end = anno.end.map((value: number) => Math.round(value));
        if (anno.target) {
          res.target = [
            Math.round(anno.target[0]),
            Math.round(anno.target[1]),
            Math.max(1, Math.round(anno.target[2])),
            Math.max(1, Math.round(anno.target[3])),
          ];
        }
        if (anno.text) res.text = String(anno.text);
        copyTypography(res);
        copyOutline(res);
        return res;
      }
      case 'badge': {
        const res: any = { ...base };
        if (anno.skin) res.skin = anno.skin;
        if (anno.target_box !== undefined) res.target_box = Boolean(anno.target_box);
        if (anno.target_skin) res.target_skin = anno.target_skin;
        if (anno.stroke_width !== undefined) res.stroke_width = Number(anno.stroke_width);
        res.target = [
          Math.round(anno.target[0]),
          Math.round(anno.target[1]),
          Math.max(1, Math.round(anno.target[2])),
          Math.max(1, Math.round(anno.target[3])),
        ];
        if (anno.step !== undefined && anno.step !== '') {
          res.step = parseInt(String(anno.step), 10) || 1;
        }
        if (anno.text) res.text = String(anno.text);
        copyTypography(res);
        if (anno.position) res.position = anno.position;
        if (anno.arrow !== undefined) res.arrow = Boolean(anno.arrow);
        copyOutline(res);
        return res;
      }
      case 'pin': {
        const res: any = { ...base };
        res.target = [
          Math.round(anno.target[0]),
          Math.round(anno.target[1]),
          Math.max(1, Math.round(anno.target[2])),
          Math.max(1, Math.round(anno.target[3])),
        ];
        if (anno.icon) res.icon = String(anno.icon);
        if (anno.text) res.text = String(anno.text);
        copyTypography(res);
        if (anno.position) res.position = anno.position;
        copyOutline(res);
        return res;
      }
      case 'mosaic':
      case 'spotlight':
      case 'bullseye': {
        const res: any = { ...base };
        if ((anno.type === 'mosaic' || anno.type === 'spotlight') && anno.skin) res.skin = anno.skin;
        if (anno.type === 'mosaic') res.block_size = Math.max(2, Math.min(64, Math.round(anno.block_size ?? 12)));
        res.target = [
          Math.round(anno.target[0]),
          Math.round(anno.target[1]),
          Math.max(1, Math.round(anno.target[2])),
          Math.max(1, Math.round(anno.target[3])),
        ];
        if (anno.type === 'bullseye') copyOutline(res);
        return res;
      }
      case 'divider': {
        const res: any = { ...base };
        res.target = [
          Math.round(anno.target[0]),
          Math.round(anno.target[1]),
          Math.max(1, Math.round(anno.target[2])),
          Math.max(1, Math.round(anno.target[3])),
        ];
        if (anno.position) res.position = anno.position;
        copyOutline(res);
        return res;
      }
      default:
        return anno;
    }
  }

  public getSceneJson(): string {
    return JSON.stringify(this.getCleanScene());
  }

  public getBackgroundImageDataUrl(): string {
    return this.bgImgEl.src;
  }

  private pushState() {
    this.undoStack.push(JSON.stringify(this.scene));
    this.redoStack = [];
    this.updateLayerList();
  }

  private removeAnnotation(index: number): void {
    this.scene.annotations.splice(index, 1);
    this.scene.hidden_annotations = (this.scene.hidden_annotations ?? [])
      .filter((hidden) => hidden !== index)
      .map((hidden) => hidden > index ? hidden - 1 : hidden);
    this.selectedIndex = null;
    this.pushState();
    this.render();
    this.updateInspector();
  }

  private toggleLayerVisibility(index: number): void {
    const hidden = new Set(this.scene.hidden_annotations ?? []);
    if (hidden.has(index)) hidden.delete(index);
    else hidden.add(index);
    this.scene.hidden_annotations = [...hidden].sort((a, b) => a - b);
    this.selectMany([...this.selection].filter(i => !hidden.has(i)));
    this.pushState();
    this.render();
    this.updateInspector();
  }

  private toggleBulkLayerVisibility(targetIndices?: number[]): void {
    const nextHidden = toggleBulkVisibility(
      this.scene.annotations.length,
      this.scene.hidden_annotations ?? [],
      targetIndices,
    );
    this.scene.hidden_annotations = nextHidden;
    const hiddenSet = new Set(nextHidden);
    this.selectMany([...this.selection].filter(i => !hiddenSet.has(i)));
    this.pushState();
    this.render();
    this.updateInspector();
  }

  private duplicateLayer(index: number): void {
    const source = this.scene.annotations[index];
    if (!source) return;
    const clone = offsetAnnotation(source, 16, 16);
    const insertAt = index + 1;
    this.scene.annotations.splice(insertAt, 0, clone);
    this.scene.hidden_annotations = (this.scene.hidden_annotations ?? [])
      .map((hidden) => (hidden >= insertAt ? hidden + 1 : hidden));
    this.layerSelectionAnchor = insertAt;
    this.selectedIndex = insertAt;
    this.pushState();
    this.render();
    this.updateHandles();
    this.updateInspector();
  }

  private reorderLayer(fromIndex: number, toIndex: number): void {
    const next = reorderLayerState(
      this.scene.annotations,
      this.scene.hidden_annotations ?? [],
      [...this.selection],
      fromIndex,
      toIndex,
    );
    this.scene.annotations = next.annotations;
    this.scene.hidden_annotations = next.hidden;
    this.selectMany(next.selection);
    this.layerSelectionAnchor = toIndex;
    this.pushState();
    this.render();
    this.updateHandles();
    this.updateInspector();
  }

  private moveLayer(index: number, direction: number): void {
    const next = index + direction;
    if (next < 0 || next >= this.scene.annotations.length) return;
    this.reorderLayer(index, next);
  }

  private updateLayerList(): void {
    const annotations = this.scene.annotations;
    this.layerCountEl.textContent = String(annotations.length);
    const toggleAllBtn = document.getElementById('btn-layers-toggle-all') as HTMLButtonElement | null;
    const toggleSelectedBtn = document.getElementById('btn-layers-toggle-selected') as HTMLButtonElement | null;
    if (toggleAllBtn) {
      toggleAllBtn.disabled = annotations.length === 0;
      const allHidden = annotations.length > 0 && annotations.every((_, i) => this.scene.hidden_annotations?.includes(i));
      toggleAllBtn.textContent = allHidden ? '◌' : '◉';
    }
    if (toggleSelectedBtn) {
      toggleSelectedBtn.disabled = this.selection.size === 0;
    }
    this.layerListEl.replaceChildren();
    if (annotations.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'layer-empty';
      empty.textContent = t('マークはまだありません');
      this.layerListEl.appendChild(empty);
      return;
    }
    for (let index = annotations.length - 1; index >= 0; index--) {
      const annotation = annotations[index];
      const hidden = this.scene.hidden_annotations?.includes(index) ?? false;
      const row = document.createElement('div');
      row.className = `layer-row${this.selection.has(index) ? ' active' : ''}${hidden ? ' hidden-layer' : ''}`;
      row.draggable = true;
      row.dataset.layerIndex = String(index);
      const handle = document.createElement('span');
      handle.className = 'layer-drag-handle';
      handle.textContent = '⋮⋮';
      handle.title = t('ドラッグして順序を変更');
      row.appendChild(handle);
      const addButton = (action: string, label: string, title: string): HTMLButtonElement => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = action === 'select' ? 'layer-select' : 'layer-action';
        button.dataset.layerAction = action;
        button.dataset.layerIndex = String(index);
        button.textContent = label;
        button.title = title;
        row.appendChild(button);
        return button;
      };
      const detail = 'text' in annotation && annotation.text ? `: ${annotation.text}` : '';
      const selectBtn = document.createElement('button');
      selectBtn.type = 'button';
      selectBtn.className = 'layer-select';
      selectBtn.dataset.layerAction = 'select';
      selectBtn.dataset.layerIndex = String(index);
      selectBtn.title = t('このマークを選択');
      const thumbWrap = document.createElement('span');
      thumbWrap.className = 'layer-thumb';
      thumbWrap.innerHTML = renderAnnotationThumbnailSvg(annotation, String(index), this.scene.theme);
      const labelSpan = document.createElement('span');
      labelSpan.className = 'layer-label';
      labelSpan.textContent = `${index + 1}. ${annotation.type}${detail}`;
      selectBtn.append(thumbWrap, labelSpan);
      row.appendChild(selectBtn);
      addButton('visibility', hidden ? '◌' : '◉', hidden ? t('表示する') : t('非表示にする'));
      addButton('duplicate', '⧉', t('このマークを複製'));
      addButton('delete', '🗑', t('このマークを削除'));
      addButton('up', '↑', t('前面に移動')).disabled = index === annotations.length - 1;
      addButton('down', '↓', t('背面に移動')).disabled = index === 0;
      this.layerListEl.appendChild(row);
    }
  }

  public undo() {
    if (this.undoStack.length > 1) {
      const current = this.undoStack.pop()!;
      this.redoStack.push(current);
      const prev = this.undoStack[this.undoStack.length - 1];
      this.scene = JSON.parse(prev);
      if (this.scene.theme && isThemeId(this.scene.theme)) {
        this.activeTheme = this.scene.theme;
        this.updateThemeSwatches(this.activeTheme);
      }
      this.selectedIndex = null;

      if (this.cropHistoryStack.length > 0 &&
          (this.scene.canvas.width !== this.outputWidth || this.scene.canvas.height !== this.outputHeight)) {
        const lastCrop = this.cropHistoryStack.pop()!;
        this.bgImgEl.src = lastCrop.dataUrl;
        this.outputWidth = lastCrop.width;
        this.outputHeight = lastCrop.height;
        this.canvasContainerEl.style.width = `${lastCrop.width}px`;
        this.canvasContainerEl.style.height = `${lastCrop.height}px`;
        this.handlesLayerEl.setAttribute('viewBox', `0 0 ${lastCrop.width} ${lastCrop.height}`);
        if (this.snapGuideLayerEl) {
          this.snapGuideLayerEl.setAttribute('viewBox', `0 0 ${lastCrop.width} ${lastCrop.height}`);
        }
        this.uiElements = lastCrop.uiElements;
      }

      this.render();
      this.updateInspector();
    }
  }

  public redo() {
    if (this.redoStack.length > 0) {
      const next = this.redoStack.pop()!;
      this.undoStack.push(next);
      this.scene = JSON.parse(next);
      if (this.scene.theme && isThemeId(this.scene.theme)) {
        this.activeTheme = this.scene.theme;
        this.updateThemeSwatches(this.activeTheme);
      }
      this.selectedIndex = null;
      this.render();
      this.updateInspector();
    }
  }

  private lastPastedMarks = '';
  private pasteCount = 0;

  public copySelectedMarks(): string | null {
    this.commitPendingCrop();
    if (this.isDraggingHandle || this.isDraggingAnnotation || this.isCreating) return null;
    const annotations = this.scene.annotations.filter((_, index) => this.selection.has(index) && !this.scene.hidden_annotations?.includes(index));
    if (!annotations.length) return null;
    this.lastPastedMarks = '';
    this.pasteCount = 0;
    return encodeAnnotations(annotations.map(annotation => {
      if (annotation.type !== 'label' || annotation.at) return annotation;
      const box = this.bounds(this.scene.annotations.indexOf(annotation));
      return { ...annotation, at: [box.x, box.y] as [number, number] };
    }));
  }

  public pasteMarks(text: string): boolean {
    this.commitPendingCrop();
    if (!this.hasImage() || this.isDraggingHandle || this.isDraggingAnnotation || this.isCreating) return false;
    const annotations = decodeAnnotations(text);
    if (!annotations) return false;
    this.pasteCount = this.lastPastedMarks === text ? this.pasteCount + 1 : 1;
    this.lastPastedMarks = text;
    const first = this.scene.annotations.length;
    const copies = offsetAnnotations(annotations, this.pasteCount * 20);
    this.scene.annotations.push(...copies);
    this.setTool('select');
    this.selectMany(copies.map((_, index) => first + index));
    this.pushState();
    this.scheduleRender();
    return true;
  }

  private commitCropForInteraction(target: Element) {
    if (!this.isCropMode || this.isDraggingCrop || target.closest('#editor-crop-overlay, #btn-crop')) return;
    this.commitPendingCrop();
  }

  private bindEvents() {
    const commitCrop = (event: Event) => {
      if (event.target instanceof Element) this.commitCropForInteraction(event.target);
    };
    // Commit before focus/click handlers, including keyboard-activated buttons.
    window.addEventListener('mousedown', commitCrop, true);
    window.addEventListener('click', commitCrop, true);
    const isTextEditing = (target: EventTarget | null) => target instanceof HTMLElement &&
      (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable);
    window.addEventListener('copy', event => {
      if (isTextEditing(event.target) || !event.clipboardData) return;
      const text = this.copySelectedMarks();
      if (!text) return;
      event.clipboardData.setData('text/plain', text);
      event.preventDefault();
    });
    window.addEventListener('paste', event => {
      if (isTextEditing(event.target) || !event.clipboardData) return;
      if (this.pasteMarks(event.clipboardData.getData('text/plain'))) event.preventDefault();
    });
    this.handlesLayerEl.addEventListener('mousedown', (e) => this.handleMouseDown(e));
    this.handlesLayerEl.addEventListener('mouseleave', () => this.clearSnapGuide());
    this.viewportEl.addEventListener('mouseleave', () => this.clearSnapGuide());
    window.addEventListener('mousemove', (e) => this.handleMouseMove(e));
    window.addEventListener('mouseup', (e) => this.handleMouseUp(e));
    window.addEventListener('blur', () => this.handleMouseUp());

    // Prevent text / element drag selection artifacts in WebKitGTK
    window.addEventListener('selectstart', (e) => {
      const target = e.target as HTMLElement;
      if (target.tagName !== 'INPUT' && target.tagName !== 'TEXTAREA') {
        e.preventDefault();
      }
    });
    window.addEventListener('dragstart', (e) => {
      const target = e.target as HTMLElement;
      if (target.tagName !== 'A') {
        e.preventDefault();
      }
    });

    // Zoom on Ctrl/Cmd + Mouse Wheel
    this.viewportEl.addEventListener(
      'wheel',
      (e) => {
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          if (e.deltaY < 0) {
            this.zoomIn();
          } else {
            this.zoomOut();
          }
        }
      },
      { passive: false }
    );

    // Crop Overlay events
    if (this.editorCropOverlayEl) {
      this.editorCropOverlayEl.addEventListener('mousedown', (e) => this.handleCropMouseDown(e));
    }
    document.getElementById('btn-apply-crop')?.addEventListener('click', () => this.applyCrop());
    document.getElementById('btn-crop-fit-marks')?.addEventListener('click', () => this.fitCropToAnnotations(32));
    document.getElementById('btn-cancel-crop')?.addEventListener('click', () => this.cancelCropMode());
    document.getElementById('btn-reset-crop')?.addEventListener('click', () => this.resetCrop());
    this.cropPresetSelectEl?.addEventListener('change', () => {
      const val = this.cropPresetSelectEl?.value;
      if (val) this.applyCropPreset(val);
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Alt' || e.key === 'Escape') this.clearSnapGuide();
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement).tagName)) {
        return;
      }

      if (this.isCropMode) {
        if (e.key === 'Enter') {
          e.preventDefault();
          this.applyCrop();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          this.cancelCropMode();
        } else if ((e.ctrlKey || e.metaKey) && ['z', 'y', 'c', 'v'].includes(e.key.toLowerCase())) {
          this.commitPendingCrop();
        } else {
          return;
        }
        if (this.isCropMode || e.key === 'Enter' || e.key === 'Escape') return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (this.selection.size > 0) {
          e.preventDefault();
          const removed = new Set(this.selection);
          const kept = this.scene.annotations.map((_, i) => i).filter(i => !removed.has(i));
          this.scene.annotations = kept.map(i => this.scene.annotations[i]);
          this.scene.hidden_annotations = kept.flatMap((oldIndex, newIndex) =>
            this.scene.hidden_annotations?.includes(oldIndex) ? [newIndex] : []);
          this.selectedIndex = null;
          this.pushState();
          this.render();
          this.updateInspector();
        }
      } else if (e.key === 'Escape') {
        this.marquee = null;
        this.selectMany([]);
      } else if (e.ctrlKey || e.metaKey) {
        if (e.key === 'z') {
          e.preventDefault();
          this.undo();
        } else if (e.key === 'y') {
          e.preventDefault();
          this.redo();
        }
      }
    });
  }

  private getCanvasCoords(e: MouseEvent): { x: number; y: number } {
    const rect = this.handlesLayerEl.getBoundingClientRect();
    const scaleX = this.scene.canvas.width / rect.width;
    const scaleY = this.scene.canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  private distToSegment(p: { x: number; y: number }, v: { x: number; y: number }, w: { x: number; y: number }): number {
    const l2 = (v.x - w.x) * (v.x - w.x) + (v.y - w.y) * (v.y - w.y);
    if (l2 === 0) return Math.hypot(p.x - v.x, p.y - v.y);
    let t = ((p.x - v.x) * (w.x - v.x) + (p.y - v.y) * (w.y - v.y)) / l2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(p.x - (v.x + t * (w.x - v.x)), p.y - (v.y + t * (w.y - v.y)));
  }

  /**
   * Single source of truth for UI elements that are both rendered as snap guides
   * and eligible for snapping. Anything excluded here is neither shown nor snapped.
   */
  private getSnappableElements(): DetectedUiElement[] {
    if (!this.isSnapEnabled || this.isCropMode || this.uiElements.length === 0) {
      return [];
    }
    const activeType = (this.isDraggingAnnotation || this.isDraggingHandle) && this.selectedIndex !== null
      ? this.scene.annotations[this.selectedIndex]?.type ?? this.activeTool
      : this.activeTool;
    if (activeType === 'label') return [];

    const cw = this.scene.canvas.width;
    const ch = this.scene.canvas.height;
    const allowFullCanvas = activeType === 'mosaic';

    const result: DetectedUiElement[] = [];
    for (const el of this.uiElements) {
      if (el.width <= 0 || el.height <= 0) continue;
      if (!allowFullCanvas && cw > 200 && ch > 200 && el.width >= cw * 0.92 && el.height >= ch * 0.92) {
        continue;
      }
      const isDup = result.some(
        (r) =>
          Math.abs(r.x - el.x) < 2 &&
          Math.abs(r.y - el.y) < 2 &&
          Math.abs(r.width - el.width) < 2 &&
          Math.abs(r.height - el.height) < 2
      );
      if (!isDup) result.push(el);
    }
    return result;
  }

  private findSnapPoint(x: number, y: number, threshold: number = 18): {
    x: number;
    y: number;
    snapped: boolean;
    element?: DetectedUiElement;
  } {
    const elements = this.getSnappableElements();
    if (elements.length === 0) {
      return { x, y, snapped: false };
    }

    const zoom = Math.max(0.25, Math.min(1, this.zoomLevel || 1));
    const effectiveThreshold = threshold / zoom;
    let bestDist = effectiveThreshold;
    let bestArea = Infinity;
    let bestPt: { x: number; y: number; el: DetectedUiElement } | null = null;

    for (const el of elements) {
      // Ignore elements whose bounding box is completely away from the cursor
      if (
        x < el.x - effectiveThreshold ||
        x > el.x + el.width + effectiveThreshold ||
        y < el.y - effectiveThreshold ||
        y > el.y + el.height + effectiveThreshold
      ) {
        continue;
      }

      const elArea = el.width * el.height;
      const pts = [
        // 4 corners
        { x: el.x, y: el.y },
        { x: el.x + el.width, y: el.y },
        { x: el.x, y: el.y + el.height },
        { x: el.x + el.width, y: el.y + el.height },
        // Edges center
        { x: el.x + el.width / 2, y: el.y },
        { x: el.x + el.width / 2, y: el.y + el.height },
        { x: el.x, y: el.y + el.height / 2 },
        { x: el.x + el.width, y: el.y + el.height / 2 },
        // Center
        { x: el.x + el.width / 2, y: el.y + el.height / 2 },
      ];

      for (const pt of pts) {
        const dist = Math.hypot(x - pt.x, y - pt.y);
        if (dist < bestDist - 1e-6 || (Math.abs(dist - bestDist) <= 1e-6 && elArea < bestArea)) {
          bestDist = dist;
          bestArea = elArea;
          bestPt = { ...pt, el };
        }
      }
    }

    if (bestPt) {
      return { x: bestPt.x, y: bestPt.y, snapped: true, element: bestPt.el };
    }
    return { x, y, snapped: false };
  }

  /**
   * Find a UI element that matches the dragged rectangle [x1, y1] to [x2, y2].
   * If a UI element has strong overlap or the drag covers it, snaps to that UI element.
   */
  private findSnapElementForRect(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    threshold: number = 24
  ): {
    snapped: boolean;
    element?: DetectedUiElement;
    rect?: [number, number, number, number];
  } {
    const elements = this.getSnappableElements();
    if (elements.length === 0) {
      return { snapped: false };
    }

    const minX = Math.min(x1, x2);
    const minY = Math.min(y1, y2);
    const maxX = Math.max(x1, x2);
    const maxY = Math.max(y1, y2);
    const w = maxX - minX;
    const h = maxY - minY;

    let bestElement: DetectedUiElement | null = null;
    let bestScore = Infinity;

    for (const el of elements) {

      // 1. Proximity of corners:
      // Does (x1, y1) start near top-left of el AND (x2, y2) near bottom-right?
      const d1 = Math.hypot(minX - el.x, minY - el.y);
      const d2 = Math.hypot(maxX - (el.x + el.width), maxY - (el.y + el.height));
      if (d1 < threshold * 1.5 && d2 < threshold * 1.5) {
        const score = (d1 + d2) / 2;
        if (score < bestScore) {
          bestScore = score;
          bestElement = el;
          continue;
        }
      }

      // 2. Overlap / Bounding box coverage:
      const interLeft = Math.max(minX, el.x);
      const interTop = Math.max(minY, el.y);
      const interRight = Math.min(maxX, el.x + el.width);
      const interBottom = Math.min(maxY, el.y + el.height);

      if (interRight > interLeft && interBottom > interTop) {
        const interArea = (interRight - interLeft) * (interBottom - interTop);
        const elArea = el.width * el.height;
        const dragArea = Math.max(1, w * h);

        const overlapRatio = interArea / elArea;
        const coverageRatio = interArea / dragArea;

        // If drag rectangle closely matches the element (prefer highest IoU regardless of element size)
        if (overlapRatio > 0.45 && coverageRatio > 0.35) {
          const unionArea = elArea + dragArea - interArea;
          const iou = unionArea > 0 ? interArea / unionArea : 0;
          const score = (1 - iou) * 100;
          if (score < bestScore) {
            bestScore = score;
            bestElement = el;
          }
        }
      }
    }

    if (bestElement) {
      return {
        snapped: true,
        element: bestElement,
        rect: [
          Math.round(bestElement.x),
          Math.round(bestElement.y),
          Math.round(bestElement.width),
          Math.round(bestElement.height),
        ],
      };
    }

    return { snapped: false };
  }

  /**
   * Find a UI element to snap to when moving an existing rectangular annotation.
   */
  private findSnapElementForMove(
    x: number,
    y: number,
    w: number,
    h: number,
    threshold: number = 24
  ): {
    snapped: boolean;
    element?: DetectedUiElement;
    rect?: [number, number, number, number];
  } {
    const elements = this.getSnappableElements();
    if (elements.length === 0) {
      return { snapped: false };
    }

    const centerX = x + w / 2;
    const centerY = y + h / 2;

    let bestElement: DetectedUiElement | null = null;
    let bestDist = threshold;

    for (const el of elements) {

      const elCenterX = el.x + el.width / 2;
      const elCenterY = el.y + el.height / 2;

      // Check top-left alignment
      const distTopLeft = Math.hypot(x - el.x, y - el.y);
      // Check center alignment
      const distCenter = Math.hypot(centerX - elCenterX, centerY - elCenterY);

      const minDist = Math.min(distTopLeft, distCenter);
      if (minDist < bestDist) {
        bestDist = minDist;
        bestElement = el;
      }
    }

    if (bestElement) {
      return {
        snapped: true,
        element: bestElement,
        rect: [
          Math.round(bestElement.x),
          Math.round(bestElement.y),
          Math.round(bestElement.width),
          Math.round(bestElement.height),
        ],
      };
    }

    return { snapped: false };
  }

  private findSnapElementAtPoint(x: number, y: number): {
    snapped: boolean; element?: DetectedUiElement; rect?: [number, number, number, number];
  } {
    const elements = this.getSnappableElements();
    if (elements.length === 0) return { snapped: false };
    const candidates = elements.filter(el =>
      x >= el.x && x <= el.x + el.width && y >= el.y && y <= el.y + el.height);
    candidates.sort((a, b) => a.width * a.height - b.width * b.height);
    const element = candidates[0];
    return element ? { snapped: true, element, rect: [Math.round(element.x), Math.round(element.y), Math.round(element.width), Math.round(element.height)] }
      : this.findSnapElementForMove(x, y, 0, 0);
  }

  public clearSnapGuide(): void {
    this.setHoverPreview(null);
    this.renderAllSnapTargets();
  }

  private setHoverPreview(annotation: Annotation | null): void {
    const key = annotation ? JSON.stringify(annotation) : '';
    if (key === this.hoverPreviewKey) return;
    this.hoverPreview = annotation;
    this.hoverPreviewKey = key;
    this.hoverPreviewRevision++;
    this.scheduleRender();
  }

  private creationSnap(x: number, y: number, bypass: boolean) {
    if (this.activeTool === 'label') return { x, y, snapped: false, element: undefined, fromPoint: false };
    if (bypass) return { x, y, snapped: false, element: undefined, fromPoint: false };
    const point = this.findSnapPoint(x, y);
    if (point.snapped) return { ...point, fromPoint: true };
    const hit = this.findSnapElementAtPoint(x, y);
    return hit.snapped && hit.element
      ? { x: hit.element.x + hit.element.width / 2, y: hit.element.y + hit.element.height / 2,
          snapped: true, element: hit.element, fromPoint: false }
      : { ...point, fromPoint: false };
  }

  private createSnappedAnnotation(type: string, snap: { x: number; y: number; snapped: boolean; element?: DetectedUiElement }): Annotation {
    const annotation = this.createDefaultAnnotation(type, snap.x, snap.y);
    if (annotation.type !== 'label' && snap.snapped && snap.element && 'target' in annotation) {
      const el = snap.element;
      annotation.target = [Math.round(el.x), Math.round(el.y), Math.round(el.width), Math.round(el.height)];
    }
    if (annotation.type === 'arrow') {
      const { width, height } = this.scene.canvas;
      let x = snap.x - 80, y = snap.y - 60;
      if (x < 10) x = Math.min(width - 10, snap.x + 80);
      if (y < 10) y = Math.min(height - 10, snap.y + 60);
      annotation.start = [Math.round(x), Math.round(y)];
    }
    return annotation;
  }

  /**
   * Keep every snap target visible while snapping is enabled, and highlight the active one.
   */
  private renderAllSnapTargets(snap?: { x: number; y: number; snapped: boolean; element?: DetectedUiElement }) {
    if (!this.snapGuideLayerEl) return;
    const elements = this.getSnappableElements();
    if (elements.length === 0) {
      this.setHoverPreview(null);
      this.snapGuideLayerEl.innerHTML = '';
      this.activeSnapLayerEl = null;
      this.snapTargetsKey = '';
      return;
    }

    const targetsKey = elements.map((el) => `${el.x},${el.y},${el.width},${el.height}`).join(';');
    if (!this.activeSnapLayerEl || !this.snapGuideLayerEl.contains(this.activeSnapLayerEl) || this.snapTargetsKey !== targetsKey) {
      const targets = elements.map((el) => `
        <rect class="snap-target-rect" x="${el.x}" y="${el.y}"
          width="${el.width}" height="${el.height}" rx="3" />
      `).join('');
      this.snapGuideLayerEl.innerHTML = `<g class="snap-targets">${targets}</g><g class="active-snap-layer"></g>`;
      this.activeSnapLayerEl = this.snapGuideLayerEl.querySelector('.active-snap-layer');
      this.snapTargetsKey = targetsKey;
    }

    if (!snap?.snapped || !snap.element || !this.activeSnapLayerEl) {
      this.setHoverPreview(null);
      if (this.activeSnapLayerEl) this.activeSnapLayerEl.innerHTML = '';
      return;
    }

    const el = snap.element;
    const badgeText = el.name ? `[${el.role}] ${el.name}` : `[${el.role}]`;
    const badgeW = Math.max(50, Math.min(200, badgeText.length * 7 + 10));
    const badgeY = Math.max(0, el.y - 18);

    this.activeSnapLayerEl.innerHTML = `
      <rect
        class="snap-target-rect active"
        x="${el.x}"
        y="${el.y}"
        width="${el.width}"
        height="${el.height}"
        pointer-events="none"
      />
      <g class="active-snap-indicator">
        <circle cx="${snap.x}" cy="${snap.y}" r="6" fill="#38bdf8" stroke="#ffffff" stroke-width="2" />
        <circle cx="${snap.x}" cy="${snap.y}" r="2" fill="#ffffff" />
        <rect x="${el.x}" y="${badgeY}" width="${badgeW}" height="16" fill="#0284c7" rx="3" opacity="0.9" />
        <text x="${el.x + 5}" y="${badgeY + 12}" fill="#ffffff" font-size="10" font-weight="600" font-family="sans-serif">${escapeXml(badgeText)}</text>
      </g>
    `;
  }

  private findAnnotationAt(x: number, y: number): number | null {
    for (let i = this.scene.annotations.length - 1; i >= 0; i--) {
      if (this.scene.hidden_annotations?.includes(i)) continue;
      const anno = this.scene.annotations[i];
      if (anno.type === 'label' || anno.type === 'text' || anno.type === 'keycap' || anno.type === 'action-icon' || anno.type === 'status') {
        const box = this.bounds(i);
        if (box.width > 0 && box.height > 0 && x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height) return i;
        continue;
      }
      if (anno.type === 'dimension') {
        const start = anno.start ?? (anno.target ? [anno.target[0], anno.target[1]] : [100, 100]);
        const end = anno.end ?? (anno.target ? [anno.target[0] + anno.target[2], anno.target[1]] : [220, 100]);
        if (this.distToSegment({ x, y }, { x: start[0], y: start[1] }, { x: end[0], y: end[1] }) <= 18) {
          return i;
        }
        const box = this.bounds(i);
        if (box.width > 0 && box.height > 0 && x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height) return i;
        continue;
      }
      if (anno.type === 'arrow') {
        const arrow = anno as ArrowAnnotation;
        const start = arrow.start ?? [100, 100];
        const end = arrow.end ?? [200, 200];
        if (arrow.arrow_skin === 'elbow') {
          const dx = end[0] - start[0];
          const dy = end[1] - start[1];
          const corner = Math.abs(dx) >= Math.abs(dy) ? { x: end[0], y: start[1] } : { x: start[0], y: end[1] };
          if (
            this.distToSegment({ x, y }, { x: start[0], y: start[1] }, corner) <= 18 ||
            this.distToSegment({ x, y }, corner, { x: end[0], y: end[1] }) <= 18
          ) {
            return i;
          }
        }
        if (this.distToSegment({ x, y }, { x: start[0], y: start[1] }, { x: end[0], y: end[1] }) <= 16) {
          return i;
        }
      } else if (anno.type === 'bezier-arrow') {
        const b = anno as BezierArrowAnnotation;
        const p0 = { x: b.start[0], y: b.start[1] };
        const p1 = { x: b.control[0], y: b.control[1] };
        const p2 = { x: b.end[0], y: b.end[1] };
        if (b.arrow_skin === 'elbow') {
          const dHv = Math.abs(p1.y - p0.y) + Math.abs(p1.x - p2.x);
          const dVh = Math.abs(p1.x - p0.x) + Math.abs(p1.y - p2.y);
          const corner = dHv <= dVh ? { x: p2.x, y: p0.y } : { x: p0.x, y: p2.y };
          if (
            this.distToSegment({ x, y }, p0, corner) <= 18 ||
            this.distToSegment({ x, y }, corner, p2) <= 18
          ) {
            return i;
          }
        }
        for (let step = 0; step <= 10; step++) {
          const t = step / 10;
          const cx = (1 - t) * (1 - t) * p0.x + 2 * (1 - t) * t * p1.x + t * t * p2.x;
          const cy = (1 - t) * (1 - t) * p0.y + 2 * (1 - t) * t * p1.y + t * t * p2.y;
          if (Math.hypot(x - cx, y - cy) <= 18) {
            return i;
          }
        }
      } else if (anno.type === 'pin' && Array.isArray((anno as any).target)) {
        const [tx, ty, tw, th] = (anno as any).target;
        // Check target bounds
        const pad = 8;
        if (x >= tx - pad && x <= tx + tw + pad && y >= ty - pad && y <= ty + th + pad) {
          return i;
        }
        // Also check pin head circle based on position
        const pos = (anno as any).position || 'top';
        let hx = tx + tw / 2;
        let hy = ty - 24;
        if (pos === 'bottom') hy = ty + th + 24;
        else if (pos === 'left') { hx = tx - 24; hy = ty + th / 2; }
        else if (pos === 'right') { hx = tx + tw + 24; hy = ty + th / 2; }
        if (Math.hypot(x - hx, y - hy) <= 24) {
          return i;
        }
      } else if ('target' in anno && Array.isArray((anno as any).target)) {
        const [tx, ty, tw, th] = (anno as any).target;
        const pad = 8;
        if (x >= tx - pad && x <= tx + tw + pad && y >= ty - pad && y <= ty + th + pad) {
          return i;
        }
      }
    }
    return null;
  }

  private annotationDragState(index: number) {
    const state = JSON.parse(JSON.stringify(this.scene.annotations[index]));
    const box = this.bounds(index);
    state._initialBounds = box;
    if (state.type === 'label' && !state.at) {
      state.at = [box.x, box.y];
    }
    if (state.type === 'magnifier') {
      const visibleIndices = this.scene.annotations.map((_, i) => i)
        .filter(i => !this.scene.hidden_annotations?.includes(i));
      const renderedIdx = visibleIndices.indexOf(index);
      const lensEl = renderedIdx >= 0
        ? this.svgLayerEl.querySelector<SVGElement>(`[data-magnifier-lens="${renderedIdx}"]`)
        : this.svgLayerEl.querySelector<SVGElement>(`[data-magnifier-lens]`);
      const [tx, ty, tw, th] = state.target ?? [0, 0, 48, 48];
      const lx = state.at ? state.at[0] : (lensEl ? Number(lensEl.dataset.cx) : tx + tw + 90);
      const ly = state.at ? state.at[1] : (lensEl ? Number(lensEl.dataset.cy) : ty + th / 2);
      state._initialLensCenter = [lx, ly];
    }
    return state;
  }

  private handleMouseDown(e: MouseEvent) {
    if (e.button !== 0 || this.isCropMode) return;
    this.setHoverPreview(null);
    const target = e.target as SVGElement;
    const coords = this.getCanvasCoords(e);

    // 1. Check if clicking on an interactive handle or selection proxy
    if (target.dataset.handleType && target.dataset.annotationIndex !== undefined) {
      const idx = parseInt(target.dataset.annotationIndex, 10);
      if (target.dataset.handleType === 'select-anno') {
        if (e.shiftKey) { this.toggleSelection(idx); return; }
        if (target.dataset.stepPosition) {
          this.stepBadgeClick = { index: idx, x: e.clientX, y: e.clientY, position: target.dataset.stepPosition as PositionHint };
        }
        this.selectedIndex = idx;
        this.isDraggingAnnotation = true;
        this.dragStartX = coords.x;
        this.dragStartY = coords.y;
        this.initialAnnotationState = this.annotationDragState(idx);
        this.updateHandles();
        this.updateInspector();
        e.stopPropagation();
        return;
      }

      this.isDraggingHandle = true;
      this.activeHandle = {
        type: target.dataset.handleType,
        index: idx,
      };
      this.dragStartX = coords.x;
      this.dragStartY = coords.y;
      this.initialAnnotationState = this.annotationDragState(idx);
      e.stopPropagation();
      return;
    }

    // 2. Creating a new mark
    if (this.activeTool !== 'select') {
      const snap = this.creationSnap(coords.x, coords.y, e.altKey);
      this.isCreating = true;
      this.createMouseDownClientX = e.clientX ?? coords.x;
      this.createMouseDownClientY = e.clientY ?? coords.y;
      this.hasDraggedCreate = false;

      const newAnno = this.createSnappedAnnotation(this.activeTool, snap);
      // Keep point snap as drag origin, but do not warp rectangle drags to an element's center.
      const useSnapOrigin = snap.fromPoint || !('target' in newAnno);
      this.createStartX = useSnapOrigin ? snap.x : coords.x;
      this.createStartY = useSnapOrigin ? snap.y : coords.y;
      this.clearSnapGuide();
      if (this.activeTool === 'arrow') {
        (newAnno as ArrowAnnotation).start = [Math.round(snap.x), Math.round(snap.y)];
        (newAnno as ArrowAnnotation).end = [Math.round(snap.x + 1), Math.round(snap.y + 1)];
      }
      this.scene.annotations.push(newAnno);
      this.selectedIndex = this.scene.annotations.length - 1;
      this.initialAnnotationState = JSON.parse(JSON.stringify(newAnno));
      this.render();
      return;
    }

    // 3. Selection mode: hit-test existing annotations fallback
    const hitIdx = this.findAnnotationAt(coords.x, coords.y);
    if (hitIdx !== null) {
      if (e.shiftKey) { this.toggleSelection(hitIdx); return; }
      this.selectedIndex = hitIdx;
      this.isDraggingAnnotation = true;
      this.dragStartX = coords.x;
      this.dragStartY = coords.y;
      this.initialAnnotationState = this.annotationDragState(hitIdx);
      this.updateHandles();
      this.updateInspector();
      return;
    }

    this.marquee = {x:coords.x,y:coords.y,endX:coords.x,endY:coords.y,initial:e.shiftKey ? [...this.selection] : []};
    this.selectedIndex = null;
    this.updateHandles();
    this.updateInspector();
  }

  private handleMouseMove(e: MouseEvent) {
    if (this.stepBadgeClick) {
      if (Math.hypot(e.clientX - this.stepBadgeClick.x, e.clientY - this.stepBadgeClick.y) < 4) return;
      this.stepBadgeClick = null;
    }
    if (this.isCropMode) {
      if (this.isDraggingCrop) {
        this.handleCropMouseMove(e);
      }
      return;
    }
    const coords = this.getCanvasCoords(e);

    if (this.marquee) { this.marquee.endX = coords.x; this.marquee.endY = coords.y; this.updateHandles(); return; }
    // Dragging an interactive handle
    if (this.isDraggingHandle && this.activeHandle && this.initialAnnotationState) {
      const snap = e.altKey ? { x: coords.x, y: coords.y, snapped: false } : this.findSnapPoint(coords.x, coords.y);
      this.renderAllSnapTargets(snap);

      const idx = this.activeHandle.index;
      const anno = this.scene.annotations[idx];
      const initial = this.initialAnnotationState;
      const curX = snap.x;
      const curY = snap.y;
      const dx = curX - this.dragStartX;
      const dy = curY - this.dragStartY;

      if (anno.type === 'arrow' || anno.type === 'dimension') {
        const line = anno as any;
        if (this.activeHandle.type === 'start') {
          line.start = [Math.round(snap.snapped ? curX : (initial.start?.[0] ?? 0) + dx), Math.round(snap.snapped ? curY : (initial.start?.[1] ?? 0) + dy)];
        } else if (this.activeHandle.type === 'end') {
          line.end = [Math.round(snap.snapped ? curX : (initial.end?.[0] ?? 100) + dx), Math.round(snap.snapped ? curY : (initial.end?.[1] ?? 100) + dy)];
        }
      } else if (anno.type === 'bezier-arrow') {
        const b = anno as BezierArrowAnnotation;
        if (this.activeHandle.type === 'start') {
          b.start = [Math.round(snap.snapped ? curX : initial.start[0] + dx), Math.round(snap.snapped ? curY : initial.start[1] + dy)];
        } else if (this.activeHandle.type === 'end') {
          b.end = [Math.round(snap.snapped ? curX : initial.end[0] + dx), Math.round(snap.snapped ? curY : initial.end[1] + dy)];
        } else if (this.activeHandle.type === 'control') {
          b.control = [Math.round(initial.control[0] + dx), Math.round(initial.control[1] + dy)];
        }
      } else if (anno.type === 'magnifier' && this.activeHandle.type === 'lens') {
        (anno as any).at = [Math.round(coords.x), Math.round(coords.y)];
      } else if (anno.type === 'magnifier' && this.activeHandle.type === 'lens-radius') {
        const [lx, ly] = initial._initialLensCenter ?? (anno.at ?? [anno.target[0] + anno.target[2] + 90, anno.target[1] + anno.target[3] / 2]);
        const newRadius = Math.round(Math.max(24, Math.min(240, Math.hypot(coords.x - lx, coords.y - ly))));
        (anno as any).radius = newRadius;
      } else if (this.activeHandle.type === 'scale' && (anno.type === 'label' || anno.type === 'text' || anno.type === 'keycap' || anno.type === 'action-icon' || anno.type === 'status')) {
        const b = initial._initialBounds ?? { x: this.dragStartX - 32, y: this.dragStartY - 32, width: 32, height: 32 };
        const origW = Math.max(16, b.width);
        const origH = Math.max(16, b.height);
        const origDiag = Math.hypot(origW, origH);
        const curDiag = Math.hypot(Math.max(8, coords.x - b.x), Math.max(8, coords.y - b.y));
        const ratio = Math.max(0.25, Math.min(6.0, curDiag / origDiag));
        if (anno.type === 'action-icon') {
          const baseSize = Number(initial.size ?? 36);
          (anno as any).size = Math.round(Math.max(16, Math.min(128, baseSize * ratio)));
        } else if (anno.type === 'status') {
          const baseSize = Number(initial.size ?? 32);
          (anno as any).size = Math.round(Math.max(16, Math.min(128, baseSize * ratio)));
        } else {
          const baseFont = Number(initial.font_size ?? (anno.type === 'text' ? 20 : 14));
          (anno as any).font_size = Math.round(Math.max(10, Math.min(120, baseFont * ratio)));
        }
      } else if (anno.type === 'action-icon' && this.activeHandle.type === 'end') {
        (anno as any).end = [Math.round(coords.x), Math.round(coords.y)];
      } else if ('target' in anno) {
        const target = (anno as any).target;
        const initTarget = initial.target;
        if (this.activeHandle.type === 'move') {
          const rawX = Math.max(0, Math.round(initTarget[0] + coords.x - this.dragStartX));
          const rawY = Math.max(0, Math.round(initTarget[1] + coords.y - this.dragStartY));
          let moved = !e.altKey ? this.findSnapElementForMove(rawX, rawY, initTarget[2], initTarget[3]) : { snapped: false };
          if (!e.altKey && !moved.snapped) {
            moved = this.findSnapElementAtPoint(coords.x, coords.y);
          }
          target[0] = moved.rect?.[0] ?? rawX;
          target[1] = moved.rect?.[1] ?? rawY;
          if (moved.rect && ['badge', 'step-arrow', 'label', 'rect', 'rounded-rect', 'spotlight', 'mosaic', 'callout', 'step-callout', 'circle', 'pin'].includes(anno.type)) {
            target[2] = moved.rect[2]; target[3] = moved.rect[3];
          }
          this.renderAllSnapTargets(moved.rect ? { x: target[0], y: target[1], snapped: true, element: moved.element } : undefined);
        } else if (this.activeHandle.type === 'nw') {
          const right = initTarget[0] + initTarget[2];
          const bottom = initTarget[1] + initTarget[3];
          const newX = Math.min(right - 20, Math.max(0, Math.round(snap.snapped ? curX : initTarget[0] + dx)));
          const newY = Math.min(bottom - 20, Math.max(0, Math.round(snap.snapped ? curY : initTarget[1] + dy)));
          target[0] = newX;
          target[1] = newY;
          target[2] = Math.max(20, right - newX);
          target[3] = Math.max(20, bottom - newY);
        } else if (this.activeHandle.type === 'ne') {
          const bottom = initTarget[1] + initTarget[3];
          const newY = Math.min(bottom - 20, Math.max(0, Math.round(snap.snapped ? curY : initTarget[1] + dy)));
          const newW = snap.snapped ? Math.max(20, Math.round(curX - initTarget[0])) : Math.max(20, Math.round(initTarget[2] + dx));
          target[1] = newY;
          target[2] = newW;
          target[3] = Math.max(20, bottom - newY);
        } else if (this.activeHandle.type === 'sw') {
          const right = initTarget[0] + initTarget[2];
          const newX = Math.min(right - 20, Math.max(0, Math.round(snap.snapped ? curX : initTarget[0] + dx)));
          const newH = snap.snapped ? Math.max(20, Math.round(curY - initTarget[1])) : Math.max(20, Math.round(initTarget[3] + dy));
          target[0] = newX;
          target[2] = Math.max(20, right - newX);
          target[3] = newH;
        } else if (this.activeHandle.type === 'se') {
          let rectSnapped = false;
          if (!e.altKey && this.isSnapEnabled) {
            const rectSnap = this.findSnapElementForRect(initTarget[0], initTarget[1], coords.x, coords.y);
            if (rectSnap.snapped && rectSnap.element && rectSnap.rect) {
              target[2] = Math.max(20, rectSnap.rect[0] + rectSnap.rect[2] - initTarget[0]);
              target[3] = Math.max(20, rectSnap.rect[1] + rectSnap.rect[3] - initTarget[1]);
              this.renderAllSnapTargets({ x: rectSnap.rect[0], y: rectSnap.rect[1], snapped: true, element: rectSnap.element });
              rectSnapped = true;
            }
          }
          if (!rectSnapped) {
            const newW = snap.snapped ? Math.max(20, curX - initTarget[0]) : Math.max(20, Math.round(initTarget[2] + dx));
            const newH = snap.snapped ? Math.max(20, curY - initTarget[1]) : Math.max(20, Math.round(initTarget[3] + dy));
            target[2] = Math.round(newW);
            target[3] = Math.round(newH);
          }
        }
      }

      this.updateDragHandles(idx);
      this.scheduleRender();
      return;
    }

    // Dragging to move the entire annotation
    if (this.isDraggingAnnotation && this.selectedIndex !== null && this.initialAnnotationState) {
      const anno = this.scene.annotations[this.selectedIndex];
      const initial = this.initialAnnotationState;
      const dx = coords.x - this.dragStartX;
      const dy = coords.y - this.dragStartY;

      if (anno.type === 'arrow' || anno.type === 'dimension') {
        this.renderAllSnapTargets();
        const line = anno as any;
        if (initial.start && initial.end) {
          line.start = [Math.round(initial.start[0] + dx), Math.round(initial.start[1] + dy)];
          line.end = [Math.round(initial.end[0] + dx), Math.round(initial.end[1] + dy)];
        }
      } else if (anno.type === 'bezier-arrow') {
        this.renderAllSnapTargets();
        const b = anno as BezierArrowAnnotation;
        b.start = [Math.round(initial.start[0] + dx), Math.round(initial.start[1] + dy)];
        b.control = [Math.round(initial.control[0] + dx), Math.round(initial.control[1] + dy)];
        b.end = [Math.round(initial.end[0] + dx), Math.round(initial.end[1] + dy)];
      } else if (anno.type === 'label' || anno.type === 'text' || anno.type === 'keycap' || anno.type === 'action-icon' || anno.type === 'status') {
        const origin = initial.at ?? [0, 0];
        (anno as any).at = [Math.round(origin[0] + dx), Math.round(origin[1] + dy)];
        if (anno.type === 'action-icon' && Array.isArray(initial.end)) {
          (anno as any).end = [Math.round(initial.end[0] + dx), Math.round(initial.end[1] + dy)];
        }
        this.renderAllSnapTargets();
      } else if ('target' in anno && Array.isArray((anno as any).target)) {
        const target = (anno as any).target;
        const initTarget = initial.target;
        const rawX = Math.max(0, Math.round(initTarget[0] + dx));
        const rawY = Math.max(0, Math.round(initTarget[1] + dy));

        if (!e.altKey && this.isSnapEnabled) {
          const isBadge = anno.type === 'badge' || anno.type === 'step-arrow';
          let snap = isBadge
            ? this.findSnapElementAtPoint(coords.x, coords.y)
            : this.findSnapElementForMove(rawX, rawY, initTarget[2], initTarget[3]);
          if (!snap.snapped) {
            snap = this.findSnapElementAtPoint(coords.x, coords.y);
          }
          if (snap.snapped && snap.element && snap.rect) {
            target[0] = snap.rect[0];
            target[1] = snap.rect[1];
            if (isBadge || ['rect', 'rounded-rect', 'spotlight', 'mosaic', 'callout', 'step-callout', 'circle', 'pin'].includes(anno.type)) {
              target[2] = snap.rect[2];
              target[3] = snap.rect[3];
            }
            this.renderAllSnapTargets({ x: snap.rect[0], y: snap.rect[1], snapped: true, element: snap.element });
          } else {
            target[0] = rawX;
            target[1] = rawY;
            this.renderAllSnapTargets();
          }
        } else {
          target[0] = rawX;
          target[1] = rawY;
          this.renderAllSnapTargets();
        }
      }

      this.updateDragHandles(this.selectedIndex);
      this.scheduleRender();
      return;
    }

    // Dragging to create a new mark
    if (this.isCreating && this.selectedIndex !== null) {
      if (!this.hasDraggedCreate) {
        const clientX = e.clientX ?? coords.x;
        const clientY = e.clientY ?? coords.y;
        if (Math.hypot(clientX - this.createMouseDownClientX, clientY - this.createMouseDownClientY) < 8) {
          return;
        }
        this.hasDraggedCreate = true;
      }
      const snap = e.altKey ? { x: coords.x, y: coords.y, snapped: false } : this.findSnapPoint(coords.x, coords.y);

      const endX = snap.x;
      const endY = snap.y;
      const anno = this.scene.annotations[this.selectedIndex];
      const width = endX - this.createStartX;
      const height = endY - this.createStartY;

      if (anno.type === 'arrow' || anno.type === 'dimension') {
        this.renderAllSnapTargets(snap);
        const line = anno as any;
        line.start = [Math.round(this.createStartX), Math.round(this.createStartY)];
        line.end = [Math.round(endX), Math.round(endY)];
      } else if (anno.type === 'bezier-arrow') {
        this.renderAllSnapTargets(snap);
        const b = anno as BezierArrowAnnotation;
        b.start = [Math.round(this.createStartX), Math.round(this.createStartY)];
        b.end = [Math.round(endX), Math.round(endY)];
        b.control = [
          Math.round((this.createStartX + endX) / 2),
          Math.round((this.createStartY + endY) / 2 - 50),
        ];
      } else if (anno.type === 'label' || anno.type === 'text' || anno.type === 'keycap' || anno.type === 'status') {
        (anno as any).at = [Math.round(endX), Math.round(endY)];
      } else if (anno.type === 'action-icon') {
        if ((anno as any).action === 'drag') {
          (anno as any).at = [Math.round(this.createStartX), Math.round(this.createStartY)];
          (anno as any).end = [Math.round(endX), Math.round(endY)];
        } else {
          (anno as any).at = [Math.round(endX), Math.round(endY)];
        }
      } else if ('target' in anno) {
        let rectSnapped = false;
        if (!e.altKey && this.isSnapEnabled) {
          const rectSnap = this.findSnapElementForRect(this.createStartX, this.createStartY, coords.x, coords.y);
          if (rectSnap.snapped && rectSnap.element && rectSnap.rect) {
            (anno as any).target = [rectSnap.rect[0], rectSnap.rect[1], rectSnap.rect[2], rectSnap.rect[3]];
            this.renderAllSnapTargets({ x: rectSnap.rect[0], y: rectSnap.rect[1], snapped: true, element: rectSnap.element });
            rectSnapped = true;
          }
        }

        if (!rectSnapped) {
          this.renderAllSnapTargets(snap);
          const x = Math.min(this.createStartX, endX);
          const y = Math.min(this.createStartY, endY);
          const w = Math.max(20, Math.abs(width));
          const h = Math.max(20, Math.abs(height));
          (anno as any).target = [Math.round(x), Math.round(y), Math.round(w), Math.round(h)];
        }
      }

      this.scheduleRender();
      return;
    }

    // Hovering mode (not dragging)
    const cw = this.scene.canvas.width;
    const ch = this.scene.canvas.height;
    const isInsideCanvas = coords.x >= 0 && coords.x <= cw && coords.y >= 0 && coords.y <= ch;

    if (this.activeTool !== 'select' && this.isSnapEnabled && isInsideCanvas) {
      const snap = this.creationSnap(coords.x, coords.y, e.altKey);
      this.renderAllSnapTargets(snap);
      const overCanvas = e.target instanceof Node && this.canvasContainerEl.contains(e.target);
      this.setHoverPreview(overCanvas && snap.snapped ? this.createSnappedAnnotation(this.activeTool, snap) : null);
    } else {
      this.clearSnapGuide();
    }
  }

  private handleMouseUp(event?: MouseEvent) {
    const badgeClick = this.stepBadgeClick;
    this.stepBadgeClick = null;
    if (badgeClick && event && Math.hypot(event.clientX - badgeClick.x, event.clientY - badgeClick.y) < 4) {
      const annotation = this.scene.annotations[badgeClick.index];
      if (annotation?.type === 'step-arrow' || (annotation?.type === 'badge' && annotation.arrow)) {
        const positions: PositionHint[] = ['top', 'right', 'bottom', 'left'];
        annotation.position = positions[(positions.indexOf(badgeClick.position) + 1) % positions.length];
        this.scheduleRender();
      }
    }
    if (this.marquee) {
      const m = this.marquee; this.marquee = null;
      const indices = new Set(m.initial);
      if (Math.hypot(m.endX-m.x,m.endY-m.y)>3) this.scene.annotations.forEach((_,i)=>{
        if (this.scene.hidden_annotations?.includes(i)) return;
        const b = this.bounds(i);
        if (b.x<=Math.max(m.x,m.endX) && b.x+b.width>=Math.min(m.x,m.endX) && b.y<=Math.max(m.y,m.endY) && b.y+b.height>=Math.min(m.y,m.endY)) indices.add(i);
      });
      this.selectMany([...indices]); return;
    }
    if (this.isCropMode) {
      if (this.isDraggingCrop) {
        this.handleCropMouseUp();
      }
      return;
    }
    try {
      this.clearSnapGuide();

      if (this.isCreating && this.selectedIndex !== null) {
        const anno = this.scene.annotations[this.selectedIndex];
        if (anno.type === 'arrow') {
          const arrow = anno as ArrowAnnotation;
          const dist = Math.hypot(
            (arrow.end?.[0] ?? 0) - (arrow.start?.[0] ?? 0),
            (arrow.end?.[1] ?? 0) - (arrow.start?.[1] ?? 0)
          );
          if (dist < 10) {
            const cw = this.scene.canvas.width;
            const ch = this.scene.canvas.height;
            let sx = this.createStartX - 80;
            let sy = this.createStartY - 60;
            if (sx < 10) sx = Math.min(cw - 10, this.createStartX + 80);
            if (sy < 10) sy = Math.min(ch - 10, this.createStartY + 60);
            arrow.start = [Math.round(sx), Math.round(sy)];
            arrow.end = [Math.round(this.createStartX), Math.round(this.createStartY)];
            this.render();
          }
        }
      }

      if (this.isDraggingHandle || this.isDraggingAnnotation || this.isCreating) {
        const wasCreating = this.isCreating;
        this.isDraggingHandle = false;
        this.isDraggingAnnotation = false;
        this.isCreating = false;
        this.hasDraggedCreate = false;
        this.activeHandle = null;
        this.initialAnnotationState = null;
        this.clearSnapGuide();
        if (wasCreating) {
          // Finalize annotation: completely clear selection so no blue lines, handles, or boxes remain!
          this.selectedIndex = null;
        }
        this.setTool('select');
        this.pushState();
        this.updateInspector();
        this.updateHandles();
      }
    } finally {
      this.clearSnapGuide();
      this.isDraggingHandle = false;
      this.isDraggingAnnotation = false;
      this.isCreating = false;
      this.hasDraggedCreate = false;
      this.activeHandle = null;
      this.initialAnnotationState = null;
    }
  }

  private createDefaultAnnotation(type: string, x: number, y: number): Annotation {
    const base = this.createBaseDefaultAnnotation(type, x, y);
    if (isDrawableTool(type)) {
      return applyToolDefaults(base, this.toolDefaults[type]);
    }
    return base;
  }

  private createBaseDefaultAnnotation(type: string, x: number, y: number): Annotation {
    const defaultTarget: [number, number, number, number] = [Math.round(x - 50), Math.round(y - 25), 100, 50];
    const nextStep = () => this.scene.annotations.reduce((maximum, annotation) => {
      if (annotation.type !== 'badge' && annotation.type !== 'step-arrow') return maximum;
      const step = Number(annotation.step ?? 1);
      return Number.isSafeInteger(step) && step > 0 ? Math.max(maximum, step) : maximum;
    }, 0) + 1;

    switch (type) {
      case 'arrow':
        return {
          type: 'arrow',
          start: [Math.round(x - 80), Math.round(y - 60)],
          end: [Math.round(x), Math.round(y)],
          style: 'primary',
          stroke_width: 4,
          text: '',
          has_text: false,
          box: true,
          position: 'auto',
        };
      case 'bezier-arrow':
        return {
          type: 'bezier-arrow',
          start: [Math.round(x - 100), Math.round(y)],
          control: [Math.round(x - 50), Math.round(y - 60)],
          end: [Math.round(x), Math.round(y)],
          text: '',
          has_text: false,
          style: 'primary',
          stroke_width: 4,
          box: true,
          position: 'auto',
        };
      case 'callout':
        return {
          type: 'callout',
          target_box: true,
          target: defaultTarget,
          text: t('説明テキスト'),
          position: 'auto',
          style: 'primary',
        };
      case 'pin':
        return {
          type: 'pin',
          target: defaultTarget,
          text: t('注目ポイント'),
          position: 'top',
          style: 'primary',
        };
      case 'label':
        return {
          type: 'label',
          target: [Math.round(x), Math.round(y), 1, 1],
          at: [Math.round(x), Math.round(y)],
          text: t('ラベル'),
          style: 'primary',
        };
      case 'text':
        return {
          type: 'text',
          at: [Math.round(x), Math.round(y)],
          text: t('テキスト'),
          style: 'danger',
        };
      case 'step-callout':
        return {
          type: 'step-callout',
          target: defaultTarget,
          target_box: true,
          step: nextStep(),
          text: t('ここをクリック'),
          style: 'step',
          position: 'auto',
        };
      case 'magnifier':
        return {
          type: 'magnifier',
          target: [Math.round(x - 24), Math.round(y - 24), 48, 48],
          zoom: 2.2,
          radius: 60,
          shape: 'circle',
          style: 'primary',
        };
      case 'keycap':
        return {
          type: 'keycap',
          at: [Math.round(x), Math.round(y)],
          keys: ['Ctrl', 'S'],
          skin: 'classic',
          style: 'primary',
        };
      case 'action-icon':
        return {
          type: 'action-icon',
          at: [Math.round(x), Math.round(y)],
          action: 'left-click',
          size: 36,
          style: 'danger',
        };
      case 'status':
        return {
          type: 'status',
          at: [Math.round(x), Math.round(y)],
          kind: 'ok',
          skin: 'badge',
          size: 32,
          style: 'primary',
        };
      case 'dimension':
        return {
          type: 'dimension',
          start: [Math.round(x), Math.round(y)],
          end: [Math.round(x + 120), Math.round(y)],
          skin: 'classic',
          style: 'info',
        };
      case 'badge':
        return {
          type: 'badge',
          arrow: false,
          target: defaultTarget,
          target_box: true,
          step: nextStep(),
          style: 'step',
          position: 'top',
        };
      case 'step-arrow':
        return {
          type: 'badge',
          arrow: true,
          target_box: false,
          target: defaultTarget,
          step: nextStep(),
          style: 'step',
          position: 'right',
        };
      case 'rect':
        return {
          type: 'rect',
          target: defaultTarget,
          style: 'primary',
        };
      case 'rounded-rect':
        return {
          type: 'rect',
          rounded: true,
          target: defaultTarget,
          rx: 12,
          ry: 12,
          style: 'primary',
        };
      case 'circle':
        return {
          type: 'circle',
          target: defaultTarget,
          style: 'primary',
        };
      case 'mosaic':
        return { type: 'mosaic', target: defaultTarget };
      case 'spotlight':
        return {
          type: 'spotlight',
          target: defaultTarget,
          style: 'primary',
        };
      case 'bullseye':
        return {
          type: 'bullseye',
          target: [Math.round(x - 20), Math.round(y - 20), 40, 40],
          style: 'danger',
        };
      case 'divider':
        return {
          type: 'divider',
          target: defaultTarget,
          position: 'bottom',
          style: 'secondary',
        };
      default:
        return {
          type: 'rect',
          target: defaultTarget,
          style: 'primary',
        };
    }
  }

  public scheduleRender() {
    if (this.rafId !== null) return;
    this.rafId = requestAnimationFrame(() => {
      this.rafId = null;
      if (this.isRendering) {
        this.renderQueued = true;
      } else {
        this.executeRender();
      }
    });
  }

  public async render() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    await this.executeRender();
  }

  private async executeRender() {
    if (this.isRendering) {
      this.renderQueued = true;
      return;
    }
    this.isRendering = true;
    const previewRevision = this.hoverPreviewRevision;
    try {
      const cleanScene = this.getCleanScene();
      if (this.hoverPreview) cleanScene.annotations.push(this.cleanAnnotation(this.hoverPreview));
      const svg = await this.renderCallback(JSON.stringify(cleanScene));
      if (previewRevision === this.hoverPreviewRevision) {
        this.svgLayerEl.innerHTML = svg;
        this.renderMosaicPreview(cleanScene);
        this.renderMagnifierPreview(cleanScene);
      }
    } catch (e) {
      console.warn('SVG render warning:', e);
    } finally {
      this.isRendering = false;
      if (this.renderQueued) {
        this.renderQueued = false;
        this.scheduleRender();
      }
    }

    // Never recreate handles while dragging! Recreating SVG DOM during active drag
    // destroys the event target, breaking mouse tracking/capture and causing an apparent UI hang.
    if (!this.isDraggingHandle && !this.isDraggingAnnotation && !this.isCreating && !this.isCropMode) {
      this.updateHandles();
    } else if (this.selectedIndex !== null && !this.isCropMode) {
      this.updateDragHandles(this.selectedIndex);
    }
  }

  private renderMosaicPreview(scene: Scene): void {
    const marks = scene.annotations.filter((annotation, index) =>
      annotation.type === 'mosaic' && !scene.hidden_annotations?.includes(index));
    if (!marks.length || !this.bgImgEl.complete || !this.bgImgEl.naturalWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = scene.canvas.width;
    canvas.height = scene.canvas.height;
    const context = canvas.getContext('2d');
    const svg = this.svgLayerEl.querySelector('svg');
    if (!context || !svg) return;
    context.drawImage(this.bgImgEl, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const blocks: string[] = [];
    for (const mark of marks) {
      if (mark.type !== 'mosaic') continue;
      const skin = mark.skin ?? 'pixel';
      if (skin === 'solid' || skin === 'hatched' || skin === 'dots') continue;
      const [x, y, width, height] = mark.target;
      const left = Math.max(0, Math.min(canvas.width, Math.floor(x)));
      const top = Math.max(0, Math.min(canvas.height, Math.floor(y)));
      const right = Math.max(0, Math.min(canvas.width, Math.ceil(x + width)));
      const bottom = Math.max(0, Math.min(canvas.height, Math.ceil(y + height)));
      const blockSize = Math.max(2, Math.min(64, Math.round(mark.block_size ?? 12)));
      const step = skin === 'blur' || skin === 'frosted' ? Math.max(4, Math.round(blockSize * 0.65)) : blockSize;
      for (let by = top; by < bottom; by += step) {
        for (let bx = left; bx < right; bx += step) {
          const bw = Math.min(step, right - bx);
          const bh = Math.min(step, bottom - by);
          const sums = [0, 0, 0, 0];
          for (let py = by; py < by + bh; py++) {
            for (let px = bx; px < bx + bw; px++) {
              const offset = (py * canvas.width + px) * 4;
              for (let channel = 0; channel < 4; channel++) sums[channel] += pixels[offset + channel];
            }
          }
          const [r, g, b, a] = sums.map(sum => Math.floor(sum / (bw * bh)));
          blocks.push(`<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="rgb(${r},${g},${b})" fill-opacity="${a / 255}"/>`);
        }
      }
    }
    svg.insertAdjacentHTML('afterbegin', `<g shape-rendering="crispEdges">${blocks.join('')}</g>`);
  }

  private renderMagnifierPreview(scene: Scene): void {
    const svg = this.svgLayerEl.querySelector('svg');
    if (!svg || !this.bgImgEl.complete || !this.bgImgEl.naturalWidth) return;
    const lenses = svg.querySelectorAll<SVGElement>('[data-magnifier-lens]');
    if (!lenses.length) return;
    const visibleAnnotations = scene.annotations.filter((_, idx) => !scene.hidden_annotations?.includes(idx));
    for (const lens of lenses) {
      const renderedIdx = Number(lens.dataset.magnifierLens);
      const mark = visibleAnnotations[renderedIdx];
      if (!mark || mark.type !== 'magnifier') continue;
      const cx = Number(lens.dataset.cx);
      const cy = Number(lens.dataset.cy);
      const r = Number(lens.dataset.r);
      const zoom = Number(lens.dataset.zoom) || 2.2;
      const shape = lens.dataset.shape || 'circle';
      if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(r) || r <= 0) continue;

      const [tx, ty, tw, th] = mark.target;
      const tcx = tx + tw * 0.5;
      const tcy = ty + th * 0.5;
      const size = Math.ceil(r * 2);
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      const scaleX = this.bgImgEl.naturalWidth / scene.canvas.width;
      const scaleY = this.bgImgEl.naturalHeight / scene.canvas.height;
      const srcW = (size / zoom) * scaleX;
      const srcH = (size / zoom) * scaleY;
      const srcX = tcx * scaleX - srcW * 0.5;
      const srcY = tcy * scaleY - srcH * 0.5;

      ctx.save();
      ctx.beginPath();
      if (shape === 'rounded-rect') {
        const cr = Math.max(8, Math.min(20, r * 0.28));
        ctx.roundRect(0, 0, size, size, cr);
      } else {
        ctx.arc(r, r, r, 0, Math.PI * 2);
      }
      ctx.clip();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, size, size);
      ctx.drawImage(this.bgImgEl, srcX, srcY, srcW, srcH, 0, 0, size, size);
      ctx.restore();

      const dataUrl = canvas.toDataURL('image/png');
      const img = document.createElementNS('http://www.w3.org/2000/svg', 'image');
      img.setAttribute('x', String(cx - r));
      img.setAttribute('y', String(cy - r));
      img.setAttribute('width', String(size));
      img.setAttribute('height', String(size));
      img.setAttribute('href', dataUrl);
      img.setAttribute('pointer-events', 'none');
      lens.parentElement?.insertBefore(img, lens);
    }
  }

  private updateHandles() {
    this.handlesLayerEl.innerHTML = '';
    if (this.isCropMode) {
      return;
    }

    // 1. Full-canvas transparent background rect to reliably catch clicks/deselects
    const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    bgRect.setAttribute('x', '0');
    bgRect.setAttribute('y', '0');
    bgRect.setAttribute('width', this.scene.canvas.width.toString());
    bgRect.setAttribute('height', this.scene.canvas.height.toString());
    bgRect.setAttribute('fill', 'transparent');
    bgRect.dataset.handleType = 'background';
    bgRect.style.cursor = this.activeTool === 'select' ? 'default' : 'crosshair';
    this.handlesLayerEl.appendChild(bgRect);

    // 2. Generous hit-test proxies for all annotations so clicking on any arrow or shape re-selects it!
    const visibleIndicesForArrows = this.scene.annotations.map((_, idx) => idx)
      .filter((idx) => !this.scene.hidden_annotations?.includes(idx));
    const renderedArrowHitIndices = new Set<number>();
    for (const group of this.svgLayerEl.querySelectorAll<SVGGElement>('[data-arrow-index]')) {
      const renderedIndex = Number(group.dataset.arrowIndex);
      const index = visibleIndicesForArrows[renderedIndex];
      if (index === undefined) continue;
      const shapes = group.querySelectorAll<SVGElement>('path, line, polyline, polygon');
      if (!shapes.length) continue;
      renderedArrowHitIndices.add(index);
      for (const shape of shapes) {
        if (shape.classList.contains('skin-arrow-halo') || shape.classList.contains('classic-arrow-halo') || shape.classList.contains('classic-arrow-head-halo')) {
          continue;
        }
        const clone = shape.cloneNode(false) as SVGElement;
        const origFill = shape.getAttribute('fill');
        const isFilled = Boolean(origFill && origFill !== 'none');
        clone.removeAttribute('class');
        clone.removeAttribute('filter');
        clone.removeAttribute('stroke-dasharray');
        clone.setAttribute('fill', isFilled ? 'transparent' : 'none');
        clone.setAttribute('stroke', 'transparent');
        clone.setAttribute('stroke-width', '24');
        clone.setAttribute('stroke-linecap', 'round');
        clone.setAttribute('stroke-linejoin', 'round');
        clone.setAttribute('pointer-events', isFilled ? 'all' : 'stroke');
        clone.style.cursor = 'pointer';
        clone.dataset.handleType = 'select-anno';
        clone.dataset.annotationIndex = String(index);
        this.handlesLayerEl.appendChild(clone);
      }
    }

    for (let i = 0; i < this.scene.annotations.length; i++) {
      if (this.scene.hidden_annotations?.includes(i)) continue;
      const anno = this.scene.annotations[i];
      if (anno.type === 'arrow') {
        if (renderedArrowHitIndices.has(i)) continue;
        const arrow = anno as ArrowAnnotation;
        const start = arrow.start ?? [100, 100];
        const end = arrow.end ?? [200, 200];
        const hitLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        hitLine.setAttribute('x1', start[0].toString());
        hitLine.setAttribute('y1', start[1].toString());
        hitLine.setAttribute('x2', end[0].toString());
        hitLine.setAttribute('y2', end[1].toString());
        hitLine.setAttribute('stroke', 'transparent');
        hitLine.setAttribute('stroke-width', '24');
        hitLine.setAttribute('stroke-linecap', 'round');
        hitLine.style.cursor = 'pointer';
        hitLine.dataset.handleType = 'select-anno';
        hitLine.dataset.annotationIndex = i.toString();
        this.handlesLayerEl.appendChild(hitLine);
        {
          const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
          const skin = arrow.arrow_skin ?? 'classic';
          const strokeWidth = arrow.stroke_width ?? 4;
          const sketchOutline = Math.min(Math.max(strokeWidth * 0.2, 1), 2);
          const headLength = skin === 'classic' || skin === 'sketch' ? Math.min(Math.max(strokeWidth * 3.5, 18), 30, length * 0.45) : Math.min(Math.max(length * 0.26, 18), 90, length * 0.45);
          const headHalf = skin === 'classic' ? Math.min(Math.max(strokeWidth * 2.3, 10), 22) : skin === 'sketch' ? Math.min(Math.min(Math.max(strokeWidth * 2.3, 10), 22) - sketchOutline * 0.5, length * 0.26) : Math.min(Math.max(length * 0.12, 10), 65, length * 0.25);
          const radius = headHalf + 8;
          const neckFraction = 1 - headLength / Math.max(length, 1);
          const headHit = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
          headHit.setAttribute('cx', String(start[0] + (end[0] - start[0]) * neckFraction));
          headHit.setAttribute('cy', String(start[1] + (end[1] - start[1]) * neckFraction));
          headHit.setAttribute('r', String(radius));
          headHit.setAttribute('fill', 'transparent');
          headHit.style.cursor = 'pointer';
          headHit.dataset.handleType = 'select-anno';
          headHit.dataset.annotationIndex = i.toString();
          this.handlesLayerEl.appendChild(headHit);
        }
      } else if (anno.type === 'bezier-arrow') {
        if (renderedArrowHitIndices.has(i)) continue;
        const b = anno as BezierArrowAnnotation;
        const hitPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        hitPath.setAttribute('d', `M ${b.start[0]} ${b.start[1]} Q ${b.control[0]} ${b.control[1]} ${b.end[0]} ${b.end[1]}`);
        hitPath.setAttribute('fill', 'none');
        hitPath.setAttribute('stroke', 'transparent');
        hitPath.setAttribute('stroke-width', '24');
        hitPath.setAttribute('stroke-linecap', 'round');
        hitPath.style.cursor = 'pointer';
        hitPath.dataset.handleType = 'select-anno';
        hitPath.dataset.annotationIndex = i.toString();
        this.handlesLayerEl.appendChild(hitPath);
        {
          const length = Math.hypot(b.control[0] - b.start[0], b.control[1] - b.start[1]) + Math.hypot(b.end[0] - b.control[0], b.end[1] - b.control[1]);
          const skin = b.arrow_skin ?? 'classic';
          const strokeWidth = b.stroke_width ?? 4;
          const sketchOutline = Math.min(Math.max(strokeWidth * 0.2, 1), 2);
          const headLength = skin === 'classic' || skin === 'sketch' ? Math.min(Math.max(strokeWidth * 3.5, 18), 30, length * 0.45) : Math.min(Math.max(length * 0.26, 18), 90, length * 0.45);
          const headHalf = skin === 'classic' ? Math.min(Math.max(strokeWidth * 2.3, 10), 22) : skin === 'sketch' ? Math.min(Math.min(Math.max(strokeWidth * 2.3, 10), 22) - sketchOutline * 0.5, length * 0.26) : Math.min(Math.max(length * 0.12, 10), 65, length * 0.25);
          const radius = headHalf + 8;
          const t = 1 - headLength / Math.max(length, 1);
          const inv = 1 - t;
          const headHit = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
          headHit.setAttribute('cx', String(inv * inv * b.start[0] + 2 * inv * t * b.control[0] + t * t * b.end[0]));
          headHit.setAttribute('cy', String(inv * inv * b.start[1] + 2 * inv * t * b.control[1] + t * t * b.end[1]));
          headHit.setAttribute('r', String(radius));
          headHit.setAttribute('fill', 'transparent');
          headHit.style.cursor = 'pointer';
          headHit.dataset.handleType = 'select-anno';
          headHit.dataset.annotationIndex = i.toString();
          this.handlesLayerEl.appendChild(headHit);
        }
      } else if (anno.type !== 'label' && 'target' in anno && Array.isArray((anno as any).target)) {
        const [x, y, w, h] = (anno as any).target;
        const hitRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        hitRect.setAttribute('x', (x - 4).toString());
        hitRect.setAttribute('y', (y - 4).toString());
        hitRect.setAttribute('width', (w + 8).toString());
        hitRect.setAttribute('height', (h + 8).toString());
        hitRect.setAttribute('fill', 'transparent');
        hitRect.setAttribute('stroke', 'transparent');
        hitRect.setAttribute('stroke-width', '8');
        hitRect.style.cursor = 'pointer';
        hitRect.dataset.handleType = 'select-anno';
        hitRect.dataset.annotationIndex = i.toString();
        this.handlesLayerEl.appendChild(hitRect);

        if (anno.type === 'pin') {
          const pos = (anno as any).position || 'top';
          let hx = x + w / 2;
          let hy = y - 24;
          if (pos === 'bottom') hy = y + h + 24;
          else if (pos === 'left') { hx = x - 24; hy = y + h / 2; }
          else if (pos === 'right') { hx = x + w + 24; hy = y + h / 2; }
          const hitHead = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
          hitHead.setAttribute('cx', hx.toString());
          hitHead.setAttribute('cy', hy.toString());
          hitHead.setAttribute('r', '24');
          hitHead.setAttribute('fill', 'transparent');
          hitHead.style.cursor = 'pointer';
          hitHead.dataset.handleType = 'select-anno';
          hitHead.dataset.annotationIndex = i.toString();
          this.handlesLayerEl.appendChild(hitHead);
        }
      }
    }

    // Use the renderer's final badge circles: automatic placement can move a
    // badge away from its target rectangle to avoid other annotations.
    const visibleIndices = this.scene.annotations.map((_, index) => index)
      .filter(index => !this.scene.hidden_annotations?.includes(index));
    for (const badge of this.svgLayerEl.querySelectorAll<SVGGraphicsElement>('[data-badge-index], [data-label-index], [data-callout-index], [data-text-index], [data-keycap-index], [data-action-icon-index], [data-status-index], [data-dimension-index], [data-magnifier-lens]')) {
      const isBox = badge.dataset.labelIndex !== undefined || badge.dataset.calloutIndex !== undefined || badge.dataset.textIndex !== undefined || badge.dataset.keycapIndex !== undefined || badge.dataset.actionIconIndex !== undefined || badge.dataset.statusIndex !== undefined || badge.dataset.dimensionIndex !== undefined || badge.dataset.magnifierLens !== undefined;
      const index = visibleIndices[Number(badge.dataset.labelIndex ?? badge.dataset.textIndex ?? badge.dataset.keycapIndex ?? badge.dataset.actionIconIndex ?? badge.dataset.statusIndex ?? badge.dataset.dimensionIndex ?? badge.dataset.magnifierLens ?? badge.dataset.calloutIndex ?? badge.dataset.badgeIndex)];
      if (index === undefined) continue;
      const annotation = this.scene.annotations[index];
      if (!['badge', 'step-arrow', 'label', 'callout', 'step-callout', 'text', 'keycap', 'action-icon', 'status', 'dimension', 'magnifier'].includes(annotation.type)) continue;
      const box = badge.getBBox();
      const hit = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      const pad = isBox ? 0 : 3;
      hit.setAttribute('x', String(box.x - pad));
      hit.setAttribute('y', String(box.y - pad));
      hit.setAttribute('width', String(Math.max(16, box.width + pad * 2)));
      hit.setAttribute('height', String(Math.max(16, box.height + pad * 2)));
      hit.setAttribute('fill', 'transparent');
      hit.style.cursor = 'move';
      hit.dataset.handleType = badge.dataset.magnifierLens !== undefined ? 'lens' : 'select-anno';
      hit.dataset.annotationIndex = String(index);
      if (annotation.type === 'label' || annotation.type === 'text' || annotation.type === 'keycap' || annotation.type === 'action-icon' || annotation.type === 'status') hit.dataset.labelProxyIndex = String(index);
      if (annotation.type === 'step-arrow' || (annotation.type === 'badge' && annotation.arrow)) {
        const [x, y, width, height] = annotation.target;
        const dx = (box.x + box.width / 2) - (x + width / 2);
        const dy = (box.y + box.height / 2) - (y + height / 2);
        const position = annotation.position;
        hit.dataset.stepPosition = position && ['top', 'right', 'bottom', 'left'].includes(position)
          ? position : Math.abs(dx) / Math.max(1, width) > Math.abs(dy) / Math.max(1, height)
            ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'bottom' : 'top');
        const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
        title.textContent = t('クリックで位置を切替（上 → 右 → 下 → 左）、ドラッグで移動');
        hit.appendChild(title);
      }
      this.handlesLayerEl.appendChild(hit);
    }

    if (this.marquee) {
      const m=this.marquee; this.selectionBox(Math.min(m.x,m.endX),Math.min(m.y,m.endY),Math.abs(m.endX-m.x),Math.abs(m.endY-m.y));
    }
    if (this.selection.size>1) {
      for(const i of this.selection) { const b=this.bounds(i); this.selectionBox(b.x,b.y,b.width,b.height); }
      return;
    }
    if (this.selectedIndex === null || this.selectedIndex >= this.scene.annotations.length
        || this.scene.hidden_annotations?.includes(this.selectedIndex)) {
      return;
    }

    const idx = this.selectedIndex;
    const anno = this.scene.annotations[idx];

    if (anno.type === 'arrow' || anno.type === 'dimension') {
      const line = anno as any;
      const start = line.start ?? (line.target ? [line.target[0], line.target[1]] : [100, 100]);
      const end = line.end ?? (line.target ? [line.target[0] + line.target[2], line.target[1]] : [200, 200]);

      // Dashed line selection indicator
      const selLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      selLine.setAttribute('x1', start[0].toString());
      selLine.setAttribute('y1', start[1].toString());
      selLine.setAttribute('x2', end[0].toString());
      selLine.setAttribute('y2', end[1].toString());
      selLine.setAttribute('stroke', '#3b82f6');
      selLine.setAttribute('stroke-width', '1.5');
      selLine.setAttribute('stroke-dasharray', '4 4');
      selLine.setAttribute('pointer-events', 'none');
      selLine.dataset.guide = 'start-end';
      selLine.dataset.annotationIndex = String(idx);
      this.handlesLayerEl.appendChild(selLine);

      // Show draggable start (green) and end (red) handle circles
      this.addSvgHandle(start[0], start[1], 'start', idx, 'handle-point start');
      this.addSvgHandle(end[0], end[1], 'end', idx, 'handle-point end');
    } else if (anno.type === 'bezier-arrow') {
      const b = anno as BezierArrowAnnotation;
      this.addSvgLine(b.start[0], b.start[1], b.control[0], b.control[1], 'handle-line', idx, 'start-control');
      this.addSvgLine(b.control[0], b.control[1], b.end[0], b.end[1], 'handle-line', idx, 'control-end');

      this.addSvgHandle(b.start[0], b.start[1], 'start', idx, 'handle-point start');
      this.addSvgHandle(b.control[0], b.control[1], 'control', idx, 'handle-point control');
      this.addSvgHandle(b.end[0], b.end[1], 'end', idx, 'handle-point end');
    } else if (anno.type === 'label' || anno.type === 'text' || anno.type === 'keycap' || anno.type === 'action-icon' || anno.type === 'status') {
      const box = this.bounds(idx);
      this.selectionBox(box.x, box.y, box.width, box.height, idx);
      this.addSvgHandle(box.x + box.width, box.y + box.height, 'scale', idx, 'handle-point');
      if (anno.type === 'action-icon' && anno.action === 'drag') {
        const start = anno.at ?? [box.x + box.width / 2, box.y + box.height / 2];
        const end = anno.end ?? [start[0] + (anno.size ?? 36) * 2.2, start[1]];
        this.addSvgHandle(end[0], end[1], 'end', idx, 'handle-point end');
      }
    } else if ('target' in anno) {
      const [x, y, w, h] = (anno as any).target;

      // Draw bounding box
      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('x', x.toString());
      rect.setAttribute('y', y.toString());
      rect.setAttribute('width', w.toString());
      rect.setAttribute('height', h.toString());
      rect.setAttribute('class', 'handle-bbox');
      rect.style.cursor = 'move';
      rect.dataset.handleType = 'move';
      rect.dataset.annotationIndex = idx.toString();
      this.handlesLayerEl.appendChild(rect);

      this.addSvgHandle(x, y, 'nw', idx, 'handle-point');
      this.addSvgHandle(x + w, y, 'ne', idx, 'handle-point');
      this.addSvgHandle(x, y + h, 'sw', idx, 'handle-point');
      this.addSvgHandle(x + w, y + h, 'se', idx, 'handle-point');
      this.addSvgMoveHandle(x + w / 2, y + h / 2, idx);
      if (anno.type === 'magnifier') {
        const renderedIdx = visibleIndices.indexOf(idx);
        const lensEl = renderedIdx >= 0
          ? this.svgLayerEl.querySelector<SVGElement>(`[data-magnifier-lens="${renderedIdx}"]`)
          : this.svgLayerEl.querySelector<SVGElement>(`[data-magnifier-lens]`);
        const lx = anno.at ? anno.at[0] : (lensEl ? Number(lensEl.dataset.cx) : x + w + 90);
        const ly = anno.at ? anno.at[1] : (lensEl ? Number(lensEl.dataset.cy) : y + h / 2);
        const radius = Number(anno.radius ?? 60);
        this.addSvgHandle(lx, ly, 'lens', idx, 'handle-point control');
        this.addSvgHandle(lx + radius, ly, 'lens-radius', idx, 'handle-point');
      }
    }
  }

  private updateDragHandles(index: number) {
    const annotation = this.scene.annotations[index];
    if (!annotation) return;
    const set = (element: Element | null, attributes: Record<string, number>) => {
      for (const [key, value] of Object.entries(attributes)) element?.setAttribute(key, String(value));
    };
    if (annotation.type === 'arrow' || annotation.type === 'bezier-arrow' || annotation.type === 'dimension') {
      const points: Record<string, number[] | undefined> = {
        start: annotation.start, end: annotation.end,
        control: annotation.type === 'bezier-arrow' ? annotation.control : undefined,
      };
      for (const [type, point] of Object.entries(points)) {
        if (point) set(this.handlesLayerEl.querySelector(`circle[data-handle-type="${type}"][data-annotation-index="${index}"]`), { cx: point[0], cy: point[1] });
      }
      for (const guide of ['start-end', 'start-control', 'control-end']) {
        const [from, to] = guide.split('-').map(key => points[key]);
        if (from && to) set(this.handlesLayerEl.querySelector(`line[data-guide="${guide}"][data-annotation-index="${index}"]`), { x1: from[0], y1: from[1], x2: to[0], y2: to[1] });
      }
      return;
    }
    if (annotation.type === 'label' || annotation.type === 'text' || annotation.type === 'keycap' || annotation.type === 'action-icon' || annotation.type === 'status') {
      const box = this.bounds(index);
      set(this.handlesLayerEl.querySelector(`[data-selection-index="${index}"]`), box);
      set(this.handlesLayerEl.querySelector(`[data-label-proxy-index="${index}"]`), box);
      set(this.handlesLayerEl.querySelector(`circle[data-handle-type="scale"][data-annotation-index="${index}"]`), { cx: box.x + box.width, cy: box.y + box.height });
      return;
    }
    if (!('target' in annotation) || !annotation.target) return;
    const [x, y, width, height] = annotation.target;
    const box = this.handlesLayerEl.querySelector<SVGRectElement>(`.handle-bbox[data-annotation-index="${index}"]`);
    if (box) {
      for (const [key, value] of Object.entries({ x, y, width, height })) box.setAttribute(key, String(value));
    }
    set(this.handlesLayerEl.querySelector(`circle[data-handle-type="nw"][data-annotation-index="${index}"]`), { cx: x, cy: y });
    set(this.handlesLayerEl.querySelector(`circle[data-handle-type="ne"][data-annotation-index="${index}"]`), { cx: x + width, cy: y });
    set(this.handlesLayerEl.querySelector(`circle[data-handle-type="sw"][data-annotation-index="${index}"]`), { cx: x, cy: y + height });
    set(this.handlesLayerEl.querySelector(`circle[data-handle-type="se"][data-annotation-index="${index}"]`), { cx: x + width, cy: y + height });
    const move = this.handlesLayerEl.querySelector<SVGGElement>(`g[data-move-handle-index="${index}"]`);
    if (move) {
      move.setAttribute('transform', `translate(${x + width / 2 - Number(move.dataset.centerX)} ${y + height / 2 - Number(move.dataset.centerY)})`);
    }
    if (annotation.type === 'magnifier') {
      const lensEl = this.handlesLayerEl.querySelector<SVGCircleElement>(`circle[data-handle-type="lens"][data-annotation-index="${index}"]`);
      const lx = annotation.at ? annotation.at[0] : (lensEl ? Number(lensEl.getAttribute('cx')) : x + width + 90);
      const ly = annotation.at ? annotation.at[1] : (lensEl ? Number(lensEl.getAttribute('cy')) : y + height / 2);
      const radius = Number(annotation.radius ?? 60);
      set(lensEl, { cx: lx, cy: ly });
      set(this.handlesLayerEl.querySelector(`circle[data-handle-type="lens-radius"][data-annotation-index="${index}"]`), { cx: lx + radius, cy: ly });
    }
  }

  private addSvgMoveHandle(cx: number, cy: number, index: number) {
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    group.dataset.moveHandleIndex = String(index);
    group.dataset.centerX = String(cx);
    group.dataset.centerY = String(cy);
    group.style.cursor = 'move';
    const hit = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    hit.setAttribute('cx', String(cx));
    hit.setAttribute('cy', String(cy));
    hit.setAttribute('r', '12');
    hit.setAttribute('fill', 'transparent');
    hit.dataset.handleType = 'move';
    hit.dataset.annotationIndex = String(index);
    const arrows = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    arrows.setAttribute('d', `M ${cx - 8} ${cy} H ${cx + 8} M ${cx} ${cy - 8} V ${cy + 8} M ${cx - 5} ${cy - 3} L ${cx - 8} ${cy} L ${cx - 5} ${cy + 3} M ${cx + 5} ${cy - 3} L ${cx + 8} ${cy} L ${cx + 5} ${cy + 3} M ${cx - 3} ${cy - 5} L ${cx} ${cy - 8} L ${cx + 3} ${cy - 5} M ${cx - 3} ${cy + 5} L ${cx} ${cy + 8} L ${cx + 3} ${cy + 5}`);
    arrows.setAttribute('fill', 'none');
    arrows.setAttribute('stroke', '#2563eb');
    arrows.setAttribute('stroke-width', '1.5');
    arrows.setAttribute('pointer-events', 'none');
    group.append(hit, arrows);
    this.handlesLayerEl.appendChild(group);
  }

  private addSvgHandle(cx: number, cy: number, type: string, index: number, className: string) {
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', cx.toString());
    circle.setAttribute('cy', cy.toString());
    circle.setAttribute('r', '6');
    circle.setAttribute('class', className);
    circle.style.cursor =
      type === 'se' || type === 'nw' || type === 'scale'
        ? 'nwse-resize'
        : type === 'ne' || type === 'sw'
          ? 'nesw-resize'
          : type === 'lens-radius'
            ? 'ew-resize'
            : type === 'move' || type === 'lens'
              ? 'move'
              : 'crosshair';
    circle.dataset.handleType = type;
    circle.dataset.annotationIndex = index.toString();
    this.handlesLayerEl.appendChild(circle);
  }

  private addSvgLine(x1: number, y1: number, x2: number, y2: number, className: string, index: number, guide: string) {
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', x1.toString());
    line.setAttribute('y1', y1.toString());
    line.setAttribute('x2', x2.toString());
    line.setAttribute('y2', y2.toString());
    line.setAttribute('class', className);
    line.dataset.annotationIndex = String(index);
    line.dataset.guide = guide;
    this.handlesLayerEl.appendChild(line);
  }

  private rectangleRoundness(annotation: Annotation): number {
    if (annotation.type !== 'rect' || !annotation.rounded) return 0;
    const maximum = Math.min(annotation.target[2], annotation.target[3]) / 2;
    return maximum > 0 ? Math.round(Math.min(100, Math.max(0, (annotation.rx ?? 8) / maximum * 100))) : 0;
  }

  private cornerSliderHtml(annotations: Annotation[]): string {
    const values = annotations.map(annotation => this.rectangleRoundness(annotation));
    const common = values.every(value => value === values[0]);
    return `<div class="form-group">
      <label for="prop-corner-roundness">${t('角の丸み')}: <span id="corner-roundness-value">${common ? `${values[0]}%` : t('混在')}</span></label>
      <input id="prop-corner-roundness" class="form-control" type="range" min="0" max="100" step="1" value="${values[0]}" />
      <div class="arrow-placement-hint">0%: ${t('直角')} / 100%: ${t('最大')}</div>
    </div>`;
  }

  private setRectangleRoundness(index: number, percent: number) {
    const annotation = this.scene.annotations[index];
    if (annotation?.type !== 'rect' || !Number.isFinite(percent)) return;
    const value = Math.max(0, Math.min(100, percent));
    const radius = Math.min(annotation.target[2], annotation.target[3]) / 2 * value / 100;
    annotation.rounded = value > 0;
    annotation.rx = radius;
    annotation.ry = radius;
  }

  private bindCornerSlider(indices: number[], annotations: Annotation[]) {
    const input = document.getElementById('prop-corner-roundness') as HTMLInputElement | null;
    const current = () => annotations.every((annotation, index) => this.scene.annotations[indices[index]] === annotation && this.selection.has(indices[index]));
    let changed = false;
    input?.addEventListener('input', () => {
      if (!current()) return;
      const value = Number(input.value);
      if (!Number.isFinite(value)) return;
      indices.forEach(index => this.setRectangleRoundness(index, value));
      const label = document.getElementById('corner-roundness-value');
      if (label) label.textContent = `${value}%`;
      changed = true;
      this.scheduleRender();
    });
    input?.addEventListener('change', () => {
      if (changed && current()) { this.pushState(); changed = false; }
    });
  }

  private updateBulkInspector() {
    const indices=[...this.selection];
    const annotations=indices.map(i=>this.scene.annotations[i]);
    const types=[...new Set(annotations.map(a=>a.type))];
    this.inspectorEl.innerHTML='<p>'+indices.length+t(' 個のマークを選択中</p>');
    if (types.length>1) {
      this.inspectorEl.insertAdjacentHTML('beforeend',t('<p>同じ種類を選ぶと一括変更できます。</p>'));
      for(const type of types) {
        const button=document.createElement('button'); button.className='form-control'; button.textContent=type+t(' のみ選択');
        button.onclick=()=>this.selectMany(indices.filter(i=>this.scene.annotations[i].type===type)); this.inspectorEl.appendChild(button);
      }
      return;
    }
    const fields: [string,string,string[] | null][]=types[0] === 'mosaic' ? [] : [['style',t('スタイル'),Object.keys(STYLE_LABELS)]];
    if (!['spotlight', 'divider', 'mosaic'].includes(types[0])) fields.push(['shadow',t('影'),['true','false']]);
    if (!['spotlight', 'mosaic'].includes(types[0])) fields.push(['outline',t('縁取り'),['true','false']],['outline_color',t('縁取りの色'),null],['outline_width',t('縁取りの太さ'),null]);
    if (['badge','step-arrow'].includes(types[0])) fields.push(['step',t('手順番号'),null]);
    if (types[0] === 'badge') fields.push(['arrow',t('矢印を表示'),['true','false']],['target_box',t('対象の四角い枠を表示'),['true','false']]);
    if (types[0] === 'callout') fields.push(['target_box',t('対象の四角い枠を表示'),['true','false']]);
    if (['callout','label'].includes(types[0])) fields.push(['box',t('テキスト背景'),['true','false']]);
    if (types[0] === 'rect') {
      this.inspectorEl.insertAdjacentHTML('beforeend', this.cornerSliderHtml(annotations));
      this.bindCornerSlider(indices, annotations);
    }
    if (['callout','pin','badge','step-arrow','bezier-arrow'].includes(types[0])) fields.push(['position',t('配置'),['auto','top','bottom','left','right','center']]);
    if (types[0] === 'divider') fields.push(['position',t('配置'),['top','bottom','left','right']]);
    if (['arrow','bezier-arrow','step-arrow','rect','rounded-rect','circle','divider'].includes(types[0])) fields.push(['stroke_width',t('線の太さ'),null]);
    if (['rect','rounded-rect','circle'].includes(types[0])) fields.push(['skin',t('デザイン'),SHAPE_SKIN_OPTIONS.map((o) => o.id)],['line_style',t('線種'),['solid','dashed','dotted']],['fill_style',t('塗りつぶし'),['none','light','solid']]);
    if (types[0] === 'callout') fields.push(['skin',t('デザイン'),CALLOUT_SKIN_OPTIONS.map((o) => o.id)],['target_skin',t('対象枠のデザイン'),SHAPE_SKIN_OPTIONS.map((o) => o.id)]);
    if (types[0] === 'label') fields.push(['skin',t('デザイン'),LABEL_SKIN_OPTIONS.map((o) => o.id)]);
    if (types[0] === 'text') fields.push(['skin',t('デザイン'),TEXT_SKIN_OPTIONS.map((o) => o.id)],['align',t('文字揃え'),TEXT_ALIGN_OPTIONS.map((o) => o.id)]);
    if (types[0] === 'badge') fields.push(['skin',t('デザイン'),BADGE_SKIN_OPTIONS.map((o) => o.id)],['target_skin',t('対象枠のデザイン'),SHAPE_SKIN_OPTIONS.map((o) => o.id)]);
    if (types[0] === 'mosaic') fields.push(['skin',t('デザイン'),MOSAIC_SKIN_OPTIONS.map((o) => o.id)]);
    if (types[0] === 'spotlight') fields.push(['skin',t('デザイン'),SPOTLIGHT_SKIN_OPTIONS.map((o) => o.id)]);
    if (['arrow','bezier-arrow'].includes(types[0])) fields.push(['line_style',t('線種'),['solid','dashed','dotted']],['arrowhead',t('矢印の先端'),['filled','open']],['arrow_skin',t('矢印の形'),[...ARROW_SKIN_IDS]],['box',t('テキスト背景'),['true','false']],['text_placement',t('テキスト位置'),['middle','end']]);
    if (['arrow','bezier-arrow','callout','pin','badge','step-arrow','label','text'].includes(types[0])) fields.push(['text',t('テキスト'),null],['font_family',t('フォント'),['Arial','Noto Sans','DejaVu Sans','Helvetica','Liberation Sans','sans-serif','serif','monospace']]);
    if (['arrow','bezier-arrow','callout','pin','badge','step-arrow','label','text'].includes(types[0])) fields.push(['font_size',t('文字サイズ'),null]);
    for (const [key,title,options] of fields) {
      const label=document.createElement('label'); label.textContent=title;
      const input=document.createElement(options ? 'select' : 'input'); input.className='form-control';
      input.id = `bulk-${key}`;
      label.htmlFor = input.id;
      const values=annotations.map(a=>(a as any)[key]); const common=values.every(v=>v===values[0]) ? values[0] : undefined;
      if(input instanceof HTMLSelectElement) {
        input.add(new Option(t('混在・未設定（変更しない）'),''));
        for(const value of options!) input.add(new Option(key === 'style' ? STYLE_LABELS[value as SemanticStyle] : value,value));
        input.value=common===undefined ? '' : String(common);
      } else {
        input.type=['stroke_width','outline_width','font_size','step','rx','ry'].includes(key) ? 'number' : key === 'outline_color' ? 'color' : 'text';
        if(input.type==='number') {
          input.min=['rx','ry'].includes(key) ? '0' : key === 'outline_width' ? '0.5' : '1';
          if (key==='stroke_width') input.max='16';
          if (key==='outline_width') input.max='12';
          if (key==='font_size') input.max='200';
          input.step=key==='step' ? '1' : '0.5';
        }
        input.value=common===undefined ? (key === 'outline_color' ? '#ffffff' : '') : String(common); input.placeholder=t('混在・未設定');
      }
      input.addEventListener('change',()=>{
        // Undo or a selection change can blur a pending input while replacing
        // the inspector. Do not let its old handler rewrite the new scene.
        if (annotations.some((a, i) => this.scene.annotations[indices[i]] !== a || !this.selection.has(indices[i]))) return;
        if(input instanceof HTMLSelectElement && input.value==='') return;
        if(input instanceof HTMLInputElement && input.type==='number' && (!input.validity.valid || input.value==='')) return;
        const value=['shadow','box','outline','arrow','target_box','rounded'].includes(key) ? input.value==='true' : ['stroke_width','outline_width','font_size','step','rx','ry'].includes(key) ? Number(input.value) : input.value;
        for(const a of annotations) {
          (a as any)[key]=value;
          if(key==='text' && String(value).trim()) (a as any).has_text=true;
          if(key==='text_placement') { delete (a as any).text_position; delete (a as any).t; }
        }
        this.pushState(); this.scheduleRender();
      });
      this.inspectorEl.append(label,input);
    }
  }

  private skinOptionsForType(type: string): readonly SkinOption[] | null {
    switch (type) {
      case 'rect':
      case 'rounded-rect':
      case 'circle':
        return SHAPE_SKIN_OPTIONS;
      case 'callout':
      case 'step-callout':
        return CALLOUT_SKIN_OPTIONS;
      case 'label':
        return LABEL_SKIN_OPTIONS;
      case 'text':
        return TEXT_SKIN_OPTIONS;
      case 'badge':
        return BADGE_SKIN_OPTIONS;
      case 'keycap':
        return KEYCAP_SKIN_OPTIONS;
      case 'dimension':
        return DIMENSION_SKIN_OPTIONS;
      case 'mosaic':
        return MOSAIC_SKIN_OPTIONS;
      case 'spotlight':
        return SPOTLIGHT_SKIN_OPTIONS;
      default:
        return null;
    }
  }

  private previewKindForType(type: string): MarkSkinPreviewKind | null {
    switch (type) {
      case 'rect':
      case 'rounded-rect':
        return 'rect';
      case 'circle':
        return 'circle';
      case 'callout':
      case 'step-callout':
        return 'callout';
      case 'label':
        return 'label';
      case 'text':
        return 'text';
      case 'badge':
        return 'badge';
      case 'keycap':
        return 'keycap';
      case 'dimension':
        return 'dimension';
      case 'mosaic':
        return 'mosaic';
      case 'spotlight':
        return 'spotlight';
      default:
        return null;
    }
  }

  private skinChipGridHtml(
    kind: MarkSkinPreviewKind,
    options: readonly SkinOption[],
    activeSkin: string,
    dataAttr: string,
    ariaLabel: string,
    suffix: string,
    color?: string
  ): string {
    const colorStyle = color ? ` style="color:${color}"` : '';
    return `<div class="arrow-skin-options" role="group" aria-label="${ariaLabel}">${options.map((opt) => {
      const active = activeSkin === opt.id;
      const label = t(opt.label);
      return `<button type="button" class="arrow-skin-option ${active ? 'active' : ''}" ${dataAttr}="${opt.id}" aria-pressed="${active}" title="${label}"${colorStyle}>${renderMarkSkinPreviewSvg(kind, opt.id, suffix)}<span>${label}</span></button>`;
    }).join('')}</div>`;
  }

  private arrowSkinGridHtml(activeSkin: ArrowSkin, suffix: string): string {
    return `<div class="arrow-skin-options" role="group" aria-label="${t('矢印の形')}">${ARROW_SKIN_OPTIONS.map((opt) => {
      const active = activeSkin === opt.id;
      const label = t(opt.label);
      return `<button type="button" class="arrow-skin-option ${active ? 'active' : ''}" data-arrow-skin="${opt.id}" aria-pressed="${active}" title="${label}">${renderArrowSkinPreviewSvg(opt.id, suffix)}<span>${label}</span></button>`;
    }).join('')}</div>`;
  }

  private persistToolDefaults(): void {
    saveToolDefaults(this.toolDefaults, typeof localStorage !== 'undefined' ? localStorage : null);
  }

  private renderToolStyleInspector(tool: DrawableTool): void {
    const defaults = this.toolDefaults[tool];
    const toolLabel = t(DRAWABLE_TOOL_LABELS[tool]);
    const isArrow = tool === 'arrow' || tool === 'bezier-arrow';
    const isShape = tool === 'rect' || tool === 'circle';
    const supportsColor = tool !== 'mosaic' && tool !== 'spotlight';
    const supportsStrokeWidth = isArrow || isShape || tool === 'badge';
    const activeSkin: ArrowSkin = defaults.arrow_skin ?? 'classic';
    const supportsLineAndHead = activeSkin === 'classic' || activeSkin === 'double';

    let html = `
      <div class="tool-defaults-header">
        <div>
          <div class="tool-defaults-badge">${t('描画前スタイル')}</div>
          <div class="tool-defaults-title">${toolLabel}</div>
          <div class="tool-defaults-hint">${t('この設定で次に描画するマークを作成します')}</div>
        </div>
        <button type="button" id="btn-reset-tool-defaults" class="btn btn-sm" title="${t('デフォルトに戻す')}">↺</button>
      </div>
    `;

    if (supportsColor) {
      const themeColors = getThemeColors(this.scene.theme ?? this.activeTheme);
      html += `
        <div class="form-group">
          <label>${t('スタイル (テーマカラー)')}</label>
          <div class="style-palette">
            ${(Object.keys(STYLE_LABELS) as SemanticStyle[])
              .map(
                (st) => {
                  const bg = themeColors[st];
                  const fg = contrastTextForHex(bg);
                  return `<div class="style-chip ${st} ${defaults.style === st ? 'selected' : ''}" data-tool-style="${st}" style="background-color:${bg};color:${fg};" title="${st}">${STYLE_LABELS[st]}</div>`;
                }
              )
              .join('')}
          </div>
        </div>
      `;
    }

    if (isArrow) {
      const currentStroke = defaults.stroke_width ?? 4;
      html += `
        <div class="form-group">
          <label>${t('矢印の形')}</label>
          ${this.arrowSkinGridHtml(activeSkin, 'predraw')}
        </div>
        <div class="form-group">
          <label for="tool-prop-stroke-width">${t('線の太さ (Stroke Width)')}: <span id="tool-stroke-width-val">${currentStroke}px</span></label>
          <input id="tool-prop-stroke-width" type="range" class="form-control" min="1" max="16" step="0.5" value="${currentStroke}" style="margin-top: 6px;" />
        </div>
        <div class="form-group">
          <label for="tool-prop-arrow-line-style">${t('標準の線')}</label>
          <select id="tool-prop-arrow-line-style" class="form-control" ${supportsLineAndHead ? '' : 'disabled'}>
            <option value="solid" ${(defaults.line_style ?? 'solid') === 'solid' ? 'selected' : ''}>${t('実線')}</option>
            <option value="dashed" ${defaults.line_style === 'dashed' ? 'selected' : ''}>${t('破線')}</option>
            <option value="dotted" ${defaults.line_style === 'dotted' ? 'selected' : ''}>${t('点線')}</option>
          </select>
          <label for="tool-prop-arrowhead">${t('標準の先端')}</label>
          <select id="tool-prop-arrowhead" class="form-control" ${supportsLineAndHead ? '' : 'disabled'}>
            <option value="filled" ${(defaults.arrowhead ?? 'filled') === 'filled' ? 'selected' : ''}>${t('塗りつぶし')}</option>
            <option value="open" ${defaults.arrowhead === 'open' ? 'selected' : ''}>${t('輪郭のみ')}</option>
          </select>
        </div>
        <div class="form-group">
          <label class="checkbox-label" style="display:flex;align-items:center;gap:8px;cursor:pointer;">
            <input type="checkbox" id="tool-prop-has-text" ${defaults.has_text ? 'checked' : ''} />
            <span>${t('テキストラベルを表示する')}</span>
          </label>
        </div>
      `;
    }

    if (isShape) {
      const currentStroke = defaults.stroke_width ?? 2.5;
      const shapeColor = getThemeColors(this.scene.theme ?? this.activeTheme)[defaults.style];
      html += `
        <div class="form-group">
          <label>${t('デザイン')}</label>
          ${this.skinChipGridHtml(tool === 'circle' ? 'circle' : 'rect', SHAPE_SKIN_OPTIONS, defaults.skin ?? 'classic', 'data-tool-skin', t('デザイン'), 'predraw', shapeColor)}
        </div>
      `;
      if (tool === 'rect') {
        const radius = defaults.rx ?? 0;
        html += `
          <div class="form-group">
            <label for="tool-prop-corner-radius">${t('角丸')}: <span id="tool-corner-radius-val">${radius}px</span></label>
            <input id="tool-prop-corner-radius" type="range" class="form-control" min="0" max="48" step="1" value="${radius}" style="margin-top: 6px;" />
          </div>
        `;
      }
      html += `
        <div class="form-group">
          <label for="tool-prop-shape-line-style">${t('線種')}</label>
          <select id="tool-prop-shape-line-style" class="form-control">
            <option value="solid" ${(defaults.line_style ?? 'solid') === 'solid' ? 'selected' : ''}>${t('実線')}</option>
            <option value="dashed" ${defaults.line_style === 'dashed' ? 'selected' : ''}>${t('破線')}</option>
            <option value="dotted" ${defaults.line_style === 'dotted' ? 'selected' : ''}>${t('点線')}</option>
          </select>
          <label for="tool-prop-shape-fill-style">${t('塗りつぶし')}</label>
          <select id="tool-prop-shape-fill-style" class="form-control">
            <option value="none" ${defaults.fill_style === 'none' ? 'selected' : ''}>${t('なし')}</option>
            <option value="light" ${(defaults.fill_style ?? 'light') === 'light' ? 'selected' : ''}>${t('薄い色')}</option>
            <option value="solid" ${defaults.fill_style === 'solid' ? 'selected' : ''}>${t('単色')}</option>
          </select>
        </div>
        <div class="form-group">
          <label for="tool-prop-stroke-width">${t('線の太さ (Stroke Width)')}: <span id="tool-stroke-width-val">${currentStroke}px</span></label>
          <input id="tool-prop-stroke-width" type="range" class="form-control" min="1" max="16" step="0.5" value="${currentStroke}" style="margin-top: 6px;" />
        </div>
      `;
    }

    if (tool === 'callout') {
      const calloutColor = getThemeColors(this.scene.theme ?? this.activeTheme)[defaults.style];
      html += `
        <div class="form-group">
          <label>${t('デザイン')}</label>
          ${this.skinChipGridHtml('callout', CALLOUT_SKIN_OPTIONS, defaults.skin ?? 'classic', 'data-tool-skin', t('デザイン'), 'predraw', calloutColor)}
        </div>
        <div class="form-group">
          <label><input id="tool-prop-target-box" type="checkbox" ${defaults.target_box !== false ? 'checked' : ''} /> ${t('対象の四角い枠を表示')}</label>
        </div>
        <div class="form-group" id="tool-callout-target-skin-group" style="display:${defaults.target_box !== false ? 'block' : 'none'};">
          <label>${t('対象枠のデザイン')}</label>
          ${this.skinChipGridHtml('rect', SHAPE_SKIN_OPTIONS, defaults.target_skin ?? 'classic', 'data-tool-target-skin', t('対象枠のデザイン'), 'predraw-target', calloutColor)}
        </div>
      `;
    }

    if (tool === 'label') {
      const labelColor = getThemeColors(this.scene.theme ?? this.activeTheme)[defaults.style];
      html += `
        <div class="form-group">
          <label>${t('デザイン')}</label>
          ${this.skinChipGridHtml('label', LABEL_SKIN_OPTIONS, defaults.skin ?? 'classic', 'data-tool-skin', t('デザイン'), 'predraw', labelColor)}
        </div>
        <div class="form-group">
          <label><input id="tool-prop-box" type="checkbox" ${defaults.box !== false ? 'checked' : ''} /> ${t('背景ボックスを表示する')}</label>
        </div>
      `;
    }

    if (tool === 'text') {
      const textColor = getThemeColors(this.scene.theme ?? this.activeTheme)[defaults.style];
      html += `
        <div class="form-group">
          <label>${t('デザイン')}</label>
          ${this.skinChipGridHtml('text', TEXT_SKIN_OPTIONS, defaults.skin ?? 'plain', 'data-tool-skin', t('デザイン'), 'predraw', textColor)}
        </div>
        <div class="form-group">
          <label for="tool-prop-text-align">${t('文字揃え')}</label>
          <select id="tool-prop-text-align" class="form-control">
            ${TEXT_ALIGN_OPTIONS.map((o) => `<option value="${o.id}" ${(defaults.align ?? 'left') === o.id ? 'selected' : ''}>${t(o.label)}</option>`).join('')}
          </select>
          <label for="tool-prop-font-size" style="margin-top:6px;">${t('文字サイズ')}: <span id="tool-font-size-val">${defaults.font_size ?? 20}px</span></label>
          <input id="tool-prop-font-size" type="range" class="form-control" min="10" max="72" step="1" value="${defaults.font_size ?? 20}" style="margin-top: 4px;" />
        </div>
      `;
    }

    if (tool === 'badge') {
      const currentStroke = defaults.stroke_width ?? 2.5;
      const badgeColor = getThemeColors(this.scene.theme ?? this.activeTheme)[defaults.style];
      html += `
        <div class="form-group">
          <label>${t('デザイン')}</label>
          ${this.skinChipGridHtml('badge', BADGE_SKIN_OPTIONS, defaults.skin ?? 'classic', 'data-tool-skin', t('デザイン'), 'predraw', badgeColor)}
        </div>
        <div class="form-group">
          <label><input id="tool-prop-badge-arrow" type="checkbox" ${defaults.arrow ? 'checked' : ''} /> ${t('矢印を表示')}</label>
          <label><input id="tool-prop-target-box" type="checkbox" ${defaults.target_box ? 'checked' : ''} /> ${t('対象の四角い枠を表示')}</label>
        </div>
        <div class="form-group" id="tool-callout-target-skin-group" style="display:${defaults.target_box ? 'block' : 'none'};">
          <label>${t('対象枠のデザイン')}</label>
          ${this.skinChipGridHtml('rect', SHAPE_SKIN_OPTIONS, defaults.target_skin ?? 'classic', 'data-tool-target-skin', t('対象枠のデザイン'), 'predraw-target', badgeColor)}
        </div>
        <div class="form-group">
          <label for="tool-prop-stroke-width">${t('線の太さ (Stroke Width)')}: <span id="tool-stroke-width-val">${currentStroke}px</span></label>
          <input id="tool-prop-stroke-width" type="range" class="form-control" min="1" max="16" step="0.5" value="${currentStroke}" style="margin-top: 6px;" />
        </div>
      `;
    }

    if (tool === 'mosaic') {
      html += `
        <div class="form-group">
          <label>${t('デザイン')}</label>
          ${this.skinChipGridHtml('mosaic', MOSAIC_SKIN_OPTIONS, defaults.skin ?? 'pixel', 'data-tool-skin', t('デザイン'), 'predraw')}
        </div>
        <div class="form-group">
          <label><input id="tool-prop-mosaic-rounded" type="checkbox" ${defaults.rounded ? 'checked' : ''} /> ${t('角丸')}</label>
        </div>
      `;
    }

    if (tool === 'spotlight') {
      const spotColor = getThemeColors(this.scene.theme ?? this.activeTheme)[defaults.style];
      html += `
        <div class="form-group">
          <label>${t('デザイン')}</label>
          ${this.skinChipGridHtml('spotlight', SPOTLIGHT_SKIN_OPTIONS, defaults.skin ?? 'classic', 'data-tool-skin', t('デザイン'), 'predraw', spotColor)}
        </div>
      `;
    }

    if (tool === 'step-callout') {
      const scColor = getThemeColors(this.scene.theme ?? this.activeTheme)[defaults.style];
      html += `
        <div class="form-group">
          <label>${t('デザイン')}</label>
          ${this.skinChipGridHtml('callout', CALLOUT_SKIN_OPTIONS, defaults.skin ?? 'classic', 'data-tool-skin', t('デザイン'), 'predraw', scColor)}
        </div>
        <div class="form-group">
          <label>${t('バッジのデザイン')}</label>
          ${this.skinChipGridHtml('badge', BADGE_SKIN_OPTIONS, defaults.badge_skin ?? 'classic', 'data-tool-badge-skin', t('バッジのデザイン'), 'predraw-badge', scColor)}
        </div>
        <div class="form-group">
          <label><input id="tool-prop-target-box" type="checkbox" ${defaults.target_box !== false ? 'checked' : ''} /> ${t('対象の四角い枠を表示')}</label>
        </div>
        <div class="form-group" id="tool-callout-target-skin-group" style="display:${defaults.target_box !== false ? 'block' : 'none'};">
          <label>${t('対象枠のデザイン')}</label>
          ${this.skinChipGridHtml('rect', SHAPE_SKIN_OPTIONS, defaults.target_skin ?? 'classic', 'data-tool-target-skin', t('対象枠のデザイン'), 'predraw-target', scColor)}
        </div>
      `;
    }

    if (tool === 'magnifier') {
      const magColor = getThemeColors(this.scene.theme ?? this.activeTheme)[defaults.style];
      html += `
        <div class="form-group">
          <label>${t('レンズの形')}</label>
          ${this.skinChipGridHtml('magnifier', MAGNIFIER_SHAPE_OPTIONS, defaults.shape ?? 'circle', 'data-tool-mag-shape', t('レンズの形'), 'predraw', magColor)}
        </div>
        <div class="form-group">
          <label for="tool-prop-zoom">${t('拡大倍率')}: <span id="tool-zoom-val">${defaults.zoom ?? 2.2}x</span></label>
          <input id="tool-prop-zoom" type="range" class="form-control" min="1.2" max="5" step="0.2" value="${defaults.zoom ?? 2.2}" />
          <label for="tool-prop-radius" style="margin-top:6px;">${t('レンズ半径')}: <span id="tool-radius-val">${defaults.radius ?? 60}px</span></label>
          <input id="tool-prop-radius" type="range" class="form-control" min="24" max="160" step="2" value="${defaults.radius ?? 60}" />
        </div>
      `;
    }

    if (tool === 'keycap') {
      const keyColor = getThemeColors(this.scene.theme ?? this.activeTheme)[defaults.style];
      html += `
        <div class="form-group">
          <label>${t('デザイン')}</label>
          ${this.skinChipGridHtml('keycap', KEYCAP_SKIN_OPTIONS, defaults.skin ?? 'classic', 'data-tool-skin', t('デザイン'), 'predraw', keyColor)}
        </div>
      `;
    }

    if (tool === 'action-icon') {
      const actColor = getThemeColors(this.scene.theme ?? this.activeTheme)[defaults.style];
      html += `
        <div class="form-group">
          <label>${t('操作の種類')}</label>
          ${this.skinChipGridHtml('action-icon', GESTURE_ACTION_OPTIONS, defaults.action ?? 'left-click', 'data-tool-gesture-action', t('操作の種類'), 'predraw', actColor)}
        </div>
        <div class="form-group">
          <label for="tool-prop-icon-size">${t('アイコンサイズ')}: <span id="tool-icon-size-val">${defaults.size ?? 36}px</span></label>
          <input id="tool-prop-icon-size" type="range" class="form-control" min="20" max="72" step="2" value="${defaults.size ?? 36}" />
        </div>
      `;
    }

    if (tool === 'status') {
      const stColor = getThemeColors(this.scene.theme ?? this.activeTheme)[defaults.style];
      html += `
        <div class="form-group">
          <label>${t('ステータス種別')}</label>
          ${this.skinChipGridHtml('status-kind', STATUS_KIND_OPTIONS, defaults.kind ?? 'ok', 'data-tool-status-kind', t('ステータス種別'), 'predraw-kind', stColor)}
        </div>
        <div class="form-group">
          <label>${t('デザイン')}</label>
          ${this.skinChipGridHtml('status-skin', STATUS_SKIN_OPTIONS, defaults.skin ?? 'badge', 'data-tool-skin', t('デザイン'), 'predraw-skin', stColor)}
        </div>
        <div class="form-group">
          <label for="tool-prop-icon-size">${t('スタンプサイズ')}: <span id="tool-icon-size-val">${defaults.size ?? 32}px</span></label>
          <input id="tool-prop-icon-size" type="range" class="form-control" min="20" max="64" step="2" value="${defaults.size ?? 32}" />
        </div>
      `;
    }

    if (tool === 'dimension') {
      const dimColor = getThemeColors(this.scene.theme ?? this.activeTheme)[defaults.style];
      html += `
        <div class="form-group">
          <label>${t('デザイン')}</label>
          ${this.skinChipGridHtml('dimension', DIMENSION_SKIN_OPTIONS, defaults.skin ?? 'classic', 'data-tool-skin', t('デザイン'), 'predraw', dimColor)}
        </div>
      `;
    }

    if (supportsColor) {
      const outlineOn = Boolean(defaults.outline);
      const outlineColor = defaults.outline_color ?? '#ffffff';
      const outlineWidth = defaults.outline_width ?? 2;
      html += `
        <div class="form-group">
          <label class="checkbox-label" style="display:flex;align-items:center;gap:8px;cursor:pointer;">
            <input type="checkbox" id="tool-prop-shadow" ${defaults.shadow !== false ? 'checked' : ''} />
            <span>${t('影 (ドロップシャドウ)')}</span>
          </label>
          <label class="checkbox-label" style="display:flex;align-items:center;gap:8px;cursor:pointer;margin-top:6px;">
            <input type="checkbox" id="tool-prop-outline" ${outlineOn ? 'checked' : ''} />
            <span>${t('縁取り (アウトライン)')}</span>
          </label>
          <div id="tool-outline-details" style="display:${outlineOn ? 'flex' : 'none'};gap:8px;align-items:center;margin-top:6px;">
            <input id="tool-prop-outline-color" type="color" value="${outlineColor}" title="${t('縁取りの色')}" />
            <input id="tool-prop-outline-width" type="number" class="form-control" min="0.5" max="12" step="0.5" value="${outlineWidth}" style="width:76px;" title="${t('縁取りの太さ')}" />
          </div>
        </div>
      `;
    }

    this.inspectorEl.innerHTML = html;

    document.getElementById('btn-reset-tool-defaults')?.addEventListener('click', () => {
      this.toolDefaults[tool] = getDefaultToolStyles(this.activeTheme)[tool];
      this.persistToolDefaults();
      this.renderToolStyleInspector(tool);
    });

    this.inspectorEl.querySelectorAll<HTMLButtonElement>('[data-tool-skin]').forEach((button) => {
      button.addEventListener('click', () => {
        defaults.skin = button.dataset.toolSkin;
        this.persistToolDefaults();
        this.renderToolStyleInspector(tool);
      });
    });

    this.inspectorEl.querySelectorAll<HTMLButtonElement>('[data-tool-target-skin]').forEach((button) => {
      button.addEventListener('click', () => {
        defaults.target_skin = button.dataset.toolTargetSkin;
        this.persistToolDefaults();
        this.renderToolStyleInspector(tool);
      });
    });

    this.inspectorEl.querySelectorAll<HTMLButtonElement>('[data-tool-badge-skin]').forEach((button) => {
      button.addEventListener('click', () => {
        defaults.badge_skin = button.dataset.toolBadgeSkin;
        this.persistToolDefaults();
        this.renderToolStyleInspector(tool);
      });
    });

    this.inspectorEl.querySelectorAll<HTMLButtonElement>('[data-tool-mag-shape]').forEach((button) => {
      button.addEventListener('click', () => {
        defaults.shape = button.dataset.toolMagShape as any;
        this.persistToolDefaults();
        this.renderToolStyleInspector(tool);
      });
    });

    this.inspectorEl.querySelectorAll<HTMLButtonElement>('[data-tool-gesture-action]').forEach((button) => {
      button.addEventListener('click', () => {
        defaults.action = button.dataset.toolGestureAction as any;
        this.persistToolDefaults();
        this.renderToolStyleInspector(tool);
      });
    });

    this.inspectorEl.querySelectorAll<HTMLButtonElement>('[data-tool-status-kind]').forEach((button) => {
      button.addEventListener('click', () => {
        defaults.kind = button.dataset.toolStatusKind as any;
        this.persistToolDefaults();
        this.renderToolStyleInspector(tool);
      });
    });

    const toolZoomEl = document.getElementById('tool-prop-zoom') as HTMLInputElement | null;
    toolZoomEl?.addEventListener('input', () => {
      const val = parseFloat(toolZoomEl.value);
      defaults.zoom = val;
      const lbl = document.getElementById('tool-zoom-val');
      if (lbl) lbl.textContent = `${val}x`;
      this.persistToolDefaults();
    });
    const toolRadiusEl = document.getElementById('tool-prop-radius') as HTMLInputElement | null;
    toolRadiusEl?.addEventListener('input', () => {
      const val = parseInt(toolRadiusEl.value, 10) || 60;
      defaults.radius = val;
      const lbl = document.getElementById('tool-radius-val');
      if (lbl) lbl.textContent = `${val}px`;
      this.persistToolDefaults();
    });
    const toolIconSizeEl = document.getElementById('tool-prop-icon-size') as HTMLInputElement | null;
    toolIconSizeEl?.addEventListener('input', () => {
      const val = parseInt(toolIconSizeEl.value, 10) || 36;
      defaults.size = val;
      const lbl = document.getElementById('tool-icon-size-val');
      if (lbl) lbl.textContent = `${val}px`;
      this.persistToolDefaults();
    });

    const toolAlignEl = document.getElementById('tool-prop-text-align') as HTMLSelectElement | null;
    toolAlignEl?.addEventListener('change', () => {
      defaults.align = toolAlignEl.value as any;
      this.persistToolDefaults();
    });
    const toolFontSizeEl = document.getElementById('tool-prop-font-size') as HTMLInputElement | null;
    toolFontSizeEl?.addEventListener('input', () => {
      const val = parseInt(toolFontSizeEl.value, 10) || 20;
      defaults.font_size = val;
      const valLabel = document.getElementById('tool-font-size-val');
      if (valLabel) valLabel.textContent = `${val}px`;
      this.persistToolDefaults();
    });

    this.inspectorEl.querySelectorAll<HTMLElement>('[data-tool-style]').forEach((chip) => {
      chip.addEventListener('click', () => {
        defaults.style = chip.dataset.toolStyle as SemanticStyle;
        this.persistToolDefaults();
        this.renderToolStyleInspector(tool);
      });
    });

    this.inspectorEl.querySelectorAll<HTMLButtonElement>('.arrow-skin-option').forEach((button) => {
      button.addEventListener('click', () => {
        defaults.arrow_skin = button.dataset.arrowSkin as ArrowSkin;
        this.persistToolDefaults();
        this.renderToolStyleInspector(tool);
      });
    });

    if (supportsStrokeWidth) {
      const swEl = document.getElementById('tool-prop-stroke-width') as HTMLInputElement | null;
      swEl?.addEventListener('input', () => {
        const val = parseFloat(swEl.value);
        defaults.stroke_width = val;
        const valLabel = document.getElementById('tool-stroke-width-val');
        if (valLabel) valLabel.textContent = `${val}px`;
        this.persistToolDefaults();
      });
    }

    const cornerEl = document.getElementById('tool-prop-corner-radius') as HTMLInputElement | null;
    cornerEl?.addEventListener('input', () => {
      const val = parseInt(cornerEl.value, 10) || 0;
      defaults.rx = val;
      defaults.ry = val;
      const valLabel = document.getElementById('tool-corner-radius-val');
      if (valLabel) valLabel.textContent = `${val}px`;
      this.persistToolDefaults();
    });

    for (const [id, key] of [
      ['tool-prop-arrow-line-style', 'line_style'],
      ['tool-prop-arrowhead', 'arrowhead'],
      ['tool-prop-shape-line-style', 'line_style'],
      ['tool-prop-shape-fill-style', 'fill_style'],
    ] as const) {
      const sel = document.getElementById(id) as HTMLSelectElement | null;
      sel?.addEventListener('change', () => {
        (defaults as any)[key] = sel.value;
        this.persistToolDefaults();
      });
    }

    for (const [id, key] of [
      ['tool-prop-has-text', 'has_text'],
      ['tool-prop-target-box', 'target_box'],
      ['tool-prop-box', 'box'],
      ['tool-prop-badge-arrow', 'arrow'],
      ['tool-prop-mosaic-rounded', 'rounded'],
      ['tool-prop-shadow', 'shadow'],
      ['tool-prop-outline', 'outline'],
    ] as const) {
      const cb = document.getElementById(id) as HTMLInputElement | null;
      cb?.addEventListener('change', () => {
        (defaults as any)[key] = cb.checked;
        this.persistToolDefaults();
        if (key === 'outline') {
          const details = document.getElementById('tool-outline-details');
          if (details) details.style.display = cb.checked ? 'flex' : 'none';
        }
        if (key === 'target_box') {
          const group = document.getElementById('tool-callout-target-skin-group');
          if (group) group.style.display = cb.checked ? 'block' : 'none';
        }
      });
    }

    const outlineColorEl = document.getElementById('tool-prop-outline-color') as HTMLInputElement | null;
    outlineColorEl?.addEventListener('input', () => {
      defaults.outline_color = outlineColorEl.value;
      this.persistToolDefaults();
    });
    const outlineWidthEl = document.getElementById('tool-prop-outline-width') as HTMLInputElement | null;
    outlineWidthEl?.addEventListener('change', () => {
      const val = parseFloat(outlineWidthEl.value);
      if (Number.isFinite(val) && val > 0) {
        defaults.outline_width = val;
        this.persistToolDefaults();
      }
    });
  }

  private updateInspector() {
    this.updateLayerList();
    if (this.selection.size>1) { this.updateBulkInspector(); return; }
    if (this.selectedIndex === null || this.selectedIndex >= this.scene.annotations.length) {
      if (isDrawableTool(this.activeTool)) {
        this.renderToolStyleInspector(this.activeTool);
        return;
      }
      this.inspectorEl.innerHTML = t('<div class="empty-selection">マークを選択してください</div>');
      return;
    }

    const idx = this.selectedIndex;
    const anno = this.scene.annotations[idx];

    const themeColors = getThemeColors(this.scene.theme ?? this.activeTheme);
    let html = t`
      <div class="form-group">
        <label>種類</label>
        <input class="form-control" type="text" value="${anno.type}" disabled />
      </div>

      <div class="form-group">
        <label>スタイル (テーマカラー)</label>
        <div class="style-palette">
          ${(Object.keys(STYLE_LABELS) as SemanticStyle[])
            .map(
              (st) => {
                const bg = themeColors[st];
                const fg = contrastTextForHex(bg);
                return `<div class="style-chip ${st} ${anno.style === st ? 'selected' : ''}" data-style="${st}" style="background-color:${bg};color:${fg};" title="${st}">${STYLE_LABELS[st]}</div>`;
              }
            )
            .join('')}
        </div>
      </div>
    `;

    const markSkinOptions = this.skinOptionsForType(anno.type);
    const previewKind = this.previewKindForType(anno.type);
    const activeMarkColor = themeColors[(anno.style ?? 'primary') as SemanticStyle];
    if (markSkinOptions && previewKind) {
      const defaultSkin = anno.type === 'text' ? 'plain' : anno.type === 'mosaic' ? 'pixel' : 'classic';
      html += `
        <div class="form-group">
          <label>${t('デザイン')}</label>
          ${this.skinChipGridHtml(previewKind, markSkinOptions, (anno as any).skin ?? defaultSkin, 'data-mark-skin', t('デザイン'), 'selected', anno.type === 'mosaic' ? undefined : activeMarkColor)}
        </div>
      `;
    }

    if (anno.type === 'text') {
      html += `
        <div class="form-group">
          <label for="prop-text-align">${t('文字揃え')}</label>
          <select id="prop-text-align" class="form-control">
            ${TEXT_ALIGN_OPTIONS.map((o) => `<option value="${o.id}" ${((anno as any).align ?? 'left') === o.id ? 'selected' : ''}>${t(o.label)}</option>`).join('')}
          </select>
        </div>
      `;
    }

    if (anno.type === 'rect') {
      html += this.cornerSliderHtml([anno]);
    }

    if (['rect', 'rounded-rect', 'circle'].includes(anno.type)) {
      html += '<div class="form-group"><label for="prop-shape-line-style">' + t('線種') + '</label><select id="prop-shape-line-style" class="form-control">' +
        [['solid', t('実線')], ['dashed', t('破線')], ['dotted', t('点線')]].map(([value, label]) =>
          `<option value="${value}" ${((anno as any).line_style ?? 'solid') === value ? 'selected' : ''}>${label}</option>`).join('') +
        '</select><label for="prop-shape-fill-style">' + t('塗りつぶし') + '</label><select id="prop-shape-fill-style" class="form-control">' +
        [['none', t('なし')], ['light', t('薄い色')], ['solid', t('単色')]].map(([value, label]) =>
          `<option value="${value}" ${((anno as any).fill_style ?? 'light') === value ? 'selected' : ''}>${label}</option>`).join('') + '</select></div>';
    }

    if (anno.type === 'callout' || anno.type === 'step-callout') {
      if (anno.type === 'step-callout') {
        html += `<div class="form-group">
          <label>${t('バッジのデザイン')}</label>
          ${this.skinChipGridHtml('badge', BADGE_SKIN_OPTIONS, (anno as any).badge_skin ?? 'classic', 'data-mark-badge-skin', t('バッジのデザイン'), 'selected-badge', activeMarkColor)}
        </div>`;
      }
      html += `<div class="form-group">
        <label><input id="prop-target-box" type="checkbox" ${anno.target_box !== false ? 'checked' : ''} /> ${t('対象の四角い枠を表示')}</label>
      </div>
      <div class="form-group" id="prop-callout-target-skin-group" style="display:${anno.target_box !== false ? 'block' : 'none'};">
        <label>${t('対象枠のデザイン')}</label>
        ${this.skinChipGridHtml('rect', SHAPE_SKIN_OPTIONS, (anno as any).target_skin ?? 'classic', 'data-mark-target-skin', t('対象枠のデザイン'), 'selected-target', activeMarkColor)}
      </div>`;
    }

    if (anno.type === 'magnifier') {
      html += `<div class="form-group">
        <label>${t('レンズの形')}</label>
        ${this.skinChipGridHtml('magnifier', MAGNIFIER_SHAPE_OPTIONS, anno.shape ?? 'circle', 'data-mark-mag-shape', t('レンズの形'), 'selected-mag', activeMarkColor)}
      </div>
      <div class="form-group">
        <label for="prop-mag-zoom">${t('拡大倍率')}: <span id="mag-zoom-val">${anno.zoom ?? 2.2}x</span></label>
        <input id="prop-mag-zoom" type="range" class="form-control" min="1.2" max="5" step="0.2" value="${anno.zoom ?? 2.2}" />
        <label for="prop-mag-radius" style="margin-top:6px;">${t('レンズ半径')}: <span id="mag-radius-val">${anno.radius ?? 60}px</span></label>
        <input id="prop-mag-radius" type="range" class="form-control" min="24" max="160" step="2" value="${anno.radius ?? 60}" />
      </div>`;
    }

    if (anno.type === 'keycap') {
      const keyStr = Array.isArray(anno.keys) && anno.keys.length ? anno.keys.join(' + ') : (anno.text ?? 'Ctrl + S');
      html += `<div class="form-group">
        <label for="prop-keycap-keys">${t('ショートカットキー (+区切り)')}</label>
        <input id="prop-keycap-keys" class="form-control" type="text" value="${escapeXml(keyStr)}" placeholder="Ctrl + Shift + S" />
      </div>`;
    }

    if (anno.type === 'action-icon') {
      html += `<div class="form-group">
        <label>${t('操作の種類')}</label>
        ${this.skinChipGridHtml('action-icon', GESTURE_ACTION_OPTIONS, anno.action ?? 'left-click', 'data-mark-gesture-action', t('操作の種類'), 'selected-act', activeMarkColor)}
      </div>
      <div class="form-group">
        <label for="prop-icon-size">${t('アイコンサイズ')}: <span id="icon-size-val">${anno.size ?? 36}px</span></label>
        <input id="prop-icon-size" type="range" class="form-control" min="20" max="72" step="2" value="${anno.size ?? 36}" />
      </div>`;
    }

    if (anno.type === 'status') {
      html += `<div class="form-group">
        <label>${t('ステータス種別')}</label>
        ${this.skinChipGridHtml('status-kind', STATUS_KIND_OPTIONS, anno.kind ?? 'ok', 'data-mark-status-kind', t('ステータス種別'), 'selected-st-kind', activeMarkColor)}
      </div>
      <div class="form-group">
        <label>${t('デザイン')}</label>
        ${this.skinChipGridHtml('status-skin', STATUS_SKIN_OPTIONS, anno.skin ?? 'badge', 'data-mark-skin', t('デザイン'), 'selected-st-skin', activeMarkColor)}
      </div>
      <div class="form-group">
        <label for="prop-icon-size">${t('スタンプサイズ')}: <span id="icon-size-val">${anno.size ?? 32}px</span></label>
        <input id="prop-icon-size" type="range" class="form-control" min="20" max="64" step="2" value="${anno.size ?? 32}" />
      </div>`;
    }

    // Stroke width (線の太さ) controls for arrows and shapes
    if (anno.type === 'badge') {
      html += `<div class="form-group">
        <label><input id="prop-badge-arrow" type="checkbox" ${anno.arrow ? 'checked' : ''} /> ${t('矢印を表示')}</label>
        <label><input id="prop-target-box" type="checkbox" ${anno.target_box ? 'checked' : ''} /> ${t('対象の四角い枠を表示')}</label>
      </div>
      <div class="form-group" id="prop-badge-target-skin-group" style="display:${anno.target_box ? 'block' : 'none'};">
        <label>${t('対象枠のデザイン')}</label>
        ${this.skinChipGridHtml('rect', SHAPE_SKIN_OPTIONS, (anno as any).target_skin ?? 'classic', 'data-mark-target-skin', t('対象枠のデザイン'), 'selected-target', activeMarkColor)}
      </div>`;
    }
    const supportsStrokeWidth = ['arrow', 'bezier-arrow', 'step-arrow', 'badge', 'rect', 'rounded-rect', 'circle', 'divider'].includes(anno.type);
    if (supportsStrokeWidth) {
      const currentStroke = (anno as any).stroke_width ?? (anno.type === 'arrow' || anno.type === 'bezier-arrow' ? 4 : 2.5);
      html += t`
        <div class="form-group">
          <label for="prop-stroke-width">線の太さ (Stroke Width): <span id="stroke-width-val">${currentStroke}px</span></label>
          <input id="prop-stroke-width" type="range" class="form-control" min="1" max="16" step="0.5" value="${currentStroke}" style="margin-top: 6px;" />
        </div>
      `;
    }

    // Text field & toggle
    const isArrowType = anno.type === 'arrow' || anno.type === 'bezier-arrow';
    if (isArrowType) {
      const hasText = (anno as any).has_text !== undefined ? Boolean((anno as any).has_text) : Boolean((anno as any).text && String((anno as any).text).trim().length > 0);
      const textVal = (anno as any).text ?? t('クリック');
      const arrowSkin: ArrowSkin = (anno as any).arrow_skin ?? 'classic';
      const supportsLineAndHead = arrowSkin === 'classic' || arrowSkin === 'double';
      html += `
        <div class="form-group">
          <label>${t('矢印の形')}</label>
          ${this.arrowSkinGridHtml(arrowSkin, 'selected')}
        </div>
        <div class="form-group">
          <label>${t('標準の線')}</label>
          <select id="prop-arrow-line-style" class="form-control" ${supportsLineAndHead ? '' : 'disabled'}>
            <option value="solid" ${(anno as any).line_style === undefined || (anno as any).line_style === 'solid' ? 'selected' : ''}>${t('実線')}</option>
            <option value="dashed" ${(anno as any).line_style === 'dashed' ? 'selected' : ''}>${t('破線')}</option>
            <option value="dotted" ${(anno as any).line_style === 'dotted' ? 'selected' : ''}>${t('点線')}</option>
          </select>
          <label>${t('標準の先端')}</label>
          <select id="prop-arrowhead" class="form-control" ${supportsLineAndHead ? '' : 'disabled'}>
            <option value="filled" ${(anno as any).arrowhead === undefined || (anno as any).arrowhead === 'filled' ? 'selected' : ''}>${t('塗りつぶし')}</option>
            <option value="open" ${(anno as any).arrowhead === 'open' ? 'selected' : ''}>${t('輪郭のみ')}</option>
          </select>
        </div>`;
      html += t`
        <div class="form-group">
          <label class="checkbox-label" style="display: flex; align-items: center; gap: 8px; cursor: pointer; font-weight: 600; margin-bottom: 6px;">
            <input type="checkbox" id="prop-has-text" ${hasText ? 'checked' : ''} />
            <span>テキストラベルを表示する</span>
          </label>
          <div id="text-edit-container" style="display: ${hasText ? 'block' : 'none'};">
            <label style="font-size: 12px; color: var(--text-muted); margin-bottom: 4px; display: block;">テキスト内容</label>
            <textarea id="prop-text" class="form-control" placeholder="矢印に添えるテキストを入力...">${textVal}</textarea>
            
            <div class="form-group" style="margin-top: 8px; margin-bottom: 8px;">
              <label style="font-size: 12px; font-weight: 600; color: var(--text-color); margin-bottom: 4px; display: block;">ラベルの位置</label>
              <select id="prop-arrow-text-placement" class="form-control">
                <option value="middle" ${((anno as any).text_placement ?? (anno as any).text_position ?? 'middle') === 'middle' ? 'selected' : ''}>中央</option>
                <option value="end" ${((anno as any).text_placement ?? (anno as any).text_position) === 'end' ? 'selected' : ''}>矢印の終端</option>
              </select>
              <div class="arrow-placement-hint">ラベルの大きさに合わせて、矢印の線や終端と重ならない位置に置きます。</div>
            </div>

            <label class="checkbox-label" style="display: flex; align-items: center; gap: 6px; cursor: pointer; margin-top: 8px; font-size: 12px; color: var(--text-muted);">
              <input type="checkbox" id="prop-box" ${(anno as any).box !== false ? 'checked' : ''} />
              <span>テキストに背景枠 (ピルボックス) を付ける</span>
            </label>
          </div>
        </div>
      `;
    } else if (anno.type !== 'keycap' && ('text' in anno || ['callout', 'step-callout', 'label', 'text', 'pin', 'action-icon', 'status', 'dimension'].includes(anno.type))) {
      const placeholder = anno.type === 'dimension' ? ` placeholder="${escapeXml(t('カスタム表記（空欄で自動px計測）'))}"` : '';
      html += `
        <div class="form-group">
          <label>${t('テキスト内容')}</label>
          <textarea id="prop-text" class="form-control"${placeholder}>${escapeXml((anno as any).text ?? '')}</textarea>
        </div>
      `;
      if (anno.type === 'callout' || anno.type === 'label') {
        html += `<div class="form-group">
          <label class="checkbox-label" style="display: flex; align-items: center; gap: 6px; cursor: pointer; font-size: 12px; color: var(--text-muted);">
            <input type="checkbox" id="prop-box" ${(anno as any).box !== false ? 'checked' : ''} />
            <span>${t('テキストに背景枠 (ピルボックス) を付ける')}</span>
          </label>
        </div>`;
      }
    }

    // Shadow & Outline controls (single selection)
    const supportsShadow = !['spotlight', 'divider', 'mosaic'].includes(anno.type);
    const supportsOutline = !['spotlight', 'mosaic'].includes(anno.type);
    if (supportsShadow || supportsOutline) {
      const defaultOutline = ['label', 'callout', 'pin', 'badge', 'step-arrow'].includes(anno.type);
      const outlineEnabled = (anno as any).outline !== undefined ? Boolean((anno as any).outline) : (this.scene.outline ?? defaultOutline);
      const shadowEnabled = anno.shadow !== undefined ? Boolean(anno.shadow) : (this.scene.shadow ?? true);
      const outlineColor = typeof (anno as any).outline_color === 'string' && (anno as any).outline_color.trim()
        ? (anno as any).outline_color.trim()
        : (this.scene.outline_color ?? '#ffffff');
      const outlineWidth = (anno as any).outline_width ?? this.scene.outline_width ?? (['badge', 'step-arrow', 'rect', 'rounded-rect', 'circle', 'divider', 'bullseye', 'arrow', 'bezier-arrow'].includes(anno.type) ? 2 : 1.5);
      html += `<div class="form-group">`;
      if (supportsShadow) {
        html += `<label class="checkbox-label" style="display: flex; align-items: center; gap: 8px; cursor: pointer; margin-bottom: 6px;">
          <input type="checkbox" id="prop-shadow" ${shadowEnabled ? 'checked' : ''} />
          <span>${t('影')}</span>
        </label>`;
      }
      if (supportsOutline) {
        html += `<label class="checkbox-label" style="display: flex; align-items: center; gap: 8px; cursor: pointer; margin-bottom: 6px;">
          <input type="checkbox" id="prop-outline" ${outlineEnabled ? 'checked' : ''} />
          <span>${t('縁取り')}</span>
        </label>
        <div id="outline-details" style="display: ${outlineEnabled ? 'block' : 'none'}; padding-left: 12px;">
          <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 6px;">
            <label for="prop-outline-color" style="font-size: 12px; margin: 0;">${t('縁取りの色')}</label>
            <input id="prop-outline-color" type="color" value="${escapeXml(outlineColor.startsWith('#') && outlineColor.length === 7 ? outlineColor : '#ffffff')}" />
            <button type="button" id="btn-reset-outline-color" class="btn btn-sm" style="padding: 2px 6px; font-size: 11px;">${t('白に戻す')}</button>
          </div>
          <label for="prop-outline-width" style="font-size: 12px;">${t('縁取りの太さ')}: <span id="outline-width-val">${outlineWidth}px</span></label>
          <input id="prop-outline-width" type="range" class="form-control" min="0.5" max="12" step="0.5" value="${outlineWidth}" style="margin-top: 4px;" />
        </div>`;
      }
      html += `</div>`;
    }

    // Step number (only for step-arrow, step-callout and badge)
    if (anno.type === 'badge' || anno.type === 'step-arrow' || anno.type === 'step-callout' || ('step' in anno && anno.type !== 'arrow')) {
      html += t`
        <div class="form-group">
          <label for="prop-step">手順番号</label>
          <input id="prop-step" class="form-control" type="number" min="1" step="1" value="${Number.isSafeInteger(Number((anno as any).step)) && Number((anno as any).step) > 0 ? Number((anno as any).step) : 1}" />
        </div>
      `;
    }

    // Typography (Font family & Font size)
    const showTypography = anno.type === 'callout' || anno.type === 'step-callout' || anno.type === 'label' || anno.type === 'text' || anno.type === 'keycap' || anno.type === 'action-icon' || anno.type === 'status' || anno.type === 'dimension' || anno.type === 'pin' || anno.type === 'badge' || anno.type === 'step-arrow' ||
      ((anno.type === 'bezier-arrow' || anno.type === 'arrow') && ((anno as any).has_text ?? Boolean((anno as any).text)));
    if (showTypography) {
      const currentFamily = typeof (anno as any).font_family === 'string' ? (anno as any).font_family.trim() : '';
      const currentSize = (anno as any).font_size ?? (anno.type === 'text' ? 20 : anno.type === 'badge' || anno.type === 'step-arrow' ? 13 : 14);
      const standardFonts = ['Arial', 'Noto Sans', 'DejaVu Sans', 'Helvetica', 'Liberation Sans', 'sans-serif', 'serif', 'monospace'];
      const customFontOption = currentFamily && !standardFonts.includes(currentFamily)
        ? `<option value="${escapeXml(currentFamily)}" selected>${escapeXml(currentFamily)}</option>`
        : '';

      html += t`
        <div class="form-group">
          <label>フォント設定</label>
          <select id="prop-font-family" class="form-control">
            <option value="" ${currentFamily === '' ? 'selected' : ''}>標準（テーマ既定）</option>
            ${customFontOption}
            <option value="Arial" ${currentFamily === 'Arial' ? 'selected' : ''}>Arial</option>
            <option value="Noto Sans" ${currentFamily === 'Noto Sans' ? 'selected' : ''}>Noto Sans</option>
            <option value="DejaVu Sans" ${currentFamily === 'DejaVu Sans' ? 'selected' : ''}>DejaVu Sans</option>
            <option value="Helvetica" ${currentFamily === 'Helvetica' ? 'selected' : ''}>Helvetica</option>
            <option value="Liberation Sans" ${currentFamily === 'Liberation Sans' ? 'selected' : ''}>Liberation Sans</option>
            <option value="sans-serif" ${currentFamily === 'sans-serif' ? 'selected' : ''}>Sans-Serif</option>
            <option value="serif" ${currentFamily === 'serif' ? 'selected' : ''}>Serif</option>
            <option value="monospace" ${currentFamily === 'monospace' ? 'selected' : ''}>Monospace</option>
          </select>
        </div>
        <div class="form-group">
          <label>フォントサイズ (px): <span id="font-size-val">${currentSize}</span></label>
          <input id="prop-font-size" type="range" class="form-control" min="10" max="36" value="${currentSize}" />
        </div>
      `;
    }

    // Position Hint affects the text around curved arrows and the placement of other anchored marks.
    const hasPositionHint = anno.type === 'bezier-arrow'
      ? Boolean((anno as any).has_text ?? ((anno as any).text && String((anno as any).text).trim().length > 0))
      : !isArrowType && anno.type !== 'label' && ('position' in anno || anno.type === 'badge' || anno.type === 'step-arrow');
    if (hasPositionHint) {
      const pos = (anno as any).position ?? 'auto';
      const isBezierArrow = anno.type === 'bezier-arrow';
      html += t`
        <div class="form-group">
          <label for="prop-position">${isBezierArrow ? t('曲線に対する文字位置') : anno.type === 'badge' ? t('バッジの配置位置') : t('配置位置')}</label>
          <select id="prop-position" class="form-control">
            <option value="auto" ${pos === 'auto' ? 'selected' : ''}>${isBezierArrow ? t('曲線の外側（自動）') : t('自動')}</option>
            <option value="top" ${pos === 'top' ? 'selected' : ''}>${isBezierArrow ? t('曲線の上') : t('上')}</option>
            <option value="bottom" ${pos === 'bottom' ? 'selected' : ''}>${isBezierArrow ? t('曲線の下') : t('下')}</option>
            <option value="left" ${pos === 'left' ? 'selected' : ''}>左</option>
            <option value="right" ${pos === 'right' ? 'selected' : ''}>右</option>
            ${isBezierArrow ? t`<option value="center" ${pos === 'center' ? 'selected' : ''}>曲線上（中央）</option>` : ''}
          </select>
          ${isBezierArrow ? t('<div class="arrow-placement-hint">文字の置き場所を変えます。矢印の向きや位置は変わりません。</div>') : ''}
        </div>
      `;
    }

    if (anno.type === 'badge') {
      html += t`<div class="form-group">
        <label for="prop-badge-x">対象位置 X (px)</label>
        <input id="prop-badge-x" class="form-control" type="number" step="1" value="${anno.target[0]}" />
        <label for="prop-badge-y">対象位置 Y (px)</label>
        <input id="prop-badge-y" class="form-control" type="number" step="1" value="${anno.target[1]}" />
        <div class="arrow-placement-hint">対象位置と配置方向で位置を調整できます。表示されたマークをドラッグすると、対象のUI部品にスナップします。</div>
      </div>`;
    }

    if (anno.type === 'mosaic') {
      html += t`<div class="form-group">
        <label for="prop-mosaic-strength">モザイクの強さ: <span id="mosaic-strength-value">${anno.block_size ?? 12}</span></label>
        <input id="prop-mosaic-strength" class="form-control" type="range" min="2" max="64" step="1" value="${anno.block_size ?? 12}" />
        <div class="arrow-placement-hint">値を大きくするとモザイクが粗くなります。</div>
      </div>`;
    }

    // Delete Button
    html += t(`
      <div style="margin-top: 16px;">
        <button id="btn-delete-anno" class="btn btn-danger btn-sm" style="width: 100%;">
          🗑️ このマークを削除 (Del)
        </button>
      </div>
    `);

    this.inspectorEl.innerHTML = html;
    if (anno.type === 'mosaic') {
      this.inspectorEl.querySelector('.style-palette')?.closest('.form-group')?.remove();
    }

    // Bind inspector events
    if (anno.type === 'rect') {
      this.bindCornerSlider([idx], [anno]);
    }
    if (anno.type === 'callout' || anno.type === 'step-callout') {
      document.getElementById('prop-target-box')?.addEventListener('change', event => {
        anno.target_box = (event.target as HTMLInputElement).checked;
        const group = document.getElementById('prop-callout-target-skin-group');
        if (group) group.style.display = anno.target_box ? 'block' : 'none';
        this.pushState(); this.scheduleRender();
      });
      this.inspectorEl.querySelectorAll<HTMLButtonElement>('[data-mark-target-skin]').forEach((button) => {
        button.addEventListener('click', () => {
          (anno as any).target_skin = button.dataset.markTargetSkin;
          this.pushState();
          this.updateInspector();
          this.scheduleRender();
        });
      });
      this.inspectorEl.querySelectorAll<HTMLButtonElement>('[data-mark-badge-skin]').forEach((button) => {
        button.addEventListener('click', () => {
          (anno as any).badge_skin = button.dataset.markBadgeSkin;
          this.pushState();
          this.updateInspector();
          this.scheduleRender();
        });
      });
    }
    if (anno.type === 'magnifier') {
      this.inspectorEl.querySelectorAll<HTMLButtonElement>('[data-mark-mag-shape]').forEach((button) => {
        button.addEventListener('click', () => {
          anno.shape = button.dataset.markMagShape as any;
          this.pushState();
          this.updateInspector();
          this.scheduleRender();
        });
      });
      const zoomEl = document.getElementById('prop-mag-zoom') as HTMLInputElement | null;
      zoomEl?.addEventListener('input', () => {
        anno.zoom = parseFloat(zoomEl.value);
        const lbl = document.getElementById('mag-zoom-val');
        if (lbl) lbl.textContent = `${anno.zoom}x`;
        this.scheduleRender();
      });
      zoomEl?.addEventListener('change', () => this.pushState());
      const radiusEl = document.getElementById('prop-mag-radius') as HTMLInputElement | null;
      radiusEl?.addEventListener('input', () => {
        anno.radius = parseInt(radiusEl.value, 10) || 60;
        const lbl = document.getElementById('mag-radius-val');
        if (lbl) lbl.textContent = `${anno.radius}px`;
        this.scheduleRender();
      });
      radiusEl?.addEventListener('change', () => this.pushState());
    }
    if (anno.type === 'keycap') {
      const keysInput = document.getElementById('prop-keycap-keys') as HTMLInputElement | null;
      keysInput?.addEventListener('input', () => {
        const parts = keysInput.value.split('+').map((s) => s.trim()).filter(Boolean);
        anno.keys = parts.length ? parts : ['Enter'];
        this.scheduleRender();
      });
      keysInput?.addEventListener('change', () => this.pushState());
    }
    if (anno.type === 'action-icon') {
      this.inspectorEl.querySelectorAll<HTMLButtonElement>('[data-mark-gesture-action]').forEach((button) => {
        button.addEventListener('click', () => {
          anno.action = button.dataset.markGestureAction as any;
          if (anno.action === 'drag' && !anno.end && anno.at) {
            anno.end = [anno.at[0] + 80, anno.at[1]];
          }
          this.pushState();
          this.updateInspector();
          this.updateHandles();
          this.scheduleRender();
        });
      });
      const sizeEl = document.getElementById('prop-icon-size') as HTMLInputElement | null;
      sizeEl?.addEventListener('input', () => {
        anno.size = parseInt(sizeEl.value, 10) || 36;
        const lbl = document.getElementById('icon-size-val');
        if (lbl) lbl.textContent = `${anno.size}px`;
        this.scheduleRender();
      });
      sizeEl?.addEventListener('change', () => this.pushState());
    }
    if (anno.type === 'status') {
      this.inspectorEl.querySelectorAll<HTMLButtonElement>('[data-mark-status-kind]').forEach((button) => {
        button.addEventListener('click', () => {
          anno.kind = button.dataset.markStatusKind as any;
          this.pushState();
          this.updateInspector();
          this.scheduleRender();
        });
      });
      const sizeEl = document.getElementById('prop-icon-size') as HTMLInputElement | null;
      sizeEl?.addEventListener('input', () => {
        anno.size = parseInt(sizeEl.value, 10) || 32;
        const lbl = document.getElementById('icon-size-val');
        if (lbl) lbl.textContent = `${anno.size}px`;
        this.scheduleRender();
      });
      sizeEl?.addEventListener('change', () => this.pushState());
    }
    if (anno.type === 'badge') {
      document.getElementById('prop-badge-arrow')?.addEventListener('change', event => {
        anno.arrow = (event.target as HTMLInputElement).checked;
        this.pushState(); this.scheduleRender();
      });
      document.getElementById('prop-target-box')?.addEventListener('change', event => {
        anno.target_box = (event.target as HTMLInputElement).checked;
        const group = document.getElementById('prop-badge-target-skin-group');
        if (group) group.style.display = anno.target_box ? 'block' : 'none';
        this.pushState(); this.scheduleRender();
      });
      this.inspectorEl.querySelectorAll<HTMLButtonElement>('[data-mark-target-skin]').forEach((button) => {
        button.addEventListener('click', () => {
          (anno as any).target_skin = button.dataset.markTargetSkin;
          this.pushState();
          this.updateInspector();
          this.scheduleRender();
        });
      });
    }
    const mosaicStrength = document.getElementById('prop-mosaic-strength') as HTMLInputElement | null;
    if (mosaicStrength && anno.type === 'mosaic') {
      mosaicStrength.addEventListener('input', () => {
        anno.block_size = Math.max(2, Math.min(64, Math.round(Number(mosaicStrength.value))));
        const value = document.getElementById('mosaic-strength-value');
        if (value) value.textContent = String(anno.block_size);
        this.scheduleRender();
      });
      mosaicStrength.addEventListener('change', () => this.pushState());
    }
    this.inspectorEl.querySelectorAll('.style-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const style = chip.getAttribute('data-style') as SemanticStyle;
        anno.style = style;
        this.inspectorEl.querySelectorAll('.style-chip').forEach((c) => {
          c.classList.toggle('selected', c === chip);
        });
        this.pushState();
        this.updateLayerList();
        this.scheduleRender();
      });
    });

    // Stroke width slider
    const strokeWidthEl = document.getElementById('prop-stroke-width') as HTMLInputElement | null;
    if (strokeWidthEl) {
      strokeWidthEl.addEventListener('input', () => {
        const val = parseFloat(strokeWidthEl.value);
        (anno as any).stroke_width = val;
        const valLabel = document.getElementById('stroke-width-val');
        if (valLabel) valLabel.textContent = `${val}px`;
        this.scheduleRender();
      });
      strokeWidthEl.addEventListener('change', () => this.pushState());
    }

    this.inspectorEl.querySelectorAll<HTMLButtonElement>('[data-mark-skin]').forEach((button) => {
      button.addEventListener('click', () => {
        (anno as any).skin = button.dataset.markSkin;
        this.pushState();
        this.updateInspector();
        this.scheduleRender();
      });
    });
    const textAlignSelect = document.getElementById('prop-text-align') as HTMLSelectElement | null;
    textAlignSelect?.addEventListener('change', () => {
      (anno as any).align = textAlignSelect.value;
      this.pushState();
      this.scheduleRender();
    });

    // Text toggle checkbox for arrows
    const hasTextCheckbox = document.getElementById('prop-has-text') as HTMLInputElement | null;
    this.inspectorEl.querySelectorAll<HTMLButtonElement>('.arrow-skin-option').forEach((button) => {
      button.addEventListener('click', () => {
        (anno as any).arrow_skin = button.dataset.arrowSkin;
        this.pushState();
        this.updateInspector();
        this.scheduleRender();
      });
    });
    for (const [id, key] of [['prop-arrow-line-style', 'line_style'], ['prop-arrowhead', 'arrowhead'], ['prop-shape-line-style', 'line_style'], ['prop-shape-fill-style', 'fill_style']] as const) {
      const select = document.getElementById(id) as HTMLSelectElement | null;
      select?.addEventListener('change', () => {
        (anno as any)[key] = select.value;
        this.pushState();
        this.updateLayerList();
        this.scheduleRender();
      });
    }
    const textEditContainer = document.getElementById('text-edit-container') as HTMLElement | null;
    if (hasTextCheckbox) {
      hasTextCheckbox.addEventListener('change', () => {
        const checked = hasTextCheckbox.checked;
        (anno as any).has_text = checked;
        if (textEditContainer) {
          textEditContainer.style.display = checked ? 'block' : 'none';
        }
        if (checked && (!(anno as any).text || String((anno as any).text).trim() === '')) {
          (anno as any).text = t('クリック');
          const tEl = document.getElementById('prop-text') as HTMLTextAreaElement | null;
          if (tEl) tEl.value = (anno as any).text;
        }
        this.pushState();
        this.scheduleRender();
        this.updateInspector();
      });
    }

    // Box toggle for arrow, bezier-arrow, callout, and label
    const boxCheckbox = document.getElementById('prop-box') as HTMLInputElement | null;
    if (boxCheckbox) {
      boxCheckbox.addEventListener('change', () => {
        (anno as any).box = boxCheckbox.checked;
        this.pushState();
        this.scheduleRender();
      });
    }

    // Shadow & Outline controls
    const shadowCheckbox = document.getElementById('prop-shadow') as HTMLInputElement | null;
    if (shadowCheckbox) {
      shadowCheckbox.addEventListener('change', () => {
        anno.shadow = shadowCheckbox.checked;
        this.pushState();
        this.scheduleRender();
      });
    }
    const outlineCheckbox = document.getElementById('prop-outline') as HTMLInputElement | null;
    const outlineDetails = document.getElementById('outline-details') as HTMLElement | null;
    if (outlineCheckbox) {
      outlineCheckbox.addEventListener('change', () => {
        (anno as any).outline = outlineCheckbox.checked;
        if (outlineDetails) outlineDetails.style.display = outlineCheckbox.checked ? 'block' : 'none';
        this.pushState();
        this.scheduleRender();
      });
    }
    const outlineColorEl = document.getElementById('prop-outline-color') as HTMLInputElement | null;
    if (outlineColorEl) {
      outlineColorEl.addEventListener('input', () => {
        (anno as any).outline_color = outlineColorEl.value;
        this.scheduleRender();
      });
      outlineColorEl.addEventListener('change', () => this.pushState());
    }
    const resetOutlineColorBtn = document.getElementById('btn-reset-outline-color') as HTMLButtonElement | null;
    if (resetOutlineColorBtn && outlineColorEl) {
      resetOutlineColorBtn.addEventListener('click', () => {
        delete (anno as any).outline_color;
        outlineColorEl.value = '#ffffff';
        this.pushState();
        this.scheduleRender();
      });
    }
    const outlineWidthEl = document.getElementById('prop-outline-width') as HTMLInputElement | null;
    if (outlineWidthEl) {
      outlineWidthEl.addEventListener('input', () => {
        const val = parseFloat(outlineWidthEl.value);
        if (!Number.isFinite(val)) return;
        (anno as any).outline_width = val;
        const valLabel = document.getElementById('outline-width-val');
        if (valLabel) valLabel.textContent = `${val}px`;
        this.scheduleRender();
      });
      outlineWidthEl.addEventListener('change', () => this.pushState());
    }

    // Text placement for arrow and bezier-arrow (中間 or 終点)
    const placementSelect = document.getElementById('prop-arrow-text-placement') as HTMLSelectElement | null;
    if (placementSelect) {
      placementSelect.addEventListener('change', () => {
        const val = placementSelect.value as 'middle' | 'end';
        (anno as any).text_placement = val;
        delete (anno as any).text_position;
        if (anno.type === 'bezier-arrow') delete (anno as any).t;
        this.pushState();
        this.scheduleRender();
      });
    }

    const textEl = document.getElementById('prop-text') as HTMLTextAreaElement | null;
    if (textEl) {
      textEl.addEventListener('input', () => {
        (anno as any).text = textEl.value;
        if (textEl.value.trim().length > 0) {
          (anno as any).has_text = true;
        }
        this.scheduleRender();
      });
      textEl.addEventListener('change', () => this.pushState());
    }

    const stepEl = document.getElementById('prop-step') as HTMLInputElement | null;
    if (stepEl) {
      stepEl.addEventListener('input', () => {
        if (!stepEl.validity.valid || !Number.isSafeInteger(stepEl.valueAsNumber)) return;
        (anno as any).step = stepEl.valueAsNumber;
        this.scheduleRender();
      });
      stepEl.addEventListener('change', () => {
        stepEl.value = String((anno as any).step ?? 1);
        this.pushState();
      });
    }

    if (anno.type === 'badge') {
      for (const [id, coordinate] of [['prop-badge-x', 0], ['prop-badge-y', 1]] as const) {
        const input = document.getElementById(id) as HTMLInputElement;
        input.addEventListener('input', () => {
          if (!Number.isFinite(input.valueAsNumber)) return;
          anno.target[coordinate] = Math.round(input.valueAsNumber);
          this.updateHandles();
          this.scheduleRender();
        });
        input.addEventListener('change', () => { input.value = String(anno.target[coordinate]); this.pushState(); });
      }
    }

    const fontFamEl = document.getElementById('prop-font-family') as HTMLSelectElement | null;
    if (fontFamEl) {
      fontFamEl.addEventListener('change', () => {
        if (fontFamEl.value) (anno as any).font_family = fontFamEl.value;
        else delete (anno as any).font_family;
        this.pushState();
        this.scheduleRender();
      });
    }

    const fontSizeEl = document.getElementById('prop-font-size') as HTMLInputElement | null;
    if (fontSizeEl) {
      fontSizeEl.addEventListener('input', () => {
        const val = parseInt(fontSizeEl.value, 10);
        (anno as any).font_size = val;
        const valLabel = document.getElementById('font-size-val');
        if (valLabel) valLabel.textContent = val.toString();
        this.scheduleRender();
      });
      fontSizeEl.addEventListener('change', () => this.pushState());
    }

    const posEl = document.getElementById('prop-position') as HTMLSelectElement | null;
    if (posEl) {
      posEl.addEventListener('change', () => {
        (anno as any).position = posEl.value as PositionHint;
        this.pushState();
        this.scheduleRender();
      });
    }

    document.getElementById('btn-delete-anno')?.addEventListener('click', () => {
      this.removeAnnotation(idx);
    });
  }

  // --- Crop Mode Methods ---

  public toggleCropMode(): boolean {
    if (this.isCropMode) {
      this.commitPendingCrop();
      return false;
    } else {
      this.startCropMode();
      return true;
    }
  }

  public startCropMode(): void {
    if (!this.hasImage()) return;
    this.setHoverPreview(null);
    const cropState = this.getCropState();
    const previousCrop = cropState.baseImageState && (cropState.isAutoCropped || cropState.hasCropHistory)
      ? { x: cropState.autoCropOffset.x, y: cropState.autoCropOffset.y,
          width: this.scene.canvas.width, height: this.scene.canvas.height }
      : null;
    const previousView = previousCrop ? this.canvasContainerEl.getBoundingClientRect() : null;
    const previousScale = previousCrop ? {
      x: this.outputWidth / this.scene.canvas.width,
      y: this.outputHeight / this.scene.canvas.height,
    } : null;
    this.revertCrop();
    this.isCropMode = true;
    this.cropViewScale = previousScale;
    this.setZoom(this.zoomLevel);
    this.selectedIndex = null;
    this.updateHandles();
    this.updateInspector();
    if (this.snapGuideLayerEl) this.snapGuideLayerEl.innerHTML = '';

    const cw = this.scene.canvas.width;
    const ch = this.scene.canvas.height;
    this.cropRect = previousCrop ?? { x: 0, y: 0, width: cw, height: ch };
    if (this.cropPresetSelectEl) {
      this.cropPresetSelectEl.value = 'free';
    }
    this.cropPresetRatio = null;
    this.updateCropOverlayUi();
    if (this.editorCropOverlayEl) {
      this.editorCropOverlayEl.style.display = 'block';
    }

    if (previousCrop && previousView) {
      // Restoring the full image changes flex centering and scroll bounds. Anchor
      // the old crop in screen coordinates; scrolling alone can be clamped to 0.
      const restoredView = this.canvasContainerEl.getBoundingClientRect();
      const sx = restoredView.width / cw;
      const sy = restoredView.height / ch;
      this.canvasContainerEl.style.translate = `${previousView.left - restoredView.left - previousCrop.x * sx}px ${previousView.top - restoredView.top - previousCrop.y * sy}px`;
    }

    const btnCrop = document.getElementById('btn-crop');
    if (btnCrop) btnCrop.classList.add('active');
  }

  public cancelCropMode(): void {
    this.isCropMode = false;
    this.isDraggingCrop = false;
    this.activeCropHandle = null;
    this.cropRect = null;
    this.cropViewScale = null;
    this.canvasContainerEl.style.translate = '';
    this.setZoom(this.zoomLevel);
    if (this.cropPresetSelectEl) {
      this.cropPresetSelectEl.value = 'free';
    }
    this.cropPresetRatio = null;
    if (this.editorCropOverlayEl) {
      this.editorCropOverlayEl.style.display = 'none';
    }

    const btnCrop = document.getElementById('btn-crop');
    if (btnCrop) btnCrop.classList.remove('active');

    this.renderAllSnapTargets();
    this.updateHandles();
  }

  public resetCrop(): void {
    if (!this.isCropMode) return;
    if (this.cropPresetSelectEl) {
      this.cropPresetSelectEl.value = 'free';
    }
    this.cropPresetRatio = null;
    const cw = this.scene.canvas.width;
    const ch = this.scene.canvas.height;
    this.cropRect = { x: 0, y: 0, width: cw, height: ch };
    this.updateCropOverlayUi();
  }

  public getCropRect(): { x: number; y: number; width: number; height: number } | null {
    return this.cropRect ? { ...this.cropRect } : null;
  }

  public applyCropPreset(preset: string): void {
    if (!this.isCropMode || !this.hasImage()) return;
    if (preset === 'free') {
      this.cropPresetRatio = null;
      return;
    }
    const parts = preset.split('x').map(Number);
    if (parts.length !== 2 || isNaN(parts[0]) || isNaN(parts[1])) return;
    const [targetW, targetH] = parts;
    if (targetW <= 0 || targetH <= 0) return;

    this.cropPresetRatio = targetW / targetH;

    const cw = this.scene.canvas.width;
    const ch = this.scene.canvas.height;

    let w = targetW;
    let h = targetH;

    // If preset dimensions exceed canvas, fit within canvas while preserving ratio
    if (w > cw || h > ch) {
      const ratio = targetW / targetH;
      if (cw / ch > ratio) {
        h = ch;
        w = Math.round(h * ratio);
      } else {
        w = cw;
        h = Math.round(w / ratio);
      }
    }

    // Keep current center if cropRect exists, otherwise center on canvas
    const currentCenterX = this.cropRect ? this.cropRect.x + this.cropRect.width / 2 : cw / 2;
    const currentCenterY = this.cropRect ? this.cropRect.y + this.cropRect.height / 2 : ch / 2;

    let nx = Math.round(currentCenterX - w / 2);
    let ny = Math.round(currentCenterY - h / 2);
    nx = Math.max(0, Math.min(cw - w, nx));
    ny = Math.max(0, Math.min(ch - h, ny));

    this.cropRect = {
      x: nx,
      y: ny,
      width: w,
      height: h,
    };
    this.updateCropOverlayUi();
  }

  public commitPendingCrop(): void {
    if (this.isCropMode) this.applyCrop();
  }

  public applyCrop(): void {
    if (!this.cropRect || this.cropRect.width < 10 || this.cropRect.height < 10) {
      this.cancelCropMode();
      return;
    }

    const rx = Math.round(this.cropRect.x);
    const ry = Math.round(this.cropRect.y);
    const rw = Math.round(this.cropRect.width);
    const rh = Math.round(this.cropRect.height);

    if (rw <= 0 || rh <= 0) {
      this.cancelCropMode();
      return;
    }

    // Crop image via HTML5 Canvas
    const canvas = document.createElement('canvas');
    canvas.width = rw;
    canvas.height = rh;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      this.cancelCropMode();
      return;
    }

    ctx.drawImage(this.bgImgEl, rx, ry, rw, rh, 0, 0, rw, rh);
    const croppedDataUrl = canvas.toDataURL('image/png');

    // Shift existing annotations
    const shiftedAnnotations = this.scene.annotations
      .map((anno) => {
        const clone = JSON.parse(JSON.stringify(anno));
        if (clone.type === 'arrow') {
          if (clone.start) { clone.start[0] -= rx; clone.start[1] -= ry; }
          if (clone.end) { clone.end[0] -= rx; clone.end[1] -= ry; }
        } else if (clone.type === 'bezier-arrow') {
          clone.start[0] -= rx; clone.start[1] -= ry;
          clone.control[0] -= rx; clone.control[1] -= ry;
          clone.end[0] -= rx; clone.end[1] -= ry;
        } else if ('target' in clone && Array.isArray(clone.target)) {
          if (clone.type === 'label' && clone.at) { clone.at[0] -= rx; clone.at[1] -= ry; }
          clone.target[0] -= rx;
          clone.target[1] -= ry;
        }
        return clone;
      });

    // Shift detected UI elements and keep those intersecting with crop region
    const shiftedUiElements: DetectedUiElement[] = [];
    for (const el of this.uiElements) {
      const ex = el.x - rx;
      const ey = el.y - ry;
      if (ex + el.width > 0 && ex < rw && ey + el.height > 0 && ey < rh) {
        shiftedUiElements.push({
          ...el,
          x: ex,
          y: ey,
        });
      }
    }

    if (this.isAutoCropped && this.baseImageState) {
      this.cropHistoryStack = [{ dataUrl: this.baseImageState.dataUrl, width: this.baseImageState.width, height: this.baseImageState.height, uiElements: this.baseImageState.uiElements.map(el => ({ ...el })), offset: { ...this.autoCropOffset }, annotations: [] }];
      this.isAutoCropped = false;
    }
    this.cropHistoryStack.push({
      dataUrl: this.bgImgEl.src,
      width: this.scene.canvas.width,
      height: this.scene.canvas.height,
      uiElements: this.uiElements.map((el) => ({ ...el })),
      offset: { x: rx, y: ry },
      annotations: JSON.parse(JSON.stringify(this.scene.annotations)),
    });

    this.cancelCropMode();
    this.setBackgroundImage(
      croppedDataUrl,
      rw,
      rh,
      JSON.stringify({ canvas: { width: rw, height: rh }, shadow: this.scene.shadow, annotations: shiftedAnnotations, hidden_annotations: this.scene.hidden_annotations }),
      shiftedUiElements,
      true
    );
    window.dispatchEvent(new CustomEvent('markits-crop-changed'));
  }

  public toggleAutoCrop(margin: number = 32): boolean {
    if (!this.hasImage()) return false;

    if (this.isAutoCropped) {
      if (!this.baseImageState) return false;

      const unshiftedAnnotations = this.scene.annotations.map((anno) => {
        const clone = JSON.parse(JSON.stringify(anno));
        if (clone.type === 'arrow') {
          if (clone.start) { clone.start[0] += this.autoCropOffset.x; clone.start[1] += this.autoCropOffset.y; }
          if (clone.end) { clone.end[0] += this.autoCropOffset.x; clone.end[1] += this.autoCropOffset.y; }
        } else if (clone.type === 'bezier-arrow') {
          clone.start[0] += this.autoCropOffset.x; clone.start[1] += this.autoCropOffset.y;
          clone.control[0] += this.autoCropOffset.x; clone.control[1] += this.autoCropOffset.y;
          clone.end[0] += this.autoCropOffset.x; clone.end[1] += this.autoCropOffset.y;
        } else if ('target' in clone && Array.isArray(clone.target)) {
          if (clone.type === 'label' && clone.at) { clone.at[0] += this.autoCropOffset.x; clone.at[1] += this.autoCropOffset.y; }
          clone.target[0] += this.autoCropOffset.x;
          clone.target[1] += this.autoCropOffset.y;
        }
        return clone;
      });

      this.isAutoCropped = false;
      this.autoCropOffset = { x: 0, y: 0 };
      const btnAutoCrop = document.getElementById('btn-autocrop');
      if (btnAutoCrop) btnAutoCrop.classList.remove('active');

      this.setBackgroundImage(
        this.baseImageState.dataUrl,
        this.baseImageState.width,
        this.baseImageState.height,
        JSON.stringify({
          canvas: { width: this.baseImageState.width, height: this.baseImageState.height },
          shadow: this.scene.shadow,
          annotations: unshiftedAnnotations,
        }),
        this.baseImageState.uiElements.map((el) => ({ ...el })),
        true
      );
      window.dispatchEvent(new CustomEvent('markits-crop-changed'));
      return false;
    } else {
      const bounds = this.getAnnotationBounds();
      if (!bounds) return false;

      const cw = this.scene.canvas.width;
      const ch = this.scene.canvas.height;
      const rx = Math.max(0, Math.floor(bounds.minX - margin));
      const ry = Math.max(0, Math.floor(bounds.minY - margin));
      const rw = Math.min(cw - rx, Math.ceil(bounds.maxX + margin) - rx);
      const rh = Math.min(ch - ry, Math.ceil(bounds.maxY + margin) - ry);

      if (rw <= 0 || rh <= 0) return false;

      const canvas = document.createElement('canvas');
      canvas.width = rw;
      canvas.height = rh;
      const ctx = canvas.getContext('2d');
      if (!ctx) return false;

      ctx.drawImage(this.bgImgEl, rx, ry, rw, rh, 0, 0, rw, rh);
      const croppedDataUrl = canvas.toDataURL('image/png');

      const shiftedAnnotations = this.scene.annotations.map((anno) => {
        const clone = JSON.parse(JSON.stringify(anno));
        if (clone.type === 'arrow') {
          if (clone.start) { clone.start[0] -= rx; clone.start[1] -= ry; }
          if (clone.end) { clone.end[0] -= rx; clone.end[1] -= ry; }
        } else if (clone.type === 'bezier-arrow') {
          clone.start[0] -= rx; clone.start[1] -= ry;
          clone.control[0] -= rx; clone.control[1] -= ry;
          clone.end[0] -= rx; clone.end[1] -= ry;
        } else if ('target' in clone && Array.isArray(clone.target)) {
          if (clone.type === 'label' && clone.at) { clone.at[0] -= rx; clone.at[1] -= ry; }
          clone.target[0] -= rx;
          clone.target[1] -= ry;
        }
        return clone;
      });

      const shiftedUiElements: DetectedUiElement[] = [];
      for (const el of this.uiElements) {
        const ex = el.x - rx;
        const ey = el.y - ry;
        if (ex + el.width > 0 && ex < rw && ey + el.height > 0 && ey < rh) {
          shiftedUiElements.push({
            ...el,
            x: ex,
            y: ey,
          });
        }
      }

      this.isAutoCropped = true;
      const manualOffset = this.cropHistoryStack.reduce((offset,item) => ({ x:offset.x+item.offset.x,y:offset.y+item.offset.y }), {x:0,y:0});
      this.autoCropOffset = { x: rx + manualOffset.x, y: ry + manualOffset.y };
      const btnAutoCrop = document.getElementById('btn-autocrop');
      if (btnAutoCrop) btnAutoCrop.classList.add('active');

      this.setBackgroundImage(
        croppedDataUrl,
        rw,
        rh,
        JSON.stringify({ canvas: { width: rw, height: rh }, shadow: this.scene.shadow, annotations: shiftedAnnotations }),
        shiftedUiElements,
        true
      );
      window.dispatchEvent(new CustomEvent('markits-crop-changed'));
      return true;
    }
  }

  public revertCrop(): void {
    if (!this.baseImageState) return;

    if (this.isAutoCropped) {
      this.toggleAutoCrop();
      return;
    }

    if (this.cropHistoryStack.length > 0) {
      let totalOffsetX = 0;
      let totalOffsetY = 0;
      for (const item of this.cropHistoryStack) {
        totalOffsetX += item.offset.x;
        totalOffsetY += item.offset.y;
      }

      const unshiftedAnnotations = this.scene.annotations.map((anno) => {
        const clone = JSON.parse(JSON.stringify(anno));
        if (clone.type === 'arrow') {
          if (clone.start) { clone.start[0] += totalOffsetX; clone.start[1] += totalOffsetY; }
          if (clone.end) { clone.end[0] += totalOffsetX; clone.end[1] += totalOffsetY; }
        } else if (clone.type === 'bezier-arrow') {
          clone.start[0] += totalOffsetX; clone.start[1] += totalOffsetY;
          clone.control[0] += totalOffsetX; clone.control[1] += totalOffsetY;
          clone.end[0] += totalOffsetX; clone.end[1] += totalOffsetY;
        } else if ('target' in clone && Array.isArray(clone.target)) {
          if (clone.type === 'label' && clone.at) { clone.at[0] += totalOffsetX; clone.at[1] += totalOffsetY; }
          clone.target[0] += totalOffsetX;
          clone.target[1] += totalOffsetY;
        }
        return clone;
      });

      this.cropHistoryStack = [];
      this.isAutoCropped = false;
      this.autoCropOffset = { x: 0, y: 0 };
      const btnAutoCrop = document.getElementById('btn-autocrop');
      if (btnAutoCrop) btnAutoCrop.classList.remove('active');

      this.setBackgroundImage(
        this.baseImageState.dataUrl,
        this.baseImageState.width,
        this.baseImageState.height,
        JSON.stringify({
          canvas: { width: this.baseImageState.width, height: this.baseImageState.height },
          shadow: this.scene.shadow,
          annotations: unshiftedAnnotations,
        }),
        this.baseImageState.uiElements.map((el) => ({ ...el })),
        true
      );
      window.dispatchEvent(new CustomEvent('markits-crop-changed'));
    }
  }

  public getAnnotationBounds(): { minX: number; minY: number; maxX: number; maxY: number } | null {
    if (this.scene.annotations.length === 0) return null;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const includePoint = (point: [number, number], padding = 0) => {
      minX = Math.min(minX, point[0] - padding);
      minY = Math.min(minY, point[1] - padding);
      maxX = Math.max(maxX, point[0] + padding);
      maxY = Math.max(maxY, point[1] + padding);
    };

    for (const [index, anno] of this.scene.annotations.entries()) {
      if (this.scene.hidden_annotations?.includes(index)) continue;
      if (anno.type === 'arrow') {
        const length = anno.start && anno.end ? Math.hypot(anno.end[0] - anno.start[0], anno.end[1] - anno.start[1]) : 0;
        const strokeWidth = (anno as any).stroke_width ?? 4;
        const padding = anno.arrow_skin === 'bold' ? Math.min(65, Math.max(10, length * 0.12)) + 3 : Math.min(Math.max(strokeWidth * 2.3, 10), 22) + 3;
        if (anno.start) includePoint(anno.start, padding);
        if (anno.end) includePoint(anno.end, padding);
      } else if (anno.type === 'bezier-arrow') {
        const length = Math.hypot(anno.control[0] - anno.start[0], anno.control[1] - anno.start[1]) + Math.hypot(anno.end[0] - anno.control[0], anno.end[1] - anno.control[1]);
        const strokeWidth = (anno as any).stroke_width ?? 4;
        const padding = anno.arrow_skin === 'bold' ? Math.min(65, Math.max(10, length * 0.12)) + 3 : Math.min(Math.max(strokeWidth * 2.3, 10), 22) + 3;
        for (const pt of [anno.start, anno.control, anno.end]) {
          if (pt) includePoint(pt, padding);
        }
      } else if (anno.type !== 'label' && 'target' in anno && Array.isArray(anno.target)) {
        const [x, y, w, h] = anno.target;
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x + w);
        maxY = Math.max(maxY, y + h);
      }
    }

    // Number badges are laid out outside their target rectangles. Use their
    // rendered canvas coordinates, which remain independent of editor zoom.
    for (const element of this.svgLayerEl.querySelectorAll<SVGGraphicsElement>('[data-badge-index], [data-label-index], [data-text-index], [data-keycap-index], [data-action-icon-index], [data-status-index], [data-dimension-index], [data-magnifier-lens]')) {
      const box = element.getBBox();
      includePoint([box.x, box.y], 2);
      includePoint([box.x + box.width, box.y + box.height], 2);
    }

    if (!isFinite(minX) || !isFinite(minY) || !isFinite(maxX) || !isFinite(maxY)) {
      return null;
    }
    return { minX, minY, maxX, maxY };
  }

  public fitCropToAnnotations(margin: number = 32): boolean {
    const bounds = this.getAnnotationBounds();
    if (!bounds) return false;

    const cw = this.scene.canvas.width;
    const ch = this.scene.canvas.height;
    const rx = Math.max(0, Math.floor(bounds.minX - margin));
    const ry = Math.max(0, Math.floor(bounds.minY - margin));
    const rw = Math.min(cw - rx, Math.ceil(bounds.maxX + margin) - rx);
    const rh = Math.min(ch - ry, Math.ceil(bounds.maxY + margin) - ry);

    if (rw <= 0 || rh <= 0) return false;

    if (this.cropPresetSelectEl) {
      this.cropPresetSelectEl.value = 'free';
    }
    this.cropPresetRatio = null;

    this.cropRect = { x: rx, y: ry, width: rw, height: rh };
    this.updateCropOverlayUi();
    return true;
  }

  public cropToAnnotations(margin: number = 32): void {
    this.toggleAutoCrop(margin);
  }

  private handleCropMouseDown(e: MouseEvent): void {
    if (e.button !== 0 || !this.isCropMode) return;
    const target = e.target as HTMLElement;

    // Ignore toolbar button clicks inside crop box
    if (target.closest('.crop-toolbar') || target.tagName === 'BUTTON') {
      return;
    }

    const coords = this.getCanvasCoords(e);
    const handle = target.getAttribute('data-crop-handle');

    if (!handle) {
      const mark = this.findAnnotationAt(coords.x, coords.y);
      if (mark !== null) {
        this.commitPendingCrop();
        this.setTool('select');
        this.selectMany([mark]);
        e.preventDefault();
        e.stopPropagation();
        return;
      }
    }

    this.isDraggingCrop = true;
    this.cropDragStartX = coords.x;
    this.cropDragStartY = coords.y;
    this.initialCropRect = this.cropRect
      ? { ...this.cropRect }
      : { x: 0, y: 0, width: this.scene.canvas.width, height: this.scene.canvas.height };

    if (handle) {
      this.activeCropHandle = handle;
    } else if (target.closest('#crop-box')) {
      this.activeCropHandle = 'move';
    } else {
      // Clicked outside crop box: start new crop drag
      this.activeCropHandle = 'new';
      if (this.cropPresetSelectEl) {
        this.cropPresetSelectEl.value = 'free';
      }
      this.cropPresetRatio = null;
      this.cropRect = {
        x: Math.round(coords.x),
        y: Math.round(coords.y),
        width: 0,
        height: 0,
      };
      this.updateCropOverlayUi();
    }

    e.preventDefault();
    e.stopPropagation();
  }

  private handleCropMouseMove(e: MouseEvent): void {
    if (!this.isCropMode || !this.isDraggingCrop || !this.initialCropRect) return;
    const coords = this.getCanvasCoords(e);
    const cw = this.scene.canvas.width;
    const ch = this.scene.canvas.height;
    const dx = coords.x - this.cropDragStartX;
    const dy = coords.y - this.cropDragStartY;
    const init = this.initialCropRect;

    if (this.activeCropHandle === 'move') {
      let nx = init.x + dx;
      let ny = init.y + dy;
      nx = Math.max(0, Math.min(cw - init.width, nx));
      ny = Math.max(0, Math.min(ch - init.height, ny));
      this.cropRect = {
        x: Math.round(nx),
        y: Math.round(ny),
        width: init.width,
        height: init.height,
      };
    } else if (this.activeCropHandle === 'new') {
      const x1 = Math.max(0, Math.min(cw, Math.min(this.cropDragStartX, coords.x)));
      const y1 = Math.max(0, Math.min(ch, Math.min(this.cropDragStartY, coords.y)));
      const x2 = Math.max(0, Math.min(cw, Math.max(this.cropDragStartX, coords.x)));
      const y2 = Math.max(0, Math.min(ch, Math.max(this.cropDragStartY, coords.y)));
      this.cropRect = {
        x: Math.round(x1),
        y: Math.round(y1),
        width: Math.round(x2 - x1),
        height: Math.round(y2 - y1),
      };
    } else if (this.activeCropHandle) {
      let x = init.x;
      let y = init.y;
      let w = init.width;
      let h = init.height;

      const isCorner = ['nw', 'ne', 'se', 'sw'].includes(this.activeCropHandle);
      const ratio = (e.shiftKey ? 1.0 : this.cropPresetRatio);

      if (ratio && isCorner) {
        // Constrained ratio resize from corner
        if (this.activeCropHandle === 'se') {
          w = Math.max(20, Math.min(cw - x, init.width + dx));
          h = Math.round(w / ratio);
          if (y + h > ch) {
            h = ch - y;
            w = Math.round(h * ratio);
          }
        } else if (this.activeCropHandle === 'sw') {
          const right = init.x + init.width;
          w = Math.max(20, Math.min(right, init.width - dx));
          h = Math.round(w / ratio);
          if (y + h > ch) {
            h = ch - y;
            w = Math.round(h * ratio);
          }
          x = right - w;
        } else if (this.activeCropHandle === 'ne') {
          const bottom = init.y + init.height;
          w = Math.max(20, Math.min(cw - init.x, init.width + dx));
          h = Math.round(w / ratio);
          if (bottom - h < 0) {
            h = bottom;
            w = Math.round(h * ratio);
          }
          y = bottom - h;
        } else if (this.activeCropHandle === 'nw') {
          const right = init.x + init.width;
          const bottom = init.y + init.height;
          w = Math.max(20, Math.min(right, init.width - dx));
          h = Math.round(w / ratio);
          if (bottom - h < 0) {
            h = bottom;
            w = Math.round(h * ratio);
          }
          x = right - w;
          y = bottom - h;
        }
      } else {
        // Free resize
        if (this.cropPresetSelectEl && this.cropPresetSelectEl.value !== 'free') {
          this.cropPresetSelectEl.value = 'free';
          this.cropPresetRatio = null;
        }
        // Handle East / West
        if (this.activeCropHandle.includes('e')) {
          w = Math.max(20, Math.min(cw - x, init.width + dx));
        } else if (this.activeCropHandle.includes('w')) {
          const right = init.x + init.width;
          x = Math.max(0, Math.min(right - 20, init.x + dx));
          w = right - x;
        }

        // Handle North / South
        if (this.activeCropHandle.includes('s')) {
          h = Math.max(20, Math.min(ch - y, init.height + dy));
        } else if (this.activeCropHandle.includes('n')) {
          const bottom = init.y + init.height;
          y = Math.max(0, Math.min(bottom - 20, init.y + dy));
          h = bottom - y;
        }
      }

      this.cropRect = {
        x: Math.round(x),
        y: Math.round(y),
        width: Math.round(w),
        height: Math.round(h),
      };
    }

    this.updateCropOverlayUi();
  }

  private handleCropMouseUp(): void {
    this.isDraggingCrop = false;
    this.activeCropHandle = null;
    if (this.cropRect) {
      if (this.cropRect.width < 10 || this.cropRect.height < 10) {
        this.resetCrop();
      }
    }
  }

  private updateCropOverlayUi(): void {
    if (!this.cropRect || !this.cropBoxEl) return;
    const cw = this.scene.canvas.width;
    const ch = this.scene.canvas.height;
    const { x, y, width, height } = this.cropRect;

    this.cropBoxEl.style.left = `${x}px`;
    this.cropBoxEl.style.top = `${y}px`;
    this.cropBoxEl.style.width = `${width}px`;
    this.cropBoxEl.style.height = `${height}px`;

    if (this.cropMaskTop) {
      this.cropMaskTop.style.cssText = `left: 0; top: 0; width: 100%; height: ${Math.max(0, y)}px;`;
    }
    if (this.cropMaskBottom) {
      this.cropMaskBottom.style.cssText = `left: 0; top: ${y + height}px; width: 100%; height: ${Math.max(0, ch - (y + height))}px;`;
    }
    if (this.cropMaskLeft) {
      this.cropMaskLeft.style.cssText = `left: 0; top: ${y}px; width: ${Math.max(0, x)}px; height: ${height}px;`;
    }
    if (this.cropMaskRight) {
      this.cropMaskRight.style.cssText = `left: ${x + width}px; top: ${y}px; width: ${Math.max(0, cw - (x + width))}px; height: ${height}px;`;
    }

    if (this.cropSizeBadgeEl) {
      this.cropSizeBadgeEl.textContent = `${Math.round(width)} × ${Math.round(height)}`;
    }
  }

  // --- Zoom Controls ---

  public setOutputDimensions(width: number, height: number): void {
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 10 || height < 10
        || width > 10000 || height > 10000) return;
    this.outputWidth = width;
    this.outputHeight = height;
    this.cropViewScale = null;
    this.setZoom(this.zoomLevel);
    this.zoomFit();
  }

  public getOutputDimensions(): { width: number; height: number } {
    return { width: this.outputWidth, height: this.outputHeight };
  }

  public setZoom(level: number): void {
    this.zoomLevel = Math.max(0.2, Math.min(5.0, Math.round(level * 100) / 100));
    const sx = this.zoomLevel * (this.cropViewScale?.x ?? this.outputWidth / Math.max(1, this.scene.canvas.width));
    const sy = this.zoomLevel * (this.cropViewScale?.y ?? this.outputHeight / Math.max(1, this.scene.canvas.height));
    this.canvasContainerEl.style.setProperty('--crop-ui-inverse-x', `${1 / sx}`);
    this.canvasContainerEl.style.setProperty('--crop-ui-inverse-y', `${1 / sy}`);
    this.canvasContainerEl.style.transform = `scale(${sx}, ${sy})`;
    this.canvasContainerEl.style.transformOrigin = 'center center';
    if (this.zoomLabelEl) {
      this.zoomLabelEl.textContent = `${Math.round(this.zoomLevel * 100)}%`;
    }
  }

  public getZoom(): number {
    return this.zoomLevel;
  }

  public zoomIn(): void {
    this.setZoom(this.zoomLevel + 0.15);
  }

  public zoomOut(): void {
    this.setZoom(this.zoomLevel - 0.15);
  }

  public resetZoom(): void {
    this.setZoom(1.0);
  }

  private centerImage(): void {
    const viewport = this.viewportEl.getBoundingClientRect();
    const image = this.canvasContainerEl.getBoundingClientRect();
    this.viewportEl.scrollLeft += image.left + image.width / 2 - viewport.left - viewport.width / 2;
    this.viewportEl.scrollTop += image.top + image.height / 2 - viewport.top - viewport.height / 2;
  }

  public zoomFit(): void {
    const vpWidth = this.viewportEl.clientWidth - 48;
    const vpHeight = this.viewportEl.clientHeight - 48;
    const cw = this.outputWidth;
    const ch = this.outputHeight;
    if (cw <= 0 || ch <= 0 || vpWidth <= 0 || vpHeight <= 0) return;
    const scaleX = vpWidth / cw;
    const scaleY = vpHeight / ch;
    const fitScale = Math.min(scaleX, scaleY, 1.0);
    this.setZoom(fitScale);
    this.centerImage();
  }
}
