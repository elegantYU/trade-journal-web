import { useCallback, useEffect, useState } from 'react';
import {
  addCustomJudgmentTag,
  CUSTOM_JUDGMENT_TAGS_CHANGED,
  loadCustomJudgmentTags,
  removeCustomJudgmentTag,
  type CustomJudgmentTag,
} from '@/utils/customJudgmentTags';
import { tradeRepo } from '@/services/repository';

export function useCustomJudgmentTags() {
  const [tags, setTags] = useState<CustomJudgmentTag[]>(() => loadCustomJudgmentTags());

  const reload = useCallback(() => {
    setTags(loadCustomJudgmentTags());
  }, []);

  useEffect(() => {
    reload();
    window.addEventListener(CUSTOM_JUDGMENT_TAGS_CHANGED, reload);
    return () => window.removeEventListener(CUSTOM_JUDGMENT_TAGS_CHANGED, reload);
  }, [reload]);

  const add = useCallback((label: string) => addCustomJudgmentTag(label), []);

  const remove = useCallback(async (id: string) => {
    removeCustomJudgmentTag(id);
    await tradeRepo.removeJudgmentTag(id);
    reload();
  }, [reload]);

  return { tags, add, remove, reload };
}
