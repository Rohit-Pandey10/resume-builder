#!/usr/bin/env node
/**
 * Generates static, white-flattened WebP thumbnails (~600px wide, < 60 KB)
 * for every registered template using DENSE_SAMPLE_PROFILE.
 *
 * Usage:
 *   npm run templates:thumbs
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT_DIR, 'client', 'public', 'templates');
const SERVER_PORT = Number(process.env.THUMBS_SERVER_PORT || 5001);
const SERVER_URL = `http://localhost:${SERVER_PORT}`;
const COMPILE_DELAY_MS = 6500; // Stay safely under 10 req/min compileLimiter
const TARGET_WIDTH = 600;
const MAX_BYTES = 60 * 1024;

const pwPath = path.join(ROOT_DIR, 'client', 'node_modules', 'playwright', 'index.mjs');
if (!fs.existsSync(pwPath)) {
  console.error('Error: Playwright not found at client/node_modules/playwright. Run `npm run install:all` first.');
  process.exit(1);
}
const { chromium } = await import(pathToFileURL(pwPath).href);

const { getAllTemplates } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'client/src/templates/registry.js')).href
);
const { DENSE_SAMPLE_PROFILE } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'client/src/templates/sampleProfile.js')).href
);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function hasCommand(cmd) {
  try {
    execFileSync('which', [cmd], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

async function isUrlUp(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
    return res.ok;
  } catch {
    return false;
  }
}

async function waitForUrl(url, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await isUrlUp(url)) return true;
    await sleep(300);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function rasterizePdfPage1ToPng(pdfPath, pngPath) {
  if (hasCommand('pdftoppm')) {
    const prefix = pngPath.replace(/\.png$/, '');
    execFileSync(
      'pdftoppm',
      ['-png', '-singlefile', '-f', '1', '-l', '1', '-scale-to-x', String(TARGET_WIDTH), '-scale-to-y', '-1', pdfPath, prefix],
      { stdio: 'pipe' }
    );
    return;
  }
  if (hasCommand('sips')) {
    execFileSync(
      'sips',
      ['-s', 'format', 'png', '--resampleWidth', String(TARGET_WIDTH), pdfPath, '--out', pngPath],
      { stdio: 'pipe' }
    );
    return;
  }
  throw new Error('Neither pdftoppm nor sips is available to rasterize PDF page 1.');
}

async function encodeWhiteFlattenedWebp(page, pngPath) {
  const pngBase64 = fs.readFileSync(pngPath).toString('base64');
  const dataUrl = `data:image/png;base64,${pngBase64}`;

  const qualities = [0.82, 0.78, 0.74, 0.68, 0.62];
  for (const q of qualities) {
    const { webpBase64, width, height } = await page.evaluate(
      async ({ src, targetWidth, quality }) => {
        const img = new Image();
        await new Promise((resolve, reject) => {
          img.onload = resolve;
          img.onerror = reject;
          img.src = src;
        });

        const w = targetWidth;
        const h = Math.round((img.naturalHeight / img.naturalWidth) * w);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        // Flatten transparent alpha onto solid white so WebP never renders black
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        const webpUrl = canvas.toDataURL('image/webp', quality);
        return {
          webpBase64: webpUrl.split(',')[1],
          width: w,
          height: h,
        };
      },
      { src: dataUrl, targetWidth: TARGET_WIDTH, quality: q }
    );

    const buf = Buffer.from(webpBase64, 'base64');
    if (buf.length <= MAX_BYTES || q === qualities[qualities.length - 1]) {
      return { buf, width, height, quality: q };
    }
  }
  throw new Error('Failed to encode WebP');
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(ROOT_DIR, '.tmp-thumbs-'));
  let serverProc = null;
  let startedServer = false;
  let browser = null;

  try {
    if (!(await isUrlUp(`${SERVER_URL}/api/health`))) {
      console.log(`Starting local Express server on port ${SERVER_PORT}...`);
      serverProc = spawn('node', ['server/src/server.js'], {
        cwd: ROOT_DIR,
        env: { ...process.env, PORT: String(SERVER_PORT) },
        stdio: 'ignore',
      });
      startedServer = true;
      await waitForUrl(`${SERVER_URL}/api/health`, 15000);
    }

    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();

    const templates = getAllTemplates();
    for (let i = 0; i < templates.length; i++) {
      const tpl = templates[i];
      if (i > 0) await sleep(COMPILE_DELAY_MS);

      const tex = tpl.generate({ ...DENSE_SAMPLE_PROFILE, templateId: tpl.id });
      const res = await fetch(`${SERVER_URL}/api/compile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tex }),
        signal: AbortSignal.timeout(35000),
      });
      if (!res.ok) {
        throw new Error(`[${tpl.id}] Compile failed (HTTP ${res.status}): ${await res.text()}`);
      }

      const pdfBuf = Buffer.from(await res.arrayBuffer());
      const tmpPdf = path.join(tmpDir, `${tpl.id}.pdf`);
      const tmpPng = path.join(tmpDir, `${tpl.id}.png`);
      fs.writeFileSync(tmpPdf, pdfBuf);

      rasterizePdfPage1ToPng(tmpPdf, tmpPng);
      const { buf, width, height, quality } = await encodeWhiteFlattenedWebp(page, tmpPng);

      if (buf.length > MAX_BYTES) {
        throw new Error(`[${tpl.id}] Thumbnail ${buf.length} bytes exceeds 60 KB cap.`);
      }

      const outWebp = path.join(OUT_DIR, `${tpl.id}.webp`);
      fs.writeFileSync(outWebp, buf);
      console.log(
        `✅ ${path.relative(ROOT_DIR, outWebp)} (${width}x${height}, ${(buf.length / 1024).toFixed(1)} KB, q=${quality})`
      );
    }
  } finally {
    if (browser) await browser.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (startedServer && serverProc) serverProc.kill('SIGTERM');
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
