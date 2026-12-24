/**
 * Content Script (생기부 스튜디오 탭용)
 * 웹앱의 window.postMessage ↔ 확장프로그램 service-worker.js 간 브릿지
 */
(() => {
  const EXT_VERSION = chrome.runtime.getManifest()?.version || '0.1.0';
  const APP_SOURCE = 'SG_STUDIO_APP';
  const EXT_SOURCE = 'SG_STUDIO_EXT';

  // 웹앱이 로드 시점에 즉시 확장프로그램 설치 여부를 감지할 수 있도록 마커 설정
  document.documentElement.dataset.sgNeisExtension = EXT_VERSION;

  function getTargetOrigin() {
    return window.location.origin && window.location.origin !== 'null' ? window.location.origin : '*';
  }

  function postToApp(payload) {
    window.postMessage({ source: EXT_SOURCE, version: EXT_VERSION, ...payload }, getTargetOrigin());
  }

  // 초기 연결 알림
  postToApp({ type: 'PONG' });

  window.addEventListener('message', async (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || data.source !== APP_SOURCE) return;

    if (data.type === 'PING') {
      postToApp({ type: 'PONG' });
      return;
    }

    if (data.type === 'ARM_AUTOFILL') {
      try {
        const res = await chrome.runtime.sendMessage({
          type: 'ARM_QUEUE',
          items: data.payload?.items || [],
          title: data.payload?.title || 'NEIS 자동입력',
          delayMs: data.payload?.delayMs,
          strategy: data.payload?.strategy,
        });
        postToApp({
          type: 'ARMED_ACK',
          ok: Boolean(res?.ok),
          count: res?.count || 0,
          neisTabsCount: res?.neisTabsCount || 0,
          delivered: res?.delivered || 0,
          error: res?.error || '',
        });
      } catch (err) {
        postToApp({
          type: 'ARMED_ACK',
          ok: false,
          count: 0,
          neisTabsCount: 0,
          error: err instanceof Error ? err.message : '확장프로그램과 통신하지 못했습니다.',
        });
      }
      return;
    }

    if (data.type === 'CANCEL_AUTOFILL') {
      try {
        await chrome.runtime.sendMessage({ type: 'CANCEL_QUEUE' });
      } catch {
        // ignore
      }
    }
  });

  // Service Worker → 웹앱으로 실시간 입력 진행률/완료 전달
  chrome.runtime.onMessage.addListener((message) => {
    if (!message || typeof message.type !== 'string') return;
    if (message.type === 'STUDIO_AUTOFILL_PROGRESS') {
      postToApp({
        type: 'AUTOFILL_PROGRESS',
        current: message.current,
        total: message.total,
        copyKey: message.copyKey,
        studentNo: message.studentNo,
      });
    } else if (message.type === 'STUDIO_AUTOFILL_DONE') {
      postToApp({
        type: 'AUTOFILL_DONE',
        filled: message.filled,
        total: message.total,
        cancelled: message.cancelled,
        reason: message.reason,
      });
    }
  });
})();
