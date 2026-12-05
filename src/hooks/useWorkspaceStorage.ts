import { useMemo } from 'react';
import { useWorkspaceStore } from '../stores/useWorkspaceStore';
import { makeDefaultBatchRows } from '../stores/workspaceDefaults';
import type { ProjectSlotMeta } from '../types/domain';

export { makeDefaultBatchRows };

export function useWorkspaceStorage() {
  const s = useWorkspaceStore();
  const projectSlots: ProjectSlotMeta[] = useMemo(
    () => s.store.slots.map(({ id, name, updatedAt }) => ({ id, name, updatedAt })),
    [s.store.slots],
  );
  return {
    ...s,
    projectSlots,
    activeSlotId: s.store.activeSlotId,
  };
}
