/**
 * theme.ts — toutes les couleurs et tailles de l'appli. Change ici, tout suit.
 * Style : rétro néon (robots cyan / jaune / bleu, aliens rouge / violet / orange, boss doré).
 */
export const colors = {
  bg: '#0A0716',
  panel: '#150F2B',
  panelBorder: '#3A2A6B',
  text: '#F3EEFF',
  textDim: '#9A8FC4',
  accent: '#3DF2C3', // robots / actions
  danger: '#FF4D6D', // aliens / baisses
  warn: '#FFC24B', // boss / données périmées
  up: '#3DF2C3',
  down: '#FF4D6D',
  button: '#3DF2C3',
  buttonText: '#0B0E1A',
  buttonDisabled: '#3A3358',
  lane: '#110C24',
  laneAlt: '#150F2D',
  overlay: 'rgba(5, 6, 15, 0.82)',
  cooldownMask: 'rgba(5, 6, 15, 0.7)',
  selected: '#FFFFFF',
  selectedBg: '#1E1542',
  mineRow: 'rgba(255, 194, 75, 0.15)', // ma ligne au classement
  switchTrackOff: '#39405E',

  // identité rétro (néon sur violet nuit)
  buttonEdge: '#16856A', // « tranche » 3D des boutons rétro
  warnEdge: '#9A6A10',
  ghostEdge: '#241A45',
  magenta: '#FF4DD8', // titres, combos, accents arcade
  magentaDim: '#7A2A6B',
  gold: '#FFD84B', // 1re place, record
  silver: '#C9D3F2', // 2e place
  bronze: '#E08A4B', // 3e place
  scanline: 'rgba(0, 0, 0, 0.16)', // lignes CRT, très discrètes
  glowCyan: 'rgba(61, 242, 195, 0.55)',
  glowMagenta: 'rgba(255, 77, 216, 0.55)',
  hitFlash: '#FFFFFF',
  ghost: '#3DF2C3', // cases libres quand on a choisi un robot
  ghostBad: '#FF4D6D',
  comboText: '#FF4DD8',
  popupText: '#FFFFFF',

  // grille
  gridLine: '#3A2A6B',
  baseLine: '#FF4D6D', // ligne de défense (x = 0)
  spawnZone: '#241046',

  // robots
  generator: '#FFD84B',
  laser: '#3DF2C3',
  shield: '#5AA8FF',
  robotBody: '#0F0A22',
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

/** Police pixel (Press Start 2P, licence OFL : assets/fonts/OFL-PressStart2P.txt), chargée dans app/_layout.tsx. */
export const fonts = { pixel: 'PressStart2P' } as const

/** Échelle d'espacement (multiples de 4). */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const

export const sizes = {
  radius: 10,
  pad: 12,
  gap: 10,
  font: { xs: 11, sm: 13, md: 15, lg: 20, xl: 28, xxl: 40 },
  /** Tailles de la police pixel (large : 1 caractère = 1 em). */
  pixel: { xs: 8, sm: 10, md: 12, lg: 16, xl: 22, xxl: 30, logo: 34 },
  /** Effet écran cathodique : espacement et épaisseur des lignes. */
  scanline: { gap: 3, width: 1 },
  /** Lueur des titres (textShadow). */
  glowRadius: 8,
  border: 2,
  /** Épaisseur de la « tranche » 3D des boutons. */
  edge: 4,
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
    /** « Game feel » : tous les réglages des effets (60 fps : pools fixes, aucun objet créé par frame). */
    fx: {
      flashMs: 90, // éclair blanc quand une cible encaisse
      flashRetriggerMs: 190, // les lasers touchent chaque tick : on limite à un éclair toutes les ~190 ms
      popInMs: 260, // apparition d'un robot (rebond)
      popOvershoot: 1.7,
      particlePool: 128,
      killParticles: 10,
      bossParticles: 44,
      placeParticles: 7,
      victoryParticles: 40,
      particleLifeMs: 560,
      particleSpeed: 2.8, // cases par seconde
      particleGravity: 4.2, // cases par seconde²
      particleRadius: 2.6, // px
      ringPool: 28,
      popupPool: 20,
      popupMs: 850,
      popupRise: 0.9, // cases
      popupFont: 15,
      comboWindowMs: 2600, // une série continue si on élimine un alien dans ce délai
      comboMinShow: 2,
      comboBannerFont: 26,
      comboPopMs: 260,
      shakeRobotLost: { amp: 4, ms: 240 },
      shakeBossSpawn: { amp: 7, ms: 600 },
      shakeBossKill: { amp: 11, ms: 800 },
      shakeDefeat: { amp: 9, ms: 700 },
      idleBobCells: 0.018,
      idleBobMs: 1100,
      recoilCells: 0.07,
      recoilMs: 150,
      muzzleRadius: 0.1, // cases
      speedLines: 3,
      flapHz: 9, // battement d'ailes du Volant
      flapAmount: 0.22,
      bossAuraAlpha: 0.35,
      ghostAlpha: 0.2,
      ghostPulseMs: 700,
    },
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
