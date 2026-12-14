#!/usr/bin/env python3
"""
Génère proxy/public/privacy.html et proxy/public/terms.html à partir de
docs/PRIVACY.md et docs/TERMS.md (source de vérité), avec le style du site.

Usage : python3 proxy/scripts/build-pages.py
Un test Jest (proxy/tests/public-pages.test.ts) vérifie que les pages générées
sont à jour par rapport aux docs.
"""
import html
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
REPO = "https://github.com/issa95biscuit-maker/retro-defense"
ISSUES = REPO + "/issues"

# TODO(contact) : aucun e-mail de contact n'existe encore. Tant que docs/PRIVACY.md
# et docs/TERMS.md contiennent le placeholder « [adresse e-mail de contact à
# compléter par Ry] » / « [contact email to be filled in by Ry] », la page publique
# renvoie vers les issues GitHub. Quand Ry aura fourni un e-mail, le mettre dans
# les docs et relancer ce script.
PLACEHOLDERS = {
    "[adresse e-mail de contact à compléter par Ry]": f'<a href="{ISSUES}" rel="noopener">ouvrez un ticket sur GitHub (issues)</a>',
    "[contact email to be filled in by Ry]": f'<a href="{ISSUES}" rel="noopener">open an issue on GitHub</a>',
}


def inline(text: str) -> str:
    out = html.escape(text, quote=False)
    codes: list[str] = []

    def keep(m):
        codes.append(m.group(1))
        return f"\x00{len(codes) - 1}\x00"

    out = re.sub(r"`([^`]+)`", keep, out)
    for ph, link in PLACEHOLDERS.items():
        out = out.replace(html.escape(ph, quote=False), link)
        out = out.replace(ph, link)
    out = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", out)
    out = re.sub(r"(?<![\w_])_(.+?)_(?![\w])", r"<em>\1</em>", out)
    out = re.sub(r"\x00(\d+)\x00", lambda m: f"<code>{codes[int(m.group(1))]}</code>", out)
    # Liens internes entre les deux pages légales.
    out = out.replace("Voir la politique de confidentialité.", 'Voir la <a href="/privacy">politique de confidentialité</a>.')
    out = out.replace("See the privacy policy.", 'See the <a href="/privacy">privacy policy</a>.')
    return out


def md_to_html(md: str) -> str:
    lines = md.replace("\r\n", "\n").split("\n")
    out: list[str] = []
    para: list[str] = []
    lst: str | None = None

    def flush_para():
        if para:
            out.append("<p>" + "<br>\n".join(inline(p) for p in para) + "</p>")
            para.clear()

    def close_list():
        nonlocal lst
        if lst:
            out.append(f"</{lst}>")
            lst = None

    for raw in lines:
        line = raw.rstrip()
        if not line.strip():
            flush_para()
            close_list()
            continue
        m = re.match(r"^(#{1,3})\s+(.*)$", line)
        if m:
            flush_para(); close_list()
            n = len(m.group(1))
            out.append(f"<h{n}>{inline(m.group(2))}</h{n}>")
            continue
        if line.strip() == "---":
            flush_para(); close_list()
            out.append("<hr>")
            continue
        m = re.match(r"^\s*[-*]\s+(.*)$", line)
        if m:
            flush_para()
            if lst != "ul":
                close_list(); out.append("<ul>"); lst = "ul"
            out.append(f"<li>{inline(m.group(1))}</li>")
            continue
        m = re.match(r"^\s*\d+\.\s+(.*)$", line)
        if m:
            flush_para()
            if lst != "ol":
                close_list(); out.append("<ol>"); lst = "ol"
            out.append(f"<li>{inline(m.group(1))}</li>")
            continue
        close_list()
        para.append(line.strip())
    flush_para(); close_list()
    return "\n".join(out)


PAGE = """<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title} — RETRO Defense</title>
<meta name="theme-color" content="#0A0716">
<link rel="icon" type="image/png" href="/assets/icon-192.png">
<link rel="stylesheet" href="/assets/site.css">
</head>
<body>
<!-- Généré depuis {src} par proxy/scripts/build-pages.py : modifier le .md puis relancer le script. -->
<!-- TODO(contact) : pas d'e-mail de contact pour l'instant ; le placeholder e-mail des docs pointe vers {issues}. -->
<div class="wrap">
  <header class="top">
    <a class="brand" href="/"><img src="/assets/icon-192.png" alt="" width="48" height="48"><span class="pixel">RETRO Defense</span></a>
    <nav aria-label="Liens">
      <a href="/">Accueil</a>
      <a href="/privacy">Confidentialité</a>
      <a href="/terms">Conditions</a>
      <a href="{repo}" rel="noopener">GitHub</a>
    </nav>
  </header>
  <main>
    <article class="doc">
{body}
    </article>
  </main>
  <footer>
    <nav aria-label="Pied de page">
      <a href="/">Accueil</a> ·
      <a href="/privacy">Politique de confidentialité</a> ·
      <a href="/terms">Conditions d’utilisation</a> ·
      <a href="{repo}" rel="noopener">GitHub</a> ·
      <a href="{issues}" rel="noopener">Contact (issues GitHub)</a>
    </nav>
    <p>Jeu basé sur des données de marché. Pas un conseil d'achat ou de vente. · <a href="https://www.coingecko.com" rel="noopener">Data by CoinGecko</a></p>
  </footer>
</div>
</body>
</html>
"""

PAGES = [
    ("docs/PRIVACY.md", "proxy/public/privacy.html", "Politique de confidentialité"),
    ("docs/TERMS.md", "proxy/public/terms.html", "Conditions d’utilisation"),
]


def render(src: str, title: str) -> str:
    body = md_to_html((ROOT / src).read_text(encoding="utf-8"))
    body = "\n".join("      " + l for l in body.split("\n"))
    return PAGE.format(title=title, src=src, body=body, repo=REPO, issues=ISSUES)


def main() -> int:
    check = "--check" in sys.argv
    stale = []
    for src, dst, title in PAGES:
        content = render(src, title)
        path = ROOT / dst
        if check:
            if not path.exists() or path.read_text(encoding="utf-8") != content:
                stale.append(dst)
        else:
            path.write_text(content, encoding="utf-8")
            print("écrit", dst)
    if stale:
        print("pages obsolètes :", ", ".join(stale), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
