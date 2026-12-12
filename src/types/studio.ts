export type SourceMode = 'sheet' | 'single';

export type WorkspaceTab =
  | 'slice'
  | 'autotile'
  | 'mask'
  | 'animate'
  | 'particles'
  | 'forge'
  | 'rig'
  | 'shatter'
  | 'battle'
  | 'chroma'
  | 'voxel'
  | 'sandbox'
  | 'export';

export type BiomeTransitionStyle =
  | 'organic_dither'
  | 'shoreline_foam'
  | 'canopy_feather'
  | 'cliff_waterfall'
  | 'cracked_curb';

/**
 * Godot 4 Isometric TileSet Match-Corners (mode=1) peering bitmask (0..15).
 * Bit 0 (1) = North (top) corner is Biome A
 * Bit 1 (2) = East (right) corner is Biome A
 * Bit 2 (4) = South (bottom) corner is Biome A
 * Bit 3 (8) = West (left) corner is Biome A
 */
export interface GodotTerrainPeering {
  terrainSetName: string;
  biomeAName: string;
  biomeBName: string;
  cornerMask: number; // 0..15
}

export type MotionCategory =
  | 'water'
  | 'mechanical'
  | 'wind'
  | 'emissive'
  | 'weather'
  | 'palette';

export type PlanePreset = 'top_face' | 'left_wall' | 'right_wall' | 'custom';

export type SymmetryOption = 1 | 2 | 3 | 4 | 6 | 8;

export type MotionMode =
  | 'diamond_ripple'
  | 'directional_flow'
  | 'spline_flow'
  | 'radial_swirl';

export type IsoAxis = 'NE' | 'NW' | 'SE' | 'SW';

export type FrameCountOption = 4 | 6 | 8 | 12 | 16;

export type EmissivePattern =
  | 'pulse'
  | 'flicker'
  | 'scanline'
  | 'lava_flow'
  | 'neon_flicker'
  | 'tv_static'
  | 'crt_glow'
  | 'window_warm';

export type SmokeStyle = 'smoke' | 'steam' | 'embers';

export type WeatherType = 'none' | 'rain' | 'snow' | 'acid_rain' | 'sandstorm' | 'ash_embers';

export type SurfaceSeason =
  | 'default'
  | 'wet_puddles'
  | 'snow_cap'
  | 'autumn'
  | 'scorched'
  | 'plague_blight';

export type TimeOfDayPreset =
  | 'daylight'
  | 'golden_hour'
  | 'dusk'
  | 'moonlit_night'
  | 'toxic_storm'
  | 'blood_moon';

export type PaletteLockMode = 'off' | 'source_palette' | 'custom_palette';

/**
 * Per-pixel surface material ID controlling both Normal Map style and Godot 4 CanvasTexture Specular Map:
 *  0 = Matte (Rock, Dirt, Grass, Wood) — strong Sobel micro-bevels, near-zero dull specular
 *  1 = Glossy Water / Wet — smooth flat skyward normals + wave slopes, crisp white specular
 *  2 = Tinted Metal / Mech — crisp architectural planes + bevels, albedo-tinted metallic specular
 *  3 = Soft Character / Organic — smooth rounded pillow silhouette normals, soft low skin/cloth sheen
 *  4 = Polished Glass / Gem — smooth crisp bevel, pure bright white specular highlight
 */
export type MaterialId = 0 | 1 | 2 | 3 | 4;

export type CanvasTool =
  | 'eyedropper'
  | 'mask_brush'
  | 'mask_eraser'
  | 'foam_brush'
  | 'foam_eraser'
  | 'spline_edit'
  | 'swirl_center'
  | 'rotor_edit'
  | 'tread_edit'
  | 'wind_brush'
  | 'wind_eraser'
  | 'smoke_emitter'
  | 'emissive_brush'
  | 'emissive_eraser'
  | 'material_brush'
  | 'pan';

export type MaskOverlayColor = 'off' | 'magenta' | 'red';

export type BgRemovalMode = 'color_key' | 'magic_wand';

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface HsvColor {
  h: number; // 0..360
  s: number; // 0..100
  v: number; // 0..100
}

export interface SliceConfig {
  mode: SourceMode;
  rows: number;
  cols: number;
  cellWidth: number;
  cellHeight: number;
  padding: number;
  offsetX: number;
  offsetY: number;
  bgRemoveEnabled: boolean;
  bgRemovalMode: BgRemovalMode;
  bgColor: RgbColor;
  bgTolerance: number; // 0..100
}

export interface HsvMaskSettings {
  targetH: number; // 0..360 (default ~200 teal/blue)
  targetS: number; // 0..100
  targetV: number; // 0..100
  hTolerance: number; // 0..180
  sTolerance: number; // 0..100
  vTolerance: number; // 0..100
  protectDepthWalls: boolean;
}

export interface SplinePoint {
  x: number;
  y: number;
}

export interface RotorGizmo {
  id: string;
  name: string;
  enabled: boolean;
  planePreset: PlanePreset;
  cx: number;
  cy: number;
  innerHubRadius: number;
  outerRadius: number;
  /** 1 = CW, -1 = CCW */
  direction: 1 | -1;
  /** 1 = full 360°, 4 = 90° per loop for 4-blade fan, 6 = 60° for 6-blade fan, etc. */
  symmetryCycles: SymmetryOption;
  /** Optional high-speed pixel specular streak blur (0..100) */
  specularStreaks: number;
  /** Linear plane transform parameters (auto-set by planePreset or freely tweaked) */
  aspectX: number;
  aspectY: number;
  shearX: number;
  shearY: number;
  tiltDeg: number;
}

export interface TreadGizmo {
  id: string;
  name: string;
  enabled: boolean;
  /** Closed-loop spline control points (>= 3) */
  points: SplinePoint[];
  /** Band width in pixels around the closed spline centerline */
  trackWidth: number;
  /** 1 = forward along spline, -1 = reverse */
  direction: 1 | -1;
  /** Integer pixel shift along the spline per seamless loop cycle (e.g. lug pitch 4..12px) */
  stepPixelsPerLoop: number;
  /** If true, shifts by full closed perimeter per loop */
  fullLoopMode: boolean;
  /** Subtle pixel-snapped rib highlight along shifting lugs */
  treadRibHighlight: boolean;
}

export interface SmokeEmitterGizmo {
  id: string;
  name: string;
  enabled: boolean;
  x: number;
  y: number;
  style: SmokeStyle;
  riseHeight: number; // 8..36 px
  driftX: number; // -12..12 px horizontal wind drift over lifetime
  puffCount: number; // 3..10 puffs per loop
  puffRadius: number; // 1..4 px
}

export interface WindConfig {
  enabled: boolean;
  amplitude: number; // 1..3 px integer sway
  direction: 1 | -1; // +1 right/SE, -1 left/SW
  gustCycles: number; // 1..3 integer cycles per loop
  verticalWave: boolean; // subtle 1px tip bob
}

export interface EmissiveConfig {
  enabled: boolean;
  pattern: EmissivePattern;
  intensity: number; // 10..100
  colorHex: string; // e.g. '#FFB347' or '#38BDF8'
  useSourceColor: boolean; // preserve masked pixel's hue vs tint toward colorHex
  bloomHalo: boolean; // 1px pixel-snapped halo around emissive pixels
  cycles: number; // 1..4
  /** Optional CRT horizontal scanlines over tv_static / crt_glow / hologram */
  crtScanlines?: boolean;
  /** Transforms the entire opaque sprite into a sci-fi scanline + glitch Hologram! */
  hologramMode?: boolean;
}

export interface PaletteLockConfig {
  mode: PaletteLockMode;
  presetId: string;
  customHexList: string;
}

export interface NormalMapConfig {
  strength: number; // 0.5..3.0
  isoBevel: boolean;
  animateWaterNormals: boolean;
  animateRotorNormals: boolean;
  /** Godot 4 CanvasTexture.specular_shininess (0.05..1.0) controlling highlight tightness */
  specularShininess: number;
  /** Global specular reflectivity multiplier (0.2..1.6) */
  specularStrength: number;
  /** Default material assigned to non-water/non-metal pixels when auto-detecting */
  defaultMaterial: MaterialId;
}

export interface WeatherConfig {
  enabled: boolean;
  weatherType: WeatherType;
  /** Particle rainfall/snowfall/storm density (0..100) */
  intensity: number;
  /** Slant direction (-1 = SW, 0 = vertical, +1 = SE) */
  windSlant: -1 | 0 | 1;
  /** Expanding 2:1 isometric pixel splash rings on top surfaces during rain / acid rain */
  puddleRipples: boolean;
  /** Seasonal / environmental surface material transformation */
  season: SurfaceSeason;
  /** Coverage of snow cap / wetness / autumn / blight / scorch (0..100) */
  surfaceCoverage: number;
  /** Atmospheric time-of-day color grading (emissive pixels stay bright!) */
  timeOfDay: TimeOfDayPreset;
  /** Strength of time-of-day grading (0..100) */
  gradeStrength: number;
}

export interface TileAnimationConfig {
  id: string;
  row: number;
  col: number;
  label: string;
  enabled: boolean;
  width: number;
  height: number;
  /** Cleaned RGBA pixel data of this sliced tile */
  sourceImageData: ImageData;
  /** 1 = animated water pixel, 0 = locked land / bridge / cliff / depth wall */
  waterMask: Uint8Array;
  /** 1 = turbulent foam / waterfall / piling zone, 0 = none */
  foamMask: Uint8Array;
  /** 1 = foliage / banner / grass pixel swayed by wind, 0 = pinned trunk / ground */
  windMask: Uint8Array;
  /** 1 = glowing window / neon / torch / magma pixel */
  emissiveMask: Uint8Array;
  /** Per-pixel MaterialId (0=Matte Rock, 1=Glossy Water, 2=Tinted Metal, 3=Soft Character, 4=Polished Glass) */
  materialMask: Uint8Array;
  hsvMask: HsvMaskSettings;
  /** Active inspector tab in sidebar (layers can now stack simultaneously!) */
  motionCategory: MotionCategory;
  /** Stackable multi-layer pass enable flags */
  waterLayerEnabled: boolean;
  mechanicalLayerEnabled: boolean;
  motionMode: MotionMode;
  frameCount: FrameCountOption;
  fps: number;
  /** Pixel displacement amplitude (1..3 integer px) */
  amplitude: number;
  /** Wave spacing in pixels (6..24 px) */
  wavelength: number;
  /** Specular glint / caustic intensity (0..100) */
  sparkleIntensity: number;
  /** Optional 1px animated waterline bob along front-left & front-right isometric seams */
  waterlineBob: boolean;
  /** 26.57° isometric axis for directional river flow */
  isoAxis: IsoAxis;
  /** Integer cycles per loop for strict seamless periodicity */
  flowCycles: number;
  /** User-drawn curved spline control points for 90-degree river corners */
  splinePoints: SplinePoint[];
  /** Draggable whirlpool center in pixel coordinates */
  swirlCenter: { x: number; y: number };
  /** +1 clockwise, -1 counter-clockwise */
  swirlDirection: 1 | -1;
  /** Spiral twist intensity (1..6) */
  swirlTwist: number;
  /** Foam & waterfall pixel density (0..100) */
  foamDensity: number;
  /** Drifting 1px shoreline highlights where water meets locked land/bridges */
  shorelineHighlights: boolean;
  /** Independent isometric rotor gizmos (rooftop fans, wall vents, vehicle tires) */
  rotors: RotorGizmo[];
  /** Closed-loop spline tread/conveyor tracks */
  treads: TreadGizmo[];
  /** Wind foliage sway settings */
  wind: WindConfig;
  /** Looping chimney smoke & exhaust emitters */
  smokeEmitters: SmokeEmitterGizmo[];
  /** Emissive glow / neon / torchlight pass settings */
  emissive: EmissiveConfig;
  /** Strict indexed palette lock settings */
  paletteLock: PaletteLockConfig;
  /** Tangent-space normal map generation settings */
  normalMap: NormalMapConfig;
  /** Dynamic Weather, Seasons & Time-of-Day atmospheric pass */
  weather: WeatherConfig;
  /** Optional Godot 4 TileSet Terrain peering bits (populated by Biome Auto-Tiler) */
  terrainPeering?: GodotTerrainPeering;
}

export interface FrameDebugInfo {
  frameIndex: number;
  frameCount: number;
  phaseRad: number;
  phaseDeg: number;
  primaryOffsetX: number;
  primaryOffsetY: number;
  waterlineBobY: number;
  waterPixelCount: number;
  foamPixelCount: number;
  shorelinePixelCount: number;
  lockedPixelCount: number;
  totalOpaquePixels: number;
  loopClosed: boolean;
  category?: MotionCategory;
  activeLayers: string[];
  rotorPixelCount?: number;
  treadPixelCount?: number;
  activeRotorCount?: number;
  activeTreadCount?: number;
  primaryRotorAngleDeg?: number;
  primaryRotorSymmetry?: number;
  primaryTreadShiftPx?: number;
  windPixelCount?: number;
  smokePixelCount?: number;
  emissivePixelCount?: number;
  weatherPixelCount?: number;
  paletteColorCount?: number;
}

export interface RenderedTileFrame {
  imageData: ImageData;
  /** Pure emissive map for Godot 4 CanvasTexture / Glow shader */
  emissionImageData: ImageData;
  /** Tangent-space 2:1 isometric normal map for Godot 4 PointLight2D */
  normalImageData: ImageData;
  /** RGB Specular map for Godot 4 CanvasTexture.specular_texture (matte vs glossy water vs tinted metal) */
  specularImageData: ImageData;
  debug: FrameDebugInfo;
}

export interface SheetSource {
  name: string;
  width: number;
  height: number;
  rawImageData: ImageData;
}

export type ParticleDepthMode = '3d_orbit' | 'front' | 'behind';

export type ParticleEffectType =
  | 'rune_ring'
  | 'orbital_helix'
  | 'fire_vortex'
  | 'tesla_arcs'
  | 'spore_bloom'
  | 'crystal_shards'
  | 'orbital_beam'
  | 'shockwave_rings'
  | 'firefly_swarm'
  | 'singularity_disk'
  | 'falling_leaves'
  | 'pixel_dissolve'
  | 'steam_plume'
  | 'fluid_jet'
  | 'lava_burst'
  | 'blowing_sand'
  | 'quicksand_vortex'
  | 'void_miasma'
  | 'jet_thruster'
  | 'jump_jet_dust'
  | 'glow_cap_spores'
  | 'tiny_birds'
  | 'bug_swarm'
  | 'detailed_flame';

export type ParticlePresetCategory =
  | 'all'
  | 'arcane'
  | 'nature'
  | 'industrial'
  | 'ambient';

export interface ParticleLayerConfig {
  id: string;
  name: string;
  enabled: boolean;
  effectType: ParticleEffectType;
  /** '3d_orbit' splits particles behind (ry < 0) & in front (ry >= 0) of the object! */
  depthMode: ParticleDepthMode;
  offsetX: number;
  offsetY: number;
  /** Horizontal 3D orbit radius / plume spread in pixels */
  radius: number;
  /** Vertical 3D column height / jet power in pixels */
  height: number;
  /** 3D orbital tilt or directional aim angle in degrees (-180..180 for jets, -55..55 for orbits) */
  tiltDeg: number;
  /** 1 = CW / forward, -1 = CCW / reverse */
  direction: 1 | -1;
  /** Integer cycles per seamless loop (1..3) */
  speedCycles: number;
  /** Particle count / visual richness (10..100) */
  density: number;
  /** Crisp pixel block size (1..3) */
  pixelSize: 1 | 2 | 3;
  /** Optional gravity pull (0..100) for fluid jets, fountains, lava bursts & drips */
  gravity?: number;
  /** Optional spread/cone angle (0..100) for leaks, fountains, thrusters & vents */
  spread?: number;
  /** 3-stop pixel-art gradient */
  colorCore: string;
  colorMid: string;
  colorOuter: string;
  /** Whether this layer contributes to HDR Emission map */
  emissive: boolean;
  /** Whether this layer emits a dynamic PointLight2D in preview & Godot 4 export */
  emitsLight: boolean;
  lightIntensity: number; // 20..220
  lightRadius: number; // 24..160 px
  lightZ: number; // 8..64
  lightFlicker: boolean;
}

export interface ParticleSystemConfig {
  id: string;
  name: string;
  canvasSize: 64 | 96 | 128 | 160;
  frameCount: 8 | 12 | 16;
  fps: number;
  anchorX: number;
  anchorY: number;
  seed: number;
  layers: ParticleLayerConfig[];
}

export interface RenderedParticleFrame {
  /** Pixels behind the object (ry < 0 or depthMode === 'behind') */
  backImageData: ImageData;
  /** Pixels in front of the object (ry >= 0 or depthMode === 'front') */
  frontImageData: ImageData;
  /** Combined standalone strip (back + front) */
  combinedImageData: ImageData;
  /** Pure HDR emission strip (back + front emissive pixels) */
  emissionImageData: ImageData;
  /** Computed dynamic PointLight2D state for this exact frame */
  light: {
    active: boolean;
    x: number;
    y: number;
    z: number;
    rgb: [number, number, number];
    intensity: number; // normalized 0..2.2
    radius: number;
  };
  frontPixelCount: number;
  backPixelCount: number;
}

// === FX FORGE: DESTRUCTION, COMBAT FX, CAST SHADOWS & WATER REFLECTIONS ===

export type ForgeTabMode = 'destruction' | 'combat' | 'shadow' | 'reflection';

export type DestructionStyle =
  | 'explosive_blast'
  | 'structural_crumble'
  | 'plasma_vaporize'
  | 'timber_shatter';

export interface DestructionConfig {
  style: DestructionStyle;
  frameCount: 8 | 12 | 16;
  fps: number;
  blastPower: number; // 20..100
  debrisCount: number; // 10..100
  craterDepth: number; // 0..100
  fireAftermath: boolean;
  accentHex: string;
  seed: number;
}

export type CombatFxState =
  | 'idle_breathe'
  | 'walk_bob'
  | 'hover_thruster'
  | 'muzzle_recoil'
  | 'hex_shield'
  | 'stealth_cloak'
  | 'hit_flash_stun';

export interface CombatFxConfig {
  state: CombatFxState;
  frameCount: 8 | 12 | 16;
  fps: number;
  intensity: number; // 20..100
  aimDir: IsoAxis;
  accentHex: string;
  seed: number;
}

export interface CastShadowConfig {
  sunHour: number; // 5..23 (5=Dawn, 12=Noon, 18.5=Golden Hour, 22=Moonlit Night)
  useCustomAngle: boolean;
  azimuthDeg: number; // 0..360
  stretch: number; // 30..180%
  opacity: number; // 25..90%
  softDither: boolean;
  shadowTintHex: string;
  animateSunCycle: boolean;
  frameCount: 8 | 12 | 16;
  fps: number;
}

export type ReflectionWaterTheme = 'ocean' | 'puddle' | 'swamp' | 'neon_cyber';

export interface WaterReflectionConfig {
  theme: ReflectionWaterTheme;
  frameCount: 8 | 12 | 16;
  fps: number;
  waterlineOffset: number; // -20..20 px
  waveAmplitude: number; // 1..3 px
  waveFrequency: number; // 2..12
  depthFade: number; // 20..95%
  neonShimmer: boolean;
  shorelineDarken: boolean;
  waterTintHex: string;
}

export interface RenderedForgeFrame {
  imageData: ImageData;
  emissionImageData: ImageData;
  /** Optional isolated auxiliary layer (e.g., standalone shadow map or isolated reflection) */
  auxImageData?: ImageData;
}

export interface PlacedWorldVfx {
  id: string;
  presetId: string;
  label: string;
  r: number;
  c: number;
  scale: number;
}

// === 3D VOXEL LAB: 2D->3D RECONSTRUCTION, RAYTRACED SHADOWS, RADIOSITY & 8-DIR TURNTABLE ===

export type VoxelModelPresetId = 'siege_mech' | 'hover_tank' | 'cyber_tower';

export type VoxelInflationProfile = 'cylindrical_unit' | 'isometric_block' | 'relief_prop';

export type VoxelToolMode = 'orbit' | 'add' | 'carve' | 'paint' | 'glow' | 'eyedropper';

export type VoxelViewChannel = 'composite' | 'normal' | 'depth' | 'emission';

export type VoxelPlaybackMode = 'free_orbit' | 'eight_dir' | 'turntable_16' | 'turret_sweep';

export interface VoxelVolume {
  sizeX: number;
  sizeY: number;
  sizeZ: number;
  /** Flat occupancy (0 = empty, 1 = solid, 2 = emissive glow, 3 = metallic) */
  occ: Uint8Array;
  /** Flat RGB colors (sizeX * sizeY * sizeZ * 3) */
  rgb: Uint8Array;
  /** Part ID (0 = Chassis/Base, 1 = Independent Rotating Turret/Head) */
  part: Uint8Array;
  /** Pre-baked 26-neighbor Voxel Ambient Occlusion (0.25..1.0) */
  ao: Float32Array;
  /** Pre-baked 3D Emissive Radiosity Bounce RGB (0..1.5 per channel) */
  radiosity: Float32Array;
  /** Pivot Y-height where independent turret rotates */
  turretPivotX: number;
  turretPivotZ: number;
  hasTurret: boolean;
}

export interface VoxelRenderConfig {
  canvasSize: 64 | 96 | 128;
  yawDeg: number; // 0..360 camera orbit
  pitchDeg: number; // 15..55 isometric elevation (30 = classic 2:1 iso)
  turretYawDeg: number; // -180..180 independent turret/head yaw
  sunYawDeg: number; // -180..180 directional sun azimuth
  sunElevDeg: number; // 15..85 sun elevation
  selfShadows: boolean; // True 3D DDA voxel raymarched self-shadowing
  aoStrength: number; // 0..100
  radiosityStrength: number; // 0..150 (3D emissive bounce light onto nearby voxels!)
  bayerDither: boolean; // Ordered 4x4 Bayer pixel-art shading bands
  celBands: number; // 3..6 crisp tonal steps
  silhouetteOutline: boolean; // Crisp 1px dark silhouette outline
  interiorCreases: boolean; // Dead-Cells style 3D depth-discontinuity interior lines
  rimLight: boolean; // Crisp 1px top-lit specular edge catchlight
  ambientLevel: number; // 10..65%
  nightMode: boolean; // Darkens sky ambient so 3D emissive radiosity pops!
}

export interface RenderedVoxelFrame {
  label: string;
  yawDeg: number;
  albedoImageData: ImageData;
  normalImageData: ImageData;
  emissionImageData: ImageData;
  depthImageData: ImageData;
  /** Maps every canvas pixel -> packed voxel index (or -1 if empty) for 3D click-to-sculpt */
  pickVoxelIndex: Int32Array;
  /** Maps every canvas pixel -> hit face code (0=+X,1=-X,2=+Y,3=-Y,4=+Z,5=-Z) */
  pickFaceCode: Int8Array;
}

// === 2D SKELETAL & MECH RIG ANIMATOR (IK + PIXEL-SNAPPED SKINNING) ===

export type CompassDir8 = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

export type RigUnitKind = 'mech' | 'tank' | 'infantry';

export type BuiltinUnitId = 'boss_68' | 'tank_37' | 'recon_sniper' | 'recon_trooper';

export type RigAnimPresetId =
  | 'walk_stomp'
  | 'weapon_barrage'
  | 'hover_thruster'
  | 'combat_idle'
  | 'siege_slam'
  | 'hit_stagger';

export interface RigBoneNode {
  id: string;
  label: string;
  parentId: string | null;
  /** Normalized anchor coordinates in sprite space (0..1) */
  nx: number;
  ny: number;
  /** Influence radius (0..0.5) for pixel-snapped Voronoi skinning */
  radius: number;
  /** Z-order bias so foreground limbs cleanly overlap torso */
  zBias: number;
  role: 'root' | 'torso' | 'head' | 'arm_l' | 'arm_r' | 'leg_l' | 'leg_r' | 'turret' | 'barrel' | 'tread_l' | 'tread_r' | 'antenna';
  colorHex: string;
}

export interface RigAnimConfig {
  preset: RigAnimPresetId;
  frameCount: 8 | 12 | 16;
  fps: number;
  amplitude: number; // 25..150%
  recoilKick: number; // 0..100%
  muzzleFlash: boolean;
  thrusterGlow: boolean;
  groundDust: boolean;
  preserveOutlines: boolean;
  neonAccentHex: string;
}

export interface RenderedRigFrame {
  imageData: ImageData;
  normalImageData: ImageData;
  emissionImageData: ImageData;
  /** Animated joint screen positions (0..1 normalized) for live bone skeleton overlay */
  boneScreenPositions: Record<string, { x: number; y: number }>;
}

// === WORLD DIRECTOR: RAYCAST 2D FOG-OF-WAR, OCCLUDERS & MULTI-BOUNCE LIGHTS ===

export interface WorldPointLight {
  id: string;
  label: string;
  r: number;
  c: number;
  hex: string;
  rgb: [number, number, number];
  radiusPx: number;
  intensity: number; // 0.4..2.0
  flicker: boolean;
}

export interface PlacedWorldUnit {
  id: string;
  unitId: BuiltinUnitId;
  dir: CompassDir8;
  r: number;
  c: number;
}

// === PROCEDURAL ISOMETRIC ARCHITECT (BUILDINGS, BUNKERS, MECHS & TANKS) ===

export type ArchitectCategory =
  | 'scifi_bunker'
  | 'cyber_tower'
  | 'industrial_factory'
  | 'kitbash_mech'
  | 'kitbash_tank';

export type ArchitectPaletteTheme = 'ivory_cyan' | 'ivory_magenta' | 'steel_amber' | 'plague_toxic';

export interface ArchitectConfig {
  category: ArchitectCategory;
  seed: number;
  floors: number; // 1..4 for buildings, size class for units
  damageLevel: number; // 0..100 (intact -> battle-scarred -> ruined!)
  neonDensity: number; // 0..100
  theme: ArchitectPaletteTheme;
  addRoofProps: boolean;
}


