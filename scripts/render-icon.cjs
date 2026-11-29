// Renders the SVG app icon to a 1024×1024 PNG with Chromium (run with Electron):
//   npx electron scripts/render-icon.cjs design/app-icon.svg build/icon.png
// electron-builder makes the macOS .icns and the Windows .ico from build/icon.png.
const { app, BrowserWindow } = require('electron')
const { readFileSync, writeFileSync } = require('node:fs')

const [source, target] = process.argv.slice(-2)
const SIZE = 1024

app.whenReady().then(async () => {
  const svg = readFileSync(source, 'utf8')
  const win = new BrowserWindow({
    show: false,
    width: SIZE,
    height: SIZE,
    useContentSize: true,
    transparent: true,
    frame: false,
    webPreferences: { offscreen: true }
  })
  const html = `<html><body style="margin:0;background:transparent">
    <img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}" width="${SIZE}" height="${SIZE}"></body></html>`
  await win.loadURL('data:text/html;base64,' + Buffer.from(html).toString('base64'))
  await new Promise((resolve) => setTimeout(resolve, 300))
  const image = await win.webContents.capturePage({ x: 0, y: 0, width: SIZE, height: SIZE })
  writeFileSync(target, image.resize({ width: SIZE, height: SIZE, quality: 'best' }).toPNG())
  console.log(`${target}: ${image.getSize().width}×${image.getSize().height}`)
  app.quit()
})
