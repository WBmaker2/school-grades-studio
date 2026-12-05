const CHANNEL_NAME = 'vibehong_studio_sync_v1';

export type TabSyncPayload =
  | { type: 'store-updated'; activeSlotId: string }
  | { type: 'settings-updated' };

export type TabSyncMessage = TabSyncPayload & { senderId: string; updatedAt: string };

const TAB_ID = `tab_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

let sharedChannel: BroadcastChannel | null = null;

function getChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!sharedChannel) {
    try {
      sharedChannel = new BroadcastChannel(CHANNEL_NAME);
    } catch {
      return null;
    }
  }
  return sharedChannel;
}

export function getCurrentTabId(): string {
  return TAB_ID;
}

export function broadcastTabSync(msg: TabSyncPayload): void {
  const ch = getChannel();
  if (!ch) return;
  try {
    ch.postMessage({
      ...msg,
      senderId: TAB_ID,
      updatedAt: new Date().toISOString(),
    } as TabSyncMessage);
  } catch {
    // ignore closed channel
  }
}

export function subscribeTabSync(onMessage: (msg: TabSyncMessage) => void): () => void {
  const ch = getChannel();
  if (!ch) return () => {};

  const handler = (event: MessageEvent<TabSyncMessage>) => {
    const data = event.data;
    if (!data || typeof data !== 'object' || data.senderId === TAB_ID) return;
    onMessage(data);
  };
  ch.addEventListener('message', handler);
  return () => ch.removeEventListener('message', handler);
}

/** 테스트 정리를 위한 채널 리셋 헬퍼 */
export function resetTabSyncChannelForTest(): void {
  if (sharedChannel) {
    try {
      sharedChannel.close();
    } catch {
      // ignore
    }
    sharedChannel = null;
  }
}
