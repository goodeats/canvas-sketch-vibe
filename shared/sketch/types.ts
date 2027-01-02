import type { TemplateDocument } from '../templates/index.js';
import type {
  compassDirections,
  fillBases,
  imageFits,
  layoutStyles,
  lineBases,
  lineFormats,
  placementModes,
  rotateBases,
  sizeBases,
  sizeFormats,
  sketchTypes,
  strokeBases
} from './constants.js';
import type { SketchExportSettings } from './export.js';
import type { SketchTone } from './tone.js';

export type { SketchExportSettings } from './export.js';

export type PlacementMode = keyof typeof placementModes;
export type LayoutStyle = keyof typeof layoutStyles;
export type FillBasis = keyof typeof fillBases;
export type StrokeBasis = keyof typeof strokeBases;
export type ImageFit = keyof typeof imageFits;

export interface SketchSourceImageMetadata {
  /** Filename from the user's file picker before normalization/compression. */
  originalFileName?: string;
  /** Size of the picked file before client-side compression. */
  originalBytes?: number;
  /** Stored asset byte size after upload. */
  sizeBytes?: number;
  /** Whether client-side compression ran before upload. */
  compressed?: boolean;
  /** ISO timestamp recorded when the asset was uploaded. */
  uploadedAt?: string;
}

export interface SketchSourceImage extends SketchSourceImageMetadata {
  path: string;
  width: number;
  height: number;
  mimeType?: string;
}

/** Ordered layer image entry — composited bottom-to-top for pixel sampling. */
export interface LayerSourceImage extends SketchSourceImageMetadata {
  id: string;
  path: string;
  width: number;
  height: number;
  mimeType?: string;
  visible: boolean;
  /** Compositing alpha when drawing onto the layer frame (0–1). */
  opacity?: number;
}
export type SizeFormat = keyof typeof sizeFormats;
export type LineFormat = keyof typeof lineFormats;
export type SizeBasis = keyof typeof sizeBases;
export type LineBasis = keyof typeof lineBases;
export type CompassDirection = keyof typeof compassDirections;
export type RotateBasis = keyof typeof rotateBases;
export type RotationEntry = number | CompassDirection;
export type SketchType = keyof typeof sketchTypes;
export type SketchEditorMode = 'form' | 'script' | 'json';
export type SketchCategory = 'example' | 'user';

export type LayerParamGroup = 'layout' | 'palette' | 'size' | 'fill' | 'stroke' | 'line' | 'rotate';

export type LayerOverrides = Record<LayerParamGroup, boolean>;

export interface PaletteColor {
  id: string;
  color: string;
  visible: boolean;
}

/** One reorderable design variant within a param group (layout, fill, palette, …). */
export interface SketchDesignRow {
  id: string;
  visible: boolean;
  params: Partial<SketchParams>;
}

export type SketchDesignRowsByGroup = Partial<Record<LayerParamGroup, SketchDesignRow[]>>;

export interface SketchParams {
  canvasWidth: number;
  canvasHeight: number;
  triangleCount: number;
  layoutStyle: LayoutStyle;
  layoutRows: number;
  layoutColumns: number;
  sizeMin: number;
  sizeMax: number;
  sizeFormat: SizeFormat;
  sizeBasis: SizeBasis;
  spread: number;
  depthMin: number;
  depthMax: number;
  rotationRange: number;
  tiltRange: number;
  rotateBasis: RotateBasis;
  rotationValue: number;
  rotations: RotationEntry[];
  opacityMin: number;
  opacityMax: number;
  ambientLight: number;
  keyLightIntensity: number;
  fillLightIntensity: number;
  driftSpeed: number;
  palette: PaletteColor[];
  fillBasis: FillBasis;
  strokeBasis: StrokeBasis;
  strokeColor: string;
  lineWidth: number;
  lineFormat: LineFormat;
  lineBasis: LineBasis;
  backgroundTop: string;
  backgroundBottom: string;
  accentColor: string;
  fillColor: string;
  fogNear: number;
  fogFar: number;
  placementMode: PlacementMode;
  bandCount: number;
  /** Template example id from /templates — controls each tile's circumcircle path. */
  templateExampleId: string;
  /** This sketch's own copy of a template. Takes precedence over `templateExampleId`. */
  templateDocument?: TemplateDocument;
}

export interface SketchLayer {
  id: string;
  name: string;
  visible: boolean;
  /** When true for a group, layer.params replaces sketch.params for that group. */
  overrides?: LayerOverrides;
  params: Partial<SketchParams>;
  /** Per-group design rows when this layer overrides sketch defaults. */
  designRows?: SketchDesignRowsByGroup;
  /** Layer-local box as percent of sketch canvas (default 0, 0, 100, 100). Phase 2+. */
  frameX?: number;
  frameY?: number;
  frameWidth?: number;
  frameHeight?: number;
  /** @deprecated Use `sourceImages`. Migrated on load. */
  sourceImage?: SketchSourceImage;
  /** Ordered stack — earlier entries draw first; later entries paint on top. */
  sourceImages?: LayerSourceImage[];
  imageFit?: ImageFit;
  /** When true, source image is omitted from final output (triangles only). */
  imageHideInOutput?: boolean;
  /** Pixel-conditional tone on sampled fill/stroke (engine 2.3.0+). Requires source images. */
  tone?: SketchTone;
}

export interface ScriptTriangleSpec {
  x: number;
  y: number;
  z: number;
  /** Side length; preferred over width/height for equilateral geometry. */
  size?: number;
  /** Legacy script fields; when unequal, the average is used as side length. */
  width: number;
  height: number;
  rotationX: number;
  rotationY: number;
  rotationZ: number;
  color: string;
  opacity: number;
  strokeColor?: string;
  lineWidth?: number;
}

export interface SketchScriptResult {
  type?: SketchType;
  params?: Partial<SketchParams>;
  triangles?: ScriptTriangleSpec[];
}

export interface SketchDocument {
  id: string;
  name: string;
  description: string;
  type: SketchType;
  editorMode: SketchEditorMode;
  script: string;
  createdAt: string;
  updatedAt: string;
  params: SketchParams;
  designRows?: SketchDesignRowsByGroup;
  layers?: SketchLayer[];
  activeLayerId?: string;
  export?: SketchExportSettings;
}

export interface SketchDraft {
  name: string;
  description: string;
  type: SketchType;
  editorMode: SketchEditorMode;
  script: string;
  params: SketchParams;
  designRows?: SketchDesignRowsByGroup;
  layers: SketchLayer[];
  activeLayerId: string;
  export: SketchExportSettings;
}

export interface CreateSketchInput {
  name: string;
  description: string;
  type: SketchType;
  editorMode?: SketchEditorMode;
  script?: string;
  params?: Partial<SketchParams>;
  designRows?: SketchDesignRowsByGroup;
  layers?: SketchLayer[];
  activeLayerId?: string;
  export?: Partial<SketchExportSettings>;
}

export interface UpdateSketchInput {
  name: string;
  description: string;
  type: SketchType;
  editorMode: SketchEditorMode;
  script: string;
  params: SketchParams;
  designRows?: SketchDesignRowsByGroup;
  layers?: SketchLayer[];
  activeLayerId?: string;
  export?: SketchExportSettings;
}

export interface RenameSketchInput {
  name: string;
}

export interface DuplicateSketchInput {
  name: string;
}
