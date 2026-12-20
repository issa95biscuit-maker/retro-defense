/** Copie canvaskit.wasm dans public/ pour le rendu Skia web (Expo Metro). */
const fs = require('fs')
const path = require('path')

const src = require.resolve('canvaskit-wasm/bin/full/canvaskit.wasm')
const destDir = path.join(__dirname, '..', 'public')
const dest = path.join(destDir, 'canvaskit.wasm')

fs.mkdirSync(destDir, { recursive: true })
fs.copyFileSync(src, dest)
console.log('canvaskit.wasm copié vers public/')
