import { GAME_CONFIG } from './config'
import { fmtPct } from './format'
import type { AlienType, DailyLevel, RobotBuff, RobotId, TokenInfo } from './level-types'
import type { Alien, GameConfig, GameState, Robot, RobotType } from './types'

/**
 * Helpers PURS pour l'interface (étiquettes, score détaillé, graine du jour, cible des lasers).
 * Aucune dépendance React / Skia : testés avec Jest.
 */

/** Le bouton Cockpit se débloque quand cette vague a commencé (ou à l'apparition du boss). */
export const COCKPIT_UNLOCK_WAVE = 2

export interface TokenLabel {
  symbol: string
  /** « +12.34 % » ou « n/d » (jamais 0 inventé). */
  pct: string
  /** true = baisse (rouge), false = hausse (vert), null = inconnu. */
  down: boolean | null
}

export interface LevelLabels {
  /** Une étiquette par vague (même index que les vagues du moteur). */
  waves: (TokenLabel | null)[]
  robots: Record<RobotType, TokenLabel | null>
  boss: TokenLabel | null
}

const ALIEN_NAME_FR: Record<string, string> = { rapide: 'Rapide', tank: 'Tank', volant: 'Volant' }

/** Nom français d'un type d'alien du niveau du jour (« rapide » → « Rapide ») ; « n/d » si absent ou inconnu. */
export function alienNameFr(type: string | null | undefined): string {
  return (type && ALIEN_NAME_FR[type]) || 'n/d'
}

export const EMPTY_LABELS: LevelLabels = {
  waves: [],
  robots: { generator: null, laser: null, shield: null },
  boss: null,
}

export function tokenLabel(t: TokenInfo | null | undefined): TokenLabel | null {
  if (!t) return null
  const v = typeof t.change24h === 'number' && Number.isFinite(t.change24h) ? t.change24h : null
  const symbol = typeof t.symbol === 'string' && t.symbol.trim() ? t.symbol.trim().toUpperCase() : 'n/d'
  return { symbol, pct: fmtPct(v), down: v === null ? null : v < 0 }
}

/**
 * Texte « SYMBOLE ▲ +x % » : la flèche double la couleur (vert/rouge) pour les daltoniens.
 * Pas de flèche quand la variation est inconnue (« n/d »). Affichage seul.
 */
export function tokenText(l: TokenLabel): string {
  const arrow = l.down === true ? '▼ ' : l.down === false ? '▲ ' : ''
  return l.symbol + ' ' + arrow + l.pct
}

const ROBOT_FROM_API: Record<string, RobotType> = { generateur: 'generator', laser: 'laser', bouclier: 'shield' }

/** Étiquettes « TOKEN ±x % » du niveau du jour. null => niveau d'entraînement (pas d'étiquettes). */
export function levelLabels(level: DailyLevel | null): LevelLabels {
  if (!level) return EMPTY_LABELS
  const robots: LevelLabels['robots'] = { generator: null, laser: null, shield: null }
  for (const b of level.robotBuffs ?? []) {
    const r = ROBOT_FROM_API[b?.robot]
    if (r) robots[r] = tokenLabel(b.token)
  }
  return {
    waves: (level.waves ?? []).map((w) => tokenLabel(w?.token)),
    robots,
    boss: level.boss ? tokenLabel(level.boss.token) : null,
  }
}

/** Graine déterministe à partir de la date (FNV-1a 32 bits) : même niveau => mêmes couloirs pour tous. */
/**
 * Nombre d'aliens affiché sur l'accueil pour une vague du proxy : le même que celui que le moteur fera
 * réellement apparaître (Tanks plafonnés à `maxTanksPerGroup`). Donnée absente → « n/d », jamais 0.
 */
export function waveCountLabel(
  alienType: string | null | undefined,
  count: number | null | undefined,
  cfg: GameConfig = GAME_CONFIG,
): string {
  if (typeof count !== 'number' || !Number.isFinite(count)) return 'n/d'
  const n = Math.max(Math.floor(count), 0)
  return String(alienType === 'tank' ? Math.min(n, cfg.waves.maxTanksPerGroup) : n)
}

export function dateSeed(date: string | null | undefined): number {
  const s = date ?? 'training'
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h >>> 0
}

export interface ScoreBreakdown {
  kills: number
  killPoints: number
  energy: number
  victory: boolean
  victoryPoints: number
  cockpitPoints: number
  total: number
}

/** Détail du score : éliminés × 10 + énergie + 500 si victoire + points cockpit (même formule que computeScore). */
export function scoreBreakdown(
  input: { kills: number; energy: number; victory: boolean; cockpitPoints: number },
  cfg: GameConfig = GAME_CONFIG,
): ScoreBreakdown {
  const n = (v: number) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0)
  const kills = n(input.kills)
  const energy = n(input.energy)
  const cockpitPoints = n(input.cockpitPoints)
  const killPoints = kills * cfg.score.killPoints
  const victoryPoints = input.victory ? cfg.score.victoryBonus : 0
  return {
    kills,
    killPoints,
    energy,
    victory: input.victory,
    victoryPoints,
    cockpitPoints,
    total: killPoints + energy + victoryPoints + cockpitPoints,
  }
}

/** Alien visé par un laser (même règle que le moteur : le plus proche devant lui, dans son couloir, sur la grille). */
export function laserTarget(state: GameState, robot: Robot, cfg: GameConfig = GAME_CONFIG): Alien | null {
  if (robot.type !== 'laser') return null
  const cx = robot.col + 0.5
  let target: Alien | null = null
  for (const a of state.aliens) {
    if (a.lane !== robot.lane || a.x < cx) continue
    if (cfg.laserRequiresAlienOnGrid && a.x > cfg.grid.cols) continue
    if (!target || a.x < target.x) target = a
  }
  return target
}

/**
 * Lasers qui viennent de verrouiller une nouvelle cible depuis l'appel précédent (son de tir, visuel seulement).
 * prev : id du laser -> id de l'alien visé, mis à jour sur place (lasers retirés ou sans cible effacés).
 */
export function newLaserLocks(state: GameState, prev: Map<number, number>, cfg: GameConfig = GAME_CONFIG): number {
  let locks = 0
  const seen = new Set<number>()
  for (const r of state.robots) {
    if (r.type !== 'laser') continue
    const t = laserTarget(state, r, cfg)
    if (!t) continue
    seen.add(r.id)
    if (prev.get(r.id) !== t.id) {
      prev.set(r.id, t.id)
      locks += 1
    }
  }
  for (const id of prev.keys()) if (!seen.has(id)) prev.delete(id)
  return locks
}

/**
 * Aliens encore vivants qui viennent de perdre un nouveau quart de leur vie depuis l'appel précédent
 * (son d'impact, retour sonore seulement : ne touche jamais l'état ni le score).
 * prev : id de l'alien -> nombre de quarts déjà perdus, mis à jour sur place (aliens disparus effacés).
 */
export function newAlienDamageSteps(state: GameState, prev: Map<number, number>, steps = 4): number {
  let hits = 0
  const seen = new Set<number>()
  for (const a of state.aliens) {
    seen.add(a.id)
    if (!(a.maxHp > 0) || a.hp <= 0) continue
    const lost = Math.min(steps - 1, Math.max(0, Math.floor((1 - a.hp / a.maxHp) * steps + 1e-9)))
    const before = prev.get(a.id) ?? 0
    if (lost > before) {
      prev.set(a.id, lost)
      hits += 1
    }
  }
  for (const id of prev.keys()) if (!seen.has(id)) prev.delete(id)
  return hits
}

/** Le Cockpit est-il disponible ? (une seule fois par partie) */
export function cockpitAvailable(state: GameState, used: boolean): boolean {
  if (used || state.status !== 'playing') return false
  const unlockAt = Math.min(COCKPIT_UNLOCK_WAVE, Math.max(state.level.waves.length, 1))
  return state.wavesStarted >= unlockAt || state.aliens.some((a) => a.type === 'boss')
}

/** Libellé de l'échec d'une action (affiché en toast). */
export function actionFailureText(reason: string | null): string {
  switch (reason) {
    case 'energy':
      return 'Énergie insuffisante'
    case 'cooldown':
      return 'Recharge en cours'
    case 'occupied':
      return 'Case occupée — appui long pour recycler'
    case 'paused':
      return 'Jeu en pause'
    case 'empty':
      return 'Aucun robot ici'
    case 'ended':
      return 'Partie terminée'
    default:
      return 'Action impossible'
  }
}

/** Aide du tout début : visible tant qu'aucun robot n'est posé (le joueur comprend quoi toucher en quelques secondes). */
export function needsPlacementHint(state: GameState): boolean {
  return state.status === 'playing' && !state.paused && state.robots.length === 0
}

/**
 * Le bouton de vitesse attire l'œil (pulsation) pendant l'attente de la 1re vague, une fois un robot posé :
 * c'est le moment où il n'y a rien à faire. S'arrête dès que le joueur l'a touché une fois. Purement visuel.
 */
export function speedButtonPulse(state: GameState, speedUsed: boolean): boolean {
  return (
    !speedUsed &&
    state.status === 'playing' &&
    !state.paused &&
    state.speed === 1 &&
    state.wavesStarted === 0 &&
    state.robots.length > 0
  )
}

/**
 * Conseil d'une ligne affiché sur l'écran de défaite, selon la cause probable (état final de la partie).
 * Purement informatif : ne lit que l'état, ne change ni le score ni l'équilibre. null si pas de défaite.
 */
export function defeatTip(state: GameState, cfg: GameConfig = GAME_CONFIG): string | null {
  if (state.status !== 'defeat') return null
  const breach = state.aliens.find((a) => a.x < 0)
  const lane = breach ? breach.lane : null
  const onLane = (t: RobotType) => lane !== null && state.robots.some((r) => r.lane === lane && r.type === t)
  if (!state.robots.some((r) => r.type === 'generator'))
    return 'Pose 2 ou 3 Générateurs ⚡ dès le début : plus d’énergie, donc plus de robots.'
  if (lane !== null && !onLane('laser'))
    return 'Ligne ' + (lane + 1) + ' percée sans Laser : garde au moins un Laser sur chaque ligne.'
  if (state.energy >= cfg.robots.laser.cost)
    return 'Il te restait ' + state.energy + ' ⚡ : dépense ton énergie en robots au lieu de la garder.'
  if (lane !== null && !onLane('shield'))
    return 'Ajoute un Bouclier devant tes Lasers sur la ligne ' + (lane + 1) + ' pour les protéger.'
  return 'Renforce les lignes chargées avec un 2e Laser : les vagues durcissent vite.'
}

/** Libellé du bouton de vitesse : pictogramme « avance rapide » + vitesse actuelle. */
export function speedButtonLabel(speed: number): string {
  return speed === 2 ? '▶▶ ×2' : '▶ ×1'
}

/** Phrase courte qui explique le robot sélectionné dans la palette. */
export function placementHint(robot: RobotType): string {
  switch (robot) {
    case 'generator':
      return 'Le Générateur produit de l’énergie ⚡'
    case 'laser':
      return 'Le Laser tire sur les aliens de sa ligne'
    case 'shield':
      return 'Le Bouclier bloque les aliens et protège les autres robots'
  }
}

export const ROBOT_NAMES: Record<RobotType, string> = {
  generator: 'Générateur',
  laser: 'Laser',
  shield: 'Bouclier',
}

/** Texte de partage : score, date, token du jour (plus forte baisse), « Data by CoinGecko ». */
export function buildShareText(input: {
  mode: 'daily' | 'training'
  date: string | null
  score: number
  kills: number
  victory: boolean
  daily: DailyLevel | null
  /** Nouveau record personnel. */
  record?: boolean
}): string {
  const where = input.mode === 'daily' ? `niveau du jour ${input.date ?? 'n/d'}` : 'entraînement'
  const parts = [
    `RETRO Defense — ${where} : ${input.score} points (${input.kills} aliens éliminés${input.victory ? ', victoire' : ''}).`,
  ]
  if (input.mode === 'daily' && input.daily) {
    const drop = tokenLabel(input.daily.waves?.[0]?.token)
    const rise = tokenLabel(input.daily.robotBuffs?.[0]?.token)
    if (drop) parts.push(`Token du jour : ${drop.symbol} ${drop.pct} (plus forte baisse, vague 1).`)
    if (rise) parts.push(`Plus forte hausse : ${rise.symbol} ${rise.pct}.`)
  }
  if (input.record) parts.push('Nouveau record personnel !')
  parts.push('Robots contre aliens, vagues générées par le marché Solana. Data by CoinGecko.')
  parts.push('Jeu basé sur des données de marché. Pas un conseil d’achat ou de vente.')
  return parts.join(' ')
}

/**
 * Résumé de la grille pour TalkBack (la grille Skia n'est pas lisible par les lecteurs d'écran).
 * Une phrase par ligne : robots posés et aliens présents (le plus proche, en cases depuis la base).
 * Lecture seule : ne touche pas à l'état du moteur ni au score.
 */
export function boardA11yLabel(state: GameState, cfg: GameConfig = GAME_CONFIG): string {
  const parts: string[] = []
  for (let lane = 0; lane < cfg.grid.lanes; lane++) {
    const counts: Record<RobotType, number> = { generator: 0, laser: 0, shield: 0 }
    for (const r of state.robots) if (r.lane === lane) counts[r.type]++
    const robots = (Object.keys(counts) as RobotType[])
      .filter((t) => counts[t] > 0)
      .map((t) => (counts[t] > 1 ? counts[t] + ' ' + ROBOT_NAMES[t] + 's' : ROBOT_NAMES[t]))
    let n = 0
    let nearest = Infinity
    for (const a of state.aliens) {
      if (a.lane !== lane) continue
      n++
      nearest = Math.min(nearest, a.x)
    }
    const bits: string[] = []
    bits.push(robots.length ? robots.join(', ') : 'aucun robot')
    if (n > 0) {
      const d = Math.max(0, Math.floor(nearest))
      bits.push((n > 1 ? n + ' aliens' : '1 alien') + ', le plus proche à ' + d + (d > 1 ? ' cases' : ' case'))
    }
    parts.push('Ligne ' + (lane + 1) + ' : ' + bits.join(' ; '))
  }
  return 'Grille. ' + parts.join('. ') + '.'
}

export type ResultGrade = 'S' | 'A' | 'B' | 'C'

export interface ResultRank {
  grade: ResultGrade
  /** Symbole géométrique lisible sans couleur (accessibilité / mode daltonien). */
  symbol: '★' | '◆' | '▲' | '●'
  stars: '★★★' | '★★☆' | '★☆☆' | '☆☆☆'
  label: string
  /** Clé de couleur du thème (à résoudre avec themeColor pour le mode daltonien). */
  tone: 'gold' | 'accent' | 'up' | 'warn'
}

/**
 * Rang arcade (S / A / B / C) affiché sur l'écran de résultats.
 * Purement visuel : ne modifie jamais le score ni l'équilibre.
 */
export function resultRank(input: {
  victory: boolean
  score: number
  waves: number
  totalWaves: number
}): ResultRank {
  const score = Number.isFinite(input.score) ? input.score : 0
  const waves = Number.isFinite(input.waves) ? input.waves : 0
  const totalWaves = Number.isFinite(input.totalWaves) ? input.totalWaves : 0
  if (input.victory && score >= 2500) {
    return { grade: 'S', symbol: '★', stars: '★★★', label: 'LÉGENDE', tone: 'gold' }
  }
  if (input.victory && score >= 1400) {
    return { grade: 'A', symbol: '◆', stars: '★★☆', label: 'AS', tone: 'accent' }
  }
  if (input.victory || (totalWaves > 0 && waves >= Math.ceil(totalWaves * 0.6))) {
    return { grade: 'B', symbol: '▲', stars: '★☆☆', label: 'SOLIDE', tone: 'up' }
  }
  return { grade: 'C', symbol: '●', stars: '☆☆☆', label: 'RECRUE', tone: 'warn' }
}

export type RecordSummary =
  | { kind: 'new'; delta: number | null; text: string }
  | { kind: 'best'; remaining: number; text: string }

/**
 * Texte de record personnel pour l'écran de résultats (nouveau record avec gain, ou écart au record).
 * Purement visuel : ne modifie ni le score ni le stockage.
 */
export function recordSummary(
  best: { best: number; previous: number | null; isNew: boolean } | null,
  score: number,
): RecordSummary | null {
  if (!best) return null
  if (best.isNew) {
    const delta = best.previous !== null && best.best > best.previous ? best.best - best.previous : null
    const text = delta !== null ? `★ NOUVEAU RECORD (+${delta} pts) ★` : '★ NOUVEAU RECORD ★'
    return { kind: 'new', delta, text }
  }
  if (best.previous !== null) {
    const current = Number.isFinite(score) ? Math.floor(score) : 0
    const remaining = Math.max(0, best.best - current)
    const text =
      remaining > 0 ? `Meilleur : ${best.best} pts (à ${remaining} pts)` : `Record égalé : ${best.best} pts`
    return { kind: 'best', remaining, text }
  }
  return null
}

/** Part d'une ligne dans le score total (entre 0 et 1), pour la barre visuelle du détail. */
export function breakdownRatio(value: number, total: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(total) || value <= 0 || total <= 0) return 0
  return Math.min(1, value / total)
}

export interface PodiumBadge {
  /** Symbole géométrique lisible sans couleur (accessibilité / mode daltonien). */
  symbol: '★' | '◆' | '▲'
  tone: 'gold' | 'silver' | 'bronze'
  label: string
}

/** Médaille visuelle du podium (rangs 1 à 3) pour l'écran de classement. Purement visuel. */
export function podiumBadge(rank: number): PodiumBadge | null {
  if (rank === 1) return { symbol: '★', tone: 'gold', label: '1er' }
  if (rank === 2) return { symbol: '◆', tone: 'silver', label: '2e' }
  if (rank === 3) return { symbol: '▲', tone: 'bronze', label: '3e' }
  return null
}

/** Ordre d'affichage arcade du podium : [#2, #1, #3] dès 2 joueurs (#1 au centre), sinon [#1]. */
export function podiumOrder<T extends { rank: number }>(top: readonly T[]): T[] {
  const first = top.slice(0, 3)
  if (first.length === 2) return [first[1], first[0]]
  if (first.length === 3) return [first[1], first[0], first[2]]
  return [...first]
}

export interface LeaderboardMySummary {
  rank: number
  score: number
  gapToAbove: number | null
  aboveRank: number | null
  text: string
}

/** Résumé visuel du rang du joueur dans le classement du jour (leader ou écart au rang juste au-dessus). */
export function leaderboardMySummary(
  top: readonly { rank: number; wallet: string; score: number }[],
  wallet: string | null,
): LeaderboardMySummary | null {
  if (!wallet) return null
  const idx = top.findIndex((r) => r.wallet === wallet)
  if (idx < 0) return null
  const me = top[idx]
  if (idx === 0 || me.rank <= 1) {
    return { rank: me.rank, score: me.score, gapToAbove: null, aboveRank: null, text: '★ LEADER DU JOUR' }
  }
  const above = top[idx - 1]
  const gap = Math.max(0, Math.floor(above.score) - Math.floor(me.score))
  const text = gap > 0 ? `À ${gap} pts du #${above.rank}` : `À égalité avec #${above.rank}`
  return { rank: me.rank, score: me.score, gapToAbove: gap, aboveRank: above.rank, text }
}

/** Part du score d'un joueur par rapport au meilleur score du jour (entre 0 et 1), pour la barre visuelle. */
export function leaderboardScoreRatio(score: number, topScore: number): number {
  return breakdownRatio(score, topScore)
}

export interface LeaderboardStats {
  count: number
  topScore: number
  avgScore: number
  entryScore: number
}

/** Statistiques visuelles du classement du jour (record, moyenne, seuil). Affichage seul. */
export function leaderboardStats(top: readonly { score: number }[]): LeaderboardStats | null {
  if (top.length === 0) return null
  const clean = (n: number) => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0)
  let topScore = 0
  let sum = 0
  for (const row of top) {
    const s = clean(row.score)
    if (s > topScore) topScore = s
    sum += s
  }
  return {
    count: top.length,
    topScore,
    avgScore: Math.round(sum / top.length),
    entryScore: clean(top[top.length - 1].score),
  }
}

export interface DailyThreatBadge {
  /** Symbole géométrique lisible sans couleur (accessibilité / mode daltonien). */
  symbol: '▲' | '◆' | '●'
  label: string
  tone: 'danger' | 'boss' | 'warn' | 'up'
}

/**
 * Bandeau visuel d'intensité du niveau du jour sur l'accueil.
 * Purement visuel : ne modifie ni les vagues ni le score.
 */
export function dailyThreatBadge(level: DailyLevel): DailyThreatBadge {
  if (level.bearMarket && level.boss) {
    return { symbol: '▲', label: 'ALERTE MAX · BAISSIER + BOSS', tone: 'danger' }
  }
  if (level.bearMarket) {
    return { symbol: '▲', label: 'MARCHÉ BAISSIER', tone: 'danger' }
  }
  if (level.boss) {
    return { symbol: '◆', label: 'BOSS RUG MOTHERSHIP', tone: 'boss' }
  }
  if ((level.waves ?? []).length >= 5) {
    return { symbol: '◆', label: 'VAGUES INTENSES', tone: 'warn' }
  }
  return { symbol: '●', label: 'MARCHÉ STANDARD', tone: 'up' }
}

/** Symbole géométrique d'un type d'alien pour doubler la couleur sur les cartes de vague. */
export function alienShapeSymbol(type: AlienType | string | null | undefined): '●' | '■' | '▲' | '·' {
  if (type === 'rapide') return '●'
  if (type === 'tank') return '■'
  if (type === 'volant') return '▲'
  return '·'
}

const ROBOT_ID_TO_TYPE: Record<RobotId, RobotType> = {
  generateur: 'generator',
  laser: 'laser',
  bouclier: 'shield',
}

export interface RobotBuffView {
  robotType: RobotType
  name: string
  /** Ex. « +18 % » ou « n/d » si absent. */
  bonusText: string
  /** Ex. « RAY ▲ +12.35 % » ou « n/d ». */
  tokenLine: string
  down: boolean | null
}

/** Présentation lisible d'un bonus robot du niveau du jour (accueil). Purement visuel. */
export function robotBuffView(buff: RobotBuff): RobotBuffView {
  const robotType: RobotType = ROBOT_ID_TO_TYPE[buff.robot] ?? 'laser'
  const name = ROBOT_NAMES[robotType]
  const bonusText =
    typeof buff.bonusPct === 'number' && Number.isFinite(buff.bonusPct) && buff.bonusPct > 0
      ? `+${Math.round(buff.bonusPct)} %`
      : 'n/d'
  const lbl = tokenLabel(buff.token)
  return {
    robotType,
    name,
    bonusText,
    tokenLine: lbl && !(lbl.symbol === 'n/d' && lbl.pct === 'n/d') ? tokenText(lbl) : 'n/d',
    down: lbl ? lbl.down : null,
  }
}

/** Formate un meilleur score local pour l'accueil (« n/d » si absent, jamais 0 inventé). */
export function formatBestScore(score: number | null | undefined): string {
  if (typeof score !== 'number' || !Number.isFinite(score) || score < 0) return 'n/d'
  return `${Math.floor(score)} pts`
}


// ---------------------------------------------------------------- bandeau de vague & toasts (affichage seul)

/** Clé de couleur (thème) d'un type d'alien moteur, pour le bandeau de vague. */
export type BannerColorKey = 'fast' | 'tank' | 'flyer' | 'boss' | 'warn'

export interface WaveBannerMeta {
  /** « VAGUE 3/5 » ou « ALERTE BOSS ». */
  badge: string
  /** Nom FR du type d'alien dominant (« Rapide », « Tank », « Volant », « Boss ») ou « n/d ». */
  alienName: string
  /** Forme géométrique qui double la couleur (daltoniens). */
  shape: '●' | '■' | '▲' | '◆' | '·'
  colorKey: BannerColorKey
  /** Indice tactique court (une ligne en paysage). */
  tip: string
  /** « JUP ▼ -3.69 % » ou « n/d » (jamais 0 inventé). */
  market: string
  down: boolean | null
}

const BANNER_ALIEN: Record<'fast' | 'tank' | 'flyer' | 'boss', { name: string; shape: WaveBannerMeta['shape']; tip: string }> = {
  fast: { name: 'Rapide', shape: '●', tip: 'Ils foncent : pose des lasers tôt sur les lignes' },
  tank: { name: 'Tank', shape: '■', tip: 'Très résistants : bouclier devant, lasers derrière' },
  flyer: { name: 'Volant', shape: '▲', tip: 'Ils survolent : vise-les vite, garde de l’énergie' },
  boss: { name: 'Boss', shape: '◆', tip: 'Concentre tes lasers et tiens la ligne' },
}

/** Type d'alien le plus nombreux d'une vague (égalité : premier rencontré) ; null si vague vide/absente. */
export function dominantWaveAlien(
  aliens: readonly { type: string; count: number }[] | null | undefined,
): 'fast' | 'tank' | 'flyer' | null {
  if (!aliens || aliens.length === 0) return null
  const totals = new Map<string, number>()
  let best: string | null = null
  let bestN = 0
  for (const a of aliens) {
    if (a.type !== 'fast' && a.type !== 'tank' && a.type !== 'flyer') continue
    const n = (totals.get(a.type) ?? 0) + (Number.isFinite(a.count) ? Math.max(0, a.count) : 0)
    totals.set(a.type, n)
    if (n > bestN) {
      bestN = n
      best = a.type
    }
  }
  return best as 'fast' | 'tank' | 'flyer' | null
}

/** Métadonnées du bandeau de vague (badge, pastille alien, indice, marché). Affichage seul. */
export function waveBannerMeta(input: {
  wave: number
  totalWaves: number
  alien: 'fast' | 'tank' | 'flyer' | null
  boss?: boolean
  label: TokenLabel | null | undefined
}): WaveBannerMeta {
  const key = input.boss ? 'boss' : input.alien
  const a = key ? BANNER_ALIEN[key] : null
  return {
    badge: input.boss ? 'ALERTE BOSS' : 'VAGUE ' + input.wave + '/' + input.totalWaves,
    alienName: a ? a.name : 'n/d',
    shape: a ? a.shape : '·',
    colorKey: key ?? 'warn',
    tip: a ? a.tip : 'Renforce chaque ligne menacée',
    market: input.label ? tokenText(input.label) : 'n/d',
    down: input.label ? input.label.down : null,
  }
}

export type ToastTone = 'info' | 'success' | 'deny'

export interface ToastStyle {
  icon: string
  /** Clé de thème (passer par themeColor pour le mode daltonien). */
  colorKey: 'accent' | 'up' | 'danger'
}

/** Pictogramme + couleur d'un toast : l'icône double la couleur (daltoniens). */
export function toastStyle(tone: ToastTone): ToastStyle {
  if (tone === 'success') return { icon: '✔', colorKey: 'up' }
  if (tone === 'deny') return { icon: '✖', colorKey: 'danger' }
  return { icon: '●', colorKey: 'accent' }
}
