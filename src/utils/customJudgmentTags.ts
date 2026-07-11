import { v4 as uuid } from 'uuid';
import { JUDGMENT_TAG_LABELS } from '@/types';

export const CUSTOM_JUDGMENT_PREFIX = 'custom_';

export interface CustomJudgmentTag {
  id: string;
  label: string;
  createdAt: number;
}

const STORAGE_KEY = 'trade-journal-custom-judgment-tags';
export const CUSTOM_JUDGMENT_TAGS_CHANGED = 'custom-judgment-tags-changed';

function notifyChanged() {
  window.dispatchEvent(new Event(CUSTOM_JUDGMENT_TAGS_CHANGED));
}

export function isCustomJudgmentTag(tag: string): boolean {
  return tag.startsWith(CUSTOM_JUDGMENT_PREFIX);
}

export function loadCustomJudgmentTags(): CustomJudgmentTag[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CustomJudgmentTag[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCustomJudgmentTags(tags: CustomJudgmentTag[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tags));
  notifyChanged();
}

export function buildJudgmentLabelMap(customTags = loadCustomJudgmentTags()): Record<string, string> {
  const map: Record<string, string> = { ...JUDGMENT_TAG_LABELS };
  for (const t of customTags) {
    map[t.id] = t.label;
  }
  return map;
}

export function getJudgmentTagLabel(tag: string, customTags?: CustomJudgmentTag[]): string {
  const map = buildJudgmentLabelMap(customTags ?? loadCustomJudgmentTags());
  return map[tag] ?? tag;
}

export function addCustomJudgmentTag(label: string): CustomJudgmentTag | null {
  const trimmed = label.trim();
  if (!trimmed || trimmed.length > 24) return null;

  const tags = loadCustomJudgmentTags();
  const allLabels = [
    ...Object.values(JUDGMENT_TAG_LABELS),
    ...tags.map((t) => t.label),
  ];
  if (allLabels.some((l) => l.toLowerCase() === trimmed.toLowerCase())) return null;

  const created: CustomJudgmentTag = {
    id: `${CUSTOM_JUDGMENT_PREFIX}${uuid().slice(0, 8)}`,
    label: trimmed,
    createdAt: Date.now(),
  };
  saveCustomJudgmentTags([...tags, created]);
  return created;
}

export function removeCustomJudgmentTag(id: string): void {
  saveCustomJudgmentTags(loadCustomJudgmentTags().filter((t) => t.id !== id));
}
