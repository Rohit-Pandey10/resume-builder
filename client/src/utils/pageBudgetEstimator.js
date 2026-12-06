import { getTemplate } from '../templates/registry.js';

/**
 * Single-Page Height/Line Estimator Utility
 *
 * Resolves per-template pageBudget metrics from the template registry
 * (calibrated empirically via compilation against /api/compile).
 */

export const MAX_PAGE_BUDGET = getTemplate('jake').pageBudget.maxLines;

/**
 * Calculates estimated line count for a single bullet text item.
 * Baseline: 1 line
 * Word wrap: +1 additional line for every ~charsPerLine characters of text.
 *
 * @param {string} text - Raw bullet text
 * @param {number} [charsPerLine=100] - Wrap width for the active template
 * @returns {number} - Estimated line count (minimum 1 for non-empty text)
 */
export function estimateBulletLines(text, charsPerLine = 100) {
  if (!text) return 0;
  const str = String(text).trim();
  if (!str) return 0;
  const width = Number.isFinite(charsPerLine) && charsPerLine > 0 ? charsPerLine : 100;
  return 1 + Math.floor(str.length / width);
}

/**
 * Computes deterministic single-page vertical line usage based on active enabled items
 * and the active template's calibrated pageBudget metrics.
 *
 * @param {Object} profile - ResumeProfile document
 * @param {number} [maxBudgetOverride] - Optional explicit budget override
 * @returns {Object} {
 *   estimatedLines: number,
 *   maxBudget: number,
 *   percentage: number,
 *   status: 'safe' | 'warning' | 'overflow',
 *   breakdown: {
 *     header: number,
 *     education: number,
 *     experience: number,
 *     projects: number,
 *     skills: number,
 *     customSections: number
 *   }
 * }
 */
export function estimatePageBudget(profile, maxBudgetOverride) {
  const tpl = getTemplate(profile?.templateId);
  const pb = tpl.pageBudget;
  const maxBudget = typeof maxBudgetOverride === 'number' && maxBudgetOverride > 0
    ? maxBudgetOverride
    : pb.maxLines;

  const breakdown = {
    header: 0,
    education: 0,
    experience: 0,
    projects: 0,
    skills: 0,
    customSections: 0,
  };

  if (!profile) {
    return {
      estimatedLines: 0,
      maxBudget,
      percentage: 0,
      status: 'safe',
      breakdown,
    };
  }

  // 1. Header / Contact info
  const basics = profile.basics || {};
  const hasBasics = Boolean(
    (basics.fullName && basics.fullName.trim()) ||
    (basics.email && basics.email.trim()) ||
    (basics.phone && basics.phone.trim()) ||
    (basics.location && basics.location.trim()) ||
    (basics.linkedinUrl && basics.linkedinUrl.trim()) ||
    (basics.githubUrl && basics.githubUrl.trim()) ||
    (basics.portfolioUrl && basics.portfolioUrl.trim())
  );
  if (hasBasics) {
    breakdown.header = pb.headerLines;
  }

  // 2. Education
  const activeEdu = profile.educationEnabled === false
    ? []
    : (profile.education || []).filter((e) => e && e.enabled !== false);
  if (activeEdu.length > 0) {
    let eduLines = pb.sectionHeaderLines;
    activeEdu.forEach(() => {
      eduLines += pb.educationItemLines;
    });
    breakdown.education = eduLines;
  }

  // 3. Experience
  const activeExp = profile.experienceEnabled === false
    ? []
    : (profile.experience || []).filter((e) => e && e.enabled !== false);
  if (activeExp.length > 0) {
    let expLines = pb.sectionHeaderLines;
    activeExp.forEach((exp) => {
      expLines += pb.experienceItemLines;
      const bullets = (exp.bullets || []).filter(
        (b) => b && b.enabled !== false && (typeof b === 'string' ? b.trim() : (b.text || b.bullet))
      );
      bullets.forEach((b) => {
        const text = typeof b === 'string' ? b : (b.text || b.bullet || '');
        expLines += estimateBulletLines(text, pb.charsPerLine);
      });
    });
    breakdown.experience = expLines;
  }

  // 4. Projects
  const activeProj = profile.projectsEnabled === false
    ? []
    : (profile.projects || []).filter((p) => p && p.enabled !== false);
  if (activeProj.length > 0) {
    let projLines = pb.sectionHeaderLines;
    activeProj.forEach((proj) => {
      projLines += pb.projectItemLines;
      const bullets = (proj.bullets || []).filter(
        (b) => b && b.enabled !== false && (typeof b === 'string' ? b.trim() : (b.text || b.bullet))
      );
      bullets.forEach((b) => {
        const text = typeof b === 'string' ? b : (b.text || b.bullet || '');
        projLines += estimateBulletLines(text, pb.charsPerLine);
      });
    });
    breakdown.projects = projLines;
  }

  // 5. Technical Skills
  let activeSkillCategories = [];
  if (profile.skillsEnabled !== false) {
    if (Array.isArray(profile.skills)) {
      activeSkillCategories = profile.skills.filter(
        (s) => s && s.enabled !== false && (s.category || s.title || s.name)
      );
    } else if (profile.skills && typeof profile.skills === 'object') {
      activeSkillCategories = Object.entries(profile.skills).filter(
        ([_, items]) => Array.isArray(items) && items.length > 0
      );
    }
  }
  if (activeSkillCategories.length > 0) {
    let skillLines = pb.sectionHeaderLines;
    activeSkillCategories.forEach((cat) => {
      let catLine = 1;
      const rawItems = Array.isArray(cat) ? cat[1] : cat.items;
      const itemsList = Array.isArray(rawItems)
        ? rawItems.join(', ')
        : typeof rawItems === 'string'
        ? rawItems
        : '';
      if (itemsList.length > pb.skillsCharsPerLine) {
        catLine += Math.floor(itemsList.length / pb.skillsCharsPerLine);
      }
      skillLines += catLine;
    });
    breakdown.skills = skillLines;
  }

  // 6. Custom Sections
  const activeCustomSecs = profile.customSectionsEnabled === false
    ? []
    : (profile.customSections || []).filter(
      (sec) => sec && sec.enabled !== false && sec.sectionTitle
    );
  if (activeCustomSecs.length > 0) {
    let customLines = 0;
    activeCustomSecs.forEach((sec) => {
      const activeItems = (sec.items || []).filter((i) => i && i.enabled !== false);
      if (activeItems.length > 0) {
        customLines += pb.sectionHeaderLines;
        activeItems.forEach((item) => {
          customLines += pb.customItemLines;
          const bullets = (item.bullets || []).filter(
            (b) => b && b.enabled !== false && (typeof b === 'string' ? b.trim() : (b.text || b.bullet))
          );
          if (bullets.length > 0) {
            bullets.forEach((b) => {
              const text = typeof b === 'string' ? b : (b.text || b.bullet || '');
              customLines += estimateBulletLines(text, pb.charsPerLine);
            });
          } else if (item.description && String(item.description).trim()) {
            customLines += estimateBulletLines(item.description, pb.charsPerLine);
          }
        });
      }
    });
    breakdown.customSections = customLines;
  }

  const rawTotal =
    breakdown.header +
    breakdown.education +
    breakdown.experience +
    breakdown.projects +
    breakdown.skills +
    breakdown.customSections;

  const estimatedLines = Math.round(rawTotal);
  const percentage = Math.round((estimatedLines / maxBudget) * 100);
  const warningThreshold = pb.warningThresholdPct ?? 85;

  let status = 'safe';
  if (percentage > 100) {
    status = 'overflow';
  } else if (percentage >= warningThreshold) {
    status = 'warning';
  }

  return {
    estimatedLines,
    maxBudget,
    percentage,
    status,
    breakdown,
  };
}
