#!/usr/bin/env node
/**
 * Manual ATS text extraction & kerning word-split check.
 *
 * Compiles KERNING_STRESS_PROFILE through /api/compile for each template,
 * extracts text via Python `pypdf` (plus `pdfminer.six` or `PyMuPDF` if
 * installed), and reports any kerning-split words (e.g., "New Y ork").
 *
 * Usage:
 *   node scripts/check-ats-extraction.mjs
 *   node scripts/check-ats-extraction.mjs --templates=modern-sans,jake
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync, spawn } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const SERVER_PORT = Number(process.env.ATS_CHECK_SERVER_PORT || 5001);
const SERVER_URL = `http://localhost:${SERVER_PORT}`;
const COMPILE_DELAY_MS = 6500; // Respect 10 req/min compileLimiter

const { getAllTemplates } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'client/src/templates/registry.js')).href
);
const { KERNING_STRESS_PROFILE, KERNING_STRESS_TOKENS } = await import(
  pathToFileURL(path.join(ROOT_DIR, 'client/src/templates/sampleProfile.js')).href
);

function parseArgs(argv) {
  let templates = null;
  for (const arg of argv) {
    if (arg.startsWith('--templates=')) {
      templates = arg
        .slice('--templates='.length)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return { templates };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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
    await sleep(350);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function startExpressServer() {
  const proc = spawn('node', ['server/src/server.js'], {
    cwd: ROOT_DIR,
    env: { ...process.env, PORT: String(SERVER_PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  proc.stdout.on('data', () => {});
  proc.stderr.on('data', () => {});
  return proc;
}

function extractPdfWithPython(pdfPath) {
  const pyScript = `
import json, sys

pdf_path = sys.argv[1]
results = {}

try:
    from pypdf import PdfReader
    reader = PdfReader(pdf_path)
    pages = [page.extract_text() or '' for page in reader.pages]
    results['pypdf'] = {'pages': pages, 'pageCount': len(reader.pages)}
except Exception as e:
    results['pypdf_error'] = str(e)

# Optional secondary extractor if already installed (no new installs)
secondary_done = False
try:
    import fitz
    doc = fitz.open(pdf_path)
    pages = [page.get_text('text') or '' for page in doc]
    results['pymupdf'] = {'pages': pages, 'pageCount': len(doc)}
    secondary_done = True
except ImportError:
    pass

if not secondary_done:
    try:
        from pdfminer.high_level import extract_text
        txt = extract_text(pdf_path)
        results['pdfminer'] = {'pages': [txt], 'pageCount': None}
    except ImportError:
        pass

print(json.dumps(results))
`;
  const raw = execFileSync('python3', ['-c', pyScript, pdfPath], {
    encoding: 'utf8',
    maxBuffer: 4 * 1024 * 1024,
  });
  return JSON.parse(raw);
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Finds occurrences of expected tokens that were split with internal whitespace
 * (e.g., "Y ork", "T o", "W aymo"), or tokens missing altogether.
 */
function analyzeExtractedText(fullText, expectedTokens) {
  const lines = fullText.split(/\r?\n/);
  const flatText = lines.join(' ');
  const splitFindings = [];
  const missingTokens = [];

  for (const token of expectedTokens) {
    const chars = [...token];
    // Allow spaces inside the token to catch kerning splits, bounded by non-letters
    const splitPattern = chars.map((c) => escapeRegex(c)).join('[ \\t]*');
    const regex = new RegExp(`(?<![A-Za-z])${splitPattern}(?![A-Za-z])`, 'g');
    const matches = [...flatText.matchAll(regex)].map((m) => m[0]);

    const intactMatches = matches.filter((m) => m === token);
    const brokenMatches = matches.filter((m) => m !== token);

    if (brokenMatches.length > 0) {
      for (const broken of new Set(brokenMatches)) {
        const lineHit = lines.find((l) => l.includes(broken)) || '';
        splitFindings.push({
          expected: token,
          extracted: broken,
          line: lineHit.trim(),
        });
      }
    } else if (intactMatches.length === 0) {
      // Check across line-by-line for cases where a split also crosses punctuation or weird spacing
      missingTokens.push(token);
    }
  }

  return { splitFindings, missingTokens };
}

async function main() {
  const { templates: filterIds } = parseArgs(process.argv.slice(2));
  const allTemplates = getAllTemplates();
  const targets = filterIds
    ? allTemplates.filter((t) => filterIds.includes(t.id))
    : allTemplates;

  if (targets.length === 0) {
    console.error('No matching templates found.');
    process.exit(1);
  }

  let serverProc = null;
  let startedServer = false;
  const tmpDir = fs.mkdtempSync(path.join(ROOT_DIR, '.tmp-ats-'));

  try {
    if (!(await isUrlUp(`${SERVER_URL}/api/health`))) {
      console.log(`Starting local Express server on port ${SERVER_PORT}...`);
      serverProc = startExpressServer();
      startedServer = true;
      await waitForUrl(`${SERVER_URL}/api/health`, 15000);
    }

    let totalSplits = 0;
    let totalMissing = 0;

    for (let i = 0; i < targets.length; i++) {
      const tpl = targets[i];
      if (i > 0) {
        await sleep(COMPILE_DELAY_MS);
      }

      const tex = tpl.generate({ ...KERNING_STRESS_PROFILE, templateId: tpl.id });
      const res = await fetch(`${SERVER_URL}/api/compile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tex }),
        signal: AbortSignal.timeout(35000),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        console.error(`[${tpl.id}] Compile failed (HTTP ${res.status}): ${errText}`);
        process.exitCode = 1;
        continue;
      }

      const pdfBuf = Buffer.from(await res.arrayBuffer());
      const pdfPath = path.join(tmpDir, `${tpl.id}-stress.pdf`);
      fs.writeFileSync(pdfPath, pdfBuf);

      const extracted = extractPdfWithPython(pdfPath);
      const extractors = Object.keys(extracted).filter((k) => !k.endsWith('_error'));

      console.log(`\n=== ${tpl.id} (${tpl.name}) ===`);
      for (const extName of extractors) {
        const info = extracted[extName];
        const fullText = info.pages.join('\n');
        const { splitFindings, missingTokens } = analyzeExtractedText(fullText, KERNING_STRESS_TOKENS);
        totalSplits += splitFindings.length;
        totalMissing += missingTokens.length;

        console.log(`Extractor: ${extName} (${info.pageCount ?? '?'} page(s))`);
        if (splitFindings.length === 0 && missingTokens.length === 0) {
          console.log('  ✅ 0 split words, 0 missing stress tokens.');
        } else {
          for (const f of splitFindings) {
            console.log(`  ❌ SPLIT: "${f.expected}" -> "${f.extracted}" (line: ${f.line})`);
          }
          for (const m of missingTokens) {
            console.log(`  ⚠️  MISSING: "${m}"`);
          }
        }
        console.log('  --- Extracted lines ---');
        fullText.split(/\r?\n/).forEach((line, idx) => {
          console.log(`  ${String(idx + 1).padStart(2, ' ')}: ${line}`);
        });
      }
      if (extractors.length === 1 && extractors[0] === 'pypdf') {
        console.log('  (Note: neither pdfminer.six nor PyMuPDF is installed; pypdf only.)');
      }
    }

    if (totalSplits > 0 || totalMissing > 0) {
      console.error(`\nATS check failed: ${totalSplits} split word(s), ${totalMissing} missing token(s).`);
      process.exitCode = 1;
    } else {
      console.log('\n✅ All checked templates passed ATS kerning extraction with zero split words!');
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (startedServer && serverProc) {
      serverProc.kill('SIGTERM');
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
