import assert from 'node:assert/strict';
import {
  DEFAULT_TEMPLATE_ID,
  TEMPLATE_IDS,
  getAllTemplates,
  getTemplate,
  isValidTemplateId,
  resolveTemplateId,
} from './registry.js';
import { createStarterProfile } from '../utils/starterProfile.js';
import { normalizeProfile, serializeProfile } from '../utils/bulletHelper.js';
import { KERNING_STRESS_PROFILE, KERNING_STRESS_TOKENS } from './sampleProfile.js';
import { ALLOWED_TEMPLATE_IDS, sanitizeTemplateId } from '../../../server/src/constants/templates.js';

console.log('🧪 Starting Template Registry & Data Model Test Suite...');

// 1. Registry lookup & fallback
assert.equal(DEFAULT_TEMPLATE_ID, 'jake');
assert.equal(isValidTemplateId('jake'), true);
assert.equal(isValidTemplateId('non-existent'), false);
assert.equal(isValidTemplateId(null), false);
assert.equal(resolveTemplateId('non-existent'), 'jake');
assert.equal(resolveTemplateId(undefined), 'jake');
assert.equal(getTemplate('jake').id, 'jake');
assert.equal(getTemplate('unknown-id').id, 'jake');

const all = getAllTemplates();
assert.equal(all.length, 4);
assert.equal(getTemplate('classic-serif').id, 'classic-serif');
assert.equal(getTemplate('modern-sans').id, 'modern-sans');
assert.equal(getTemplate('compact-dense').id, 'compact-dense');
for (const tpl of all) {
  assert.equal(typeof tpl.id, 'string');
  assert.equal(typeof tpl.name, 'string');
  assert.equal(typeof tpl.description, 'string');
  assert.ok(Array.isArray(tpl.tags));
  assert.equal(typeof tpl.version, 'number');
  assert.equal(typeof tpl.generate, 'function');
  assert.equal(typeof tpl.thumbnail, 'string');
  assert.ok(tpl.pageBudget && typeof tpl.pageBudget.maxLines === 'number');
  assert.ok(tpl.miniPreview && typeof tpl.miniPreview.fontFamily === 'string');
}

// 2. Client/server template ID parity
assert.deepEqual([...TEMPLATE_IDS].sort(), [...ALLOWED_TEMPLATE_IDS].sort(), 'Client TEMPLATE_IDS must match server ALLOWED_TEMPLATE_IDS');
assert.equal(sanitizeTemplateId('unknown'), 'jake');

// 3. Starter profile & normalization/serialization defaults
const starter = createStarterProfile('test@example.com', 'test-1');
assert.equal(starter.templateId, 'jake');

const normalizedMissing = normalizeProfile({ profileName: 'Legacy' });
assert.equal(normalizedMissing.templateId, 'jake');

const normalizedBad = normalizeProfile({ profileName: 'Bad', templateId: 'invalid-template' });
assert.equal(normalizedBad.templateId, 'jake');

const serializedBad = serializeProfile({ profileName: 'Bad', templateId: 'invalid-template' });
assert.equal(serializedBad.templateId, 'jake');

// 4. Kerning stress profile font package & ATS token generation (no compile)
const expectedFontDirectives = {
  jake: {
    mustInclude: ['\\documentclass[letterpaper,11pt]{article}', '\\input{glyphtounicode}'],
    mustExclude: ['\\usepackage{mathpazo}', '\\usepackage{mathptmx}', 'helvet', 'tgheros'],
  },
  'classic-serif': {
    mustInclude: ['\\usepackage{mathpazo}', '\\pdfgentounicode=1'],
    mustExclude: ['helvet', 'tgheros', '\\usepackage{mathptmx}'],
  },
  'modern-sans': {
    mustInclude: ['\\usepackage[scale=0.96]{tgheros}', '\\renewcommand{\\familydefault}{\\sfdefault}', '\\pdfgentounicode=1'],
    mustExclude: ['{helvet}', '\\usepackage{mathpazo}', '\\usepackage{mathptmx}'],
  },
  'compact-dense': {
    mustInclude: ['\\usepackage{mathptmx}', '\\pdfgentounicode=1'],
    mustExclude: ['helvet', 'tgheros', '\\usepackage{mathpazo}'],
  },
};

for (const tpl of all) {
  const tex = tpl.generate({ ...KERNING_STRESS_PROFILE, templateId: tpl.id });
  const rule = expectedFontDirectives[tpl.id];
  assert.ok(rule, `Missing font package assertion rule for ${tpl.id}`);
  for (const snippet of rule.mustInclude) {
    assert.ok(tex.includes(snippet), `[${tpl.id}] .tex must include "${snippet}"`);
  }
  for (const forbidden of rule.mustExclude) {
    assert.ok(!tex.includes(forbidden), `[${tpl.id}] .tex must not include "${forbidden}"`);
  }
  for (const token of KERNING_STRESS_TOKENS) {
    assert.ok(tex.includes(token), `[${tpl.id}] .tex for stress profile must include token "${token}"`);
  }
}

console.log('✅ Template registry, fallback, and data model defaults passed.');
