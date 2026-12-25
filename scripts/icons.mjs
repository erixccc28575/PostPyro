// Renders the vector icon to every PNG the apps need. Run: node scripts/icons.mjs (needs Playwright)
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const svg = fs.readFileSync('public/icon.svg', 'utf8'), square = svg.replace(' rx="15"', ''), mark = svg.replace(/<rect[^>]*>/, '');
const b = await chromium.launch(), p = await b.newPage();
async function png(src, size, out, scale = 1, clear = false) { await p.setViewportSize({ width: size, height: size }); await p.setContent(`<style>body{margin:0;display:grid;place-items:center;height:100vh}svg{width:${size * scale}px;height:${size * scale}px}</style>${src}`); fs.mkdirSync(path.dirname(out), { recursive: true }); await p.screenshot({ path: out, omitBackground: clear }); }
await png(square, 192, 'public/icon-192.png'); await png(square, 512, 'public/icon-512.png');
const res = 'android/app/src/main/res';
if (fs.existsSync(res)) for (const [d, k] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) { await png(svg, 48 * k, `${res}/mipmap-${d}/ic_launcher.png`, 1, true); await png(svg.replace('rx="15"', 'rx="32"'), 48 * k, `${res}/mipmap-${d}/ic_launcher_round.png`, 1, true); await png(mark, 108 * k, `${res}/mipmap-${d}/ic_launcher_foreground.png`, .66, true); }
const ios = 'ios/App/App/Assets.xcassets/AppIcon.appiconset'; if (fs.existsSync(ios)) await png(square, 1024, `${ios}/AppIcon-512@2x.png`);
const splash = 'ios/App/App/Assets.xcassets/Splash.imageset'; if (fs.existsSync(splash)) for (const n of ['', '-1', '-2']) await png(`<style>body{background:#0b0b0d}</style>${mark}`, 2732, `${splash}/splash-2732x2732${n}.png`, .16);
await b.close();
