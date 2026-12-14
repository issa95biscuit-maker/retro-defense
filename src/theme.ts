/**
 * theme.ts — toutes les couleurs et tailles de l'appli. Change ici, tout suit.
 * Style : rétro néon (robots cyan / jaune / bleu, aliens rouge / violet / orange, boss doré).
 */
export const colors = {
  bg: '#0B0E1A',
  panel: '#151A2E',
  panelBorder: '#2A3358',
  text: '#E8ECFF',
  textDim: '#8A93B8',
  accent: '#3DF2C3', // robots / actions
  danger: '#FF4D6D', // aliens / baisses
  warn: '#FFC24B', // boss / données périmées
  up: '#3DF2C3',
  down: '#FF4D6D',
  button: '#3DF2C3',
  buttonText: '#0B0E1A',
  buttonDisabled: '#39405E',
  lane: '#12172A',
  laneAlt: '#161C33',
  overlay: 'rgba(5, 6, 15, 0.82)',
  cooldownMask: 'rgba(5, 6, 15, 0.7)',
  selected: '#FFFFFF',
  mineRow: 'rgba(255, 194, 75, 0.15)', // ma ligne au classement
  switchTrackOff: '#39405E',

  // grille
  gridLine: '#2A3358',
  baseLine: '#FF4D6D', // ligne de défense (x = 0)
  spawnZone: '#1A1030',

  // robots
  generator: '#FFD84B',
  laser: '#3DF2C3',
  shield: '#5AA8FF',
  robotBody: '#0F1426',
  laserBeam: '#7CFFE0',

  // aliens
  fast: '#FF4D6D',
  tank: '#B25BFF',
  flyer: '#FF8A3D',
  boss: '#FFC24B',
  alienBody: '#1A0C1E',
  alienEye: '#FFFFFF',

  // barres de vie
  hpBack: '#05060F',
  hpRobot: '#3DF2C3',
  hpAlien: '#FF4D6D',

  // effets
  explosion: '#FFC24B',

  // cockpit
  cockpitSky: '#05060F',
  cockpitSkyLow: '#140A2A',
  cockpitGround: '#070A16',
  cockpitGrid: '#3DF2C3',
  cockpitHorizon: '#FF4DD8',
  cockpitStar: '#E8ECFF',
  cockpitDash: '#151A2E',
  cockpitDashLine: '#3DF2C3',
  crosshair: '#FFFFFF',
} as const

export const sizes = {
  radius: 10,
  pad: 12,
  gap: 10,
  font: { xs: 11, sm: 13, md: 15, lg: 20, xl: 28, xxl: 40 },
  buttonHeight: 48,

  /** Écran de jeu (paysage). */
  game: {
    topBarHeight: 44,
    hudWidth: 132,
    paletteItemHeight: 64,
    smallButtonHeight: 34,
    smallButtonMinWidth: 56,
    /** Marge à droite de la grille (en cases) pour voir les aliens arriver (spawn à x = 9,5). */
    spawnMarginCells: 0.75,
    gridLineWidth: 1,
    baseLineWidth: 3,
    /** Échelle des formes (1 = une case). */
    robotScale: 1,
    alienScale: 0.9,
    bossScale: 1.7,
    /** Les Volants sont dessinés plus haut dans la case (fraction de case). */
    flyerLift: 0.18,
    strokeWidth: 2,
    hpBarHeight: 4,
    hpBarWidth: 0.7, // fraction de case
    hpBarOffset: 0.44, // fraction de case au-dessus du centre
    beamWidth: 3,
    beamGlowWidth: 9,
    beamGlowAlpha: 0.25,
    fillAlpha: 0.35,
    explosionMaxRadius: 0.55, // fraction de case
    explosionDurationMs: 380,
    explosionPool: 24,
    bossFontSize: 12,
    longPressMs: 380,
    toastMs: 1400,
    bannerMs: 2200,
    endDelayMs: 1300,
    /** Durée max d'une frame pour le pas de simulation (après une mise en arrière-plan). */
    maxFrameMs: 250,
  },

  /** Mode Cockpit. */
  cockpit: {
    gridVerticalLines: 14,
    gridHorizontalLines: 10,
    gridScrollPerSec: 0.9,
    gridLineWidth: 1.5,
    horizonLineWidth: 2,
    stars: 60,
    starRadius: 1.2,
    strokeWidth: 2,
    dashHeight: 0.16, // fraction de la hauteur
    crosshairSize: 18,
    crosshairMs: 220,
    hudFont: 18,
  },
} as const
