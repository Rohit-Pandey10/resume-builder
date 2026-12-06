#!/usr/bin/env node
/**
 * Automated design & UX review screenshot generator.
 *
 * Usage:
 *   npm run review:shots
 *   npm run review:shots -- --only=editor-experience,dashboard
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const REVIEW_DIR = path.join(ROOT_DIR, 'review');
const MANIFEST_PATH = path.join(REVIEW_DIR, 'manifest.json');

const CLIENT_URL = 'http://localhost:5173';
const SERVER_URL = 'http://localhost:5001';
const MAX_DIR_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_FILE_COUNT = 40;
const TARGET_FILE_BYTES = 300 * 1024; // ~300 KB advisory

const VIEWPORT_DESKTOP = { width: 1440, height: 900 };
const VIEWPORT_EDITOR = { width: 1440, height: 1300 };
const VIEWPORT_MOBILE = { width: 390, height: 844 };

// Load Playwright from client/node_modules
const pwPath = path.join(ROOT_DIR, 'client', 'node_modules', 'playwright', 'index.mjs');
if (!fs.existsSync(pwPath)) {
  console.error('Error: Playwright not found at client/node_modules/playwright. Run `npm run install:all` first.');
  process.exit(1);
}
const { chromium } = await import(pathToFileURL(pwPath).href);

// Load starterProfile & latexGenerator from client/src/utils
const { createStarterProfile } = await import(pathToFileURL(path.join(ROOT_DIR, 'client/src/utils/starterProfile.js')).href);
const { generateLatex } = await import(pathToFileURL(path.join(ROOT_DIR, 'client/src/utils/latexGenerator.js')).href);
const { getAllTemplates } = await import(pathToFileURL(path.join(ROOT_DIR, 'client/src/templates/registry.js')).href);
const { FULL_SAMPLE_PROFILE } = await import(pathToFileURL(path.join(ROOT_DIR, 'client/src/templates/sampleProfile.js')).href);
const { GUEST_STORAGE_KEY, GUEST_MODE_KEY } = await import(pathToFileURL(path.join(ROOT_DIR, 'client/src/stores/profileStore.js')).href);

function buildSeedProfiles() {
  const primary = createStarterProfile('jake.example@university.edu', 'guest-review-1');
  primary.profileName = 'SWE Intern - General';
  primary.isFavorite = true;
  primary.updatedAt = new Date().toISOString();
  primary.customSections = [
    {
      sectionTitle: 'Leadership & Awards',
      enabled: true,
      items: [
        {
          title: 'ACM Student Chapter',
          subtitle: 'Technical Workshop Lead',
          date: 'Sep 2023 - Present',
          description: '',
          bullets: [
            { text: 'Organized weekly algorithms and system design workshops for 80+ undergraduate members.', enabled: true },
            { text: '1st Place, State University Annual Hackathon (2023) out of 45 teams.', enabled: true },
          ],
          enabled: true,
        },
      ],
    },
  ];

  const secondary = createStarterProfile('alex.rivera@example.com', 'guest-review-2');
  secondary.profileName = 'Backend Engineer - Distributed Systems';
  secondary.templateId = 'modern-sans';
  secondary.isFavorite = false;
  secondary.updatedAt = new Date(Date.now() - 86400_000 * 2).toISOString();
  secondary.basics.fullName = 'Alex Rivera';
  secondary.basics.email = 'alex.rivera@example.com';
  secondary.basics.location = 'Seattle, WA';
  secondary.education = [
    {
      institution: 'Georgia Institute of Technology',
      degree: 'M.S. in Computer Science',
      location: 'Atlanta, GA',
      startDate: 'Aug 2021',
      endDate: 'May 2023',
      gpa: '3.92 / 4.0',
      enabled: true,
    },
  ];
  secondary.experience = [
    {
      company: 'CloudScale Systems',
      role: 'Distributed Systems Engineer',
      location: 'Seattle, WA',
      startDate: 'Jun 2023',
      endDate: 'Present',
      bullets: [
        { text: 'Designed sharded Raft consensus storage layer handling 120k writes/sec with sub-10ms p99 latency.', enabled: true },
      ],
      enabled: true,
    },
  ];
  secondary.projects = [
    {
      title: 'RaftKV Consensus Engine',
      techStack: ['Go', 'Rust', 'gRPC', 'Docker'],
      link: 'https://github.com/example/raftkv',
      bullets: [
        { text: 'Implemented leader election, log replication, and snapshotting from scratch in Go.', enabled: true },
      ],
      enabled: true,
    },
  ];
  secondary.skills = {
    languages: ['Go', 'Rust', 'Python', 'SQL'],
    frameworks: ['gRPC', 'Kubernetes', 'Terraform'],
    developerTools: ['Docker', 'Prometheus', 'Linux'],
    libraries: ['etcd', 'RocksDB'],
  };

  return {
    version: 1,
    profiles: [primary, secondary],
    activeProfileId: primary._id,
    dirty: false,
    updatedAt: new Date().toISOString(),
  };
}

function parseOnlyArg() {
  const arg = process.argv.find((a) => a.startsWith('--only='));
  if (!arg) return null;
  const raw = arg.slice('--only='.length).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  return raw.length > 0 ? raw : null;
}

const ALIAS_MAP = {
  header: ['landing-hero'],
  hero: ['landing-hero'],
  bento: ['landing-bento'],
  landing: ['landing-hero', 'landing-bento', 'landing-mobile'],
  dashboard: ['dashboard'],
  basics: ['editor-basics'],
  education: ['editor-education'],
  experience: ['editor-experience'],
  projects: ['editor-projects'],
  skills: ['editor-skills'],
  custom: ['editor-custom'],
  customsections: ['editor-custom'],
  latex: ['editor-latex-preview'],
  pdf: ['editor-pdf-compiled', 'resume-page1', ...getAllTemplates().map((t) => `resume-${t.id}-page1`)],
  mobile: ['landing-mobile', 'editor-mobile', 'template-gallery-mobile'],
  gallery: ['template-gallery', 'template-gallery-mobile'],
  switcher: ['editor-template-switcher'],
  templates: ['template-gallery', 'template-gallery-mobile', 'editor-template-switcher', ...getAllTemplates().map((t) => `resume-${t.id}-page1`)],
  import: ['modal-import'],
  error: ['modal-compile-error'],
  undo: ['toast-undo'],
  resume: ['resume-page1', ...getAllTemplates().map((t) => `resume-${t.id}-page1`)],
};

function expandOnlyFilter(onlyList) {
  if (!onlyList) return null;
  const set = new Set();
  for (const token of onlyList) {
    const clean = token.replace(/\.png$/i, '');
    if (ALIAS_MAP[clean]) {
      ALIAS_MAP[clean].forEach((t) => set.add(t));
    } else {
      set.add(clean);
    }
  }
  return set;
}

async function isUrlUp(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(1500) });
    return res.ok || res.status < 500;
  } catch {
    return false;
  }
}

async function waitForUrl(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await isUrlUp(url)) return true;
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

function startDevProcess(npmArgs, label) {
  const child = spawn('npm', npmArgs, {
    cwd: ROOT_DIR,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  });
  child.stderr.on('data', (chunk) => {
    const text = chunk.toString();
    if (text.toLowerCase().includes('error')) {
      process.stderr.write(`[${label}] ${text}`);
    }
  });
  return child;
}

function stopDevProcess(child) {
  if (!child || !child.pid) return;
  try {
    process.kill(-child.pid, 'SIGTERM');
  } catch {
    try {
      child.kill('SIGTERM');
    } catch {
      // ignore
    }
  }
}

async function seedGuestPage(page, seedState, hash = '#/', { autoCompile = true } = {}) {
  await page.addInitScript(
    ({ storageKey, modeKey, state, autoCompileFlag }) => {
      window.localStorage.setItem(modeKey, 'guest');
      window.localStorage.setItem(storageKey, JSON.stringify(state));
      window.localStorage.setItem('jakeresume:autoCompile', autoCompileFlag ? 'true' : 'false');
    },
    { storageKey: GUEST_STORAGE_KEY, modeKey: GUEST_MODE_KEY, state: seedState, autoCompileFlag: autoCompile }
  );
  await page.goto(`${CLIENT_URL}/${hash}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(350);
}

async function run() {
  fs.mkdirSync(REVIEW_DIR, { recursive: true });

  const onlyFilter = expandOnlyFilter(parseOnlyArg());
  const isPartial = Boolean(onlyFilter);

  // Clean existing screenshots before run
  const existingFiles = fs.readdirSync(REVIEW_DIR);
  for (const file of existingFiles) {
    if (!/\.(png|webp|jpe?g)$/i.test(file)) continue;
    const base = file.replace(/\.(png|webp|jpe?g)$/i, '');
    if (!isPartial || onlyFilter.has(base)) {
      fs.unlinkSync(path.join(REVIEW_DIR, file));
    }
  }

  let clientProc = null;
  let serverProc = null;

  try {
    // Ensure client dev server is running
    if (!(await isUrlUp(CLIENT_URL))) {
      console.log('Starting Vite dev server...');
      clientProc = startDevProcess(['run', 'dev:client'], 'client');
      const ready = await waitForUrl(CLIENT_URL, 25000);
      if (!ready) {
        throw new Error(`Client dev server did not become ready at ${CLIENT_URL}`);
      }
    }

    const seedState = buildSeedProfiles();
    const primaryId = seedState.activeProfileId;

    const browser = await chromium.launch({ headless: true });
    const captured = [];

    const shouldRun = (id) => !onlyFilter || onlyFilter.has(id);

    async function waitForGalleryImages(page) {
      await page.locator('.jr-template-gallery-modal').waitFor({ state: 'visible', timeout: 5000 });
      await page.evaluate(async () => {
        const imgs = [...document.querySelectorAll('.jr-tpl-card-img')];
        await Promise.all(
          imgs.map((img) => {
            img.loading = 'eager';
            if (img.complete && img.naturalWidth > 0) return Promise.resolve();
            return new Promise((res) => {
              img.addEventListener('load', res, { once: true });
              img.addEventListener('error', res, { once: true });
              setTimeout(res, 3000);
            });
          })
        );
      });
      await page.waitForTimeout(250);
    }

    async function saveShot(page, id, description, viewport, sourceComponent) {
      if (viewport.width <= 450) {
        const overflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }));
        if (overflow.scrollWidth > overflow.innerWidth) {
          console.warn(
            `  [warn] ${id}.png has horizontal overflow: scrollWidth=${overflow.scrollWidth} > innerWidth=${overflow.innerWidth}`
          );
        }
      }
      const filename = `${id}.png`;
      const outPath = path.join(REVIEW_DIR, filename);
      await page.screenshot({ path: outPath, type: 'png' });
      const stat = fs.statSync(outPath);
      if (stat.size > TARGET_FILE_BYTES) {
        console.warn(`  [warn] ${filename} is ${(stat.size / 1024).toFixed(1)} KB (> 300 KB)`);
      }
      captured.push({
        filename,
        description,
        viewport: `${viewport.width}x${viewport.height}`,
        sourceComponent,
        capturedAt: new Date().toISOString(),
        sizeBytes: stat.size,
      });
      console.log(`  captured ${filename} (${(stat.size / 1024).toFixed(1)} KB)`);
    }

    // 1. Landing Hero & Bento (Desktop) + S2 logged-out Sign in verification
    if (shouldRun('landing-hero') || shouldRun('landing-bento')) {
      const ctx = await browser.newContext({ viewport: VIEWPORT_DESKTOP, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.goto(`${CLIENT_URL}/#/`, { waitUntil: 'networkidle' });
      await page.evaluate(() => {
        window.localStorage.clear();
        window.sessionStorage.clear();
      });
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForTimeout(400);

      if (shouldRun('landing-hero')) {
        await saveShot(
          page,
          'landing-hero',
          'Landing page hero and Stageshow product showcase (desktop)',
          VIEWPORT_DESKTOP,
          'client/src/components/AuthModal.jsx, client/src/components/stageshow/StageshowProductHero.jsx'
        );
      }

      if (shouldRun('landing-bento')) {
        const bento = page.locator('.jr-bento-grid, .jr-stageshow-bento-grid, [class*="bento"]').first();
        if (await bento.count()) {
          await bento.scrollIntoViewIfNeeded();
          await page.waitForTimeout(300);
        } else {
          await page.evaluate(() => window.scrollBy(0, 750));
          await page.waitForTimeout(300);
        }
        await saveShot(
          page,
          'landing-bento',
          'Landing page 3-card Stageshow bento grid (desktop)',
          VIEWPORT_DESKTOP,
          'client/src/components/stageshow/StageshowBento.jsx'
        );
      }

      await ctx.close();
    }

    // 2. Landing Mobile
    if (shouldRun('landing-mobile')) {
      const ctx = await browser.newContext({ viewport: VIEWPORT_MOBILE, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.goto(`${CLIENT_URL}/#/`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(400);
      await saveShot(
        page,
        'landing-mobile',
        'Landing page on mobile viewport',
        VIEWPORT_MOBILE,
        'client/src/components/AuthModal.jsx'
      );
      await ctx.close();
    }

    // 3. Resumes Dashboard (Desktop)
    if (shouldRun('dashboard')) {
      const ctx = await browser.newContext({ viewport: VIEWPORT_DESKTOP, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await seedGuestPage(page, seedState, '#/resumes');
      await saveShot(
        page,
        'dashboard',
        'Resumes dashboard with 2 seeded guest resumes (shows ResumeMiniPreview variants)',
        VIEWPORT_DESKTOP,
        'client/src/components/ResumeDashboard.jsx'
      );
      await ctx.close();
    }

    // 3b. Template Gallery Modal (Desktop 1440x900)
    if (shouldRun('template-gallery')) {
      const ctx = await browser.newContext({ viewport: VIEWPORT_DESKTOP, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await seedGuestPage(page, seedState, '#/resumes');
      await page.getByRole('button', { name: /Create new resume/i }).first().click();
      await waitForGalleryImages(page);
      await saveShot(
        page,
        'template-gallery',
        'Template Gallery modal opened from dashboard (desktop 1440x900)',
        VIEWPORT_DESKTOP,
        'client/src/components/TemplateGalleryModal.jsx'
      );
      await ctx.close();
    }

    // 3c. Template Gallery Modal (Mobile 390x844)
    if (shouldRun('template-gallery-mobile')) {
      const ctx = await browser.newContext({ viewport: VIEWPORT_MOBILE, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await seedGuestPage(page, seedState, '#/resumes');
      await page.getByRole('button', { name: /Create new resume/i }).first().click();
      await waitForGalleryImages(page);
      await saveShot(
        page,
        'template-gallery-mobile',
        'Template Gallery modal on mobile viewport (390x844)',
        VIEWPORT_MOBILE,
        'client/src/components/TemplateGalleryModal.jsx'
      );
      await ctx.close();
    }

    // 4. Editor Sections & Previews (Desktop 1440x1300)
    const editorSections = [
      { id: 'editor-basics', label: 'Personal info', desc: 'Editor Basics form section', src: 'client/src/components/LeftPanel/BasicsSection.jsx' },
      { id: 'editor-education', label: 'Education', desc: 'Editor Education form section', src: 'client/src/components/LeftPanel/EducationSection.jsx' },
      { id: 'editor-experience', label: 'Experience', desc: 'Editor Experience form section', src: 'client/src/components/LeftPanel/ExperienceSection.jsx' },
      { id: 'editor-projects', label: 'Projects', desc: 'Editor Projects form section', src: 'client/src/components/LeftPanel/ProjectsSection.jsx' },
      { id: 'editor-skills', label: 'Skills', desc: 'Editor Skills form section', src: 'client/src/components/LeftPanel/SkillsSection.jsx' },
      { id: 'editor-custom', label: 'Custom', desc: 'Editor Custom Sections form', src: 'client/src/components/LeftPanel/CustomSections.jsx' },
    ];

    const needsEditorDesktop =
      editorSections.some((s) => shouldRun(s.id)) ||
      shouldRun('editor-latex-preview');

    if (needsEditorDesktop) {
      const ctx = await browser.newContext({ viewport: VIEWPORT_EDITOR, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await seedGuestPage(page, seedState, `#/edit/${primaryId}`, { autoCompile: false });

      for (const sec of editorSections) {
        if (!shouldRun(sec.id)) continue;
        const stepBtn = page.locator('nav[aria-label="Resume sections"] button', { hasText: sec.label }).first();
        if (await stepBtn.count()) {
          await stepBtn.click();
          await page.waitForTimeout(250);
        }
        await saveShot(page, sec.id, sec.desc, VIEWPORT_EDITOR, sec.src);
      }

      if (shouldRun('editor-latex-preview')) {
        const latexTab = page.getByRole('tab', { name: /LaTeX/i }).or(page.getByRole('button', { name: /LaTeX/i })).first();
        if (await latexTab.count()) {
          await latexTab.click();
          await page.waitForTimeout(300);
        }
        await saveShot(
          page,
          'editor-latex-preview',
          'Full editor with LaTeX source preview tab open',
          VIEWPORT_EDITOR,
          'client/src/components/RightPanel/LatexPreview.jsx'
        );
      }

      await ctx.close();
    }

    // 4b. Modals & Toasts (Desktop 1440x900)
    if (shouldRun('modal-import') || shouldRun('modal-compile-error') || shouldRun('toast-undo')) {
      const ctx = await browser.newContext({ viewport: VIEWPORT_DESKTOP, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await seedGuestPage(page, seedState, `#/edit/${primaryId}`, { autoCompile: false });

      if (shouldRun('modal-import')) {
        const importBtn = page.getByRole('button', { name: /Import resume/i }).first();
        if (await importBtn.count()) {
          await importBtn.click();
          await page.waitForTimeout(300);
        }
        await saveShot(
          page,
          'modal-import',
          'Import Resume modal (JSON paste / AI prompt)',
          VIEWPORT_DESKTOP,
          'client/src/components/ImportResumeModal.jsx'
        );
        await page.keyboard.press('Escape');
        await page.waitForTimeout(200);
      }

      if (shouldRun('modal-compile-error')) {
        await page.route('**/api/compile', async (route) => {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: '! Undefined control sequence.\nl.42 \\badCommand\nPreview error captured for design review.' }),
          });
        });
        const compileBtn = page.getByRole('button', { name: /Compile PDF/i }).first();
        if (await compileBtn.count()) {
          await compileBtn.click();
          await page.waitForTimeout(500);
        }
        await saveShot(
          page,
          'modal-compile-error',
          'Compilation Error modal with fallback actions',
          VIEWPORT_DESKTOP,
          'client/src/components/CompilationErrorModal.jsx'
        );
        await page.unroute('**/api/compile');
        await page.keyboard.press('Escape');
        await page.waitForTimeout(200);
      }

      if (shouldRun('toast-undo')) {
        const expBtn = page.locator('nav[aria-label="Resume sections"] button', { hasText: 'Experience' }).first();
        if (await expBtn.count()) {
          await expBtn.click();
          await page.waitForTimeout(250);
        }
        const deleteBtn = page.getByRole('button', { name: /Delete|Remove/i }).first();
        if (await deleteBtn.count()) {
          await deleteBtn.click();
          await page.waitForTimeout(300);
        }
        await saveShot(
          page,
          'toast-undo',
          'Undo toast after deleting an entry in the editor',
          VIEWPORT_DESKTOP,
          'client/src/components/UndoToast.jsx'
        );
      }

      await ctx.close();
    }

    // 4c. Editor Template Switcher Open (Desktop 1440x900)
    if (shouldRun('editor-template-switcher')) {
      const ctx = await browser.newContext({ viewport: VIEWPORT_DESKTOP, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await seedGuestPage(page, seedState, `#/edit/${primaryId}`, { autoCompile: false });
      const switcherBtn = page.locator('.jr-subbar-template-btn').first();
      await switcherBtn.waitFor({ state: 'visible', timeout: 5000 });
      await switcherBtn.click();
      await waitForGalleryImages(page);
      await saveShot(
        page,
        'editor-template-switcher',
        'Editor with Change template modal open showing current template highlighted',
        VIEWPORT_DESKTOP,
        'client/src/components/EditorSubbar.jsx, client/src/components/TemplateGalleryModal.jsx'
      );
      await ctx.close();
    }

    // 5. Editor Mobile (390x844)
    if (shouldRun('editor-mobile')) {
      const ctx = await browser.newContext({ viewport: VIEWPORT_MOBILE, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await seedGuestPage(page, seedState, `#/edit/${primaryId}`, { autoCompile: false });
      const expChip = page.locator('.jr-stepper-chip-rail button[role="tab"]', { hasText: 'Experience' }).first();
      if (await expChip.count()) {
        await expChip.click();
        await page.waitForTimeout(300);
      }
      await saveShot(
        page,
        'editor-mobile',
        'Editor Experience section on mobile viewport',
        VIEWPORT_MOBILE,
        'client/src/App.jsx, client/src/components/EditorStepper.jsx'
      );
      await ctx.close();
    }

    // 6. Compiled PDF page 1 via /api/compile + sips rasterization (and editor-pdf-compiled.png + per-template resume-<id>-page1.png)
    const allTemplates = getAllTemplates();
    const wantsAnyTemplatePage1 = allTemplates.some((t) => shouldRun(`resume-${t.id}-page1`));
    if (shouldRun('resume-page1') || shouldRun('editor-pdf-compiled') || wantsAnyTemplatePage1) {
      try {
        if (!(await isUrlUp(`${SERVER_URL}/api/health`))) {
          console.log('Starting Express server for /api/compile...');
          serverProc = startDevProcess(['run', 'dev:server'], 'server');
          await waitForUrl(`${SERVER_URL}/api/health`, 15000);
        }

        const compileAndRasterize = async (profile, outPngPath) => {
          const tex = generateLatex(profile);
          const compileRes = await fetch(`${SERVER_URL}/api/compile`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tex }),
            signal: AbortSignal.timeout(35000),
          });
          if (!compileRes.ok) {
            throw new Error(`/api/compile returned HTTP ${compileRes.status}`);
          }
          const pdfBuf = Buffer.from(await compileRes.arrayBuffer());
          const tmpPdf = path.join(REVIEW_DIR, `.tmp-${path.basename(outPngPath, '.png')}.pdf`);
          fs.writeFileSync(tmpPdf, pdfBuf);
          try {
            execFileSync('sips', ['-s', 'format', 'png', '-Z', '1400', tmpPdf, '--out', outPngPath], { stdio: 'pipe' });
          } finally {
            if (fs.existsSync(tmpPdf)) fs.unlinkSync(tmpPdf);
          }
        };

        const page1Png = path.join(REVIEW_DIR, 'resume-page1.png');
        if (shouldRun('resume-page1') || shouldRun('editor-pdf-compiled')) {
          await compileAndRasterize(seedState.profiles[0], page1Png);
          if (shouldRun('resume-page1')) {
            const stat = fs.statSync(page1Png);
            captured.push({
              filename: 'resume-page1.png',
              description: "Compiled Jake's Resume PDF page 1 rasterized via sips",
              viewport: 'A4/Letter (~1082x1400)',
              sourceComponent: 'client/src/utils/latexGenerator.js',
              capturedAt: new Date().toISOString(),
              sizeBytes: stat.size,
            });
            console.log(`  captured resume-page1.png (${(stat.size / 1024).toFixed(1)} KB)`);
          }

          if (shouldRun('editor-pdf-compiled')) {
            const b64 = fs.readFileSync(page1Png).toString('base64');
            const ctx = await browser.newContext({ viewport: VIEWPORT_EDITOR, deviceScaleFactor: 1 });
            const page = await ctx.newPage();
            await seedGuestPage(page, seedState, `#/edit/${primaryId}`, { autoCompile: true });
            await page.locator('.jr-pdf-paper-frame').waitFor({ state: 'visible', timeout: 35000 });
            await page.evaluate((dataUrl) => {
              const frame = document.querySelector('.jr-pdf-paper-frame');
              if (frame) {
                frame.innerHTML = `<img src="${dataUrl}" alt="Compiled Resume PDF Page 1" style="width:100%;height:auto;display:block;" />`;
                frame.style.minHeight = 'auto';
              }
            }, `data:image/png;base64,${b64}`);
            await page.waitForTimeout(250);
            await saveShot(
              page,
              'editor-pdf-compiled',
              'Full editor with compiled PDF visible in preview pane (rasterized page 1)',
              VIEWPORT_EDITOR,
              'client/src/components/RightPanel/PdfPreviewPlaceholder.jsx'
            );
            await ctx.close();
            if (!shouldRun('resume-page1') && fs.existsSync(page1Png)) {
              fs.unlinkSync(page1Png);
            }
          }
        }

        for (const tpl of allTemplates) {
          const shotName = `resume-${tpl.id}-page1`;
          if (!shouldRun(shotName)) continue;
          const outPng = path.join(REVIEW_DIR, `${shotName}.png`);
          try {
            if (fs.existsSync(page1Png) || allTemplates.indexOf(tpl) > 0) {
              await new Promise((r) => setTimeout(r, 6500));
            }
            await compileAndRasterize({ ...FULL_SAMPLE_PROFILE, templateId: tpl.id }, outPng);
            const stat = fs.statSync(outPng);
            captured.push({
              filename: `${shotName}.png`,
              description: `Compiled ${tpl.name} (${tpl.id}) PDF page 1 rasterized via sips`,
              viewport: 'A4/Letter (~1082x1400)',
              sourceComponent: `client/src/templates/${tpl.id}/index.js`,
              capturedAt: new Date().toISOString(),
              sizeBytes: stat.size,
            });
            console.log(`  captured ${shotName}.png (${(stat.size / 1024).toFixed(1)} KB)`);
          } catch (tplErr) {
            console.warn(`  [warn] Skipping ${shotName}.png: ${tplErr.message}`);
          }
        }
      } catch (err) {
        console.warn(`  [warn] Skipping compiled PDF shot(s): ${err.message}`);
      }
    }

    await browser.close();

    // Merge manifest if partial run, otherwise replace
    let finalEntries = captured;
    if (isPartial && fs.existsSync(MANIFEST_PATH)) {
      try {
        const prev = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
        const prevMap = new Map((prev.screenshots || []).map((s) => [s.filename, s]));
        for (const entry of captured) {
          prevMap.set(entry.filename, entry);
        }
        finalEntries = Array.from(prevMap.values()).filter((e) =>
          fs.existsSync(path.join(REVIEW_DIR, e.filename))
        );
      } catch {
        // fallback to captured
      }
    }

    const totalBytes = finalEntries.reduce((acc, s) => acc + (s.sizeBytes || 0), 0);
    const manifest = {
      generatedAt: new Date().toISOString(),
      totalFiles: finalEntries.length,
      totalBytes,
      screenshots: finalEntries,
    };
    fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n');

    if (totalBytes > MAX_DIR_BYTES) {
      console.warn(`\nWARNING: review/ folder size (${(totalBytes / 1024 / 1024).toFixed(2)} MB) exceeds 15 MB cap!`);
    }
    if (finalEntries.length > MAX_FILE_COUNT) {
      console.warn(`\nWARNING: review/ file count (${finalEntries.length}) exceeds 40 files cap!`);
    }

    console.log(`\nDone! ${finalEntries.length} screenshots in review/ (${(totalBytes / 1024).toFixed(1)} KB total).`);
  } finally {
    stopDevProcess(clientProc);
    stopDevProcess(serverProc);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
