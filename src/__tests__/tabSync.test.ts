import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  broadcastTabSync,
  getCurrentTabId,
  resetTabSyncChannelForTest,
  subscribeTabSync,
  type TabSyncMessage,
} from '../utils/tabSync';

class FakeBroadcastChannel {
  private listeners = new Set<(e: MessageEvent) => void>();
  static instances: FakeBroadcastChannel[] = [];
  name: string;

  constructor(name: string) {
    this.name = name;
    FakeBroadcastChannel.instances.push(this);
  }

  addEventListener(_type: string, cb: (e: MessageEvent) => void) {
    this.listeners.add(cb);
  }

  removeEventListener(_type: string, cb: (e: MessageEvent) => void) {
    this.listeners.delete(cb);
  }

  postMessage(data: unknown) {
    for (const inst of FakeBroadcastChannel.instances) {
      if (inst.name !== this.name) continue;
      inst.listeners.forEach((cb) => cb({ data } as MessageEvent));
    }
  }

  close() {
    this.listeners.clear();
  }
}

describe('BroadcastChannel multi-tab sync', () => {
  afterEach(() => {
    resetTabSyncChannelForTest();
    FakeBroadcastChannel.instances = [];
    vi.unstubAllGlobals();
  });

  it('ignores self-originated broadcasts and delivers messages from other tabs', () => {
    vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel);
    const received: TabSyncMessage[] = [];
    const unsub = subscribeTabSync((msg) => received.push(msg));

    // 자기 탭 브로드캐스트는 무시
    broadcastTabSync({ type: 'store-updated', activeSlotId: 'slot_1' });
    expect(received).toHaveLength(0);

    // 다른 탭에서 온 메시지는 수신
    const otherTab = new FakeBroadcastChannel('vibehong_studio_sync_v1');
    otherTab.postMessage({
      type: 'store-updated',
      senderId: `${getCurrentTabId()}_other`,
      updatedAt: new Date().toISOString(),
      activeSlotId: 'slot_2',
    });
    expect(received).toHaveLength(1);
    expect(received[0].type).toBe('store-updated');

    unsub();
  });
});
