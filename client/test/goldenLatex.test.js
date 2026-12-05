import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { generateLatex } from '../src/utils/latexGenerator.js';
import { getAllTemplates } from '../src/templates/registry.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const fixturesDir = path.join(__dirname, 'fixtures');

const fixtures = [
  { name: 'rich', jsonFile: 'richProfile.json', goldenBase: 'richProfile' },
  { name: 'legacy string-bullets', jsonFile: 'legacyBulletsProfile.json', goldenBase: 'legacyBulletsProfile' },
  { name: 'minimal', jsonFile: 'minimalProfile.json', goldenBase: 'minimalProfile' },
];

console.log('🧪 Running Golden LaTeX Byte-for-Byte Regression Suite...');

let allPassed = true;
const templates = getAllTemplates();

for (const tpl of templates) {
  for (const { name, jsonFile, goldenBase } of fixtures) {
    const jsonPath = path.join(fixturesDir, jsonFile);
    const goldenFile = tpl.id === 'jake'
      ? `${goldenBase}.golden.tex`
      : `${goldenBase}.${tpl.id}.golden.tex`;
    const goldenPath = path.join(fixturesDir, goldenFile);

    const rawData = fs.readFileSync(jsonPath, 'utf8');
    const profile = JSON.parse(rawData);
    // For Jake, test omitted templateId to preserve legacy behavior; for others, select templateId
    const inputProfile = tpl.id === 'jake' ? profile : { ...profile, templateId: tpl.id };
    const generatedLatex = generateLatex(inputProfile);

    if (tpl.id === 'jake') {
      const explicitJake = generateLatex({ ...profile, templateId: 'jake' });
      assert.equal(explicitJake, generatedLatex, `Explicit templateId='jake' must match omitted templateId for ${name}`);
    }

    if (process.argv.includes('--update-golden') && tpl.id !== 'jake') {
      fs.writeFileSync(goldenPath, generatedLatex, 'utf8');
      console.log(`  [UPDATED GOLDEN] ${goldenFile} written (${Buffer.byteLength(generatedLatex, 'utf8')} bytes)`);
    } else if (!fs.existsSync(goldenPath)) {
      console.error(`  ❌ Missing golden file: ${goldenFile}`);
      allPassed = false;
      continue;
    }

    const expectedGolden = fs.readFileSync(goldenPath, 'utf8');

    try {
      assert.equal(
        generatedLatex,
        expectedGolden,
        `Generated LaTeX does not match golden file byte-for-byte for: ${tpl.id} / ${name}`
      );
      assert.equal(
        Buffer.byteLength(generatedLatex, 'utf8'),
        Buffer.byteLength(expectedGolden, 'utf8'),
        `Byte length mismatch for fixture: ${tpl.id} / ${name}`
      );
      assert.ok(generatedLatex.includes('\\input{glyphtounicode}'), `${tpl.id} must include glyphtounicode`);
      assert.ok(generatedLatex.includes('\\pdfgentounicode=1'), `${tpl.id} must include pdfgentounicode=1`);
      console.log(`  ✅ [${tpl.id}] ${name} fixture passed byte-for-byte (${Buffer.byteLength(generatedLatex, 'utf8')} bytes)`);
    } catch (err) {
      console.error(`  ❌ Failed for fixture: ${tpl.id} / ${name}`);
      console.error(err.message);
      allPassed = false;
    }
  }
}

if (!allPassed) {
  console.error('\n❌ Golden LaTeX tests failed!');
  process.exit(1);
}

console.log('\n========================================');
console.log(`🎉 ALL ${templates.length * fixtures.length} GOLDEN LATEX FIXTURES MATCH BYTE-FOR-BYTE!`);
console.log('========================================');
