// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  armNeisExtensionAutofill,
  getDetectedNeisExtensionVersion,
  isNeisExtensionDetected,
  subscribeNeisExtensionEvents,
} from '../../utils/neisExtensionBridge';

describe('neisExtensionBridge', () => {
  afterEach(() => {
    delete document.documentElement.dataset.sgNeisExtension;
    vi.restoreAllMocks();
  });

  it('detects installed extension version from document dataset', () => {
    expect(isNeisExtensionDetected()).toBe(false);
    expect(getDetectedNeisExtensionVersion()).toBeNull();

    document.documentElement.dataset.sgNeisExtension = '0.1.0';
    expect(isNeisExtensionDetected()).toBe(true);
    expect(getDetectedNeisExtensionVersion()).toBe('0.1.0');
  });

  it('arms autofill and resolves ack when extension replies', async () => {
    const replyHandler = (event: MessageEvent) => {
      if (event.data?.source === 'SG_STUDIO_APP' && event.data?.type === 'ARM_AUTOFILL') {
        window.postMessage(
          {
            source: 'SG_STUDIO_EXT',
            type: 'ARMED_ACK',
            ok: true,
            count: event.data.payload.items.length,
            neisTabsCount: 1,
          },
          '*',
        );
      }
    };
    window.addEventListener('message', replyHandler);

    try {
      const ack = await armNeisExtensionAutofill(
        [
          { studentNo: 1, copyKey: 'k1', text: '1번 평어' },
          { studentNo: 2, copyKey: 'k2', text: '2번 평어' },
        ],
        '교과평가 미니 창',
      );
      expect(ack).toMatchObject({ ok: true, count: 2, neisTabsCount: 1 });
    } finally {
      window.removeEventListener('message', replyHandler);
    }
  });

  it('subscribes to PONG, progress, and done messages from extension', async () => {
    const onConnected = vi.fn();
    const onProgress = vi.fn();
    const onDone = vi.fn();

    const unsub = subscribeNeisExtensionEvents({ onConnected, onProgress, onDone });

    window.postMessage({ source: 'SG_STUDIO_EXT', type: 'PONG', version: '0.1.0' }, '*');
    window.postMessage(
      {
        source: 'SG_STUDIO_EXT',
        type: 'AUTOFILL_PROGRESS',
        current: 1,
        total: 2,
        copyKey: 'k1',
        studentNo: 1,
      },
      '*',
    );
    window.postMessage(
      { source: 'SG_STUDIO_EXT', type: 'AUTOFILL_DONE', filled: 2, total: 2, cancelled: false },
      '*',
    );

    await new Promise((r) => setTimeout(r, 20));
    unsub();

    expect(onConnected).toHaveBeenCalledWith('0.1.0');
    expect(onProgress).toHaveBeenCalledWith({
      current: 1,
      total: 2,
      copyKey: 'k1',
      studentNo: 1,
    });
    expect(onDone).toHaveBeenCalledWith({
      filled: 2,
      total: 2,
      cancelled: false,
      reason: undefined,
    });
  });
});
