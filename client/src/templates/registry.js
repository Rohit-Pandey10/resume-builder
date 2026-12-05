import { jakeTemplate } from './jake/index.js';
import { classicSerifTemplate } from './classic-serif/index.js';
import { modernSansTemplate } from './modern-sans/index.js';
import { compactDenseTemplate } from './compact-dense/index.js';

export const DEFAULT_TEMPLATE_ID = 'jake';

const TEMPLATES = [
  jakeTemplate,
  classicSerifTemplate,
  modernSansTemplate,
  compactDenseTemplate,
];

const TEMPLATE_MAP = new Map(TEMPLATES.map((tpl) => [tpl.id, tpl]));

export const TEMPLATE_IDS = TEMPLATES.map((tpl) => tpl.id);

export function isValidTemplateId(templateId) {
  return typeof templateId === 'string' && TEMPLATE_MAP.has(templateId.trim());
}

export function resolveTemplateId(templateId) {
  if (typeof templateId === 'string') {
    const trimmed = templateId.trim();
    if (TEMPLATE_MAP.has(trimmed)) return trimmed;
  }
  return DEFAULT_TEMPLATE_ID;
}

export function getTemplate(templateId) {
  return TEMPLATE_MAP.get(resolveTemplateId(templateId)) || jakeTemplate;
}

export function getAllTemplates() {
  return [...TEMPLATES];
}
