/**
 * 생기부 스튜디오 웹앱 ↔ NEIS 순차 자동입력 크롬(엣지) 확장프로그램 브릿지
 *
 * extension/neis-autofill/content/studio-bridge.js 와 window.postMessage 로 통신합니다.
 * 확장프로그램이 설치되어 있지 않아도 안전하게 동작(no-op / fallback)합니다.
 */

export interface NeisAutofillItemPayload {
  studentNo: number;
  copyKey?: string;
  areaLabel?: string;
  text: string;
}

export interface NeisArmAck {
  ok: boolean;
  count: number;
  neisTabsCount: number;
  delivered?: number;
  error?: string;
}

export interface NeisAutofillProgressEvent {
  current: number;
  total: number;
  copyKey?: string;
  studentNo?: number;
}

export interface NeisAutofillDoneEvent {
  filled: number;
  total: number;
  cancelled?: boolean;
  reason?: string;
}

const APP_SOURCE = 'SG_STUDIO_APP';
const EXT_SOURCE = 'SG_STUDIO_EXT';

function getTargetOrigin(): string {
  if (typeof window === 'undefined') return '*';
  return window.location.origin && window.location.origin !== 'null' ? window.location.origin : '*';
}

export const NEIS_EXTENSION_ZIP_FILENAME = 'neis-autofill-extension.zip';

/**
 * 메인 창(window.location.href) 기준 절대 ZIP 다운로드 URL을 반환합니다.
 * Document PiP 미니 창(about:blank) 내부에서도 상대 경로가 깨지지 않도록 절대 URL로 계산합니다.
 */
export function getNeisExtensionZipUrl(): string {
  if (typeof window === 'undefined') return `./${NEIS_EXTENSION_ZIP_FILENAME}`;
  try {
    if (window.location.href && !window.location.href.startsWith('about:')) {
      return new URL(NEIS_EXTENSION_ZIP_FILENAME, window.location.href).href;
    }
  } catch {
    // fallback below
  }
  return `./${NEIS_EXTENSION_ZIP_FILENAME}`;
}

export function getDetectedNeisExtensionVersion(): string | null {
  if (typeof document === 'undefined') return null;
  return document.documentElement.dataset.sgNeisExtension || null;
}

export function isNeisExtensionDetected(): boolean {
  return Boolean(getDetectedNeisExtensionVersion());
}

export function pingNeisExtension(): void {
  if (typeof window === 'undefined') return;
  window.postMessage({ source: APP_SOURCE, type: 'PING' }, getTargetOrigin());
}

export function cancelNeisExtensionAutofill(): void {
  if (typeof window === 'undefined') return;
  window.postMessage({ source: APP_SOURCE, type: 'CANCEL_AUTOFILL' }, getTargetOrigin());
}

export function armNeisExtensionAutofill(
  items: NeisAutofillItemPayload[],
  title = 'NEIS 자동입력',
  timeoutMs = 1200,
): Promise<NeisArmAck> {
  if (typeof window === 'undefined') {
    return Promise.resolve({
      ok: false,
      count: 0,
      neisTabsCount: 0,
      error: '브라우저 환경이 아닙니다.',
    });
  }

  return new Promise((resolve) => {
    let settled = false;

    const finish = (ack: NeisArmAck) => {
      if (settled) return;
      settled = true;
      window.removeEventListener('message', onMessage);
      window.clearTimeout(timer);
      resolve(ack);
    };

    const onMessage = (event: MessageEvent) => {
      if (event.source && event.source !== window) return;
      const data = event.data;
      if (!data || data.source !== EXT_SOURCE || data.type !== 'ARMED_ACK') return;
      finish({
        ok: Boolean(data.ok),
        count: Number(data.count) || 0,
        neisTabsCount: Number(data.neisTabsCount) || 0,
        delivered: Number(data.delivered) || 0,
        error: typeof data.error === 'string' ? data.error : undefined,
      });
    };

    const timer = window.setTimeout(() => {
      finish({
        ok: false,
        count: 0,
        neisTabsCount: 0,
        error: '확장프로그램 응답이 없습니다. 크롬/엣지에 확장프로그램이 설치·활성화되어 있는지 확인해주세요.',
      });
    }, timeoutMs);

    window.addEventListener('message', onMessage);
    window.postMessage(
      {
        source: APP_SOURCE,
        type: 'ARM_AUTOFILL',
        payload: {
          items,
          title,
        },
      },
      getTargetOrigin(),
    );
  });
}

export function subscribeNeisExtensionEvents(handlers: {
  onConnected?: (version: string) => void;
  onProgress?: (event: NeisAutofillProgressEvent) => void;
  onDone?: (event: NeisAutofillDoneEvent) => void;
}): () => void {
  if (typeof window === 'undefined') return () => {};

  const onMessage = (event: MessageEvent) => {
    if (event.source && event.source !== window) return;
    const data = event.data;
    if (!data || data.source !== EXT_SOURCE) return;

    if (data.type === 'PONG') {
      handlers.onConnected?.(String(data.version || '0.1.0'));
    } else if (data.type === 'AUTOFILL_PROGRESS') {
      handlers.onProgress?.({
        current: Number(data.current) || 0,
        total: Number(data.total) || 0,
        copyKey: typeof data.copyKey === 'string' ? data.copyKey : undefined,
        studentNo: Number(data.studentNo) || undefined,
      });
    } else if (data.type === 'AUTOFILL_DONE') {
      handlers.onDone?.({
        filled: Number(data.filled) || 0,
        total: Number(data.total) || 0,
        cancelled: Boolean(data.cancelled),
        reason: typeof data.reason === 'string' ? data.reason : undefined,
      });
    }
  };

  window.addEventListener('message', onMessage);
  pingNeisExtension();

  return () => {
    window.removeEventListener('message', onMessage);
  };
}
