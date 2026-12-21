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

  // scène 3D : ciel, horizon, sol, lumière
  skyTop: '#05030D',
  skyMid: '#1B0B3A',
  skyHorizon: '#7A1F6E',
  sun: '#FF8A3D',
  sunTop: '#FFD84B',
  mountain: '#140A2E',
  mountainEdge: '#FF4DD8',
  floor: '#0B0620',
  floorGrid: '#7A2AB8',
  fog: '#0A0716',
  sideShade: '#000000', // faces latérales (à l'opposé de la lumière)
  light: '#FFFFFF', // dégradé de la lumière principale (haut gauche)
  specular: '#FFFFFF',
  saucerHull: '#3A1A10',
  saucerGlass: '#9FF7FF',
  crt: '#000000',
  crtLine: '#E8FFFF',
  glitchA: '#FF4D6D',
  glitchB: '#3DF2C3',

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

export type ColorKey = keyof typeof colors

/**
 * Palette du mode daltonien (inspirée d'Okabe-Ito, contrastée sur fond nuit) :
 * - hausse / OK / PV robots : bleu ciel (#56B4E9)
 * - baisse / danger / ligne de base / PV aliens : orange ambre (#E69F00)
 * - aliens bien séparés sans rouge/vert : Rapide orange (#E69F00), Tank bleu ciel (#56B4E9),
 *   Volant rose vif (#FF77E9), Boss jaune clair (#F0E442).
 * Affichage seul : aucun impact sur le moteur ni le score.
 */
export const colorblindOverrides: Partial<Record<ColorKey, string>> = {
  up: '#56B4E9',
  down: '#E69F00',
  danger: '#E69F00',
  ghost: '#56B4E9',
  ghostBad: '#E69F00',
  baseLine: '#E69F00',
  hpRobot: '#56B4E9',
  hpAlien: '#E69F00',
  fast: '#E69F00',
  tank: '#56B4E9',
  flyer: '#FF77E9',
  boss: '#F0E442',
}

/** Retourne la couleur active selon le mode daltonien (sans allocation). */
export function themeColor(key: ColorKey, colorblind: boolean): string {
  return colorblind ? (colorblindOverrides[key] ?? colors[key]) : colors[key]
}

/** Facteur de taille de police réglable dans Réglages (accessibilité, affichage seul : aucun impact sur le score). */
export const textScale = { normal: 1, large: 1.2 } as const
export type TextSize = keyof typeof textScale

/** Retourne la taille de police mise à l'échelle (arrondie au pixel entier). */
export function scaledFont(base: number, size: TextSize): number {
  return Math.round(base * textScale[size])
}

/** Police pixel (Press Start 2P, licence OFL : assets/fonts/OFL-PressStart2P.txt), chargée dans app/_layout.tsx. */
export const fonts = { pixel: 'PressStart2P' } as const

/** Échelle d'espacement (multiples de 4). */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const

export const sizes = {
  /** Logo 3D extrudé de l'accueil (Reanimated). */
  logo3d: {
    revealMs: 1100,
    swayMs: 2400,
    swayDeg: 7,
    tiltDeg: 10,
    perspective: 600,
    layersHigh: 6,
    layersLow: 2,
    stepPx: 1.2,
    parallaxPx: 10,
  },
  /** Micro-interactions 3D de l'interface. */
  ui3d: { pressTiltDeg: 10, perspective: 500, flipMs: 420, flipStaggerMs: 70, rowStaggerMs: 40, rowStaggerMax: 12 },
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
    topBarHeight: 48,
    hudWidth: 132,
    paletteItemHeight: 64,
    /** Pictogramme du robot dans la palette (px), dessiné avec les mêmes formes que sur la grille. */
    paletteIconSize: 22,
    // palette : bouton qui brille quand un robot redevient posable, bouton estompé si l'énergie manque (visuel seul)
    paletteReadyFlashMs: 450,
    paletteReadyFlashAlpha: 0.35,
    paletteNotReadyOpacity: 0.6,
    // retour visuel quand l'énergie manque : jauge d'avancement + secousse/éclair de refus (visuel seul)
    paletteEnergyBarHeight: 3,
    paletteDenyShakePx: 5,
    paletteDenyShakeMs: 240,
    paletteDenyFlashMs: 320,
    paletteDenyFlashAlpha: 0.28,
    /** Lisibilité de la palette (passe 7) : nom du robot en police système grasse (la police pixel à 11 px
     *  ne tient pas dans les 132 px : « GÉNÉRATEUR » = 10 em), coût / bonus / aide à 13 px. */
    paletteNameFont: 12,
    paletteNameLetterSpacing: 0.5,
    paletteTextFont: 13,
    hudHelpFont: 13,
    /** Petits boutons du jeu : 40 px visibles + 6 px de zone tactile autour = 52 dp (≥ 48 conseillés). */
    smallButtonHeight: 40,
    smallButtonHitSlop: 6,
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
    /** Plateau en perspective (caméra basse) et volumes. */
    view: {
      topScale: 0.78, // fond du plateau = 78 % de l'avant
      horizonFrac: 0.16,
      bottomPadCells: 0.22,
      standLift: 0.1, // les entités se tiennent au-dessus du sol (cases)
      fogAlpha: 0.07, // brouillard cumulé par couloir (Haute)
      extrudeX: 0.05, // profondeur des faces latérales (cases), à l'opposé de la lumière
      extrudeY: 0.045,
      layersHigh: 3,
      layersLow: 1,
      sideAlpha: 0.5,
      lightAlpha: 0.32,
      specularAlpha: 0.75,
      specularRadius: 0.035, // fraction de l'échelle de l'entité
      glowSigma: 3.5, // flou du halo laser (Haute)
      horizonLines: 9,
      horizonVLines: 22,
      horizonScrollPerSec: 0.35,
      sunRadiusFrac: 0.11,
      mountainSwayPx: 6,
      lowParticleFactor: 0.4,
    },
    /** Caméra cinématique : zooms en % et durées en ms (voir docs/DIRECTION_ARTISTIQUE.md). */
    camera: {
      wave: { zoom: 1.05, inMs: 320, holdMs: 180, outMs: 400 },
      boss: { zoom: 1.22, inMs: 450, holdMs: 350, outMs: 700 },
      victory: { zoom: 0.94, inMs: 1200, holdMs: 0, outMs: 0 },
      victoryTiltDeg: 2.5,
      victorySwayMs: 520,
      crtMs: 900,
    },
    /** Soucoupe 3D du boss. */
    saucer: { spinPerSec: 1.1, tiltDeg: 22, segments: 16, focal: 3.2, wireAlpha: 0.9, backWireAlpha: 0.22 },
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
      recycleParticles: 6, // étincelles à la couleur du robot quand on le recycle
      producedPopupFont: 12, // « +25 » doré au-dessus d'un générateur qui produit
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
      // alerte d'arrivée (bord droit du couloir, ~2 s avant l'apparition d'un alien ; visuel seul)
      arrivalAlpha: 0.95,
      arrivalBlinkMs: 320,
      arrivalStrokePx: 3,
      // alerte « base menacée » (bord gauche du couloir quand un alien est à moins de 2 cases ; visuel seul)
      threatCells: 2,
      threatAlpha: 0.9,
      threatBlinkMs: 220,
      threatBandCells: 0.45,
      threatLineMul: 2.5,
      // retour visuel d'appui long (recyclage) : s'affiche après un court délai anti-tap, visuel seul
      recycleHoldDelayMs: 90,
      recycleHoldAlpha: 0.42,
      recycleBarWidth: 0.78, // fraction de case
      recycleBarHeight: 5,
      recycleBarOffset: 0.56, // fraction de case au-dessus du centre
      recycleShakeCells: 0.022,
      // barre de PV arcade du boss Rug Mothership en haut du ciel (visuel seul, 60 fps sans allocation)
      bossBarWidthFrac: 0.42,
      bossBarMinWidth: 168,
      bossBarMaxFrac: 0.56,
      bossBarHeight: 10,
      bossBarFont: 11,
      bossBarTrailPerSec: 0.35, // vitesse de rattrapage de la traînée de dégâts (fraction de barre / s)
      bossBarFlashMs: 140,
      // jauge de charge en direct sur les générateurs (visuel seul, 60 fps sans allocation)
      genBarWidth: 0.56, // fraction de case
      genBarHeight: 3,
      genBarOffset: 0.34, // fraction de case sous le centre du robot (au pied du générateur)
      genSurgeStart: 0.85, // au-delà de 85 % de charge, le cœur et la jauge pulsent juste avant le +25 ⚡
      genSurgePulseMs: 180,
      // fissures et usure visuelle progressive sur les boucliers (visuel seul, 60 fps sans allocation)
      shieldWearStage1: 0.66, // sous 66 % de PV : premières fissures visibles
      shieldWearStage2: 0.33, // sous 33 % de PV : fissures profondes + pulsation d'alerte critique
      shieldCriticalPulseMs: 260,
      // verrouillage de cible et chauffe en direct sur les lasers (visuel seul, 60 fps sans allocation)
      laserHeatUpPerSec: 0.55, // montée 0 -> 1 en ~1,8 s de tir continu
      laserCoolPerSec: 0.45, // refroidissement progressif dès que le couloir est libre
      laserOverheatStart: 0.75, // au-delà de 75 %, canon et jauge pulsent en pleine cadence
      laserOverheatPulseMs: 160,
      laserBarWidth: 0.56, // fraction de case (symétrique avec la jauge des générateurs)
      laserBarHeight: 3,
      laserBarOffset: 0.34, // fraction de case sous le centre du robot
      laserReticleScale: 0.42, // rayon du réticule de verrouillage en fraction de case
      // impulsions d'énergie le long du faisceau laser et étoile d'impact (visuel seul, 60 fps sans allocation)
      beamPulsePeriodMs: 260, // durée d'un aller d'impulsion du canon jusqu'à la cible
      beamPulseCount: 2, // nombre d'impulsions lumineuses par faisceau (1 en qualité réduite)
      beamPulseLengthFrac: 0.14, // longueur d'une impulsion en fraction du faisceau
      beamImpactStarScale: 0.19, // rayon de l'étoile d'impact sur la cible en fraction de case
      // signature visuelle des aliens Volants et Tanks (visuel seul, 60 fps sans allocation)
      flyerAnchorRadius: 0.24, // rayon de l'anneau d'ancrage au sol sous le Volant (fraction de case)
      flyerPulseMs: 420, // période de pulsation du réacteur et de l'anneau antigrav
      tankStompPeriodMs: 420, // période d'un pas lourd (synchronisée avec le stomp visuel)
      tankStompImpactZone: 0.24, // fraction basse de la foulée où l'onde de sol se déclenche
      tankArmorStage1: 0.6, // sous 60 % de PV : blindage fissuré
      tankArmorStage2: 0.3, // sous 30 % de PV : blindage percé + pulsation critique
      // signature visuelle des aliens Rapides : traînée fantôme, propulseur et chevrons de dash (visuel seul, 60 fps sans allocation)
      fastDashPeriodMs: 520, // période d'une impulsion de dash (déphasée par id)
      fastDashDuty: 0.42, // fraction du cycle où l'élan de vitesse culmine
      fastAfterimages: 2, // silhouettes fantômes derrière la soucoupe (1 en qualité réduite)
      fastAfterimageStep: 0.16, // écart en fraction de case entre chaque image rémanente
      fastStretchAmount: 0.14, // étirement horizontal maximal de la soucoupe en plein dash
      // prévisualisation de case au toucher & éclair de refus sur la grille (visuel seul, 60 fps sans allocation)
      cellPressFillAlpha: 0.34,
      cellPressStrokeAlpha: 0.95,
      cellPressLaneAlpha: 0.45, // ligne de mire sur le couloir quand un Laser est visé
      cellDenyMs: 320,
      cellDenyFillAlpha: 0.38,
      // séquence visuelle de destruction du Boss (ondes de choc échelonnées, rayons, flash & barre 0 %, 60 fps sans allocation)
      bossKillMs: 950,
      bossKillFlashMs: 260,
      bossKillFlashAlpha: 0.34,
      bossKillWaveCount: 3,
      bossKillWaveStepMs: 130,
      bossKillWaveDurationMs: 560,
      bossKillWaveMaxRadius: 1.85,
      bossKillRays: 10,
      bossKillRayRadius: 1.45,
      bossKillBarMs: 560,
      // transition de vague (balayage néon sur la grille) & arrivée du Boss (couloir, faisceau warp, portail & bordure d'alerte)
      wavePulseMs: 820,
      wavePulseBandCells: 1.35, // largeur de la bande lumineuse qui balaie la grille de droite à gauche
      wavePulseAlpha: 0.28,
      bossSpawnMs: 1150,
      bossSpawnWaveCount: 2,
      bossSpawnWaveStepMs: 190,
      bossSpawnWaveDurationMs: 650,
      bossSpawnWaveMaxRadius: 1.55,
      bossSpawnParticles: 18,
      bossSpawnBorderAlpha: 0.24,
      bossSpawnBorderPx: 7,
      // fin de vague repoussée (balayage défensif gauche → droite + éclat de base) & célébration de Victoire (visuel seul, 60 fps sans allocation)
      waveClearMs: 760,
      waveClearBandCells: 1.4,
      waveClearAlpha: 0.28,
      victoryFxMs: 1300,
      victoryFlashMs: 280,
      victoryFlashAlpha: 0.26,
      victoryWaveCount: 2,
      victoryWaveStepMs: 180,
      victoryWaveDurationMs: 720,
      victoryWaveMaxRadius: 3.1,
      victoryRays: 12,
      victoryRayRadius: 2.3,
      victoryBorderAlpha: 0.26,
      victoryBorderPx: 7,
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
    /** Retours visuels du Cockpit (visuel seul, 60 fps sans allocation, score inchangé). */
    beamMs: 140,
    beamWidth: 2.5,
    burstPool: 10,
    burstMs: 360,
    bossBurstMs: 540,
    burstRadius: 42,
    bossBurstRadius: 74,
    popupRisePx: 34,
    popupFont: 16,
    breachMs: 360,
    breachShakePx: 7,
    breachBorderPx: 14,
    dangerZ: 0.28, // seuil z d'alerte de proximité avant brèche (visuel seul)
    cannonRecoilPx: 9, // recul des canons jumeaux du tableau de bord au tir
    cannonMuzzleRadius: 11, // rayon de l'éclair de bouche au tir
    impactRays: 6, // rayons d'impact sur un drone
    bossImpactRays: 10, // rayons d'impact à la destruction du Rug Mothership
    bossKillFlashMs: 260,
    bossKillFlashAlpha: 0.22,
    hudFont: 18,
    countdownFont: 120, // « 3-2-1 » des dernières secondes
    countdownOpacity: 0.45, // assez transparent pour voir les aliens derrière
  },

  /** Écran de résultats : animations d'entrée et barres de détail (visuel seul, score inchangé). */
  results: {
    countUpMs: 900,
    rankDelayMs: 120,
    rankAnimMs: 320,
    recordDelayMs: 240,
    recordAnimMs: 340,
    lineStaggerMs: 65,
    lineAnimMs: 240,
    barHeight: 4,
  },

  /** Écran de classement : podium arcade top 3 et barres de score (visuel seul, score inchangé). */
  leaderboard: {
    podiumDelayMs: 90,
    podiumAnimMs: 300,
    podiumLiftPx: 8,
    barHeight: 3,
  },
} as const
