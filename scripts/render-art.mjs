// Redraws public/posters, public/objects and the cabinet still from the project's own 3D models.
// Usage: node scripts/render-art.mjs            everything
//        node scripts/render-art.mjs --proof    contact sheets only, written to .art-proof/
import { build } from 'esbuild';
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const proof = process.argv.includes('--proof');
const { outputFiles } = await build({
  entryPoints: ['scripts/studio.ts'],
  bundle: true,
  write: false,
  format: 'iife',
  tsconfig: 'tsconfig.json',
});
const browser = await chromium.launch({
  channel: process.env.ART_CHANNEL || 'msedge',
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({
  viewport: { width: 1000, height: 1000 },
  deviceScaleFactor: 2,
});
page.on(
  'console',
  (m) => ['error', 'warning'].includes(m.type()) && console.log(m.text().slice(0, 900)),
);
page.on('pageerror', (e) => console.log('page error', e.message));
await page.setContent('<body style="margin:0;background:transparent">');
await page.addScriptTag({ content: outputFiles[0].text });
const slugs = await page.evaluate(() => window.studio.slugs);
const png = (data) => Buffer.from(data.split(',')[1], 'base64');
const sheet = async (buffers, cols, cell, file) => {
  const small = await Promise.all(buffers.map((b) => sharp(b).resize(cell, cell).toBuffer()));
  await sharp({
    create: {
      width: cols * cell,
      height: Math.ceil(small.length / cols) * cell,
      channels: 3,
      background: '#fff',
    },
  })
    .composite(
      small.map((input, i) => ({
        input,
        left: (i % cols) * cell,
        top: Math.floor(i / cols) * cell,
      })),
    )
    .jpeg({ quality: 88 })
    .toFile(file);
};
if (proof) await mkdir('.art-proof', { recursive: true });
else for (const d of ['posters', 'objects']) await mkdir(`public/${d}`, { recursive: true });

const posters = [];
const objects = [];
for (const slug of slugs) {
  posters.push(png(await page.evaluate((s) => window.studio.poster(s), slug)));
  for (let n = 0; n < 3; n++)
    objects.push([
      `${slug}-${n}`,
      png(
        await page.evaluate(
          ([k, i]) => window.studio.object(k, i),
          [`${slug}:${n}`, objects.length],
        ),
      ),
    ]);
}
if (proof) {
  for (let i = 0; i < 56; i += 28)
    await sheet(posters.slice(i, i + 28), 7, 280, `.art-proof/posters-${i / 28}.jpg`);
} else {
  await Promise.all(
    posters.map((b, i) =>
      sharp(b).resize(720, 720).webp({ quality: 80 }).toFile(`public/posters/${slugs[i]}.webp`),
    ),
  );
  await Promise.all(
    objects.map(([n, b]) =>
      sharp(b).resize(640, 640).webp({ quality: 78 }).toFile(`public/objects/${n}.webp`),
    ),
  );
}
const view = await page.evaluate(() => window.studio.view);
// A quarter of extra room around the cabinet keeps its shadow in the picture.
const width = 1000;
const height = Math.round((width * view.h) / view.w);
await page.setViewportSize({ width, height });
await page.evaluate(([w, h]) => window.studio.cabinet(w, h, { pad: 1.25 }), [width, height]);
const still = await page.screenshot({ omitBackground: true });
await (proof
  ? writeFile('.art-proof/cabinet.png', still)
  : sharp(still).webp({ quality: 58, alphaQuality: 60, effort: 6 }).toFile('public/cabinet.webp'));
if (proof) {
  await page.evaluate(
    ([w, h]) =>
      window.studio.cabinet(w, h, {
        painted: ['leds', 'amplifiers', 'servos', 'wires'],
        open: [
          ['amplifiers', 1],
          ['leds', 0.6],
        ],
      }),
    [width, height],
  );
  await writeFile('.art-proof/cabinet-bare.png', await page.screenshot());
  await page.evaluate(
    ([w, h]) =>
      window.studio.cabinet(w, h, {
        focus: 'amplifiers',
        open: [['amplifiers', 1]],
        held: 'amplifiers:0',
      }),
    [width, height],
  );
  await writeFile('.art-proof/cabinet-focus.png', await page.screenshot());
}
await browser.close();
