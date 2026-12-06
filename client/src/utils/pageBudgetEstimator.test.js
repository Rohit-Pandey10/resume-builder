import assert from 'node:assert';
import {
  estimateBulletLines,
  estimatePageBudget,
  MAX_PAGE_BUDGET,
} from './pageBudgetEstimator.js';
import { getAllTemplates, getTemplate } from '../templates/registry.js';
import { DENSE_SAMPLE_PROFILE } from '../templates/sampleProfile.js';

console.log('🧪 Starting Page Budget Estimator Test Suite...\n');

// Test 1: estimateBulletLines wrapping
console.log('1. Testing estimateBulletLines character wrapping...');
assert.strictEqual(estimateBulletLines(''), 0);
assert.strictEqual(estimateBulletLines(null), 0);
assert.strictEqual(estimateBulletLines('Short bullet item under 100 characters'), 1);
assert.strictEqual(
  estimateBulletLines(
    'A'.repeat(105) // 105 chars -> 1 + floor(105/100) = 2 lines
  ),
  2
);
assert.strictEqual(
  estimateBulletLines(
    'B'.repeat(210) // 210 chars -> 1 + floor(210/100) = 3 lines
  ),
  3
);
assert.strictEqual(
  estimateBulletLines('A'.repeat(105), 114), // fits within jake's calibrated 114 chars/line
  1
);
console.log('   ✅ estimateBulletLines returns accurate wrapped line counts.');

// Test 2: Null and empty profile handling
console.log('2. Testing empty and null profile handling...');
const emptyResult = estimatePageBudget(null);
assert.strictEqual(emptyResult.estimatedLines, 0);
assert.strictEqual(emptyResult.maxBudget, MAX_PAGE_BUDGET);
assert.strictEqual(emptyResult.maxBudget, 57);
assert.strictEqual(emptyResult.percentage, 0);
assert.strictEqual(emptyResult.status, 'safe');
console.log('   ✅ Null profile safely returns 0 lines with safe status.');

// Test 3: Standard balanced profile (Safe status < 85%)
console.log('3. Testing standard resume profile within safe budget (<85%)...');
const sampleProfile = {
  basics: {
    fullName: 'Jane Doe',
    email: 'jane@example.com',
    phone: '555-123-4567',
  },
  education: [
    {
      institution: 'State University',
      degree: 'B.S. Computer Science',
      startDate: '2020',
      endDate: '2024',
      enabled: true,
    },
  ],
  experience: [
    {
      company: 'Tech Corp',
      role: 'Software Intern',
      enabled: true,
      bullets: [
        { text: 'Developed high-throughput caching service', enabled: true },
        { text: 'Optimized SQL database query latency by 40%', enabled: true },
      ],
    },
  ],
  projects: [
    {
      title: 'Distributed File Store',
      techStack: ['Go', 'Raft'],
      enabled: true,
      bullets: [
        { text: 'Implemented consensus leader election protocol', enabled: true },
      ],
    },
  ],
  skills: [
    { category: 'Languages', items: ['Go', 'Python', 'TypeScript'], enabled: true },
    { category: 'Databases', items: ['PostgreSQL', 'Redis'], enabled: true },
  ],
};

const safeBudget = estimatePageBudget(sampleProfile);
// Jake template default:
// Header: 4, Education: 4, Experience: 5.5, Projects: 4.5, Skills: 4 -> Total = 22 / 57 = 39%
assert.strictEqual(safeBudget.breakdown.header, 4);
assert.strictEqual(safeBudget.breakdown.education, 4);
assert.strictEqual(safeBudget.breakdown.experience, 5.5);
assert.strictEqual(safeBudget.breakdown.projects, 4.5);
assert.strictEqual(safeBudget.breakdown.skills, 4);
assert.strictEqual(safeBudget.estimatedLines, 22);
assert.strictEqual(safeBudget.percentage, 39);
assert.strictEqual(safeBudget.status, 'safe');
console.log(`   ✅ Safe profile evaluated: ${safeBudget.estimatedLines}/${safeBudget.maxBudget} lines (${safeBudget.percentage}%) - status: ${safeBudget.status}.`);

// Test 4: Reactive bullet toggle behavior
console.log('4. Testing reactivity when disabling bullets and entries...');
const toggledProfile = {
  ...sampleProfile,
  experience: [
    {
      ...sampleProfile.experience[0],
      bullets: [
        { text: 'Developed high-throughput caching service', enabled: false }, // DISABLED
        { text: 'Optimized SQL database query latency by 40%', enabled: true },
      ],
    },
  ],
};
const toggledBudget = estimatePageBudget(toggledProfile);
assert.strictEqual(toggledBudget.estimatedLines, safeBudget.estimatedLines - 1);
assert.strictEqual(toggledBudget.breakdown.experience, safeBudget.breakdown.experience - 1);
console.log('   ✅ Disabling a bullet immediately reduces estimated lines by 1.');

// Test 5: Tight fit warning (85% - 100%)
console.log('5. Testing tight fit budget threshold (85-100% -> warning)...');
// Add bullets to push total to ~51 lines (51/57 = 89%)
const tightProfile = {
  ...sampleProfile,
  experience: [
    {
      company: 'Tech Corp',
      role: 'Software Intern',
      enabled: true,
      bullets: Array.from({ length: 17 }, (_, i) => ({
        text: `Accomplishment bullet item number ${i + 1} with standard detail`,
        enabled: true,
      })),
    },
    {
      company: 'Startup Hub',
      role: 'Junior Engineer',
      enabled: true,
      bullets: Array.from({ length: 12 }, (_, i) => ({
        text: `Secondary job accomplishment bullet item number ${i + 1}`,
        enabled: true,
      })),
    },
  ],
};
const tightBudget = estimatePageBudget(tightProfile);
assert(tightBudget.percentage >= 85 && tightBudget.percentage <= 100, `Expected 85-100%, got ${tightBudget.percentage}%`);
assert.strictEqual(tightBudget.status, 'warning');
console.log(`   ✅ Tight fit evaluated: ${tightBudget.estimatedLines}/${tightBudget.maxBudget} lines (${tightBudget.percentage}%) - status: warning.`);

// Test 6: Overflow threshold (> 100% -> overflow)
console.log('6. Testing overflow threshold (>100% -> overflow)...');
const overflowProfile = {
  ...tightProfile,
  projects: [
    {
      title: 'Project Alpha',
      enabled: true,
      bullets: Array.from({ length: 10 }, (_, i) => ({
        text: `Long detailed project feature implementation ${i + 1} across multiple services and modules`,
        enabled: true,
      })),
    },
  ],
};
const overflowBudget = estimatePageBudget(overflowProfile);
assert(overflowBudget.percentage > 100, `Expected >100%, got ${overflowBudget.percentage}%`);
assert.strictEqual(overflowBudget.status, 'overflow');
console.log(`   ✅ Overflow evaluated: ${overflowBudget.estimatedLines}/${overflowBudget.maxBudget} lines (${overflowBudget.percentage}%) - status: overflow.`);

// Test 7: Empirical calibration accuracy (+/-2 lines of measured 1-page capacity for fixed profiles per template)
console.log('7. Testing per-template calibration accuracy within +/-2 lines of measured capacity...');

function withExtraDenseBullets(templateId, extraCount) {
  const cloned = JSON.parse(JSON.stringify(DENSE_SAMPLE_PROFILE));
  cloned.templateId = templateId;
  for (let i = 0; i < extraCount; i++) {
    const expIdx = i % cloned.experience.length;
    cloned.experience[expIdx].bullets.push({
      text: `Delivered production latency reduction milestone #${i + 1} across core services.`,
      enabled: true,
    });
  }
  return cloned;
}

function makeSyntheticTwoRoleProfile(templateId, bulletCount) {
  const half = Math.ceil(bulletCount / 2);
  const rest = bulletCount - half;
  const makeBullet = (prefix, idx) => ({
    text: `${prefix} bullet #${idx + 1}: engineered low-latency distributed storage services.`,
    enabled: true,
  });
  return {
    templateId,
    profileName: 'Synthetic Calibration',
    sectionOrder: ['education', 'experience', 'projects', 'skills'],
    basics: {
      fullName: 'Alex Carter',
      email: 'alex.carter@example.com',
      phone: '+1 (415) 555-0148',
      location: 'San Francisco, CA',
      linkedinUrl: 'https://linkedin.com/in/alex-carter',
      githubUrl: 'https://github.com/alex-carter',
      portfolioUrl: 'https://alexcarter.dev',
    },
    education: [
      {
        institution: 'University of California, Berkeley',
        degree: 'B.S. in Computer Science',
        location: 'Berkeley, CA',
        startDate: 'Aug 2017',
        endDate: 'May 2021',
        gpa: '3.9 / 4.0',
        enabled: true,
      },
    ],
    experience: [
      {
        company: 'Stripe',
        role: 'Senior Software Engineer',
        location: 'San Francisco, CA',
        startDate: 'Jun 2022',
        endDate: 'Present',
        enabled: true,
        bullets: Array.from({ length: half }, (_, i) => makeBullet('Core', i)),
      },
      {
        company: 'Datadog',
        role: 'Software Engineer',
        location: 'New York, NY',
        startDate: 'Jul 2021',
        endDate: 'May 2022',
        enabled: true,
        bullets: Array.from({ length: Math.max(1, rest - 3) }, (_, i) => makeBullet('Infra', i)),
      },
    ],
    projects: [
      {
        title: 'RaftKV',
        techStack: ['Go', 'gRPC', 'RocksDB'],
        link: 'https://github.com/alex-carter/raftkv',
        enabled: true,
        bullets: Array.from({ length: Math.min(3, rest) }, (_, i) => makeBullet('Project', i)),
      },
    ],
    skills: [
      { category: 'Languages', items: ['Go', 'TypeScript', 'Python', 'Rust', 'SQL'], enabled: true },
      { category: 'Infrastructure', items: ['Kubernetes', 'Docker', 'Kafka', 'Redis', 'AWS'], enabled: true },
    ],
    customSections: [],
  };
}

// Measured 1-page boundaries from binary-search compilation via /api/compile:
const MEASURED_BOUNDARIES = {
  jake: { denseExtra: 9, syntheticBullets: 37 },
  'classic-serif': { denseExtra: 2, syntheticBullets: 29 },
  'modern-sans': { denseExtra: 5, syntheticBullets: 32 },
  'compact-dense': { denseExtra: 11, syntheticBullets: 38 },
};

for (const tpl of getAllTemplates()) {
  const m = MEASURED_BOUNDARIES[tpl.id];
  assert(m, `Missing measured boundary for ${tpl.id}`);

  const denseAtCap = estimatePageBudget(withExtraDenseBullets(tpl.id, m.denseExtra));
  const synthAtCap = estimatePageBudget(makeSyntheticTwoRoleProfile(tpl.id, m.syntheticBullets));
  const denseOverflow = estimatePageBudget(withExtraDenseBullets(tpl.id, m.denseExtra + 1));

  assert(
    Math.abs(denseAtCap.estimatedLines - tpl.pageBudget.maxLines) <= 2,
    `[${tpl.id}] Dense boundary estimate (${denseAtCap.estimatedLines}) must be within +/-2 of maxLines (${tpl.pageBudget.maxLines})`
  );
  assert(
    Math.abs(synthAtCap.estimatedLines - tpl.pageBudget.maxLines) <= 2,
    `[${tpl.id}] Synthetic boundary estimate (${synthAtCap.estimatedLines}) must be within +/-2 of maxLines (${tpl.pageBudget.maxLines})`
  );
  assert(
    denseOverflow.estimatedLines >= tpl.pageBudget.maxLines,
    `[${tpl.id}] Overflow (+1 bullet) estimate (${denseOverflow.estimatedLines}) must be >= maxLines (${tpl.pageBudget.maxLines})`
  );

  // Verify DENSE_SAMPLE_PROFILE itself is estimated <= maxLines (fits on 1 page in all 4)
  const denseBase = estimatePageBudget({ ...DENSE_SAMPLE_PROFILE, templateId: tpl.id });
  assert(
    denseBase.estimatedLines <= tpl.pageBudget.maxLines,
    `[${tpl.id}] DENSE_SAMPLE_PROFILE (${denseBase.estimatedLines}) should fit <= ${tpl.pageBudget.maxLines}`
  );
  console.log(
    `   ✅ [${tpl.id}] maxLines=${tpl.pageBudget.maxLines}: dense=${denseBase.estimatedLines}/${tpl.pageBudget.maxLines} (${denseBase.percentage}%), cap1=${denseAtCap.estimatedLines}, cap2=${synthAtCap.estimatedLines}`
  );
}

assert.strictEqual(getTemplate('classic-serif').pageBudget.maxLines, 51);
assert.strictEqual(getTemplate('modern-sans').pageBudget.maxLines, 53);
assert.strictEqual(getTemplate('compact-dense').pageBudget.maxLines, 54);

console.log('\n========================================');
console.log('🎉 ALL PAGE BUDGET ESTIMATOR UNIT TESTS PASSED!');
console.log('========================================\n');
