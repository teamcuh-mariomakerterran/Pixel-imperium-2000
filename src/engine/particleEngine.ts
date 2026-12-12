import type {
  ParticleEffectType,
  ParticleLayerConfig,
  ParticlePresetCategory,
  ParticleSystemConfig,
  RenderedParticleFrame,
} from '../types/studio';

export interface ParticleColorTheme {
  id: string;
  label: string;
  core: string;
  mid: string;
  outer: string;
}

export const PARTICLE_COLOR_THEMES: ParticleColorTheme[] = [
  { id: 'arcane', label: 'Arcane Cyan', core: '#E0F7FF', mid: '#38BDF8', outer: '#6366F1' },
  { id: 'inferno', label: 'Inferno', core: '#FEF08A', mid: '#FB923C', outer: '#DC2626' },
  { id: 'void', label: 'Void Rift', core: '#F5D0FE', mid: '#D946EF', outer: '#581C87' },
  { id: 'plague', label: 'Bio Plague', core: '#ECFCCB', mid: '#84CC16', outer: '#15803D' },
  { id: 'frost', label: 'Cryo Frost', core: '#F0F9FF', mid: '#7DD3FC', outer: '#0284C7' },
  { id: 'solar', label: 'Solar Gold', core: '#FFFBEB', mid: '#FACC15', outer: '#D97706' },
  { id: 'tesla', label: 'Tesla Volt', core: '#FFFFFF', mid: '#67E8F9', outer: '#2563EB' },
  { id: 'blood', label: 'Crimson', core: '#FFE4E6', mid: '#FB7185', outer: '#9F1239' },
  { id: 'steam', label: 'White Steam', core: '#F8FAFC', mid: '#CBD5E1', outer: '#64748B' },
  { id: 'smoke', label: 'Dark Smoke', core: '#94A3B8', mid: '#475569', outer: '#1E293B' },
  { id: 'water', label: 'Water Spray', core: '#F0F9FF', mid: '#38BDF8', outer: '#0369A1' },
  { id: 'sand', label: 'Desert Sand', core: '#FEF3C7', mid: '#F59E0B', outer: '#92400E' },
  { id: 'miasma', label: 'Void Miasma', core: '#C084FC', mid: '#581C87', outer: '#1E1030' },
  { id: 'leaf', label: 'Autumn Leaf', core: '#FDE047', mid: '#EA580C', outer: '#7C2D12' },
];

export const PARTICLE_EFFECT_LABELS: Array<{
  id: ParticleEffectType;
  label: string;
  desc: string;
}> = [
  { id: 'rune_ring', label: 'Arcane Rune Ring', desc: 'Rotating 2:1 geometric sigil circle' },
  { id: 'orbital_helix', label: '3D Orbital Helix', desc: 'Braided energy ribbons wrapping in 3D' },
  { id: 'fire_vortex', label: 'Inferno Vortex', desc: 'Swirling flame tongues & ember tornado' },
  { id: 'tesla_arcs', label: 'Tesla Lightning', desc: 'Jagged pixel arcs snapping around 3D nodes' },
  { id: 'spore_bloom', label: 'Bio Spore Bloom', desc: 'Pulsing floating spores & toxic motes' },
  { id: 'crystal_shards', label: 'Crystal Shards', desc: 'Faceted 3D orbiting ice/gem diamonds' },
  { id: 'singularity_disk', label: 'Singularity Disk', desc: 'Tilted accretion swirl & inward shards' },
  { id: 'orbital_beam', label: 'Orbital Energy Beam', desc: 'Pulsing vertical energy column' },
  { id: 'shockwave_rings', label: 'Shockwave Ripples', desc: 'Expanding 2:1 isometric ground waves' },
  { id: 'firefly_swarm', label: 'Soul Fireflies', desc: 'Organic 3D Lissajous wisps with trails' },
  { id: 'falling_leaves', label: 'Falling Leaves', desc: 'Tumbling forest leaves drifting in 3D' },
  { id: 'pixel_dissolve', label: 'Pixel Dissolve Teleport', desc: 'Disintegrates & reassembles the test sprite' },
  { id: 'steam_plume', label: 'Steam & Smoke Plume', desc: 'Ramen steam, lava vents, chimneys & wreckage' },
  { id: 'fluid_jet', label: 'Fluid Spray / Drip / Fountain', desc: 'Aimed gravity stream with splash mist' },
  { id: 'lava_burst', label: 'Lava Rock Burst', desc: 'Molten magma eruptions & arcing boulders' },
  { id: 'blowing_sand', label: 'Blowing Desert Sand', desc: 'Wind-swept 2:1 sand streaks & dust grains' },
  { id: 'quicksand_vortex', label: 'Quicksand Vortex', desc: 'Inward-pulling concentric 2:1 sand spirals' },
  { id: 'void_miasma', label: 'Rolling Void Miasma', desc: 'Creeping dark abyssal fog & eerie wisps' },
  { id: 'jet_thruster', label: 'Jet / Mech Thruster', desc: 'Directional Mach plasma cone & shock diamonds' },
  { id: 'jump_jet_dust', label: 'Jump Jet Landing Dust', desc: 'Expanding 3D radial dust clouds & kicked dirt' },
  { id: 'glow_cap_spores', label: 'Glow Cap Spore Puff', desc: 'Bioluminescent cyan spore bursts & floaters' },
  { id: 'tiny_birds', label: 'Forest Silhouette Birds', desc: 'Tiny flapping pixel birds flying tree to tree' },
  { id: 'bug_swarm', label: 'Moth & Fly Swarm', desc: 'Erratic tiny bugs orbiting lights or trash in 3D' },
  { id: 'detailed_flame', label: 'Detailed Flicker Flame', desc: 'Multi-tone campfire/brazier flame & rising sparks' },
];

export interface ParticleSystemPreset {
  id: string;
  label: string;
  tagline: string;
  category: Exclude<ParticlePresetCategory, 'all'>;
  config: ParticleSystemConfig;
}

export const PARTICLE_SYSTEM_PRESETS: ParticleSystemPreset[] = [
  {
    id: 'arcane_chrono_vortex',
    label: 'Arcane Chrono-Vortex',
    tagline: '3D wrap-around rune sigil + twin ascending energy helices',
    category: 'arcane',
    config: {
      id: 'arcane_chrono_vortex',
      name: 'Arcane Chrono-Vortex',
      canvasSize: 128,
      frameCount: 12,
      fps: 12,
      anchorX: 64,
      anchorY: 74,
      seed: 17,
      layers: [
        {
          id: 'l_rune_base',
          name: 'Ground Rune Sigil',
          enabled: true,
          effectType: 'rune_ring',
          depthMode: '3d_orbit',
          offsetX: 0,
          offsetY: 6,
          radius: 44,
          height: 10,
          tiltDeg: 0,
          direction: 1,
          speedCycles: 1,
          density: 80,
          pixelSize: 1,
          colorCore: '#E0F7FF',
          colorMid: '#38BDF8',
          colorOuter: '#4F46E5',
          emissive: true,
          emitsLight: true,
          lightIntensity: 145,
          lightRadius: 92,
          lightZ: 24,
          lightFlicker: false,
        },
        {
          id: 'l_helix_twin',
          name: 'Twin Orbital Helix',
          enabled: true,
          effectType: 'orbital_helix',
          depthMode: '3d_orbit',
          offsetX: 0,
          offsetY: 2,
          radius: 34,
          height: 54,
          tiltDeg: 0,
          direction: -1,
          speedCycles: 1,
          density: 76,
          pixelSize: 2,
          colorCore: '#F0F9FF',
          colorMid: '#67E8F9',
          colorOuter: '#7C3AED',
          emissive: true,
          emitsLight: false,
          lightIntensity: 110,
          lightRadius: 72,
          lightZ: 34,
          lightFlicker: false,
        },
      ],
    },
  },
  {
    id: 'pixel_dissolve_teleport',
    label: 'Pixel Dissolve Teleport',
    tagline: 'Disintegrates the active sprite into glowing motes & reassembles it!',
    category: 'arcane',
    config: {
      id: 'pixel_dissolve_teleport',
      name: 'Pixel Dissolve Teleport',
      canvasSize: 128,
      frameCount: 16,
      fps: 12,
      anchorX: 64,
      anchorY: 72,
      seed: 101,
      layers: [
        {
          id: 'l_dissolve_main',
          name: 'Sprite Dissolve Matrix',
          enabled: true,
          effectType: 'pixel_dissolve',
          depthMode: 'front',
          offsetX: 0,
          offsetY: 0,
          radius: 34,
          height: 46,
          tiltDeg: 0,
          direction: 1,
          speedCycles: 1,
          density: 92,
          pixelSize: 1,
          colorCore: '#FFFFFF',
          colorMid: '#38BDF8',
          colorOuter: '#6366F1',
          emissive: true,
          emitsLight: true,
          lightIntensity: 155,
          lightRadius: 96,
          lightZ: 28,
          lightFlicker: true,
        },
        {
          id: 'l_dissolve_ring',
          name: 'Teleport Pad Ring',
          enabled: true,
          effectType: 'shockwave_rings',
          depthMode: '3d_orbit',
          offsetX: 0,
          offsetY: 12,
          radius: 42,
          height: 6,
          tiltDeg: 0,
          direction: 1,
          speedCycles: 1,
          density: 62,
          pixelSize: 1,
          colorCore: '#E0F7FF',
          colorMid: '#38BDF8',
          colorOuter: '#4338CA',
          emissive: true,
          emitsLight: false,
          lightIntensity: 100,
          lightRadius: 72,
          lightZ: 18,
          lightFlicker: false,
        },
      ],
    },
  },
  {
    id: 'void_dark_miasma',
    label: 'Void Dark Miasma',
    tagline: 'Rolling dark abyssal fog creeping over void-touched tiles',
    category: 'arcane',
    config: {
      id: 'void_dark_miasma',
      name: 'Void Dark Miasma',
      canvasSize: 128,
      frameCount: 12,
      fps: 10,
      anchorX: 64,
      anchorY: 74,
      seed: 113,
      layers: [
        {
          id: 'l_void_fog',
          name: 'Creeping Abyssal Fog',
          enabled: true,
          effectType: 'void_miasma',
          depthMode: '3d_orbit',
          offsetX: 0,
          offsetY: 4,
          radius: 48,
          height: 24,
          tiltDeg: 0,
          direction: 1,
          speedCycles: 1,
          density: 86,
          pixelSize: 2,
          spread: 75,
          colorCore: '#C084FC',
          colorMid: '#4C1D95',
          colorOuter: '#140A24',
          emissive: false,
          emitsLight: true,
          lightIntensity: 95,
          lightRadius: 84,
          lightZ: 18,
          lightFlicker: false,
        },
        {
          id: 'l_void_wisps',
          name: 'Eerie Void Sparks',
          enabled: true,
          effectType: 'spore_bloom',
          depthMode: '3d_orbit',
          offsetX: 0,
          offsetY: 0,
          radius: 40,
          height: 32,
          tiltDeg: 0,
          direction: -1,
          speedCycles: 1,
          density: 42,
          pixelSize: 1,
          colorCore: '#F5D0FE',
          colorMid: '#A855F7',
          colorOuter: '#3B0764',
          emissive: true,
          emitsLight: false,
          lightIntensity: 90,
          lightRadius: 68,
          lightZ: 20,
          lightFlicker: false,
        },
      ],
    },
  },
  {
    id: 'singularity_rift',
    label: 'Singularity Rift',
    tagline: 'Tilted 3D dimensional accretion disk & gravity shards',
    category: 'arcane',
    config: {
      id: 'singularity_rift',
      name: 'Singularity Rift',
      canvasSize: 128,
      frameCount: 12,
      fps: 14,
      anchorX: 64,
      anchorY: 62,
      seed: 43,
      layers: [
        {
          id: 'l_sing_disk',
          name: 'Accretion Disk',
          enabled: true,
          effectType: 'singularity_disk',
          depthMode: '3d_orbit',
          offsetX: 0,
          offsetY: 0,
          radius: 46,
          height: 22,
          tiltDeg: -22,
          direction: 1,
          speedCycles: 1,
          density: 88,
          pixelSize: 1,
          colorCore: '#FAE8FF',
          colorMid: '#D946EF',
          colorOuter: '#4C1D95',
          emissive: true,
          emitsLight: true,
          lightIntensity: 165,
          lightRadius: 100,
          lightZ: 28,
          lightFlicker: true,
        },
        {
          id: 'l_sing_shards',
          name: 'Gravity Shards',
          enabled: true,
          effectType: 'crystal_shards',
          depthMode: '3d_orbit',
          offsetX: 0,
          offsetY: -4,
          radius: 38,
          height: 36,
          tiltDeg: 18,
          direction: -1,
          speedCycles: 1,
          density: 55,
          pixelSize: 1,
          colorCore: '#FFFFFF',
          colorMid: '#E879F9',
          colorOuter: '#6D28D9',
          emissive: true,
          emitsLight: false,
          lightIntensity: 100,
          lightRadius: 70,
          lightZ: 26,
          lightFlicker: false,
        },
      ],
    },
  },
  {
    id: 'tesla_storm_cage',
    label: 'Tesla Arc Cage',
    tagline: '3D jagged lightning bolts arcing front & back + strobe electric light',
    category: 'arcane',
    config: {
      id: 'tesla_storm_cage',
      name: 'Tesla Arc Cage',
      canvasSize: 128,
      frameCount: 12,
      fps: 16,
      anchorX: 64,
      anchorY: 72,
      seed: 71,
      layers: [
        {
          id: 'l_tesla_bolts',
          name: '3D Lightning Arcs',
          enabled: true,
          effectType: 'tesla_arcs',
          depthMode: '3d_orbit',
          offsetX: 0,
          offsetY: -2,
          radius: 38,
          height: 48,
          tiltDeg: 0,
          direction: 1,
          speedCycles: 2,
          density: 78,
          pixelSize: 1,
          colorCore: '#FFFFFF',
          colorMid: '#67E8F9',
          colorOuter: '#2563EB',
          emissive: true,
          emitsLight: true,
          lightIntensity: 195,
          lightRadius: 115,
          lightZ: 30,
          lightFlicker: true,
        },
        {
          id: 'l_tesla_ring',
          name: 'Charge Coil Ring',
          enabled: true,
          effectType: 'rune_ring',
          depthMode: '3d_orbit',
          offsetX: 0,
          offsetY: 6,
          radius: 42,
          height: 8,
          tiltDeg: 0,
          direction: -1,
          speedCycles: 2,
          density: 60,
          pixelSize: 1,
          colorCore: '#E0F2FE',
          colorMid: '#38BDF8',
          colorOuter: '#1D4ED8',
          emissive: true,
          emitsLight: false,
          lightIntensity: 120,
          lightRadius: 80,
          lightZ: 18,
          lightFlicker: false,
        },
      ],
    },
  },
  {
    id: 'solar_orbital_strike',
    label: 'Solar Orbital Beam',
    tagline: 'Celestial sky beam + 3D ground shockwaves + golden motes',
    category: 'arcane',
    config: {
      id: 'solar_orbital_strike',
      name: 'Solar Orbital Beam',
      canvasSize: 128,
      frameCount: 12,
      fps: 14,
      anchorX: 64,
      anchorY: 74,
      seed: 19,
      layers: [
        {
          id: 'l_solar_beam',
          name: 'Celestial Column',
          enabled: true,
          effectType: 'orbital_beam',
          depthMode: 'front',
          offsetX: 0,
          offsetY: 4,
          radius: 14,
          height: 76,
          tiltDeg: 0,
          direction: 1,
          speedCycles: 2,
          density: 85,
          pixelSize: 1,
          colorCore: '#FFFBEB',
          colorMid: '#FACC15',
          colorOuter: '#D97706',
          emissive: true,
          emitsLight: true,
          lightIntensity: 205,
          lightRadius: 126,
          lightZ: 38,
          lightFlicker: true,
        },
        {
          id: 'l_solar_wave',
          name: 'Impact Shockwaves',
          enabled: true,
          effectType: 'shockwave_rings',
          depthMode: '3d_orbit',
          offsetX: 0,
          offsetY: 6,
          radius: 50,
          height: 8,
          tiltDeg: 0,
          direction: 1,
          speedCycles: 1,
          density: 80,
          pixelSize: 1,
          colorCore: '#FEF9C3',
          colorMid: '#FBBF24',
          colorOuter: '#B45309',
          emissive: true,
          emitsLight: false,
          lightIntensity: 120,
          lightRadius: 90,
          lightZ: 16,
          lightFlicker: false,
        },
      ],
    },
  },
  {
    id: 'detailed_campfire',
    label: 'Detailed Campfire Flame',
    tagline: 'Multi-tone flickering flame + rising sparks + curling smoke + torchlight',
    category: 'nature',
    config: {
      id: 'detailed_campfire',
      name: 'Detailed Campfire Flame',
      canvasSize: 128,
      frameCount: 12,
      fps: 12,
      anchorX: 64,
      anchorY: 78,
      seed: 137,
      layers: [
        {
          id: 'l_campfire_smoke',
          name: 'Curling Campfire Smoke',
          enabled: true,
          effectType: 'steam_plume',
          depthMode: '3d_orbit',
          offsetX: 0,
          offsetY: -18,
          radius: 10,
          height: 44,
          tiltDeg: 14,
          direction: 1,
          speedCycles: 1,
          density: 50,
          pixelSize: 2,
          spread: 42,
          colorCore: '#94A3B8',
          colorMid: '#475569',
          colorOuter: '#1E293B',
          emissive: false,
          emitsLight: false,
          lightIntensity: 60,
          lightRadius: 50,
          lightZ: 24,
          lightFlicker: false,
        },
        {
          id: 'l_campfire_flame',
          name: 'Flickering Flame & Sparks',
          enabled: true,
          effectType: 'detailed_flame',
          depthMode: 'front',
          offsetX: 0,
          offsetY: 0,
          radius: 14,
          height: 30,
          tiltDeg: 4,
          direction: 1,
          speedCycles: 2,
          density: 84,
          pixelSize: 1,
          spread: 45,
          colorCore: '#FEF9C3',
          colorMid: '#FB923C',
          colorOuter: '#DC2626',
          emissive: true,
          emitsLight: true,
          lightIntensity: 185,
          lightRadius: 112,
          lightZ: 24,
          lightFlicker: true,
        },
      ],
    },
  },
  {
    id: 'lava_rock_burst',
    label: 'Lava Rock Burst',
    tagline: 'Periodic molten magma rock eruptions arcing in 3D + glowing sparks',
    category: 'nature',
    config: {
      id: 'lava_rock_burst',
      name: 'Lava Rock Burst',
      canvasSize: 128,
      frameCount: 12,
      fps: 12,
      anchorX: 64,
      anchorY: 74,
      seed: 149,
      layers: [
        {
          id: 'l_lava_rocks',
          name: 'Erupting Magma Chunks',
          enabled: true,
          effectType: 'lava_burst',
          depthMode: '3d_orbit',
          offsetX: 0,
          offsetY: 0,
          radius: 26,
          height: 44,
          tiltDeg: 0,
          direction: 1,
          speedCycles: 1,
          density: 74,
          pixelSize: 2,
          gravity: 78,
          spread: 55,
          colorCore: '#FEF08A',
          colorMid: '#F97316',
          colorOuter: '#7F1D1D',
          emissive: true,
          emitsLight: true,
          lightIntensity: 175,
          lightRadius: 102,
          lightZ: 22,
          lightFlicker: true,
        },
      ],
    },
  },
  {
    id: 'iso_water_fountain',
    label: 'Isometric Water Fountain',
    tagline: 'Upward 360° water arcs pulled down by real gravity + sparkling mist',
    category: 'nature',
    config: {
      id: 'iso_water_fountain',
      name: 'Isometric Water Fountain',
      canvasSize: 128,
      frameCount: 12,
      fps: 14,
      anchorX: 64,
      anchorY: 76,
      seed: 163,
      layers: [
        {
          id: 'l_fountain_jet',
          name: '360° Fountain Spray',
          enabled: true,
          effectType: 'fluid_jet',
          depthMode: '3d_orbit',
          offsetX: 0,
          offsetY: -4,
          radius: 30,
          height: 48,
          tiltDeg: 0,
          direction: 1,
          speedCycles: 1,
          density: 88,
          pixelSize: 1,
          gravity: 78,
          spread: 74,
          colorCore: '#F0F9FF',
          colorMid: '#38BDF8',
          colorOuter: '#0369A1',
          emissive: false,
          emitsLight: false,
          lightIntensity: 80,
          lightRadius: 60,
          lightZ: 20,
          lightFlicker: false,
        },
        {
          id: 'l_fountain_ripples',
          name: 'Basin Splash Ripples',
          enabled: true,
          effectType: 'shockwave_rings',
          depthMode: '3d_orbit',
          offsetX: 0,
          offsetY: 6,
          radius: 34,
          height: 4,
          tiltDeg: 0,
          direction: 1,
          speedCycles: 1,
          density: 55,
          pixelSize: 1,
          colorCore: '#FFFFFF',
          colorMid: '#7DD3FC',
          colorOuter: '#0284C7',
          emissive: false,
          emitsLight: false,
          lightIntensity: 60,
          lightRadius: 50,
          lightZ: 14,
          lightFlicker: false,
        },
      ],
    },
  },
  {
    id: 'lava_steam_vent',
    label: 'Lava Field Steam Vent',
    tagline: 'Tall billowing geothermal steam surging out of volcanic vents',
    category: 'nature',
    config: {
      id: 'lava_steam_vent',
      name: 'Lava Field Steam Vent',
      canvasSize: 128,
      frameCount: 12,
      fps: 12,
      anchorX: 64,
      anchorY: 84,
      seed: 173,
      layers: [
        {
          id: 'l_lava_vent',
          name: 'Geothermal Steam Jet',
          enabled: true,
          effectType: 'steam_plume',
          depthMode: '3d_orbit',
          offsetX: 0,
          offsetY: 0,
          radius: 16,
          height: 68,
          tiltDeg: 10,
          direction: 1,
          speedCycles: 1,
          density: 86,
          pixelSize: 2,
          spread: 58,
          colorCore: '#F8FAFC',
          colorMid: '#CBD5E1',
          colorOuter: '#64748B',
          emissive: false,
          emitsLight: false,
          lightIntensity: 80,
          lightRadius: 64,
          lightZ: 24,
          lightFlicker: false,
        },
      ],
    },
  },
  {
    id: 'falling_autumn_leaves',
    label: 'Falling Forest Leaves',
    tagline: 'Tumbling fluttering leaves drifting behind & in front of trees',
    category: 'nature',
    config: {
      id: 'falling_autumn_leaves',
      name: 'Falling Forest Leaves',
      canvasSize: 128,
      frameCount: 16,
      fps: 10,
      anchorX: 64,
      anchorY: 82,
      seed: 181,
      layers: [
        {
          id: 'l_leaves',
          name: 'Drifting Leaf Cascade',
          enabled: true,
          effectType: 'falling_leaves',
          depthMode: '3d_orbit',
          offsetX: 0,
          offsetY: 0,
          radius: 44,
          height: 64,
          tiltDeg: 12,
          direction: 1,
          speedCycles: 1,
          density: 72,
          pixelSize: 2,
          colorCore: '#FDE047',
          colorMid: '#EA580C',
          colorOuter: '#7C2D12',
          emissive: false,
          emitsLight: false,
          lightIntensity: 60,
          lightRadius: 50,
          lightZ: 20,
          lightFlicker: false,
        },
      ],
    },
  },
  {
    id: 'desert_blowing_sand',
    label: 'Desert Blowing Sand',
    tagline: 'Sweeping wind-blown sand streaks & fine dust across desert dunes',
    category: 'nature',
    config: {
      id: 'desert_blowing_sand',
      name: 'Desert Blowing Sand',
      canvasSize: 128,
      frameCount: 12,
      fps: 14,
      anchorX: 64,
      anchorY: 72,
      seed: 193,
      layers: [
        {
          id: 'l_sand_wind',
          name: 'Isometric Sand Gusts',
          enabled: true,
          effectType: 'blowing_sand',
          depthMode: '3d_orbit',
          offsetX: 0,
          offsetY: 0,
          radius: 52,
          height: 28,
          tiltDeg: 12,
          direction: 1,
          speedCycles: 1,
          density: 82,
          pixelSize: 1,
          spread: 60,
          colorCore: '#FEF3C7',
          colorMid: '#F59E0B',
          colorOuter: '#92400E',
          emissive: false,
          emitsLight: false,
          lightIntensity: 60,
          lightRadius: 50,
          lightZ: 18,
          lightFlicker: false,
        },
      ],
    },
  },
  {
    id: 'quicksand_vortex',
    label: 'Quicksand Inward Pull',
    tagline: 'Slow concentric 2:1 sand spirals pulling inward on desert tiles',
    category: 'nature',
    config: {
      id: 'quicksand_vortex',
      name: 'Quicksand Inward Pull',
      canvasSize: 128,
      frameCount: 16,
      fps: 10,
      anchorX: 64,
      anchorY: 72,
      seed: 199,
      layers: [
        {
          id: 'l_quicksand',
          name: 'Sinking Sand Vortex',
          enabled: true,
          effectType: 'quicksand_vortex',
          depthMode: '3d_orbit',
          offsetX: 0,
          offsetY: 2,
          radius: 44,
          height: 8,
          tiltDeg: 0,
          direction: 1,
          speedCycles: 1,
          density: 84,
          pixelSize: 1,
          colorCore: '#FDE68A',
          colorMid: '#D97706',
          colorOuter: '#78350F',
          emissive: false,
          emitsLight: false,
          lightIntensity: 60,
          lightRadius: 50,
          lightZ: 14,
          lightFlicker: false,
        },
      ],
    },
  },
  {
    id: 'inferno_spiral',
    label: 'Inferno Fire Vortex',
    tagline: '3D flame tornado + expanding heat shockwaves + flickering torchlight',
    category: 'nature',
    config: {
      id: 'inferno_spiral',
      name: 'Inferno Fire Vortex',
      canvasSize: 128,
      frameCount: 12,
      fps: 14,
      anchorX: 64,
      anchorY: 74,
      seed: 29,
      layers: [
        {
          id: 'l_fire_vortex',
          name: '3D Flame Tornado',
          enabled: true,
          effectType: 'fire_vortex',
          depthMode: '3d_orbit',
          offsetX: 0,
          offsetY: 2,
          radius: 36,
          height: 58,
          tiltDeg: 0,
          direction: 1,
          speedCycles: 1,
          density: 85,
          pixelSize: 2,
          colorCore: '#FEF08A',
          colorMid: '#FB923C',
          colorOuter: '#DC2626',
          emissive: true,
          emitsLight: true,
          lightIntensity: 185,
          lightRadius: 112,
          lightZ: 26,
          lightFlicker: true,
        },
        {
          id: 'l_fire_wave',
          name: 'Heat Shockwave',
          enabled: true,
          effectType: 'shockwave_rings',
          depthMode: '3d_orbit',
          offsetX: 0,
          offsetY: 6,
          radius: 48,
          height: 6,
          tiltDeg: 0,
          direction: 1,
          speedCycles: 1,
          density: 65,
          pixelSize: 1,
          colorCore: '#FDE047',
          colorMid: '#F97316',
          colorOuter: '#991B1B',
          emissive: true,
          emitsLight: false,
          lightIntensity: 100,
          lightRadius: 80,
          lightZ: 18,
          lightFlicker: false,
        },
      ],
    },
  },
  {
    id: 'plague_spore_sanctum',
    label: 'Plague Spore Bloom',
    tagline: 'Radioactive toxic spores spiraling in 3D + glowing acid aura',
    category: 'nature',
    config: {
      id: 'plague_spore_sanctum',
      name: 'Plague Spore Bloom',
      canvasSize: 128,
      frameCount: 12,
      fps: 10,
      anchorX: 64,
      anchorY: 74,
      seed: 55,
      layers: [
        {
          id: 'l_spore_swarm',
          name: '3D Spore Cloud',
          enabled: true,
          effectType: 'spore_bloom',
          depthMode: '3d_orbit',
          offsetX: 0,
          offsetY: 0,
          radius: 40,
          height: 52,
          tiltDeg: 0,
          direction: 1,
          speedCycles: 1,
          density: 82,
          pixelSize: 2,
          colorCore: '#ECFCCB',
          colorMid: '#84CC16',
          colorOuter: '#166534',
          emissive: true,
          emitsLight: true,
          lightIntensity: 150,
          lightRadius: 96,
          lightZ: 24,
          lightFlicker: false,
        },
        {
          id: 'l_spore_wave',
          name: 'Toxic Miasma Ring',
          enabled: true,
          effectType: 'shockwave_rings',
          depthMode: '3d_orbit',
          offsetX: 0,
          offsetY: 6,
          radius: 44,
          height: 6,
          tiltDeg: 0,
          direction: 1,
          speedCycles: 1,
          density: 55,
          pixelSize: 1,
          colorCore: '#D9F99D',
          colorMid: '#4ADE80',
          colorOuter: '#14532D',
          emissive: true,
          emitsLight: false,
          lightIntensity: 90,
          lightRadius: 72,
          lightZ: 16,
          lightFlicker: false,
        },
      ],
    },
  },
  {
    id: 'cryo_crystal_halo',
    label: 'Cryo Crystal Halo',
    tagline: 'Faceted 3D ice shards orbiting behind & in front + frost sigil',
    category: 'nature',
    config: {
      id: 'cryo_crystal_halo',
      name: 'Cryo Crystal Halo',
      canvasSize: 128,
      frameCount: 12,
      fps: 12,
      anchorX: 64,
      anchorY: 68,
      seed: 83,
      layers: [
        {
          id: 'l_cryo_shards',
          name: 'Orbiting Ice Shards',
          enabled: true,
          effectType: 'crystal_shards',
          depthMode: '3d_orbit',
          offsetX: 0,
          offsetY: -4,
          radius: 42,
          height: 34,
          tiltDeg: -14,
          direction: 1,
          speedCycles: 1,
          density: 78,
          pixelSize: 2,
          colorCore: '#FFFFFF',
          colorMid: '#7DD3FC',
          colorOuter: '#0369A1',
          emissive: true,
          emitsLight: true,
          lightIntensity: 145,
          lightRadius: 92,
          lightZ: 30,
          lightFlicker: false,
        },
        {
          id: 'l_cryo_ring',
          name: 'Frost Nova Ring',
          enabled: true,
          effectType: 'rune_ring',
          depthMode: '3d_orbit',
          offsetX: 0,
          offsetY: 8,
          radius: 44,
          height: 8,
          tiltDeg: 0,
          direction: -1,
          speedCycles: 1,
          density: 72,
          pixelSize: 1,
          colorCore: '#F0F9FF',
          colorMid: '#38BDF8',
          colorOuter: '#0C4A6E',
          emissive: true,
          emitsLight: false,
          lightIntensity: 100,
          lightRadius: 80,
          lightZ: 16,
          lightFlicker: false,
        },
      ],
    },
  },
  {
    id: 'pipe_water_leak',
    label: 'Pipe Water Leak & Mist',
    tagline: 'Directional pressurized water spray with gravity arc & impact mist',
    category: 'industrial',
    config: {
      id: 'pipe_water_leak',
      name: 'Pipe Water Leak & Mist',
      canvasSize: 128,
      frameCount: 12,
      fps: 14,
      anchorX: 52,
      anchorY: 60,
      seed: 211,
      layers: [
        {
          id: 'l_pipe_spray',
          name: 'Pressurized Pipe Spray',
          enabled: true,
          effectType: 'fluid_jet',
          depthMode: 'front',
          offsetX: 0,
          offsetY: 0,
          radius: 26,
          height: 44,
          tiltDeg: 68,
          direction: 1,
          speedCycles: 1,
          density: 84,
          pixelSize: 1,
          gravity: 66,
          spread: 32,
          colorCore: '#F0F9FF',
          colorMid: '#38BDF8',
          colorOuter: '#0284C7',
          emissive: false,
          emitsLight: false,
          lightIntensity: 70,
          lightRadius: 50,
          lightZ: 18,
          lightFlicker: false,
        },
      ],
    },
  },
  {
    id: 'toxic_barrel_drip',
    label: 'Toxic Barrel Drip',
    tagline: 'Glowing neon-green chemical leak dripping from a cracked drum + glow',
    category: 'industrial',
    config: {
      id: 'toxic_barrel_drip',
      name: 'Toxic Barrel Drip',
      canvasSize: 128,
      frameCount: 12,
      fps: 10,
      anchorX: 64,
      anchorY: 58,
      seed: 223,
      layers: [
        {
          id: 'l_toxic_drip',
          name: 'Radioactive Chemical Drip',
          enabled: true,
          effectType: 'fluid_jet',
          depthMode: 'front',
          offsetX: 0,
          offsetY: 0,
          radius: 14,
          height: 22,
          tiltDeg: 142,
          direction: 1,
          speedCycles: 1,
          density: 58,
          pixelSize: 2,
          gravity: 88,
          spread: 18,
          colorCore: '#ECFCCB',
          colorMid: '#84CC16',
          colorOuter: '#15803D',
          emissive: true,
          emitsLight: true,
          lightIntensity: 135,
          lightRadius: 76,
          lightZ: 16,
          lightFlicker: false,
        },
      ],
    },
  },
  {
    id: 'factory_smokestack',
    label: 'Factory Smokestack',
    tagline: 'Thick dark rolling industrial chimney smoke drifting in the wind',
    category: 'industrial',
    config: {
      id: 'factory_smokestack',
      name: 'Factory Smokestack',
      canvasSize: 128,
      frameCount: 12,
      fps: 10,
      anchorX: 60,
      anchorY: 88,
      seed: 229,
      layers: [
        {
          id: 'l_chimney_smoke',
          name: 'Heavy Chimney Plume',
          enabled: true,
          effectType: 'steam_plume',
          depthMode: 'front',
          offsetX: 0,
          offsetY: 0,
          radius: 14,
          height: 70,
          tiltDeg: 24,
          direction: 1,
          speedCycles: 1,
          density: 88,
          pixelSize: 2,
          spread: 52,
          colorCore: '#94A3B8',
          colorMid: '#475569',
          colorOuter: '#1E293B',
          emissive: false,
          emitsLight: false,
          lightIntensity: 60,
          lightRadius: 50,
          lightZ: 24,
          lightFlicker: false,
        },
      ],
    },
  },
  {
    id: 'wrecked_tank_smoke',
    label: 'Wrecked Tank Smoke & Fire',
    tagline: 'Thick dark wreckage smoke + flickering engine fire + orange PointLight2D',
    category: 'industrial',
    config: {
      id: 'wrecked_tank_smoke',
      name: 'Wrecked Tank Smoke & Fire',
      canvasSize: 128,
      frameCount: 12,
      fps: 12,
      anchorX: 62,
      anchorY: 82,
      seed: 233,
      layers: [
        {
          id: 'l_tank_smoke',
          name: 'Billowing Wreck Smoke',
          enabled: true,
          effectType: 'steam_plume',
          depthMode: '3d_orbit',
          offsetX: 0,
          offsetY: -8,
          radius: 18,
          height: 64,
          tiltDeg: 18,
          direction: 1,
          speedCycles: 1,
          density: 92,
          pixelSize: 2,
          spread: 60,
          colorCore: '#64748B',
          colorMid: '#334155',
          colorOuter: '#0F172A',
          emissive: false,
          emitsLight: false,
          lightIntensity: 60,
          lightRadius: 50,
          lightZ: 24,
          lightFlicker: false,
        },
        {
          id: 'l_tank_fire',
          name: 'Burning Hull Flames',
          enabled: true,
          effectType: 'detailed_flame',
          depthMode: 'front',
          offsetX: 0,
          offsetY: 2,
          radius: 15,
          height: 24,
          tiltDeg: 8,
          direction: 1,
          speedCycles: 2,
          density: 78,
          pixelSize: 1,
          spread: 50,
          colorCore: '#FEF08A',
          colorMid: '#F97316',
          colorOuter: '#B91C1C',
          emissive: true,
          emitsLight: true,
          lightIntensity: 170,
          lightRadius: 96,
          lightZ: 22,
          lightFlicker: true,
        },
      ],
    },
  },
  {
    id: 'jetpack_thruster',
    label: 'Jetpack / Aircraft Thruster',
    tagline: 'Mach plasma thruster exhaust with bright shock diamonds + blue glow',
    category: 'industrial',
    config: {
      id: 'jetpack_thruster',
      name: 'Jetpack / Aircraft Thruster',
      canvasSize: 128,
      frameCount: 8,
      fps: 16,
      anchorX: 64,
      anchorY: 50,
      seed: 241,
      layers: [
        {
          id: 'l_jet_cone',
          name: 'Mach Plasma Exhaust',
          enabled: true,
          effectType: 'jet_thruster',
          depthMode: 'front',
          offsetX: 0,
          offsetY: 0,
          radius: 11,
          height: 44,
          tiltDeg: 180,
          direction: 1,
          speedCycles: 2,
          density: 90,
          pixelSize: 1,
          spread: 36,
          colorCore: '#FFFFFF',
          colorMid: '#38BDF8',
          colorOuter: '#2563EB',
          emissive: true,
          emitsLight: true,
          lightIntensity: 180,
          lightRadius: 98,
          lightZ: 26,
          lightFlicker: true,
        },
      ],
    },
  },
  {
    id: 'mech_jump_jet_landing',
    label: 'Mech Jump Jet Landing',
    tagline: 'Downward jetpack burn + 3D radial dust & dirt kickup wrapping the mech!',
    category: 'industrial',
    config: {
      id: 'mech_jump_jet_landing',
      name: 'Mech Jump Jet Landing',
      canvasSize: 128,
      frameCount: 12,
      fps: 14,
      anchorX: 64,
      anchorY: 78,
      seed: 251,
      layers: [
        {
          id: 'l_landing_dust',
          name: '3D Radial Dust Kickup',
          enabled: true,
          effectType: 'jump_jet_dust',
          depthMode: '3d_orbit',
          offsetX: 0,
          offsetY: 4,
          radius: 48,
          height: 22,
          tiltDeg: 0,
          direction: 1,
          speedCycles: 1,
          density: 88,
          pixelSize: 2,
          spread: 80,
          colorCore: '#E7E5E4',
          colorMid: '#A8A29E',
          colorOuter: '#57534E',
          emissive: false,
          emitsLight: false,
          lightIntensity: 60,
          lightRadius: 50,
          lightZ: 14,
          lightFlicker: false,
        },
        {
          id: 'l_landing_jet',
          name: 'Jump Jet Exhaust',
          enabled: true,
          effectType: 'jet_thruster',
          depthMode: 'front',
          offsetX: 0,
          offsetY: -28,
          radius: 10,
          height: 32,
          tiltDeg: 180,
          direction: 1,
          speedCycles: 2,
          density: 86,
          pixelSize: 1,
          spread: 34,
          colorCore: '#FEF9C3',
          colorMid: '#38BDF8',
          colorOuter: '#0284C7',
          emissive: true,
          emitsLight: true,
          lightIntensity: 185,
          lightRadius: 106,
          lightZ: 24,
          lightFlicker: true,
        },
      ],
    },
  },
  {
    id: 'ramen_bowl_steam',
    label: 'Ramen Bowl Steam',
    tagline: 'Delicate wispy hot steam curling gently upward from food or mugs',
    category: 'ambient',
    config: {
      id: 'ramen_bowl_steam',
      name: 'Ramen Bowl Steam',
      canvasSize: 128,
      frameCount: 16,
      fps: 10,
      anchorX: 64,
      anchorY: 78,
      seed: 257,
      layers: [
        {
          id: 'l_ramen_steam',
          name: 'Wispy Hot Steam',
          enabled: true,
          effectType: 'steam_plume',
          depthMode: 'front',
          offsetX: 0,
          offsetY: 0,
          radius: 8,
          height: 34,
          tiltDeg: 4,
          direction: 1,
          speedCycles: 1,
          density: 42,
          pixelSize: 1,
          spread: 24,
          colorCore: '#FFFFFF',
          colorMid: '#E2E8F0',
          colorOuter: '#94A3B8',
          emissive: false,
          emitsLight: false,
          lightIntensity: 50,
          lightRadius: 40,
          lightZ: 16,
          lightFlicker: false,
        },
      ],
    },
  },
  {
    id: 'glow_cap_spores',
    label: 'Glow Cap Spore Puff',
    tagline: 'Mossy bioluminescent neon-cyan spores puffing periodically + cyan glow',
    category: 'ambient',
    config: {
      id: 'glow_cap_spores',
      name: 'Glow Cap Spore Puff',
      canvasSize: 128,
      frameCount: 16,
      fps: 10,
      anchorX: 64,
      anchorY: 76,
      seed: 263,
      layers: [
        {
          id: 'l_glow_spores',
          name: 'Bioluminescent Spore Burst',
          enabled: true,
          effectType: 'glow_cap_spores',
          depthMode: '3d_orbit',
          offsetX: 0,
          offsetY: 0,
          radius: 36,
          height: 46,
          tiltDeg: 0,
          direction: 1,
          speedCycles: 1,
          density: 78,
          pixelSize: 1,
          spread: 68,
          colorCore: '#ECFEFF',
          colorMid: '#22D3EE',
          colorOuter: '#0E7490',
          emissive: true,
          emitsLight: true,
          lightIntensity: 145,
          lightRadius: 88,
          lightZ: 20,
          lightFlicker: false,
        },
      ],
    },
  },
  {
    id: 'forest_silhouette_birds',
    label: 'Forest Silhouette Birds',
    tagline: 'Tiny 3px dark pixel birds flapping gracefully tree-to-tree in 3D!',
    category: 'ambient',
    config: {
      id: 'forest_silhouette_birds',
      name: 'Forest Silhouette Birds',
      canvasSize: 128,
      frameCount: 16,
      fps: 12,
      anchorX: 64,
      anchorY: 72,
      seed: 271,
      layers: [
        {
          id: 'l_tiny_birds',
          name: 'Canopy Bird Flock',
          enabled: true,
          effectType: 'tiny_birds',
          depthMode: '3d_orbit',
          offsetX: 0,
          offsetY: -8,
          radius: 48,
          height: 42,
          tiltDeg: 0,
          direction: 1,
          speedCycles: 1,
          density: 58,
          pixelSize: 1,
          colorCore: '#475569',
          colorMid: '#1E293B',
          colorOuter: '#090D16',
          emissive: false,
          emitsLight: false,
          lightIntensity: 50,
          lightRadius: 40,
          lightZ: 24,
          lightFlicker: false,
        },
      ],
    },
  },
  {
    id: 'streetlight_moths',
    label: 'Streetlight Moths',
    tagline: 'Tiny warm moths darting around town lamps in 3D + soft lamp light',
    category: 'ambient',
    config: {
      id: 'streetlight_moths',
      name: 'Streetlight Moths',
      canvasSize: 128,
      frameCount: 16,
      fps: 14,
      anchorX: 64,
      anchorY: 56,
      seed: 277,
      layers: [
        {
          id: 'l_lamp_moths',
          name: 'Orbiting Night Moths',
          enabled: true,
          effectType: 'bug_swarm',
          depthMode: '3d_orbit',
          offsetX: 0,
          offsetY: 0,
          radius: 26,
          height: 24,
          tiltDeg: 0,
          direction: 1,
          speedCycles: 2,
          density: 68,
          pixelSize: 1,
          colorCore: '#FFFBEB',
          colorMid: '#FDE68A',
          colorOuter: '#B45309',
          emissive: true,
          emitsLight: true,
          lightIntensity: 135,
          lightRadius: 86,
          lightZ: 34,
          lightFlicker: false,
        },
      ],
    },
  },
  {
    id: 'trash_pile_flies',
    label: 'Trash Pile Flies',
    tagline: 'Tiny dark buzzing flies darting erratically over trash or decay',
    category: 'ambient',
    config: {
      id: 'trash_pile_flies',
      name: 'Trash Pile Flies',
      canvasSize: 128,
      frameCount: 12,
      fps: 16,
      anchorX: 64,
      anchorY: 72,
      seed: 283,
      layers: [
        {
          id: 'l_trash_flies',
          name: 'Buzzing Fly Cluster',
          enabled: true,
          effectType: 'bug_swarm',
          depthMode: '3d_orbit',
          offsetX: 0,
          offsetY: 0,
          radius: 24,
          height: 26,
          tiltDeg: 0,
          direction: -1,
          speedCycles: 2,
          density: 74,
          pixelSize: 1,
          colorCore: '#94A3B8',
          colorMid: '#1E293B',
          colorOuter: '#020617',
          emissive: false,
          emitsLight: false,
          lightIntensity: 40,
          lightRadius: 40,
          lightZ: 18,
          lightFlicker: false,
        },
      ],
    },
  },
  {
    id: 'soul_lantern_glade',
    label: 'Soul Lantern Fireflies',
    tagline: 'Organic 3D Lissajous wisps weaving gently behind & in front of trees',
    category: 'ambient',
    config: {
      id: 'soul_lantern_glade',
      name: 'Soul Lantern Fireflies',
      canvasSize: 128,
      frameCount: 16,
      fps: 10,
      anchorX: 64,
      anchorY: 70,
      seed: 91,
      layers: [
        {
          id: 'l_fireflies',
          name: '3D Firefly Swarm',
          enabled: true,
          effectType: 'firefly_swarm',
          depthMode: '3d_orbit',
          offsetX: 0,
          offsetY: 0,
          radius: 42,
          height: 48,
          tiltDeg: 0,
          direction: 1,
          speedCycles: 1,
          density: 74,
          pixelSize: 2,
          colorCore: '#FEF9C3',
          colorMid: '#FDE047',
          colorOuter: '#84CC16',
          emissive: true,
          emitsLight: true,
          lightIntensity: 125,
          lightRadius: 88,
          lightZ: 28,
          lightFlicker: false,
        },
      ],
    },
  },
];

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function hash1(n: number, seed: number): number {
  let h = (n * 374761393 + seed * 1442695041) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

/**
 * Projects a 3D point (rx, ry, rz) into 2:1 isometric screen coords with optional tilt,
 * returning screen (x, y) and depth classification (isFront: ry >= 0).
 */
function project3D(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rz: number,
  tiltRad: number,
): { sx: number; sy: number; isFront: boolean; depthNorm: number } {
  const cosT = Math.cos(tiltRad);
  const sinT = Math.sin(tiltRad);
  const trX = rx * cosT - rz * sinT;
  const trZ = rx * sinT + rz * cosT;
  return {
    sx: cx + trX,
    sy: cy + ry * 0.5 - trZ,
    isFront: ry >= 0,
    depthNorm: Math.max(-1, Math.min(1, ry / 48)),
  };
}

/**
 * Renders a single strictly pixel-snapped, 3D-depth-split frame of a multi-layer particle system.
 * Output cleanly separates BACK pixels (ry < 0, occluded by object) and FRONT pixels (ry >= 0, over object).
 */
export function renderParticleFrame(
  sys: ParticleSystemConfig,
  frameIndex: number,
  backdropImageData?: ImageData | null,
): RenderedParticleFrame {
  const size = sys.canvasSize;
  const backImg = new ImageData(size, size);
  const frontImg = new ImageData(size, size);
  const combinedImg = new ImageData(size, size);
  const emissionImg = new ImageData(size, size);

  const bData = backImg.data;
  const fData = frontImg.data;
  const cData = combinedImg.data;
  const eData = emissionImg.data;

  const safeFrame = ((frameIndex % sys.frameCount) + sys.frameCount) % sys.frameCount;
  const phase01 = safeFrame / sys.frameCount;
  const phaseRad = phase01 * Math.PI * 2;

  // Track dynamic light accumulation across emissive-light layers
  let lightActive = false;
  let lightWeightSum = 0;
  let lightXSum = 0;
  let lightYSum = 0;
  let lightZSum = 0;
  let lightRSum = 0;
  let lightGSum = 0;
  let lightBSum = 0;
  let lightMaxIntensity = 0;
  let lightMaxRadius = 64;

  const plotBlock = (
    x: number,
    y: number,
    pxSize: number,
    rgb: [number, number, number],
    toFront: boolean,
    emissive: boolean,
  ) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    const half = Math.floor((pxSize - 1) / 2);
    const target = toFront ? fData : bData;

    for (let dy = 0; dy < pxSize; dy++) {
      for (let dx = 0; dx < pxSize; dx++) {
        const px = ix - half + dx;
        const py = iy - half + dy;
        if (px < 0 || px >= size || py < 0 || py >= size) continue;
        const p = (py * size + px) * 4;
        target[p] = rgb[0];
        target[p + 1] = rgb[1];
        target[p + 2] = rgb[2];
        target[p + 3] = 255;

        if (emissive) {
          eData[p] = Math.max(eData[p], rgb[0]);
          eData[p + 1] = Math.max(eData[p + 1], rgb[1]);
          eData[p + 2] = Math.max(eData[p + 2], rgb[2]);
          eData[p + 3] = 255;
        }
      }
    }
  };

  // Bresenham pixel line in 3D space (splits cleanly behind/in front per pixel!)
  const plotLine3D = (
    cx: number,
    cy: number,
    p0: [number, number, number],
    p1: [number, number, number],
    tiltRad: number,
    layer: ParticleLayerConfig,
    rgb: [number, number, number],
    pxSize: number,
  ) => {
    const steps = Math.max(
      4,
      Math.ceil(Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]) * 1.4),
    );
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const rx = p0[0] + (p1[0] - p0[0]) * t;
      const ry = p0[1] + (p1[1] - p0[1]) * t;
      const rz = p0[2] + (p1[2] - p0[2]) * t;
      const proj = project3D(cx, cy, rx, ry, rz, tiltRad);
      const toFront =
        layer.depthMode === 'front'
          ? true
          : layer.depthMode === 'behind'
            ? false
            : proj.isFront;
      plotBlock(proj.sx, proj.sy, pxSize, rgb, toFront, layer.emissive);
    }
  };

  for (let li = 0; li < sys.layers.length; li++) {
    const layer = sys.layers[li];
    if (!layer.enabled) continue;

    const cx = sys.anchorX + layer.offsetX;
    const cy = sys.anchorY + layer.offsetY;
    const tiltRad = (layer.tiltDeg * Math.PI) / 180;
    const coreRgb = hexToRgb(layer.colorCore);
    const midRgb = hexToRgb(layer.colorMid);
    const outerRgb = hexToRgb(layer.colorOuter);
    const dir = layer.direction;
    const cycles = Math.max(1, Math.round(layer.speedCycles));
    const densNorm = Math.max(0.1, Math.min(1, layer.density / 100));
    const layerSeed = sys.seed * 31 + li * 97 + 13;

    // Accumulate dynamic PointLight2D contribution
    if (layer.emitsLight) {
      lightActive = true;
      const flickerWave = layer.lightFlicker
        ? 0.82 + 0.18 * Math.sin(phaseRad * cycles * 2 + li * 1.7) + 0.08 * Math.cos(phaseRad * 3)
        : 0.94 + 0.06 * Math.sin(phaseRad * cycles);
      const inten = (layer.lightIntensity / 100) * flickerWave;
      lightWeightSum += inten;
      lightXSum += cx * inten;
      lightYSum += (cy - layer.height * 0.28) * inten;
      lightZSum += layer.lightZ * inten;
      lightRSum += midRgb[0] * inten;
      lightGSum += midRgb[1] * inten;
      lightBSum += midRgb[2] * inten;
      lightMaxIntensity = Math.max(lightMaxIntensity, inten);
      lightMaxRadius = Math.max(lightMaxRadius, layer.lightRadius);
    }

    const resolveFront = (isFront: boolean): boolean =>
      layer.depthMode === 'front' ? true : layer.depthMode === 'behind' ? false : isFront;

    const pickShade = (tier: 0 | 1 | 2, isFront: boolean): [number, number, number] => {
      // Depth-aware shading: back half slightly deeper, front half crisp & bright
      if (tier === 2) return isFront ? coreRgb : midRgb;
      if (tier === 1) return isFront ? midRgb : outerRgb;
      return outerRgb;
    };

    if (layer.effectType === 'rune_ring') {
      const segs = Math.max(36, Math.round(72 * densNorm));
      const rot = phaseRad * cycles * dir;
      const R = layer.radius;
      const innerR = Math.max(6, R * 0.78);

      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2 + rot;
        // Outer dashed arcane ring
        const dash = ((i + safeFrame) % 4) !== 0;
        if (dash) {
          const rx = Math.cos(a) * R;
          const ry = Math.sin(a) * R;
          const proj = project3D(cx, cy, rx, ry, 0, tiltRad);
          plotBlock(
            proj.sx,
            proj.sy,
            layer.pixelSize,
            pickShade(i % 6 === 0 ? 2 : 1, proj.isFront),
            resolveFront(proj.isFront),
            layer.emissive,
          );
        }
        // Inner counter-rotating sigil ring
        const a2 = (i / segs) * Math.PI * 2 - rot;
        if (i % 2 === 0) {
          const rx2 = Math.cos(a2) * innerR;
          const ry2 = Math.sin(a2) * innerR;
          const proj2 = project3D(cx, cy, rx2, ry2, 1, tiltRad);
          plotBlock(
            proj2.sx,
            proj2.sy,
            1,
            pickShade(0, proj2.isFront),
            resolveFront(proj2.isFront),
            layer.emissive,
          );
        }
      }

      // 6 Cardinal Glyph Nodes + rising tiny pixel sparks
      const glyphCount = 6;
      for (let g = 0; g < glyphCount; g++) {
        const ga = (g / glyphCount) * Math.PI * 2 + rot;
        const gx = Math.cos(ga) * ((R + innerR) * 0.5);
        const gy = Math.sin(ga) * ((R + innerR) * 0.5);
        const gp = project3D(cx, cy, gx, gy, 1, tiltRad);
        plotBlock(
          gp.sx,
          gp.sy,
          Math.min(3, layer.pixelSize + 1),
          pickShade(2, gp.isFront),
          resolveFront(gp.isFront),
          layer.emissive,
        );

        // Rising spark from glyph
        const sparkT = (phase01 * cycles + g / glyphCount) % 1;
        const sz = sparkT * Math.max(10, layer.height);
        const sp = project3D(cx, cy, gx * 0.96, gy * 0.96, sz, tiltRad);
        plotBlock(
          sp.sx,
          sp.sy,
          1,
          pickShade(sparkT < 0.5 ? 2 : 1, sp.isFront),
          resolveFront(sp.isFront),
          layer.emissive,
        );
      }
    } else if (layer.effectType === 'orbital_helix') {
      const strands = densNorm > 0.65 ? 3 : 2;
      const ptsPerStrand = Math.max(10, Math.round(24 * densNorm));

      for (let s = 0; s < strands; s++) {
        const strandOffset = (s / strands) * Math.PI * 2;
        for (let i = 0; i < ptsPerStrand; i++) {
          const u = (i / ptsPerStrand + phase01 * cycles) % 1; // climbs 0 -> 1 seamlessly!
          const angle = strandOffset + u * Math.PI * 4 * dir + phaseRad * cycles * dir;
          const taper = Math.sin(u * Math.PI); // pinches gracefully at bottom & top
          const r = layer.radius * (0.45 + 0.55 * taper);
          const rx = Math.cos(angle) * r;
          const ry = Math.sin(angle) * r;
          const rz = u * layer.height;

          const proj = project3D(cx, cy, rx, ry, rz, tiltRad);
          const isHead = i % Math.max(3, Math.floor(ptsPerStrand / 4)) === 0;
          const tier: 0 | 1 | 2 = isHead ? 2 : taper > 0.55 ? 1 : 0;
          plotBlock(
            proj.sx,
            proj.sy,
            isHead ? layer.pixelSize : 1,
            pickShade(tier, proj.isFront),
            resolveFront(proj.isFront),
            layer.emissive,
          );
        }
      }
    } else if (layer.effectType === 'fire_vortex') {
      const count = Math.max(16, Math.round(56 * densNorm));
      for (let i = 0; i < count; i++) {
        const seedA = hash1(i * 3 + 1, layerSeed) * Math.PI * 2;
        const seedPhase = hash1(i * 3 + 2, layerSeed);
        const speedM = hash1(i * 3 + 3, layerSeed) > 0.5 ? 2 : 1;
        const t = (phase01 * cycles * speedM + seedPhase) % 1;

        // Vortex widens slightly as flames swirl up, then narrows at ember tip
        const radProfile = 0.55 + Math.sin(t * Math.PI) * 0.55;
        const r = layer.radius * radProfile * (0.65 + 0.35 * hash1(i + 77, layerSeed));
        const angle = seedA + t * Math.PI * 2.5 * dir;
        const rx = Math.cos(angle) * r;
        const ry = Math.sin(angle) * r;
        const rz = t * layer.height;

        const proj = project3D(cx, cy, rx, ry, rz, tiltRad);
        const tier: 0 | 1 | 2 = t < 0.28 ? 2 : t < 0.68 ? 1 : 0;
        const pxSz = t < 0.55 ? layer.pixelSize : 1;
        plotBlock(
          proj.sx,
          proj.sy,
          pxSz,
          pickShade(tier, proj.isFront),
          resolveFront(proj.isFront),
          layer.emissive,
        );
        // Secondary trailing flame flicker pixel
        if (t < 0.65) {
          plotBlock(
            proj.sx - Math.cos(angle) * 1.5,
            proj.sy + 1,
            1,
            pickShade(tier === 2 ? 1 : 0, proj.isFront),
            resolveFront(proj.isFront),
            layer.emissive,
          );
        }
      }
    } else if (layer.effectType === 'tesla_arcs') {
      const nodeCount = Math.max(4, Math.round(6 * densNorm + 2));
      const rot = phaseRad * cycles * dir;
      const nodes: Array<[number, number, number]> = [];

      for (let n = 0; n < nodeCount; n++) {
        const a = (n / nodeCount) * Math.PI * 2 + rot;
        const bob = (0.2 + 0.65 * hash1(n * 11, layerSeed)) * layer.height;
        const z = bob + Math.sin(phaseRad * cycles + n * 1.5) * 6;
        nodes.push([Math.cos(a) * layer.radius, Math.sin(a) * layer.radius, z]);
      }

      // Connect adjacent orbital nodes with procedural jagged pixel lightning!
      const boltPairs = Math.max(3, Math.round(nodeCount * densNorm));
      for (let b = 0; b < boltPairs; b++) {
        const aNode = nodes[b % nodeCount];
        const bNode = nodes[(b + 1) % nodeCount];
        const segs = 5;
        let prev = aNode;
        for (let k = 1; k <= segs; k++) {
          const f = k / segs;
          let nx = aNode[0] + (bNode[0] - aNode[0]) * f;
          let ny = aNode[1] + (bNode[1] - aNode[1]) * f;
          let nz = aNode[2] + (bNode[2] - aNode[2]) * f;
          if (k < segs) {
            const jSeed = layerSeed + safeFrame * 53 + b * 17 + k * 7;
            nx += (hash1(jSeed, 1) - 0.5) * 11;
            ny += (hash1(jSeed, 2) - 0.5) * 11;
            nz += (hash1(jSeed, 3) - 0.5) * 11;
          }
          const nextPt: [number, number, number] = [nx, ny, nz];
          const isHot = (b + safeFrame) % 2 === 0;
          plotLine3D(
            cx,
            cy,
            prev,
            nextPt,
            tiltRad,
            layer,
            isHot ? coreRgb : midRgb,
            layer.pixelSize,
          );
          prev = nextPt;
        }
      }
    } else if (layer.effectType === 'spore_bloom') {
      const count = Math.max(14, Math.round(44 * densNorm));
      for (let i = 0; i < count; i++) {
        const a0 = hash1(i * 5 + 1, layerSeed) * Math.PI * 2;
        const p0 = hash1(i * 5 + 2, layerSeed);
        const rFrac = 0.35 + 0.65 * hash1(i * 5 + 3, layerSeed);
        const t = (phase01 * cycles + p0) % 1;

        const angle = a0 + Math.sin((t + p0) * Math.PI * 2) * 0.6 * dir + phaseRad * 0.5 * dir;
        const r = layer.radius * rFrac * (0.75 + 0.35 * Math.sin(t * Math.PI));
        const rx = Math.cos(angle) * r;
        const ry = Math.sin(angle) * r;
        const rz = t * layer.height;

        const proj = project3D(cx, cy, rx, ry, rz, tiltRad);
        const pulse = Math.sin((t * 2 + p0) * Math.PI * 2) > 0.2;
        const toFront = resolveFront(proj.isFront);
        // Outer spore halo + glowing bright center pixel
        plotBlock(proj.sx, proj.sy, layer.pixelSize, pickShade(1, proj.isFront), toFront, layer.emissive);
        if (pulse) {
          plotBlock(proj.sx, proj.sy - 1, 1, pickShade(2, proj.isFront), toFront, layer.emissive);
        }
      }
    } else if (layer.effectType === 'crystal_shards') {
      const shardCount = Math.max(4, Math.round(10 * densNorm));
      const rot = phaseRad * cycles * dir;

      for (let i = 0; i < shardCount; i++) {
        const a = (i / shardCount) * Math.PI * 2 + rot;
        const bob = Math.sin(phaseRad * cycles + i * 1.3) * 5;
        const baseZ = ((i % 3) / 2) * layer.height * 0.55 + layer.height * 0.2 + bob;
        const rx = Math.cos(a) * layer.radius;
        const ry = Math.sin(a) * layer.radius;
        const proj = project3D(cx, cy, rx, ry, baseZ, tiltRad);
        const toFront = resolveFront(proj.isFront);

        // Draw crisp faceted pixel-art diamond crystal!
        const s = layer.pixelSize >= 2 ? 3 : 2;
        for (let dy = -s; dy <= s; dy++) {
          for (let dx = -Math.ceil(s * 0.65); dx <= Math.ceil(s * 0.65); dx++) {
            if (Math.abs(dx) / Math.max(1, s * 0.65) + Math.abs(dy) / s <= 1.05) {
              const tier: 0 | 1 | 2 =
                dx <= 0 && dy <= 0 ? 2 : dx > 0 && dy > 0 ? 0 : 1;
              plotBlock(
                proj.sx + dx,
                proj.sy + dy,
                1,
                pickShade(tier, proj.isFront),
                toFront,
                layer.emissive,
              );
            }
          }
        }
      }
    } else if (layer.effectType === 'singularity_disk') {
      const particles = Math.max(40, Math.round(120 * densNorm));
      for (let i = 0; i < particles; i++) {
        const ringBand = hash1(i * 4 + 1, layerSeed); // 0 = inner photon ring, 1 = outer swirl
        const p0 = hash1(i * 4 + 2, layerSeed);
        const a0 = hash1(i * 4 + 3, layerSeed) * Math.PI * 2;
        const speedM = ringBand < 0.35 ? 2 : 1; // Keplerian faster inner orbit!
        const angle = a0 + phaseRad * cycles * speedM * dir;
        const r = layer.radius * (0.28 + ringBand * 0.72);
        const rx = Math.cos(angle) * r;
        const ry = Math.sin(angle) * r;
        const rz = (hash1(i * 4 + 4, layerSeed) - 0.5) * 4 * (1 - ringBand * 0.5);

        const proj = project3D(cx, cy, rx, ry, rz, tiltRad);
        const tier: 0 | 1 | 2 = ringBand < 0.25 ? 2 : ringBand < 0.6 ? 1 : 0;
        plotBlock(
          proj.sx,
          proj.sy,
          ringBand < 0.22 ? Math.min(2, layer.pixelSize) : 1,
          pickShade(tier, proj.isFront),
          resolveFront(proj.isFront),
          layer.emissive,
        );

        // Inward pulling spacetime streaks
        if (i % 7 === 0) {
          const pullT = (phase01 * cycles + p0) % 1;
          const pr = layer.radius * (1.15 - pullT * 0.85);
          const pa = a0 + pullT * Math.PI * dir;
          const pp = project3D(cx, cy, Math.cos(pa) * pr, Math.sin(pa) * pr, (1 - pullT) * 14, tiltRad);
          plotBlock(
            pp.sx,
            pp.sy,
            1,
            pickShade(pullT > 0.65 ? 2 : 1, pp.isFront),
            resolveFront(pp.isFront),
            layer.emissive,
          );
        }
      }
    } else if (layer.effectType === 'orbital_beam') {
      const halfW = Math.max(3, Math.round(layer.radius * 0.45));
      const beamH = Math.max(24, layer.height);
      const pulse = Math.round(Math.sin(phaseRad * cycles) * 1.5);
      const curW = Math.max(2, halfW + pulse);
      const toFront = layer.depthMode !== 'behind';

      for (let z = 0; z < beamH; z++) {
        for (let dx = -curW; dx <= curW; dx++) {
          const absD = Math.abs(dx);
          const edgeFlicker = hash1(z * 13 + dx * 7 + safeFrame * 29, layerSeed);
          if (absD === curW && edgeFlicker > densNorm * 0.85) continue;
          const tier: 0 | 1 | 2 =
            absD <= Math.max(1, Math.floor(curW * 0.35))
              ? 2
              : absD <= Math.floor(curW * 0.72)
                ? 1
                : 0;
          plotBlock(cx + dx, cy - z, 1, pickShade(tier, true), toFront, layer.emissive);
        }
      }

      // Descending energy bands inside beam
      const bandCount = 3;
      for (let b = 0; b < bandCount; b++) {
        const bt = (phase01 * cycles + b / bandCount) % 1;
        const bz = (1 - bt) * beamH;
        const ringR = curW + 4;
        for (let k = 0; k < 24; k++) {
          const a = (k / 24) * Math.PI * 2;
          const proj = project3D(cx, cy, Math.cos(a) * ringR, Math.sin(a) * ringR, bz, tiltRad);
          plotBlock(
            proj.sx,
            proj.sy,
            1,
            pickShade(2, proj.isFront),
            resolveFront(proj.isFront),
            layer.emissive,
          );
        }
      }
    } else if (layer.effectType === 'shockwave_rings') {
      const waveCount = densNorm > 0.6 ? 3 : 2;
      for (let w = 0; w < waveCount; w++) {
        const t = (phase01 * cycles + w / waveCount) % 1;
        const r = Math.max(4, t * layer.radius);
        const segs = Math.max(28, Math.round(r * 2.2));
        const tier: 0 | 1 | 2 = t < 0.3 ? 2 : t < 0.7 ? 1 : 0;

        for (let i = 0; i < segs; i++) {
          // Slight pixel breakup as wave nears outer dissipation
          if (t > 0.72 && (i + safeFrame) % 2 === 0) continue;
          const a = (i / segs) * Math.PI * 2;
          const proj = project3D(cx, cy, Math.cos(a) * r, Math.sin(a) * r, 0, tiltRad);
          plotBlock(
            proj.sx,
            proj.sy,
            layer.pixelSize,
            pickShade(tier, proj.isFront),
            resolveFront(proj.isFront),
            layer.emissive,
          );
        }
      }
    } else if (layer.effectType === 'firefly_swarm') {
      const count = Math.max(6, Math.round(18 * densNorm));
      for (let i = 0; i < count; i++) {
        const fx = 1 + (i % 2);
        const fy = 1 + ((i + 1) % 2);
        const pA = hash1(i * 6 + 1, layerSeed) * Math.PI * 2;
        const pB = hash1(i * 6 + 2, layerSeed) * Math.PI * 2;
        const rScale = 0.45 + 0.55 * hash1(i * 6 + 3, layerSeed);
        const zBase = (0.15 + 0.7 * hash1(i * 6 + 4, layerSeed)) * layer.height;

        // Draw crisp 3-step fading motion trail + bright firefly head
        for (let tr = 2; tr >= 0; tr--) {
          const trailPhase = phaseRad * cycles * dir - tr * 0.22 * dir;
          const rx = Math.cos(trailPhase * fx + pA) * layer.radius * rScale;
          const ry = Math.sin(trailPhase * fy + pB) * layer.radius * rScale;
          const rz = zBase + Math.sin(trailPhase + pA) * 8;
          const proj = project3D(cx, cy, rx, ry, rz, tiltRad);
          const toFront = resolveFront(proj.isFront);

          const blink = Math.sin(phaseRad * cycles + pA * 2) > -0.45;
          if (tr === 0) {
            plotBlock(
              proj.sx,
              proj.sy,
              blink ? layer.pixelSize : 1,
              pickShade(blink ? 2 : 1, proj.isFront),
              toFront,
              layer.emissive,
            );
          } else if (blink) {
            plotBlock(
              proj.sx,
              proj.sy,
              1,
              pickShade(tr === 1 ? 1 : 0, proj.isFront),
              toFront,
              layer.emissive,
            );
          }
        }
      }
    } else if (layer.effectType === 'falling_leaves') {
      const count = Math.max(8, Math.round(28 * densNorm));
      const driftBias = Math.sin(tiltRad) * 18 * dir;
      for (let i = 0; i < count; i++) {
        const p0 = hash1(i * 7 + 1, layerSeed);
        const a0 = hash1(i * 7 + 2, layerSeed) * Math.PI * 2;
        const rFrac = 0.25 + 0.75 * hash1(i * 7 + 3, layerSeed);
        const t = (phase01 * cycles + p0) % 1;

        const baseX = Math.cos(a0) * layer.radius * rFrac;
        const baseY = Math.sin(a0) * layer.radius * rFrac;
        const flutter = Math.sin((t * 3 + p0) * Math.PI * 2) * 7 * dir;
        const rx = baseX + flutter + (t - 0.5) * driftBias;
        const ry = baseY + Math.cos((t * 2 + p0) * Math.PI * 2) * 4;
        const rz = (1 - t) * layer.height;

        const proj = project3D(cx, cy, rx, ry, rz, 0);
        const toFront = resolveFront(proj.isFront);
        const flip = Math.sin((t * 4 + p0 * 3) * Math.PI * 2) >= 0;
        const leafTier: 0 | 1 | 2 = i % 3 === 0 ? 2 : i % 3 === 1 ? 1 : 0;
        const colMain = pickShade(leafTier, proj.isFront);
        const colTip = pickShade(leafTier === 2 ? 1 : 2, proj.isFront);

        // Crisp 2–3px tumbling pixel leaf silhouette
        plotBlock(proj.sx, proj.sy, 1, colMain, toFront, layer.emissive);
        if (flip) {
          plotBlock(proj.sx + 1, proj.sy, 1, colTip, toFront, layer.emissive);
          if (layer.pixelSize >= 2) {
            plotBlock(proj.sx, proj.sy + 1, 1, colMain, toFront, layer.emissive);
          }
        } else {
          plotBlock(proj.sx + 1, proj.sy + 1, 1, colTip, toFront, layer.emissive);
        }
      }
    } else if (layer.effectType === 'pixel_dissolve') {
      // Disintegrates the active sprite (or fallback crystal monolith) into rising glowing motes,
      // then magnetically reassembles it seamlessly over one loop!
      const t = (phase01 * cycles) % 1;
      const toFront = layer.depthMode !== 'behind';
      const liftH = Math.max(16, layer.height);

      // Compute dissolve amount d in [0..1] (0 = solid intact, 1 = fully teleported)
      let dissolveAmt = 0;
      let isReassembling = false;
      if (t < 0.1) {
        dissolveAmt = 0;
      } else if (t < 0.48) {
        dissolveAmt = (t - 0.1) / 0.38;
      } else if (t < 0.56) {
        dissolveAmt = 1;
      } else if (t < 0.92) {
        dissolveAmt = 1 - (t - 0.56) / 0.36;
        isReassembling = true;
      } else {
        dissolveAmt = 0;
      }

      if (backdropImageData && backdropImageData.width > 0 && backdropImageData.height > 0) {
        const bw = backdropImageData.width;
        const bh = backdropImageData.height;
        const bSrc = backdropImageData.data;
        const ox = Math.round((size - bw) / 2) + layer.offsetX;
        const oy = Math.round((size - bh) / 2) + layer.offsetY;

        let minY = bh;
        let maxY = 0;
        for (let y = 0; y < bh; y++) {
          for (let x = 0; x < bw; x++) {
            if (bSrc[(y * bw + x) * 4 + 3] >= 128) {
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }
        const spanY = Math.max(1, maxY - minY);

        for (let y = 0; y < bh; y++) {
          for (let x = 0; x < bw; x++) {
            const sp = (y * bw + x) * 4;
            if (bSrc[sp + 3] < 128) continue;

            const normY = (y - minY) / spanY;
            const hVal = hash1(x * 73 + y * 197, layerSeed);
            const trigger = (1 - normY) * 0.55 + hVal * 0.42;
            const screenX = ox + x;
            const screenY = oy + y;

            if (dissolveAmt <= trigger - 0.08) {
              plotBlock(
                screenX,
                screenY,
                1,
                [bSrc[sp], bSrc[sp + 1], bSrc[sp + 2]],
                toFront,
                false,
              );
            } else if (dissolveAmt < trigger + 0.04) {
              plotBlock(screenX, screenY, 1, coreRgb, toFront, true);
            } else {
              const localT = Math.min(1, (dissolveAmt - trigger) / 0.42);
              if (localT < 0.92) {
                if (localT > 0.35 && ((x + y) & 1) === 0 && hVal > densNorm) continue;
                const rise = localT * liftH * (0.65 + hVal * 0.55);
                const swirlX =
                  Math.sin(localT * Math.PI * 3 + hVal * 6.28) *
                  (2 + localT * 6) *
                  (isReassembling ? -dir : dir);
                const moteRgb = localT < 0.25 ? coreRgb : localT < 0.65 ? midRgb : outerRgb;
                plotBlock(
                  screenX + swirlX,
                  screenY - rise,
                  localT < 0.45 ? layer.pixelSize : 1,
                  moteRgb,
                  toFront,
                  layer.emissive,
                );
              }
            }
          }
        }
      } else {
        const halfW = 12;
        const halfH = 20;
        for (let dy = -halfH; dy <= halfH; dy++) {
          const rowW = Math.round(halfW * (1 - Math.abs(dy) / (halfH + 1)));
          for (let dx = -rowW; dx <= rowW; dx++) {
            const normY = (dy + halfH) / (halfH * 2);
            const hVal = hash1((dx + 40) * 53 + (dy + 40) * 131, layerSeed);
            const trigger = (1 - normY) * 0.55 + hVal * 0.42;
            const sx = cx + dx;
            const sy = cy - 18 + dy;

            if (dissolveAmt <= trigger - 0.06) {
              const tier: 0 | 1 | 2 = dx < 0 ? 2 : dx > 3 ? 0 : 1;
              plotBlock(sx, sy, 1, pickShade(tier, true), toFront, layer.emissive);
            } else {
              const localT = Math.min(1, (dissolveAmt - trigger) / 0.42);
              if (localT < 0.9) {
                const rise = localT * liftH;
                const swirlX = Math.sin(localT * Math.PI * 3 + hVal * 6.28) * 5 * dir;
                plotBlock(
                  sx + swirlX,
                  sy - rise,
                  1,
                  localT < 0.35 ? coreRgb : midRgb,
                  toFront,
                  layer.emissive,
                );
              }
            }
          }
        }
      }

      if (dissolveAmt > 0.72) {
        const beamAlpha = (dissolveAmt - 0.72) / 0.28;
        const colW = Math.max(1, Math.round(beamAlpha * 3));
        for (let z = 0; z < liftH + 16; z += 2) {
          for (let dx = -colW; dx <= colW; dx++) {
            plotBlock(
              cx + dx,
              cy - z,
              1,
              Math.abs(dx) === 0 ? coreRgb : midRgb,
              toFront,
              true,
            );
          }
        }
      }
    } else if (layer.effectType === 'steam_plume') {
      const puffCount = Math.max(8, Math.round(34 * densNorm));
      const spreadFactor = (layer.spread ?? 45) / 100;
      const windLean = Math.sin(tiltRad) * layer.height * 0.75 * dir;

      for (let i = 0; i < puffCount; i++) {
        const p0 = hash1(i * 5 + 1, layerSeed);
        const a0 = hash1(i * 5 + 2, layerSeed) * Math.PI * 2;
        const rJitter = hash1(i * 5 + 3, layerSeed);
        const t = (phase01 * cycles + p0) % 1;

        const expandR =
          layer.radius * (0.28 + t * (0.65 + spreadFactor * 1.15)) * (0.45 + rJitter * 0.55);
        const billow = Math.sin((t * 2 + p0) * Math.PI * 2) * (2 + t * 5 * spreadFactor);
        const rx = Math.cos(a0) * expandR + windLean * t + billow;
        const ry = Math.sin(a0) * expandR * 0.7;
        const rz = t * layer.height;

        const proj = project3D(cx, cy, rx, ry, rz, 0);
        const toFront = resolveFront(proj.isFront);

        const lifeEnv = Math.sin(t * Math.PI);
        const puffRad =
          layer.pixelSize === 1 && spreadFactor < 0.35
            ? Math.max(1, Math.round(1 + lifeEnv * 1.2))
            : Math.max(1, Math.round((1.2 + layer.pixelSize * 1.1) * (0.45 + lifeEnv * 0.95)));
        const ditherFade = t > 0.65 ? (t - 0.65) / 0.35 : 0;

        for (let dy = -puffRad; dy <= puffRad; dy++) {
          for (let dx = -puffRad; dx <= puffRad; dx++) {
            if (dx * dx + dy * dy > puffRad * puffRad + 0.35) continue;
            if (
              ditherFade > 0 &&
              hash1(
                Math.round(proj.sx + dx) * 37 + Math.round(proj.sy + dy) * 91 + safeFrame * 13,
                layerSeed + i,
              ) <
                ditherFade * 0.85
            ) {
              continue;
            }
            const tier: 0 | 1 | 2 =
              dx + dy < -puffRad * 0.35 && t < 0.55
                ? 2
                : dx + dy > puffRad * 0.45 || t > 0.65
                  ? 0
                  : 1;
            plotBlock(
              proj.sx + dx,
              proj.sy + dy,
              1,
              pickShade(tier, proj.isFront),
              toFront,
              layer.emissive && t < 0.35,
            );
          }
        }
      }
    } else if (layer.effectType === 'fluid_jet') {
      const count = Math.max(16, Math.round(72 * densNorm));
      const grav = ((layer.gravity ?? 68) / 100) * 95;
      const spreadFrac = (layer.spread ?? 35) / 100;
      const aimRad = (layer.tiltDeg * Math.PI) / 180;
      const isFountain360 = Math.abs(layer.tiltDeg) <= 12 && spreadFrac >= 0.5;
      const power = Math.max(12, layer.height);

      for (let i = 0; i < count; i++) {
        const p0 = hash1(i * 6 + 1, layerSeed);
        const jA = hash1(i * 6 + 2, layerSeed);
        const jB = hash1(i * 6 + 3, layerSeed);
        const spdVar = 0.78 + 0.42 * hash1(i * 6 + 4, layerSeed);
        const t = (phase01 * cycles + p0) % 1;

        let rx = 0;
        let ry = 0;
        let rz = 0;

        if (isFountain360) {
          const az = jA * Math.PI * 2 + phaseRad * 0.25 * dir;
          const outSpeed = (layer.radius * (0.45 + 0.65 * jB) * spreadFrac) / 0.85;
          const vz = power * 1.55 * spdVar;
          rx = Math.cos(az) * outSpeed * t;
          ry = Math.sin(az) * outSpeed * t;
          rz = vz * t - 0.5 * grav * 1.8 * t * t;
        } else {
          const coneJitter = (jA - 0.5) * spreadFrac * 1.35;
          const ang = aimRad + coneJitter;
          const vx = Math.sin(ang) * power * 1.15 * spdVar;
          const vz = Math.cos(ang) * power * 1.15 * spdVar;
          const vy = (jB - 0.5) * layer.radius * spreadFrac * 1.1;

          rx = vx * t;
          ry = vy * t;
          rz = vz * t - 0.5 * grav * t * t;
        }

        const floorZ = isFountain360 ? 0 : -Math.max(8, layer.radius * 0.7);
        const hitFloor = rz < floorZ;
        const clampedZ = hitFloor ? floorZ + Math.abs(rz - floorZ) * 0.18 : rz;
        const mistSpread = hitFloor ? (jA - 0.5) * 10 * spreadFrac : 0;

        const proj = project3D(cx, cy, rx + mistSpread, ry, clampedZ, 0);
        const toFront = resolveFront(proj.isFront);
        const tier: 0 | 1 | 2 = hitFloor || t < 0.22 ? 2 : t < 0.68 ? 1 : 0;
        const pxSz = hitFloor ? 1 : t < 0.5 ? layer.pixelSize : 1;

        plotBlock(
          proj.sx,
          proj.sy,
          pxSz,
          pickShade(tier, proj.isFront),
          toFront,
          layer.emissive,
        );

        if ((hitFloor || spreadFrac > 0.35) && i % 3 === 0) {
          plotBlock(
            proj.sx + (jB - 0.5) * 4,
            proj.sy - 1,
            1,
            pickShade(2, proj.isFront),
            toFront,
            layer.emissive,
          );
        }
      }
    } else if (layer.effectType === 'lava_burst') {
      const rockCount = Math.max(3, Math.round(9 * densNorm));
      const grav = ((layer.gravity ?? 78) / 100) * 125;
      const spreadFrac = (layer.spread ?? 55) / 100;

      const bubbleR = Math.max(3, Math.round(4 + Math.sin(phaseRad * cycles * 2) * 2.5));
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const bp = project3D(cx, cy, Math.cos(a) * bubbleR, Math.sin(a) * bubbleR, 0, 0);
        plotBlock(
          bp.sx,
          bp.sy,
          1,
          pickShade(k % 3 === 0 ? 2 : 1, bp.isFront),
          resolveFront(bp.isFront),
          layer.emissive,
        );
      }

      for (let i = 0; i < rockCount; i++) {
        const p0 = hash1(i * 5 + 1, layerSeed);
        const az = hash1(i * 5 + 2, layerSeed) * Math.PI * 2;
        const rSpeed = layer.radius * (0.35 + 0.75 * hash1(i * 5 + 3, layerSeed)) * spreadFrac;
        const vZ = layer.height * (1.25 + 0.65 * hash1(i * 5 + 4, layerSeed));
        const t = (phase01 * cycles + p0) % 1;

        if (t > 0.76) continue;
        const u = t / 0.76;
        const rx = Math.cos(az) * rSpeed * u;
        const ry = Math.sin(az) * rSpeed * u;
        const rz = Math.max(0, vZ * u - 0.5 * grav * u * u);

        const proj = project3D(cx, cy, rx, ry, rz, 0);
        const toFront = resolveFront(proj.isFront);

        const rockSz = Math.min(3, Math.max(2, layer.pixelSize));
        plotBlock(proj.sx, proj.sy, rockSz, pickShade(0, proj.isFront), toFront, layer.emissive);
        plotBlock(
          proj.sx,
          proj.sy - 1,
          Math.max(1, rockSz - 1),
          pickShade(u < 0.45 ? 2 : 1, proj.isFront),
          toFront,
          layer.emissive,
        );

        if (u > 0.08 && u < 0.85) {
          const uPrev = u - 0.09;
          const prevZ = Math.max(0, vZ * uPrev - 0.5 * grav * uPrev * uPrev);
          const tp = project3D(cx, cy, Math.cos(az) * rSpeed * uPrev, Math.sin(az) * rSpeed * uPrev, prevZ, 0);
          plotBlock(tp.sx, tp.sy, 1, pickShade(2, tp.isFront), resolveFront(tp.isFront), layer.emissive);
        }
      }
    } else if (layer.effectType === 'blowing_sand') {
      const count = Math.max(16, Math.round(64 * densNorm));
      const span = Math.max(24, layer.radius * 2);
      const streakLen = Math.max(2, Math.round(3 + ((layer.spread ?? 55) / 100) * 5));

      for (let i = 0; i < count; i++) {
        const p0 = hash1(i * 5 + 1, layerSeed);
        const laneY = (hash1(i * 5 + 2, layerSeed) - 0.5) * layer.radius * 1.7;
        const baseZ = hash1(i * 5 + 3, layerSeed) * layer.height;
        const spdM = hash1(i * 5 + 4, layerSeed) > 0.6 ? 2 : 1;
        const t = (phase01 * cycles * spdM + p0) % 1;

        const travel = (t - 0.5) * span * dir;
        const gustWave = Math.sin((t * 2 + p0) * Math.PI * 2) * 3;
        const rx = travel;
        const ry = laneY + travel * 0.25 * Math.sin(tiltRad) + gustWave;
        const rz = baseZ + Math.sin(t * Math.PI * 2 + p0 * 6) * 2;

        const proj = project3D(cx, cy, rx, ry, rz, 0);
        const toFront = resolveFront(proj.isFront);
        const isStreak = i % 3 === 0;
        const tier: 0 | 1 | 2 = t > 0.2 && t < 0.8 ? (isStreak ? 2 : 1) : 0;

        if (isStreak) {
          for (let s = 0; s < streakLen; s++) {
            plotBlock(
              proj.sx - s * dir,
              proj.sy - Math.round(s * 0.25 * Math.sin(tiltRad)),
              1,
              pickShade(s === 0 ? tier : 0, proj.isFront),
              toFront,
              layer.emissive,
            );
          }
        } else {
          plotBlock(
            proj.sx,
            proj.sy,
            layer.pixelSize,
            pickShade(tier, proj.isFront),
            toFront,
            layer.emissive,
          );
        }
      }
    } else if (layer.effectType === 'quicksand_vortex') {
      const ringCount = Math.max(3, Math.round(5 * densNorm));
      for (let rIdx = 0; rIdx < ringCount; rIdx++) {
        const t = (phase01 * cycles + rIdx / ringCount) % 1;
        const r = Math.max(2, layer.radius * (1 - t));
        const segs = Math.max(18, Math.round(r * 2.1));
        const tier: 0 | 1 | 2 = t > 0.72 ? 0 : t > 0.35 ? 1 : 2;

        for (let s = 0; s < segs; s++) {
          if ((s + rIdx + safeFrame) % 3 === 0) continue;
          const a = (s / segs) * Math.PI * 2 + phaseRad * cycles * dir * (0.5 + t);
          const proj = project3D(cx, cy, Math.cos(a) * r, Math.sin(a) * r, -t * 3, tiltRad);
          plotBlock(
            proj.sx,
            proj.sy,
            layer.pixelSize,
            pickShade(tier, proj.isFront),
            resolveFront(proj.isFront),
            layer.emissive,
          );
        }
      }

      const grains = Math.max(12, Math.round(36 * densNorm));
      for (let g = 0; g < grains; g++) {
        const p0 = hash1(g * 4 + 1, layerSeed);
        const a0 = hash1(g * 4 + 2, layerSeed) * Math.PI * 2;
        const t = (phase01 * cycles + p0) % 1;
        const r = layer.radius * (1 - t);
        const a = a0 + t * Math.PI * 2.5 * dir;
        const proj = project3D(cx, cy, Math.cos(a) * r, Math.sin(a) * r, 0, tiltRad);
        plotBlock(
          proj.sx,
          proj.sy,
          1,
          pickShade(t > 0.65 ? 0 : 2, proj.isFront),
          resolveFront(proj.isFront),
          layer.emissive,
        );
      }
    } else if (layer.effectType === 'void_miasma') {
      const tendrilCount = Math.max(14, Math.round(42 * densNorm));
      const spreadFrac = (layer.spread ?? 75) / 100;

      for (let i = 0; i < tendrilCount; i++) {
        const p0 = hash1(i * 5 + 1, layerSeed);
        const a0 = hash1(i * 5 + 2, layerSeed) * Math.PI * 2;
        const rBase = 0.25 + 0.75 * hash1(i * 5 + 3, layerSeed);
        const t = (phase01 * cycles + p0) % 1;

        const swirlAngle = a0 + t * Math.PI * 1.4 * dir;
        const rad = layer.radius * rBase * (0.45 + t * 0.7 * spreadFrac);
        const rx = Math.cos(swirlAngle) * rad;
        const ry = Math.sin(swirlAngle) * rad;
        const rz = Math.sin(t * Math.PI) * layer.height * (0.4 + 0.6 * hash1(i * 5 + 4, layerSeed));

        const proj = project3D(cx, cy, rx, ry, rz, tiltRad);
        const toFront = resolveFront(proj.isFront);
        const puffR = Math.max(1, Math.round((1.5 + layer.pixelSize * 1.2) * Math.sin(t * Math.PI)));

        for (let dy = -puffR; dy <= puffR; dy++) {
          for (let dx = -puffR; dx <= puffR; dx++) {
            if (dx * dx + dy * dy > puffR * puffR + 0.4) continue;
            if (
              dx * dx + dy * dy >= puffR * puffR - 1 &&
              ((Math.round(proj.sx + dx) + Math.round(proj.sy + dy) + safeFrame) & 1) === 0
            ) {
              continue;
            }
            const isRimWisp = dy === -puffR && dx === 0 && i % 4 === 0;
            const tier: 0 | 1 | 2 = isRimWisp ? 2 : dy < 0 ? 1 : 0;
            plotBlock(
              proj.sx + dx,
              proj.sy + dy,
              1,
              pickShade(tier, proj.isFront),
              toFront,
              isRimWisp || layer.emissive,
            );
          }
        }
      }
    } else if (layer.effectType === 'jet_thruster') {
      const coneLen = Math.max(14, layer.height);
      const baseHalfW = Math.max(2, Math.round(layer.radius * 0.5));
      const spreadFrac = (layer.spread ?? 36) / 100;
      const aimRad = (layer.tiltDeg * Math.PI) / 180;
      const dirX = Math.sin(aimRad);
      const dirY = -Math.cos(aimRad);
      const perpX = -dirY;
      const perpY = dirX;
      const toFront = layer.depthMode !== 'behind';
      const flickerLen = coneLen * (0.86 + 0.14 * Math.sin(phaseRad * cycles * 2 + safeFrame));

      for (let d = 0; d <= Math.round(flickerLen); d++) {
        const u = d / Math.max(1, flickerLen);
        const shockPulse = Math.sin(u * Math.PI * 6 - phaseRad * cycles * 2) * 0.16;
        const halfW = Math.max(
          0,
          Math.round(baseHalfW * (1 - u * (0.82 - spreadFrac * 0.45) + shockPulse)),
        );

        for (let w = -halfW; w <= halfW; w++) {
          const absW = Math.abs(w);
          const jitter = hash1(d * 19 + w * 31 + safeFrame * 43, layerSeed);
          if (u > 0.72 && jitter > densNorm * (1 - (u - 0.72) * 2.2)) continue;

          const isShockDiamond =
            absW <= Math.max(1, Math.floor(halfW * 0.45)) &&
            (u < 0.25 || Math.sin(u * Math.PI * 5 - phaseRad * cycles * 2) > 0.55);
          const tier: 0 | 1 | 2 = isShockDiamond ? 2 : absW <= Math.ceil(halfW * 0.62) ? 1 : 0;

          const px = cx + dirX * d + perpX * w;
          const py = cy + dirY * d + perpY * w;
          plotBlock(px, py, 1, pickShade(tier, true), toFront, layer.emissive);
        }
      }

      const sparkCount = Math.max(4, Math.round(14 * densNorm));
      for (let s = 0; s < sparkCount; s++) {
        const p0 = hash1(s * 4 + 1, layerSeed);
        const wOff = (hash1(s * 4 + 2, layerSeed) - 0.5) * baseHalfW * (1.2 + spreadFrac * 2);
        const t = (phase01 * cycles * 2 + p0) % 1;
        const dist = t * coneLen * 1.25;
        plotBlock(
          cx + dirX * dist + perpX * wOff * t,
          cy + dirY * dist + perpY * wOff * t,
          1,
          pickShade(t < 0.4 ? 2 : 1, true),
          toFront,
          layer.emissive,
        );
      }
    } else if (layer.effectType === 'jump_jet_dust') {
      const cloudCount = Math.max(12, Math.round(32 * densNorm));
      const spreadFrac = (layer.spread ?? 80) / 100;

      for (let i = 0; i < cloudCount; i++) {
        const p0 = hash1(i * 5 + 1, layerSeed);
        const a0 = (i / cloudCount) * Math.PI * 2 + hash1(i * 5 + 2, layerSeed) * 0.35;
        const t = (phase01 * cycles + p0) % 1;

        const easeOut = 1 - (1 - t) * (1 - t);
        const r = 4 + layer.radius * easeOut * (0.65 + 0.45 * spreadFrac);
        const rx = Math.cos(a0) * r;
        const ry = Math.sin(a0) * r;
        const rz = Math.sin(t * Math.PI) * layer.height * (0.45 + 0.55 * hash1(i * 5 + 3, layerSeed));

        const proj = project3D(cx, cy, rx, ry, rz, tiltRad);
        const toFront = resolveFront(proj.isFront);
        const puffR = Math.max(
          1,
          Math.round((1 + layer.pixelSize) * (1 - t * 0.55) * Math.sin(t * Math.PI * 0.85 + 0.25)),
        );

        for (let dy = -puffR; dy <= puffR; dy++) {
          for (let dx = -puffR; dx <= puffR; dx++) {
            if (dx * dx + dy * dy > puffR * puffR + 0.4) continue;
            if (t > 0.65 && ((Math.round(proj.sx + dx) + Math.round(proj.sy + dy)) & 1) === 0) continue;
            const tier: 0 | 1 | 2 = dy < 0 && t < 0.5 ? 2 : dy > 0 || t > 0.6 ? 0 : 1;
            plotBlock(proj.sx + dx, proj.sy + dy, 1, pickShade(tier, proj.isFront), toFront, layer.emissive);
          }
        }
      }

      const pebbles = Math.max(6, Math.round(18 * densNorm));
      for (let k = 0; k < pebbles; k++) {
        const p0 = hash1(k * 6 + 11, layerSeed);
        const a = hash1(k * 6 + 12, layerSeed) * Math.PI * 2;
        const t = (phase01 * cycles + p0) % 1;
        const r = 6 + layer.radius * 0.95 * t;
        const rz = Math.max(0, layer.height * 1.45 * t - 0.5 * layer.height * 2.9 * t * t);
        const proj = project3D(cx, cy, Math.cos(a) * r, Math.sin(a) * r, rz, tiltRad);
        plotBlock(
          proj.sx,
          proj.sy,
          1,
          pickShade(0, proj.isFront),
          resolveFront(proj.isFront),
          false,
        );
      }
    } else if (layer.effectType === 'glow_cap_spores') {
      const count = Math.max(16, Math.round(52 * densNorm));
      const burstMode = (layer.spread ?? 68) >= 35;

      for (let i = 0; i < count; i++) {
        const a0 = hash1(i * 5 + 1, layerSeed) * Math.PI * 2;
        const p0 = hash1(i * 5 + 2, layerSeed);
        const rMax = 0.25 + 0.75 * hash1(i * 5 + 3, layerSeed);
        const clusteredPhase = burstMode
          ? (Math.floor(i % 2) * 0.5 + p0 * 0.18) % 1
          : p0;
        const t = (phase01 * cycles + clusteredPhase) % 1;

        const expand = burstMode ? Math.pow(t, 0.55) : 0.4 + 0.6 * rMax;
        const drift = Math.sin((t * 2 + p0) * Math.PI * 2) * 4 * dir;
        const r = layer.radius * rMax * expand;
        const rx = Math.cos(a0) * r + drift;
        const ry = Math.sin(a0) * r;
        const rz = t * layer.height * (0.6 + 0.4 * hash1(i * 5 + 4, layerSeed));

        const proj = project3D(cx, cy, rx, ry, rz, tiltRad);
        const toFront = resolveFront(proj.isFront);
        const twinkle = Math.sin((t * 3 + p0) * Math.PI * 2) > -0.1;
        const tier: 0 | 1 | 2 = t < 0.25 || twinkle ? 2 : t < 0.7 ? 1 : 0;

        plotBlock(
          proj.sx,
          proj.sy,
          t < 0.3 && burstMode ? Math.min(2, layer.pixelSize + 1) : layer.pixelSize,
          pickShade(tier, proj.isFront),
          toFront,
          layer.emissive,
        );
      }
    } else if (layer.effectType === 'tiny_birds') {
      const birdCount = Math.max(3, Math.round(9 * densNorm));
      for (let i = 0; i < birdCount; i++) {
        const pA = hash1(i * 6 + 1, layerSeed) * Math.PI * 2;
        const pB = hash1(i * 6 + 2, layerSeed) * Math.PI * 2;
        const rScale = 0.55 + 0.45 * hash1(i * 6 + 3, layerSeed);
        const zBase = (0.35 + 0.55 * hash1(i * 6 + 4, layerSeed)) * layer.height;
        const figX = 1 + (i % 2);
        const figY = 1;

        const ang = phaseRad * cycles * dir + pA;
        const rx = Math.cos(ang * figX) * layer.radius * rScale;
        const ry = Math.sin(ang * figY + pB) * layer.radius * rScale;
        const rz = zBase + Math.sin(ang * 2 + pB) * 6;

        const proj = project3D(cx, cy, rx, ry, rz, tiltRad);
        const toFront = resolveFront(proj.isFront);
        const colBody = pickShade(0, proj.isFront);
        const colWing = pickShade(1, proj.isFront);

        const flapStep = (safeFrame + i * 2) % 4;
        const wingDy = flapStep === 0 ? -1 : flapStep === 2 ? 1 : 0;

        plotBlock(proj.sx, proj.sy, 1, colBody, toFront, layer.emissive);
        plotBlock(proj.sx - 1, proj.sy + wingDy, 1, colWing, toFront, layer.emissive);
        plotBlock(proj.sx + 1, proj.sy + wingDy, 1, colWing, toFront, layer.emissive);
        if (layer.pixelSize >= 2) {
          plotBlock(proj.sx - 2, proj.sy + wingDy, 1, colBody, toFront, layer.emissive);
          plotBlock(proj.sx + 2, proj.sy + wingDy, 1, colBody, toFront, layer.emissive);
        }
      }
    } else if (layer.effectType === 'bug_swarm') {
      const bugCount = Math.max(6, Math.round(22 * densNorm));
      for (let i = 0; i < bugCount; i++) {
        const fx = 1 + (i % 3);
        const fy = 1 + ((i + 1) % 2);
        const fz = 1 + ((i + 2) % 3);
        const pA = hash1(i * 5 + 1, layerSeed) * Math.PI * 2;
        const pB = hash1(i * 5 + 2, layerSeed) * Math.PI * 2;
        const rScale = 0.25 + 0.75 * hash1(i * 5 + 3, layerSeed);
        const zCenter = (0.2 + 0.65 * hash1(i * 5 + 4, layerSeed)) * layer.height;

        const baseAng = phaseRad * cycles * dir;
        const dartJitterX = (hash1(i * 31 + safeFrame * 7, layerSeed) - 0.5) * 3;
        const dartJitterY = (hash1(i * 31 + safeFrame * 11, layerSeed) - 0.5) * 2;

        const rx = Math.cos(baseAng * fx + pA) * layer.radius * rScale + dartJitterX;
        const ry = Math.sin(baseAng * fy + pB) * layer.radius * rScale + dartJitterY;
        const rz = zCenter + Math.sin(baseAng * fz + pA) * (layer.height * 0.28);

        const proj = project3D(cx, cy, rx, ry, rz, tiltRad);
        const toFront = resolveFront(proj.isFront);
        const wingFlash = ((safeFrame + i) % 3) === 0;

        plotBlock(
          proj.sx,
          proj.sy,
          layer.pixelSize,
          pickShade(wingFlash ? 2 : 1, proj.isFront),
          toFront,
          layer.emissive,
        );
        if (wingFlash) {
          plotBlock(
            proj.sx + (i % 2 === 0 ? 1 : -1),
            proj.sy - 1,
            1,
            pickShade(2, proj.isFront),
            toFront,
            layer.emissive,
          );
        }
      }
    } else if (layer.effectType === 'detailed_flame') {
      const baseHalfW = Math.max(3, Math.round(layer.radius * 0.55));
      const flameH = Math.max(10, layer.height);
      const leanX = Math.sin(tiltRad) * 0.45 * dir;
      const toFront = layer.depthMode !== 'behind';
      const flickerScale = 0.88 + 0.14 * Math.sin(phaseRad * cycles * 2) + 0.08 * Math.cos(phaseRad * 3);
      const curH = Math.max(8, Math.round(flameH * flickerScale));

      for (let z = 0; z <= curH; z++) {
        const u = z / Math.max(1, curH);
        const sway =
          Math.sin(phaseRad * cycles * 2 - u * 4.5) * (1.2 + u * 2.8) + z * leanX;
        const bulb = Math.sin(Math.pow(u, 0.72) * Math.PI);
        const halfW = Math.max(
          0,
          Math.round(baseHalfW * bulb * (0.9 + 0.2 * Math.sin(u * 9 - phaseRad * cycles))),
        );

        for (let dx = -halfW; dx <= halfW; dx++) {
          const distNorm = halfW > 0 ? Math.abs(dx) / halfW : 0;
          if (u > 0.72) {
            const lickNoise = hash1(z * 17 + dx * 29 + safeFrame * 53, layerSeed);
            if (lickNoise > densNorm * (1.15 - u)) continue;
          }

          const heat = (1 - u * 0.78) * (1 - distNorm * 0.65);
          const tier: 0 | 1 | 2 = heat > 0.58 ? 2 : heat > 0.28 ? 1 : 0;
          plotBlock(cx + sway + dx, cy - z, 1, pickShade(tier, true), toFront, layer.emissive);
        }
      }

      const sparkCount = Math.max(3, Math.round(10 * densNorm));
      for (let s = 0; s < sparkCount; s++) {
        const p0 = hash1(s * 5 + 1, layerSeed);
        const t = (phase01 * cycles + p0) % 1;
        const sx =
          cx +
          Math.sin((t * 2 + p0) * Math.PI * 2) * (baseHalfW * 0.9) +
          t * flameH * leanX;
        const sy = cy - flameH * (0.45 + t * 1.15);
        plotBlock(
          sx,
          sy,
          1,
          pickShade(t < 0.45 ? 2 : 1, true),
          toFront,
          layer.emissive,
        );
      }
    }
  }

  // Build combined standalone image (back first, then front over back) + pixel counts
  let backPixelCount = 0;
  let frontPixelCount = 0;
  for (let i = 0; i < size * size; i++) {
    const p = i * 4;
    const hasB = bData[p + 3] >= 128;
    const hasF = fData[p + 3] >= 128;
    if (hasB) backPixelCount++;
    if (hasF) frontPixelCount++;

    if (hasF) {
      cData[p] = fData[p];
      cData[p + 1] = fData[p + 1];
      cData[p + 2] = fData[p + 2];
      cData[p + 3] = 255;
    } else if (hasB) {
      cData[p] = bData[p];
      cData[p + 1] = bData[p + 1];
      cData[p + 2] = bData[p + 2];
      cData[p + 3] = 255;
    }
  }

  const light = lightActive && lightWeightSum > 0
    ? {
        active: true,
        x: lightXSum / lightWeightSum,
        y: lightYSum / lightWeightSum,
        z: lightZSum / lightWeightSum,
        rgb: [
          Math.min(255, Math.round(lightRSum / lightWeightSum)),
          Math.min(255, Math.round(lightGSum / lightWeightSum)),
          Math.min(255, Math.round(lightBSum / lightWeightSum)),
        ] as [number, number, number],
        intensity: lightMaxIntensity,
        radius: lightMaxRadius,
      }
    : {
        active: false,
        x: sys.anchorX,
        y: sys.anchorY,
        z: 24,
        rgb: [255, 255, 255] as [number, number, number],
        intensity: 0,
        radius: 64,
      };

  return {
    backImageData: backImg,
    frontImageData: frontImg,
    combinedImageData: combinedImg,
    emissionImageData: emissionImg,
    light,
    frontPixelCount,
    backPixelCount,
  };
}

/**
 * Renders all frames of a 3D depth-aware particle system.
 */
export function renderAllParticleFrames(
  sys: ParticleSystemConfig,
  backdropImageData?: ImageData | null,
): RenderedParticleFrame[] {
  const frames: RenderedParticleFrame[] = [];
  for (let f = 0; f < sys.frameCount; f++) {
    frames.push(renderParticleFrame(sys, f, backdropImageData));
  }
  return frames;
}

/**
 * Builds a horizontal sprite strip canvas for 'front' | 'back' | 'combined' | 'emission'.
 */
export function buildParticleStripCanvas(
  sys: ParticleSystemConfig,
  frames: RenderedParticleFrame[],
  channel: 'front' | 'back' | 'combined' | 'emission',
): HTMLCanvasElement {
  const size = sys.canvasSize;
  const canvas = document.createElement('canvas');
  canvas.width = size * frames.length;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  frames.forEach((f, i) => {
    const img =
      channel === 'front'
        ? f.frontImageData
        : channel === 'back'
          ? f.backImageData
          : channel === 'emission'
            ? f.emissionImageData
            : f.combinedImageData;
    ctx.putImageData(img, i * size, 0);
  });
  return canvas;
}
