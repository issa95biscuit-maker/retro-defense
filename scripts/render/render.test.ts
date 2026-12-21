/* eslint-disable @typescript-eslint/no-explicit-any */
import { test } from '@jest/globals'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import { generateLevel } from '../../proxy/lib/level'
import { createCockpit, stepCockpit, tapCockpit, projectX, projectY, COCKPIT_CONFIG } from '../../src/game/cockpit'
import { GAME_CONFIG } from '../../src/game/config'
import { fromDailyLevel } from '../../src/game/fromDailyLevel'
import type { DailyLevel } from '../../src/game/level-types'
import { simulate, playUntil } from '../../src/game/simulate'
import { crashCoins } from '../../src/game/sim-fixtures'
import { levelLabels, ROBOT_NAMES, dateSeed } from '../../src/game/view'
import { createCockpitFx, recordCockpitShot } from '../../src/render/cockpitFx'
import { drawCockpit } from '../../src/render/drawCockpit'
import { drawGame } from '../../src/render/drawGame'
import { registerKill, resetFx } from '../../src/render/fx'
import { computeBoardView, projectPoint } from '../../src/render/projection'
import { resetCamera, triggerCamera } from '../../src/render/camera'
import { colors, sizes } from '../../src/theme'
import { initSkia, Skia, PaintStyle, matchFont } from './skia-shim'

const OUT = process.env.RENDER_OUT ?? 'docs/images'
const S = 2 // 1 dp = 2 px
const W = 800 // dp (paysage 20:9)
const H = 360
const FONT = ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf']
const G = sizes.game

function paint(color: string, alpha = 1): any {
  const p = Skia.Paint()
  p.setAntiAlias(true)
  p.setStyle(PaintStyle.Fill)
  p.setColor(Skia.Color(color))
  p.setAlphaf(alpha)
  return p
}
function text(c: any, s: string, x: number, y: number, size: number, color: string, alpha = 1): void {
  c.drawText(s, x, y, paint(color, alpha), matchFont({ fontSize: size }))
}
function rect(c: any, x: number, y: number, w: number, h: number, color: string, alpha = 1): void {
  c.drawRect(Skia.XYWHRect(x, y, w, h), paint(color, alpha))
}
function save(surface: any, name: string): void {
  mkdirSync(OUT, { recursive: true })
  const bytes = surface.makeImageSnapshot().encodeToBytes()
  writeFileSync(`${OUT}/${name}.png`, Buffer.from(bytes))
}
function newSurface(): any {
  const surface = Skia.Surface.Make(W * S, H * S)
  const c = surface.getCanvas()
  c.scale(S, S)
  return { surface, c }
}
const LABEL = 'Rendu hors appareil (moteur + dessin réels du jeu, CanvasKit) — captures téléphone à venir'

function gameFrame(
  name: string,
  daily: DailyLevel,
  strat: 'good' | 'basic',
  seconds: number,
  seed: number,
  extra: { quality?: 'high' | 'low'; bossCam?: boolean } = {},
): void {
  const level = fromDailyLevel(daily)
  const s = playUntil(level, strat, seconds, seed)
  const labels = levelLabels(daily)
  const { surface, c } = newSurface()
  rect(c, 0, 0, W, H, colors.bg)
  // barre du haut
  const wave = Math.max(s.wavesStarted, 1)
  const wl = labels.waves[wave - 1]
  text(c, `VAGUE ${wave}/${s.level.waves.length}`, 54, 28, sizes.font.md, colors.text)
  if (wl) text(c, `${wl.symbol} ${wl.pct}`, 170, 28, sizes.font.md, wl.down ? colors.down : colors.up)
  text(
    c,
    `Niveau du jour ${daily.date} · Score ${s.score} · ${s.kills} éliminés`,
    54,
    40,
    sizes.font.xs,
    colors.textDim,
  )
  for (const [i, t] of ['COCKPIT', '×1', 'II'].entries()) {
    const bx = [W - 200, W - 116, W - 66][i]
    rect(c, bx, 6, [78, 44, 44][i], G.smallButtonHeight, i === 0 ? colors.buttonDisabled : colors.panel)
    text(c, t, bx + 8, 28, sizes.font.sm, i === 0 ? colors.textDim : colors.text)
  }
  rect(c, 12, 8, 34, G.smallButtonHeight - 4, colors.panel)
  text(c, '✕', 24, 29, sizes.font.md, colors.text)
  // palette
  text(c, `⚡ ${s.energy}`, 12, G.topBarHeight + 24, sizes.font.lg, colors.generator)
  for (const [i, r] of (['generator', 'laser', 'shield'] as const).entries()) {
    const y = G.topBarHeight + 36 + i * (G.paletteItemHeight + 5)
    rect(c, 10, y, G.hudWidth - 18, G.paletteItemHeight, colors.panel)
    const col = colors[r]
    const frame = Skia.Paint()
    frame.setStyle(PaintStyle.Stroke)
    frame.setStrokeWidth(i === 0 ? 2 : 1)
    frame.setColor(Skia.Color(i === 0 ? colors.selected : col))
    c.drawRect(Skia.XYWHRect(10, y, G.hudWidth - 18, G.paletteItemHeight), frame)
    text(c, ROBOT_NAMES[r], 18, y + 22, sizes.font.sm, col)
    text(
      c,
      `⚡ ${GAME_CONFIG.robots[r].cost}`,
      18,
      y + 38,
      sizes.font.xs,
      colors.text,
      s.energy < GAME_CONFIG.robots[r].cost ? 0.5 : 1,
    )
    const b = labels.robots[r]
    if (b) text(c, `${b.symbol} ${b.pct}`, 18, y + 54, sizes.font.xs, colors.up)
  }
  text(c, 'Data by CoinGecko', 12, H - 10, sizes.font.xs, colors.accent)
  // grille
  const aw = W - G.hudWidth
  const ah = H - G.topBarHeight
  c.save()
  c.translate(G.hudWidth, G.topBarHeight)
  const layout = computeBoardView(aw, ah, GAME_CONFIG.grid.cols, GAME_CONFIG.grid.lanes, G.spawnMarginCells, G.view)
  resetFx()
  // 1re passe (hors image) avec des PV pleins : le suivi voit ensuite une perte de PV => éclair blanc visible
  const full = {
    ...s,
    aliens: s.aliens.map((a, i) => ({ ...a, hp: i < 2 ? a.hp + 5 : a.hp })),
  }
  drawGame(newSurface().c, full, layout, 1000, { bossLabel: null })
  // série d'éliminations : particules, anneaux, « +10 », bannière COMBO
  for (const [i, a] of s.aliens.slice(0, 3).entries()) registerKill(1020 + i * 110, a.x + 0.5, a.lane, a.type, false)
  const bossSym = labels.boss ? 'RUG ' + labels.boss.symbol : null
  c.clipRect(Skia.XYWHRect(0, 0, aw, ah), 1, true) // le canvas du jeu est découpé à sa vue, comme sur téléphone
  resetCamera()
  const boss = s.aliens.find((a) => a.type === 'boss')
  if (extra.bossCam && boss) {
    const f = { x: 0, y: 0, s: 0 }
    projectPoint(layout, boss.x, boss.lane + 0.5, f)
    triggerCamera('boss', 1300 - G.camera.boss.inMs, f.x, f.y)
  }
  drawGame(c, s, layout, 1300, { bossLabel: bossSym, selected: 'laser', quality: extra.quality ?? 'high' })
  c.restore()
  text(c, LABEL, G.hudWidth + 4, H - 4, 9, colors.textDim)
  save(surface, name)
  console.log(
    name,
    'tick',
    s.tick,
    'status',
    s.status,
    'robots',
    s.robots.length,
    'aliens',
    s.aliens.length,
    'score',
    s.score,
  )
}

function cockpitFrame(name: string, boss: boolean): void {
  const aspect = W / H
  const st = createCockpit(7, { level: { waves: 7, boss }, mothership: boss, aspect })
  const target = boss ? 5200 : 4300
  let t = 0
  let lastTap = 0
  while (t < target) {
    stepCockpit(st, 16)
    t += 16
    if (t - lastTap > 1100) {
      lastTap = t
      let best: number | null = null
      for (let i = 0; i < st.pool.length; i++)
        if (st.pool[i].active && (best === null || st.pool[i].z < st.pool[best].z)) best = i
      if (best !== null) tapCockpit(st, projectX(st.pool[best]), projectY(st.pool[best]))
    }
  }
  const { surface, c } = newSurface()
  const fx = createCockpitFx()
  recordCockpitShot(fx, W * 0.4, H * 0.5, 1000 - 80)
  drawCockpit(c, st, W, H, 1000, fx)
  text(c, 'COCKPIT', 24, 34, sizes.cockpit.hudFont, colors.text)
  text(c, `${((st.durationTicks - st.tick) / 60).toFixed(1)} s`, W / 2 - 24, 34, sizes.cockpit.hudFont, colors.text)
  text(c, `+${st.points} pts`, W - 190, 34, sizes.cockpit.hudFont, colors.accent)
  text(c, `-${st.energyPenalty} ⚡`, W - 90, 34, sizes.cockpit.hudFont, colors.danger)
  text(c, 'Data by CoinGecko', W - 128, H - 10, sizes.font.xs, colors.accent)
  text(c, LABEL, 8, H - 6, 9, colors.textDim)
  save(surface, name)
  console.log(name, 'points', st.points, 'hits', st.hits, 'active', st.pool.filter((a) => a.active).length)
}

test('rendu des images de documentation', async () => {
  await initSkia(FONT.find((f) => existsSync(f)) as string)
  const real = JSON.parse(readFileSync('docs/daily-level-sample.json', 'utf8')) as DailyLevel
  gameFrame('game-niveau-du-jour', real, 'good', Number(process.env.T_REAL ?? 100), 1)
  const crash = generateLevel(crashCoins(), { change24h: -4, price: 100 }, new Date('2026-12-15T10:00:00Z'))
  const probe = simulate(fromDailyLevel(crash), 'good', 1)
  console.log('crash probe', probe.status, probe.seconds)
  gameFrame('game-boss-krach', crash, 'good', Number(process.env.T_BOSS ?? 175), 1)
  gameFrame('game-niveau-du-jour-qualite-basse', real, 'good', Number(process.env.T_REAL ?? 100), 1, { quality: 'low' })
  gameFrame('game-boss-arrivee', crash, 'good', Number(process.env.T_BOSS ?? 175), 1, { bossCam: true })
  cockpitFrame('cockpit', false)
  cockpitFrame('cockpit-boss', true)
  void dateSeed
  void COCKPIT_CONFIG
})
