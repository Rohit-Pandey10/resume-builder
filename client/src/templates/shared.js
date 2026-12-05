import { sanitizeUrl, getDisplayUrl } from '../utils/urlHelper.js';
import { sanitizeSectionOrder } from '../utils/bulletHelper.js';

const LATEX_ESCAPE_MAP = {
  '\\': '\\textbackslash{}',
  '#': '\\#',
  '$': '\\$',
  '%': '\\%',
  '&': '\\&',
  '_': '\\_',
  '{': '\\{',
  '}': '\\}',
  '~': '\\textasciitilde{}',
  '^': '\\textasciicircum{}',
};

/**
 * Escapes reserved LaTeX characters in dynamic text.
 * CRITICAL RULE: Backslash '\' MUST be replaced first before any other character.
 *
 * @param {string} str - Raw user input text
 * @returns {string} - LaTeX-safe escaped string
 */
export function escapeLatex(str) {
  if (str === null || str === undefined) return '';
  return String(str).replace(/[\\#$%&_{}~^]/g, (match) => LATEX_ESCAPE_MAP[match] || match);
}

/**
 * Formats a LaTeX hyperlink without escaping the raw URL destination.
 * CRITICAL RULE: In \href{RAW_URL}{DISPLAY_TEXT}, NEVER escape '_', '&', or '%'
 * inside the first parameter (RAW_URL). Only escape the DISPLAY_TEXT.
 *
 * @param {string} rawUrl - Unescaped URL target
 * @param {string} displayText - Display label to escape
 * @returns {string} - LaTeX \href command
 */
export function formatHref(rawUrl, displayText) {
  if (!rawUrl || !rawUrl.trim()) return '';
  const cleanUrl = sanitizeUrl(rawUrl);
  if (!cleanUrl) return '';
  const label = displayText ? escapeLatex(displayText.trim()) : escapeLatex(getDisplayUrl(cleanUrl));
  return `\\href{${cleanUrl}}{\\underline{${label}}}`;
}

/**
 * Normalizes and filters enabled bullet strings/objects for LaTeX rendering.
 *
 * @param {Array} rawBullets
 * @returns {string[]} Trimmed, non-empty raw bullet strings
 */
export function getActiveBullets(rawBullets) {
  return (rawBullets || [])
    .map((b) => (typeof b === 'string' ? { text: b, enabled: true } : b))
    .filter(
      (b) =>
        b &&
        b.enabled !== false &&
        ((typeof b === 'string' && b.trim()) ||
          (b.text && String(b.text).trim()) ||
          (b.bullet && String(b.bullet).trim()))
    )
    .map((b) => {
      const rawBullet = typeof b === 'string' ? b : (b.text ?? b.bullet ?? '');
      return String(rawBullet).trim();
    });
}

/**
 * Builds ordered, sanitized contact items from profile.basics.
 * Preserves Jake's exact underlined \href format on each item.
 *
 * @param {object} basics
 * @returns {Array<{ type: string, latex: string, plainLatex: string }>}
 */
export function buildContactItems(basics = {}) {
  const parts = [];

  if (basics.phone && typeof basics.phone === 'string' && basics.phone.trim()) {
    const escaped = escapeLatex(basics.phone.trim());
    parts.push({ type: 'phone', latex: escaped, plainLatex: escaped });
  }
  if (basics.email && typeof basics.email === 'string' && basics.email.trim()) {
    const cleanEmail = basics.email.trim();
    const escaped = escapeLatex(cleanEmail);
    parts.push({
      type: 'email',
      latex: `\\href{mailto:${cleanEmail}}{\\underline{${escaped}}}`,
      plainLatex: `\\href{mailto:${cleanEmail}}{${escaped}}`,
    });
  }
  if (basics.linkedinUrl && typeof basics.linkedinUrl === 'string' && basics.linkedinUrl.trim()) {
    const cleanUrl = sanitizeUrl(basics.linkedinUrl);
    if (cleanUrl) {
      const label = getDisplayUrl(cleanUrl, 'linkedin');
      if (label) {
        const escaped = escapeLatex(label);
        parts.push({
          type: 'linkedin',
          latex: `\\href{${cleanUrl}}{\\underline{${escaped}}}`,
          plainLatex: `\\href{${cleanUrl}}{${escaped}}`,
        });
      }
    }
  }
  if (basics.githubUrl && typeof basics.githubUrl === 'string' && basics.githubUrl.trim()) {
    const cleanUrl = sanitizeUrl(basics.githubUrl);
    if (cleanUrl) {
      const label = getDisplayUrl(cleanUrl, 'github');
      if (label) {
        const escaped = escapeLatex(label);
        parts.push({
          type: 'github',
          latex: `\\href{${cleanUrl}}{\\underline{${escaped}}}`,
          plainLatex: `\\href{${cleanUrl}}{${escaped}}`,
        });
      }
    }
  }
  if (basics.portfolioUrl && typeof basics.portfolioUrl === 'string' && basics.portfolioUrl.trim()) {
    const cleanUrl = sanitizeUrl(basics.portfolioUrl);
    if (cleanUrl) {
      const label = getDisplayUrl(cleanUrl, 'portfolio');
      if (label) {
        const escaped = escapeLatex(label);
        parts.push({
          type: 'portfolio',
          latex: `\\href{${cleanUrl}}{\\underline{${escaped}}}`,
          plainLatex: `\\href{${cleanUrl}}{${escaped}}`,
        });
      }
    }
  }

  return parts.filter((p) => Boolean(p && p.latex));
}

/**
 * Normalizes skills into [{ category, items }] supporting both modern array and legacy object shapes.
 *
 * @param {Array|object} skills
 * @returns {Array<{ category: string, items: string[] }>}
 */
export function getValidSkills(skills) {
  if (Array.isArray(skills)) {
    return skills
      .filter((s) => s && s.enabled !== false)
      .map((s) => ({
        category: String(s.category || s.title || s.name || 'Skills').trim(),
        items: Array.isArray(s.items)
          ? s.items.map((i) => String(i).trim()).filter(Boolean)
          : typeof s.items === 'string'
          ? s.items.split(',').map((it) => it.trim()).filter(Boolean)
          : [],
      }))
      .filter((s) => s.category.length > 0 && s.items.length > 0);
  }

  if (skills && typeof skills === 'object') {
    const legacyMap = [
      { category: 'Languages', items: skills.languages },
      { category: 'Frameworks', items: skills.frameworks },
      { category: 'Developer Tools', items: skills.developerTools },
      { category: 'Libraries', items: skills.libraries },
    ];
    return legacyMap
      .filter((c) => Array.isArray(c.items) && c.items.length > 0)
      .map((c) => ({
        category: c.category,
        items: c.items.map((i) => String(i).trim()).filter(Boolean),
      }))
      .filter((c) => c.items.length > 0);
  }

  return [];
}

/**
 * Extracts active sections, section order, and entry counts from a ResumeProfile.
 *
 * @param {object} profile
 */
export function extractProfileSections(profile) {
  const {
    basics = {},
    education = [],
    experience = [],
    projects = [],
    skills = {},
    customSections = [],
    sectionOrder,
  } = profile;

  const order = sanitizeSectionOrder(sectionOrder);
  const activeEdu = (education || []).filter((e) => e && e.enabled !== false);
  const activeExp = (experience || []).filter((e) => e && e.enabled !== false);
  const activeProj = (projects || []).filter((p) => p && p.enabled !== false);
  const validSkills = getValidSkills(skills);
  const activeCustomSections = (customSections || [])
    .filter((sec) => sec && sec.sectionTitle && sec.enabled !== false)
    .map((sec) => ({
      sectionTitle: sec.sectionTitle,
      items: (sec.items || []).filter((item) => item && item.enabled !== false),
    }))
    .filter((sec) => sec.items.length > 0);

  return {
    basics,
    order,
    activeEdu,
    activeExp,
    activeProj,
    validSkills,
    activeCustomSections,
    totalEntries: activeExp.length + activeProj.length,
  };
}
