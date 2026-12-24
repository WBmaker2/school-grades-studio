/**
 * Service Worker for 생기부 스튜디오 — NEIS 순차 자동입력 도우미 (MV3)
 *
 * - 모든 상태는 메모리 전용 chrome.storage.session 에 보관 (브라우저 종료/완료 시 자동 삭제)
 * - 전역 변수에 상태를 두지 않아 Service Worker가 절전 종료되어도 안전하게 복원됨
 */

const STORAGE_KEY_STATE = 'sgNeisQueueState';
const STORAGE_KEY_DIAG = 'sgNeisLastDiagnosis';

const DEFAULT_STATE = {
  mode: 'idle', // 'idle' | 'armed' | 'running' | 'diagnose'
  items: [],
  title: 'NEIS 자동입력',
  delayMs: 140,
  strategy: 'auto', // 'auto' | 'direct' | 'grid'
  sourceTabId: null,
  armedAt: 0,
};

async function getQueueState() {
  const res = await chrome.storage.session.get(STORAGE_KEY_STATE);
  return { ...DEFAULT_STATE, ...(res[STORAGE_KEY_STATE] || {}) };
}

async function setQueueState(next) {
  await chrome.storage.session.set({ [STORAGE_KEY_STATE]: next });
  return next;
}

async function setBadge(text, color = '#4f46e5') {
  try {
    await chrome.action.setBadgeText({ text });
    if (text) {
      await chrome.action.setBadgeBackgroundColor({ color });
    }
  } catch {
    // ignore badge errors
  }
}

function isTargetNeisTab(tab) {
  const url = tab?.url || '';
  if (!url) return false;
  if (/^https?:\/\/([^/]+\.)?neis\.go\.kr\//i.test(url)) return true;
  if (url.startsWith(chrome.runtime.getURL('mock-neis.html'))) return true;
  return false;
}

async function findTargetTabs() {
  const allTabs = await chrome.tabs.query({});
  return allTabs.filter(isTargetNeisTab);
}

async function broadcastToTargetTabs(message, excludeTabId = null) {
  const targets = await findTargetTabs();
  let delivered = 0;
  for (const tab of targets) {
    if (tab.id == null || tab.id === excludeTabId) continue;
    try {
      await chrome.tabs.sendMessage(tab.id, message);
      delivered += 1;
    } catch {
      // Tab might not have content script loaded yet (e.g., before reload)
    }
  }
  return { totalTargetTabs: targets.length, delivered };
}

async function notifySourceTab(sourceTabId, message) {
  if (sourceTabId == null) return;
  try {
    await chrome.tabs.sendMessage(sourceTabId, message);
  } catch {
    // Source tab may have been closed
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  await setQueueState({ ...DEFAULT_STATE });
  await setBadge('');
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    try {
      const type = message?.type;

      if (type === 'GET_STATE') {
        const state = await getQueueState();
        const diagRes = await chrome.storage.session.get(STORAGE_KEY_DIAG);
        const targets = await findTargetTabs();
        sendResponse({
          ok: true,
          state,
          lastDiagnosis: diagRes[STORAGE_KEY_DIAG] || null,
          neisTabsCount: targets.length,
        });
        return;
      }

      if (type === 'ARM_QUEUE') {
        const rawItems = Array.isArray(message.items) ? message.items : [];
        const items = rawItems
          .filter((it) => it && typeof it.text === 'string' && it.text.trim().length > 0)
          .map((it, idx) => ({
            studentNo: Number.isFinite(Number(it.studentNo)) ? Number(it.studentNo) : idx + 1,
            copyKey: typeof it.copyKey === 'string' ? it.copyKey : '',
            areaLabel: typeof it.areaLabel === 'string' ? it.areaLabel : '',
            text: it.text,
          }));

        if (items.length === 0) {
          sendResponse({ ok: false, error: '전송할 평어가 없습니다.' });
          return;
        }

        const prev = await getQueueState();
        const nextState = await setQueueState({
          mode: 'armed',
          items,
          title: typeof message.title === 'string' && message.title ? message.title : 'NEIS 자동입력',
          delayMs: Number.isFinite(Number(message.delayMs)) ? Number(message.delayMs) : prev.delayMs,
          strategy: message.strategy || prev.strategy || 'auto',
          sourceTabId: sender?.tab?.id ?? prev.sourceTabId ?? null,
          armedAt: Date.now(),
        });

        await setBadge(String(items.length), '#4f46e5');
        const { totalTargetTabs, delivered } = await broadcastToTargetTabs({
          type: 'SYNC_NEIS_STATE',
          state: nextState,
        });

        sendResponse({
          ok: true,
          count: items.length,
          neisTabsCount: totalTargetTabs,
          delivered,
        });
        return;
      }

      if (type === 'UPDATE_OPTIONS') {
        const prev = await getQueueState();
        const nextState = await setQueueState({
          ...prev,
          delayMs: Number.isFinite(Number(message.delayMs)) ? Number(message.delayMs) : prev.delayMs,
          strategy:
            message.strategy === 'direct' || message.strategy === 'grid' || message.strategy === 'auto'
              ? message.strategy
              : prev.strategy,
        });
        await broadcastToTargetTabs({ type: 'SYNC_NEIS_STATE', state: nextState });
        sendResponse({ ok: true, state: nextState });
        return;
      }

      if (type === 'CANCEL_QUEUE') {
        const prev = await getQueueState();
        const nextState = await setQueueState({
          ...DEFAULT_STATE,
          delayMs: prev.delayMs,
          strategy: prev.strategy,
        });
        await setBadge('');
        await broadcastToTargetTabs({ type: 'SYNC_NEIS_STATE', state: nextState });
        if (prev.sourceTabId != null) {
          await notifySourceTab(prev.sourceTabId, {
            type: 'STUDIO_AUTOFILL_DONE',
            filled: 0,
            total: prev.items.length,
            cancelled: true,
          });
        }
        sendResponse({ ok: true });
        return;
      }

      if (type === 'START_DIAGNOSE') {
        const prev = await getQueueState();
        const nextState = await setQueueState({
          ...DEFAULT_STATE,
          mode: 'diagnose',
          delayMs: prev.delayMs,
          strategy: prev.strategy,
        });
        await setBadge('진단', '#0284c7');
        const { totalTargetTabs, delivered } = await broadcastToTargetTabs({
          type: 'SYNC_NEIS_STATE',
          state: nextState,
        });
        sendResponse({ ok: true, neisTabsCount: totalTargetTabs, delivered });
        return;
      }

      if (type === 'SAVE_DIAGNOSIS') {
        const report = typeof message.report === 'string' ? message.report : '';
        await chrome.storage.session.set({ [STORAGE_KEY_DIAG]: report });
        const prev = await getQueueState();
        const nextState = await setQueueState({
          ...DEFAULT_STATE,
          delayMs: prev.delayMs,
          strategy: prev.strategy,
        });
        await setBadge('완료', '#059669');
        await broadcastToTargetTabs({ type: 'SYNC_NEIS_STATE', state: nextState });
        sendResponse({ ok: true });
        return;
      }

      if (type === 'CLAIM_RUN') {
        const prev = await getQueueState();
        if (prev.mode !== 'armed' || prev.items.length === 0) {
          sendResponse({ ok: false, reason: 'not_armed' });
          return;
        }
        const nextState = await setQueueState({ ...prev, mode: 'running' });
        await setBadge('입력', '#059669');
        await broadcastToTargetTabs(
          { type: 'SYNC_NEIS_STATE', state: nextState, runningFrameId: sender?.frameId ?? 0 },
          null,
        );
        sendResponse({ ok: true, state: nextState });
        return;
      }

      if (type === 'REPORT_PROGRESS') {
        const state = await getQueueState();
        const current = Number(message.current) || 0;
        const total = Number(message.total) || state.items.length;
        await setBadge(`${current}/${total}`, '#059669');
        await notifySourceTab(state.sourceTabId, {
          type: 'STUDIO_AUTOFILL_PROGRESS',
          current,
          total,
          copyKey: message.copyKey || '',
          studentNo: message.studentNo || current,
        });
        sendResponse({ ok: true });
        return;
      }

      if (type === 'REPORT_DONE') {
        const prev = await getQueueState();
        const nextState = await setQueueState({
          ...DEFAULT_STATE,
          delayMs: prev.delayMs,
          strategy: prev.strategy,
        });
        await setBadge('');
        await broadcastToTargetTabs({ type: 'SYNC_NEIS_STATE', state: nextState });
        await notifySourceTab(prev.sourceTabId, {
          type: 'STUDIO_AUTOFILL_DONE',
          filled: Number(message.filled) || 0,
          total: Number(message.total) || prev.items.length,
          cancelled: Boolean(message.cancelled),
          reason: typeof message.reason === 'string' ? message.reason : '',
        });
        sendResponse({ ok: true });
        return;
      }

      if (type === 'OPEN_MOCK_NEIS') {
        const url = chrome.runtime.getURL('mock-neis.html');
        const existing = await chrome.tabs.query({ url });
        if (existing.length > 0 && existing[0].id != null) {
          await chrome.tabs.update(existing[0].id, { active: true });
          if (existing[0].windowId != null) {
            await chrome.windows.update(existing[0].windowId, { focused: true });
          }
        } else {
          await chrome.tabs.create({ url });
        }
        sendResponse({ ok: true });
        return;
      }

      sendResponse({ ok: false, error: `Unknown message type: ${String(type)}` });
    } catch (err) {
      sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  })();
  return true;
});
