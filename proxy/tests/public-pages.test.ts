import { execFileSync } from 'child_process'
import { readFileSync } from 'fs'
import path from 'path'

// Pages publiques statiques servies par Vercel depuis proxy/public (cleanUrls).
const pub = path.join(__dirname, '..', 'public')
const read = (f: string) => readFileSync(path.join(pub, f), 'utf8')

describe('pages publiques', () => {
  it('la page d’accueil contient le nom, l’attribution CoinGecko et l’avertissement', () => {
    const html = read('index.html')
    expect(html).toContain('RETRO <span>Defense</span>')
    expect(html).toMatch(/<a href="https:\/\/www\.coingecko\.com"[^>]*>Data by CoinGecko<\/a>/)
    expect(html).toContain("Jeu basé sur des données de marché. Pas un conseil d'achat ou de vente.")
    expect(html).toContain('href="/privacy"')
    expect(html).toContain('href="/terms"')
    expect(html).toContain('https://github.com/issa95biscuit-maker/retro-defense')
    expect(html.toLowerCase()).toContain('points')
  })

  it.each(['privacy.html', 'terms.html'])('%s est générée depuis les docs, sans placeholder e-mail', (f) => {
    const html = read(f)
    expect(html).toContain('TODO(contact)')
    expect(html).toContain('https://github.com/issa95biscuit-maker/retro-defense/issues')
    expect(html).not.toMatch(/\[[^\]]*(e-mail de contact|contact email)[^\]]*\]/i)
    expect(html).toContain("Jeu basé sur des données de marché. Pas un conseil d'achat ou de vente.")
  })

  it('privacy et terms sont à jour par rapport à docs/PRIVACY.md et docs/TERMS.md', () => {
    const script = path.join(__dirname, '..', 'scripts', 'build-pages.py')
    expect(() => execFileSync('python3', [script, '--check'], { stdio: 'pipe' })).not.toThrow()
  })

  it('vercel.json active cleanUrls pour servir /privacy et /terms', () => {
    const cfg = JSON.parse(readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8'))
    expect(cfg.cleanUrls).toBe(true)
  })
})
