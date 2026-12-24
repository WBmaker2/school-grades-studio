/**
 * Content Script (NEIS 탭 & 모의 NEIS 페이지 공용)
 *
 * 기능 1: 1번 평어 입력칸 클릭 한 번으로 마지막 번호까지 순차 자동입력
 *         - 전략 A: 다중 <textarea>/<input>/contenteditable 열 순회
 *         - 전략 B: 클릭 시 에디터가 열리는 그리드 셀(eXBuilder6/Nexacro/Table 등) 순회 + 자동 스크롤
 * 기능 2: 우클릭 차단 환경에서도 사용 가능한 개인정보 제외(익명화) DOM 구조 진단 모드
 */
(() => {
  if (window.__SG_NEIS_AUTOFILL_LOADED__) return;
  window.__SG_NEIS_AUTOFILL_LOADED__ = true;

  const IS_TOP_FRAME = window === window.top;
  const HAS_CHROME_RUNTIME =
    typeof chrome !== 'undefined' && Boolean(chrome.runtime && chrome.runtime.sendMessage);

  let state = {
    mode: 'idle', // 'idle' | 'armed' | 'running' | 'diagnose'
    items: [],
    title: 'NEIS 자동입력',
    delayMs: 140,
    strategy: 'auto', // 'auto' | 'direct' | 'grid'
  };

  let isLocallyRunning = false;
  let cancelRequested = false;
  let hostEl = null;
  let shadowRoot = null;
  let lastBannerKind = null;

  // ---------- Utility Helpers ----------

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function nextFrame() {
    return new Promise((resolve) => requestAnimationFrame(() => resolve()));
  }

  function isEditableElement(el) {
    if (!el || !(el instanceof HTMLElement)) return false;
    if (el.tagName === 'TEXTAREA') {
      return !el.disabled && !el.readOnly;
    }
    if (el.tagName === 'INPUT') {
      const t = (el.type || 'text').toLowerCase();
      if (!['text', 'search', 'url', 'tel', ''].includes(t)) return false;
      return !el.disabled && !el.readOnly;
    }
    return el.isContentEditable === true;
  }

  function isVisibleElement(el) {
    if (!el || !(el instanceof HTMLElement)) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 2 && rect.height > 2;
  }

  function setNativeValue(el, value) {
    if (el.isContentEditable) {
      el.textContent = value;
    } else {
      const proto =
        el instanceof HTMLTextAreaElement
          ? HTMLTextAreaElement.prototype
          : HTMLInputElement.prototype;
      const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
      if (descriptor && typeof descriptor.set === 'function') {
        descriptor.set.call(el, value);
      } else {
        el.value = value;
      }
    }

    try {
      el.dispatchEvent(
        new InputEvent('beforeinput', {
          bubbles: true,
          cancelable: true,
          data: value,
          inputType: 'insertFromPaste',
        }),
      );
    } catch {
      // Some environments restrict InputEvent constructor options
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function commitEditor(el) {
    if (!el) return;
    try {
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      el.dispatchEvent(new FocusEvent('blur', { bubbles: false }));
      if (typeof el.blur === 'function') {
        el.blur();
      }
    } catch {
      // ignore
    }
  }

  function flashHighlight(el, color = '#10b981') {
    if (!el || !(el instanceof HTMLElement)) return;
    const prevOutline = el.style.outline;
    const prevOffset = el.style.outlineOffset;
    el.style.outline = `2px solid ${color}`;
    el.style.outlineOffset = '-1px';
    setTimeout(() => {
      el.style.outline = prevOutline;
      el.style.outlineOffset = prevOffset;
    }, 650);
  }

  function dispatchRealClick(el, doubleClick = false) {
    const rect = el.getBoundingClientRect();
    const clientX = Math.round(rect.left + rect.width / 2);
    const clientY = Math.round(rect.top + rect.height / 2);
    const common = { bubbles: true, cancelable: true, view: window, clientX, clientY, button: 0 };

    try {
      el.dispatchEvent(new PointerEvent('pointerdown', common));
    } catch {
      // ignore
    }
    el.dispatchEvent(new MouseEvent('mousedown', common));
    try {
      el.dispatchEvent(new PointerEvent('pointerup', common));
    } catch {
      // ignore
    }
    el.dispatchEvent(new MouseEvent('mouseup', common));
    el.dispatchEvent(new MouseEvent('click', common));
    if (doubleClick) {
      el.dispatchEvent(new MouseEvent('dblclick', { ...common, detail: 2 }));
    }
  }

  async function sendRuntime(message) {
    if (!HAS_CHROME_RUNTIME) return null;
    try {
      return await chrome.runtime.sendMessage(message);
    } catch {
      return null;
    }
  }

  // ---------- Shadow DOM Floating Banner (Top Frame Only) ----------

  function ensureHost() {
    if (!IS_TOP_FRAME) return null;
    if (hostEl && shadowRoot) return shadowRoot;
    hostEl = document.createElement('div');
    hostEl.id = 'sg-neis-autofill-host';
    hostEl.style.position = 'fixed';
    hostEl.style.bottom = '16px';
    hostEl.style.right = '16px';
    hostEl.style.zIndex = '2147483647';
    hostEl.style.fontFamily =
      '-apple-system, BlinkMacSystemFont, "Pretendard", "Malgun Gothic", sans-serif';
    shadowRoot = hostEl.attachShadow({ mode: 'open' });
    document.documentElement.appendChild(hostEl);
    return shadowRoot;
  }

  function hideBanner() {
    lastBannerKind = null;
    if (hostEl) {
      hostEl.remove();
      hostEl = null;
      shadowRoot = null;
    }
  }

  function baseBannerStyles() {
    return `
      :host { all: initial; }
      .card {
        width: 340px;
        background: #0f172a;
        color: #f8fafc;
        border: 1px solid rgba(99, 102, 241, 0.55);
        border-radius: 14px;
        padding: 12px 14px;
        box-shadow: 0 14px 36px rgba(15, 23, 42, 0.38);
        font-family: -apple-system, BlinkMacSystemFont, "Pretendard", "Malgun Gothic", sans-serif;
        font-size: 12px;
        line-height: 1.45;
        box-sizing: border-box;
      }
      .card.diagnose { border-color: rgba(14, 165, 233, 0.7); }
      .card.done { border-color: rgba(16, 185, 129, 0.7); }
      .row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      .title { font-weight: 800; font-size: 13px; color: #ffffff; display: flex; align-items: center; gap: 6px; }
      .pill {
        font-size: 10px; font-weight: 700; padding: 2px 7px; border-radius: 999px;
        background: rgba(99, 102, 241, 0.28); color: #c7d2fe;
      }
      .pill.sky { background: rgba(14, 165, 233, 0.25); color: #bae6fd; }
      .pill.emerald { background: rgba(16, 185, 129, 0.25); color: #a7f3d0; }
      .desc { margin: 6px 0 8px; color: #cbd5e1; font-size: 11.5px; }
      .controls { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 6px; }
      select {
        background: #1e293b; color: #f1f5f9; border: 1px solid #334155;
        border-radius: 8px; padding: 3px 6px; font-size: 11px; cursor: pointer;
      }
      button {
        border: none; border-radius: 8px; padding: 5px 10px;
        font-size: 11px; font-weight: 700; cursor: pointer;
      }
      .btn-cancel { background: #334155; color: #f1f5f9; }
      .btn-cancel:hover { background: #475569; }
      .btn-danger { background: #e11d48; color: #ffffff; }
      .btn-danger:hover { background: #be123c; }
      .btn-primary { background: #4f46e5; color: #ffffff; }
      .btn-primary:hover { background: #4338ca; }
      .progress-wrap {
        width: 100%; height: 6px; background: #1e293b; border-radius: 999px; overflow: hidden; margin: 6px 0;
      }
      .progress-bar {
        height: 100%; background: linear-gradient(90deg, #6366f1, #10b981); transition: width 0.15s ease;
      }
      pre {
        margin: 6px 0 8px; padding: 8px; border-radius: 8px; background: #020617;
        color: #93c5fd; font-size: 10px; max-height: 140px; overflow: auto;
        white-space: pre-wrap; word-break: break-all;
      }
    `;
  }

  function renderArmedBanner() {
    const root = ensureHost();
    if (!root) return;
    lastBannerKind = 'armed';
    root.innerHTML = `
      <style>${baseBannerStyles()}</style>
      <div class="card">
        <div class="row">
          <div class="title">⚡ NEIS 자동입력 대기 중</div>
          <span class="pill">${state.items.length}명 준비</span>
        </div>
        <div class="desc">
          <b>1번 학생 평어 입력칸</b>을 한 번 클릭하면 마지막 번호까지 순차 입력됩니다.
        </div>
        <div class="controls">
          <select id="sg-strategy" title="입력 방식">
            <option value="auto" ${state.strategy === 'auto' ? 'selected' : ''}>방식: 자동 감지</option>
            <option value="direct" ${state.strategy === 'direct' ? 'selected' : ''}>방식: 입력칸 순회</option>
            <option value="grid" ${state.strategy === 'grid' ? 'selected' : ''}>방식: 그리드 셀</option>
          </select>
          <select id="sg-delay" title="입력 속도">
            <option value="80" ${state.delayMs <= 90 ? 'selected' : ''}>속도: 빠름(80ms)</option>
            <option value="140" ${state.delayMs > 90 && state.delayMs <= 180 ? 'selected' : ''}>속도: 보통(140ms)</option>
            <option value="260" ${state.delayMs > 180 ? 'selected' : ''}>속도: 안정(260ms)</option>
          </select>
          <button id="sg-cancel" class="btn-cancel" type="button">취소 (ESC)</button>
        </div>
      </div>
    `;
    root.getElementById('sg-strategy')?.addEventListener('change', async (e) => {
      state.strategy = e.target.value;
      await sendRuntime({ type: 'UPDATE_OPTIONS', strategy: state.strategy, delayMs: state.delayMs });
    });
    root.getElementById('sg-delay')?.addEventListener('change', async (e) => {
      state.delayMs = Number(e.target.value) || 140;
      await sendRuntime({ type: 'UPDATE_OPTIONS', strategy: state.strategy, delayMs: state.delayMs });
    });
    root.getElementById('sg-cancel')?.addEventListener('click', async () => {
      await handleCancel();
    });
  }

  function renderProgressBanner(current, total, studentNo, strategyLabel) {
    const root = ensureHost();
    if (!root) return;
    const pct = total > 0 ? Math.round((current / total) * 100) : 0;
    lastBannerKind = 'running';
    root.innerHTML = `
      <style>${baseBannerStyles()}</style>
      <div class="card">
        <div class="row">
          <div class="title">⚡ 순차 자동입력 중...</div>
          <span class="pill emerald">${current}/${total}명 (${pct}%)</span>
        </div>
        <div class="progress-wrap">
          <div class="progress-bar" style="width: ${pct}%"></div>
        </div>
        <div class="row">
          <span style="color:#94a3b8;font-size:11px;">${studentNo}번 입력 완료 · ${strategyLabel}</span>
          <button id="sg-stop" class="btn-danger" type="button">즉시 중단 (ESC)</button>
        </div>
      </div>
    `;
    root.getElementById('sg-stop')?.addEventListener('click', () => {
      cancelRequested = true;
    });
  }

  function renderDoneBanner(filled, total, cancelled, reason = '') {
    const root = ensureHost();
    if (!root) return;
    lastBannerKind = 'done';
    const titleText = cancelled
      ? '⏹ 자동입력 중단됨'
      : filled === total
        ? '✅ NEIS 자동입력 완료!'
        : `⚠️ ${filled}/${total}명 입력 완료`;
    const descText =
      reason ||
      (cancelled
        ? `${filled}명까지 입력 후 중단되었습니다. 화면 내용을 확인해주세요.`
        : '입력된 평어를 눈으로 확인하신 뒤, NEIS [저장] 버튼을 직접 눌러주세요.');

    root.innerHTML = `
      <style>${baseBannerStyles()}</style>
      <div class="card done">
        <div class="row">
          <div class="title">${titleText}</div>
          <span class="pill emerald">${filled}/${total}명</span>
        </div>
        <div class="desc">${descText}</div>
        <div class="controls" style="justify-content:flex-end;">
          <button id="sg-close" class="btn-primary" type="button">확인 (닫기)</button>
        </div>
      </div>
    `;
    root.getElementById('sg-close')?.addEventListener('click', hideBanner);
  }

  function renderDiagnoseBanner() {
    const root = ensureHost();
    if (!root) return;
    lastBannerKind = 'diagnose';
    root.innerHTML = `
      <style>${baseBannerStyles()}</style>
      <div class="card diagnose">
        <div class="row">
          <div class="title">🔍 NEIS 입력칸 구조 진단</div>
          <span class="pill sky">우클릭 불필요</span>
        </div>
        <div class="desc">
          <b>1번 학생 평어 입력칸</b>을 한 번 클릭하세요.<br/>
          학생 이름·평어 텍스트는 수집하지 않고 HTML 태그/클래스 구조만 추출합니다.
        </div>
        <div class="controls" style="justify-content:flex-end;">
          <button id="sg-cancel-diag" class="btn-cancel" type="button">취소 (ESC)</button>
        </div>
      </div>
    `;
    root.getElementById('sg-cancel-diag')?.addEventListener('click', async () => {
      await handleCancel();
    });
  }

  function renderDiagnoseResultBanner(reportJson) {
    const root = ensureHost();
    if (!root) return;
    lastBannerKind = 'diagnose-result';
    const escaped = reportJson
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    root.innerHTML = `
      <style>${baseBannerStyles()}</style>
      <div class="card diagnose">
        <div class="row">
          <div class="title">✅ 구조 진단 완료 (익명화됨)</div>
          <span class="pill sky">PII 0건</span>
        </div>
        <div class="desc" id="sg-diag-status">아래 진단 JSON을 복사해 전달해 주시면 NEIS 화면에 100% 맞춰드립니다.</div>
        <pre>${escaped}</pre>
        <div class="controls" style="justify-content:flex-end;">
          <button id="sg-copy-diag" class="btn-primary" type="button">진단 결과 복사</button>
          <button id="sg-close-diag" class="btn-cancel" type="button">닫기</button>
        </div>
      </div>
    `;
    root.getElementById('sg-copy-diag')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(reportJson);
        const status = root.getElementById('sg-diag-status');
        if (status) status.textContent = '📋 클립보드에 복사되었습니다!';
      } catch {
        const status = root.getElementById('sg-diag-status');
        if (status) status.textContent = '확장프로그램 팝업에서도 복사할 수 있습니다.';
      }
    });
    root.getElementById('sg-close-diag')?.addEventListener('click', hideBanner);
  }

  async function handleCancel() {
    cancelRequested = true;
    state.mode = 'idle';
    state.items = [];
    hideBanner();
    await sendRuntime({ type: 'CANCEL_QUEUE' });
  }

  // ---------- Strategy A: Direct Multi-Input Column Detection ----------

  function resolveEditableFromTarget(clickedEl) {
    if (isEditableElement(clickedEl)) return clickedEl;
    if (clickedEl instanceof HTMLElement) {
      const closestEditable = clickedEl.closest(
        'textarea, input[type="text"], input:not([type]), [contenteditable="true"]',
      );
      if (isEditableElement(closestEditable)) return closestEditable;

      const insideEditable = clickedEl.querySelector(
        'textarea, input[type="text"], input:not([type]), [contenteditable="true"]',
      );
      if (isEditableElement(insideEditable)) return insideEditable;
    }
    if (isEditableElement(document.activeElement)) return document.activeElement;
    return null;
  }

  function collectColumnEditables(startEditable) {
    if (!startEditable) return [];
    const startRect = startEditable.getBoundingClientRect();
    const startTag = startEditable.tagName;
    const startTd = startEditable.closest('td, th');
    const startTable = startTd?.closest('table') || null;
    const startCellIndex = startTd ? startTd.cellIndex : -1;

    const selector =
      startTag === 'TEXTAREA'
        ? 'textarea'
        : startTag === 'INPUT'
          ? 'input[type="text"], input:not([type])'
          : '[contenteditable="true"]';

    const scopeRoot = startTable || document;
    const candidates = Array.from(scopeRoot.querySelectorAll(selector)).filter((el) => {
      if (!isEditableElement(el) || !isVisibleElement(el)) return false;
      if (hostEl && hostEl.contains(el)) return false;
      if (startTable && startCellIndex >= 0) {
        const td = el.closest('td, th');
        if (td && td.cellIndex !== startCellIndex) return false;
      } else {
        const rect = el.getBoundingClientRect();
        if (Math.abs(rect.left - startRect.left) > 36) return false;
      }
      const rect = el.getBoundingClientRect();
      return rect.top >= startRect.top - 6;
    });

    candidates.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);

    const startIdx = candidates.indexOf(startEditable);
    if (startIdx > 0) {
      return candidates.slice(startIdx);
    }
    if (startIdx === -1) {
      return [startEditable, ...candidates];
    }
    return candidates;
  }

  // ---------- Strategy B: Grid Cell (eXBuilder6 / Nexacro / Table) Traversal ----------

  const CELL_SELECTOR =
    '.cl-grid-cell, [role="gridcell"], td, [data-colindex], [aria-colindex], .ag-cell, .tui-grid-cell';
  const ROW_SELECTOR =
    '.cl-grid-row, [role="row"], tr, [data-rowindex], [aria-rowindex], .ag-row, .tui-grid-row';

  function findCellAndRow(clickedEl) {
    if (!(clickedEl instanceof HTMLElement)) return null;

    let cell = clickedEl.closest(CELL_SELECTOR);
    let row = (cell || clickedEl).closest(ROW_SELECTOR);

    // Fallback: detect repeated sibling rows structurally if no standard class/role exists
    if (!row) {
      let cur = clickedEl;
      for (let depth = 0; depth < 6 && cur && cur.parentElement; depth++) {
        const parent = cur.parentElement;
        const siblings = Array.from(parent.children).filter(
          (child) => child.tagName === cur.tagName && isVisibleElement(child),
        );
        if (siblings.length >= 2) {
          const r0 = siblings[0].getBoundingClientRect();
          const r1 = siblings[1].getBoundingClientRect();
          if (Math.abs(r1.top - r0.top) > 14 && Math.abs(r1.left - r0.left) < 20) {
            row = cur;
            if (!cell) {
              cell = clickedEl;
            }
            break;
          }
        }
        cur = parent;
      }
    }

    if (!row) return null;
    if (!cell || !row.contains(cell)) {
      cell = clickedEl;
    }

    const rowParent = row.parentElement;
    if (!rowParent) return null;

    const cellsInRow = Array.from(row.querySelectorAll(CELL_SELECTOR)).filter(
      (c) => c.closest(ROW_SELECTOR) === row,
    );
    const colIndex = cellsInRow.indexOf(cell);
    const cellRect = cell.getBoundingClientRect();
    const targetCenterX = cellRect.left + cellRect.width / 2;

    return { cell, row, rowParent, colIndex, targetCenterX };
  }

  function findScrollableAncestor(el) {
    let cur = el?.parentElement || null;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      const style = window.getComputedStyle(cur);
      const canScroll =
        (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
        cur.scrollHeight > cur.clientHeight + 6;
      if (canScroll) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  function getRowSignature(row) {
    return (
      row.getAttribute('data-rowindex') ||
      row.getAttribute('aria-rowindex') ||
      row.getAttribute('row-index') ||
      row.dataset?.rowIndex ||
      null
    );
  }

  function getCellInRow(row, colIndex, targetCenterX) {
    const cells = Array.from(row.querySelectorAll(CELL_SELECTOR)).filter(
      (c) => c.closest(ROW_SELECTOR) === row && isVisibleElement(c),
    );
    if (colIndex >= 0 && cells[colIndex]) {
      return cells[colIndex];
    }
    // Match by X center coordinate
    let best = null;
    let bestDist = Infinity;
    for (const c of cells) {
      const r = c.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const d = Math.abs(cx - targetCenterX);
      if (d < bestDist && d <= 48) {
        bestDist = d;
        best = c;
      }
    }
    return best;
  }

  async function findNextRow(currentRow, rowParent, visitedRows, scrollContainer) {
    const rowTag = currentRow.tagName;
    const isSameRowKind = (el) => {
      if (!(el instanceof HTMLElement) || !isVisibleElement(el)) return false;
      if (el.matches(ROW_SELECTOR)) return true;
      return el.tagName === rowTag;
    };

    // 1) Direct next visible sibling
    let sibling = currentRow.nextElementSibling;
    while (sibling) {
      if (isSameRowKind(sibling) && !visitedRows.has(sibling)) {
        return sibling;
      }
      sibling = sibling.nextElementSibling;
    }

    // 2) Virtual scroll support: scroll grid container down slightly and look for newly rendered row
    if (scrollContainer) {
      const curTop = currentRow.getBoundingClientRect().top;
      const curSig = getRowSignature(currentRow);
      const step = Math.max(36, Math.round(currentRow.getBoundingClientRect().height * 1.2));
      const beforeScroll = scrollContainer.scrollTop;
      scrollContainer.scrollTop += step;
      if (scrollContainer.scrollTop > beforeScroll) {
        await sleep(120);
        const rows = Array.from(rowParent.children).filter(isSameRowKind);
        for (const r of rows) {
          if (visitedRows.has(r)) continue;
          const sig = getRowSignature(r);
          if (curSig != null && sig != null && Number(sig) > Number(curSig)) {
            return r;
          }
          if (r.getBoundingClientRect().top > curTop + 4) {
            return r;
          }
        }
      }
    }

    return null;
  }

  async function waitForCellEditor(cell, timeoutMs = 180) {
    const findNow = () => {
      const inner = cell.querySelector(
        'textarea, input[type="text"], input:not([type]), [contenteditable="true"]',
      );
      if (isEditableElement(inner) && isVisibleElement(inner)) return inner;
      if (isEditableElement(document.activeElement) && isVisibleElement(document.activeElement)) {
        return document.activeElement;
      }
      return null;
    };

    const immediate = findNow();
    if (immediate) return immediate;

    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      await sleep(25);
      const found = findNow();
      if (found) return found;
    }
    return null;
  }

  async function activateEditorForCell(cell) {
    let editor = await waitForCellEditor(cell, 40);
    if (editor) return editor;

    dispatchRealClick(cell, false);
    editor = await waitForCellEditor(cell, 110);
    if (editor) return editor;

    dispatchRealClick(cell, true);
    editor = await waitForCellEditor(cell, 200);
    return editor;
  }

  // ---------- Main Autofill Runner ----------

  async function runDirectFill(targets, items, delayMs) {
    let filled = 0;
    const limit = Math.min(targets.length, items.length);

    for (let i = 0; i < limit; i++) {
      if (cancelRequested) break;
      const target = targets[i];
      const item = items[i];

      await nextFrame();
      target.scrollIntoView({ block: 'nearest' });
      target.focus();
      setNativeValue(target, item.text);
      flashHighlight(target);
      await sleep(Math.min(45, delayMs));
      commitEditor(target);

      filled += 1;
      renderProgressBanner(filled, items.length, item.studentNo, '입력칸 순회');
      await sendRuntime({
        type: 'REPORT_PROGRESS',
        current: filled,
        total: items.length,
        copyKey: item.copyKey,
        studentNo: item.studentNo,
      });

      if (i < limit - 1 && !cancelRequested) {
        await sleep(delayMs);
      }
    }

    const reason =
      !cancelRequested && targets.length < items.length
        ? `화면에서 감지된 입력칸(${targets.length}개)까지만 입력했습니다. (전체 ${items.length}명)`
        : '';
    return { filled, reason };
  }

  async function runGridFill(gridInfo, items, delayMs) {
    const visitedRows = new Set();
    const scrollContainer = findScrollableAncestor(gridInfo.rowParent);
    let currentRow = gridInfo.row;
    let currentCell = gridInfo.cell;
    let filled = 0;

    for (let i = 0; i < items.length; i++) {
      if (cancelRequested) break;
      const item = items[i];

      if (i > 0) {
        const nextRow = await findNextRow(currentRow, gridInfo.rowParent, visitedRows, scrollContainer);
        if (!nextRow) {
          return {
            filled,
            reason: `그리드에서 다음 행을 찾지 못해 ${filled}/${items.length}명까지 입력했습니다.`,
          };
        }
        currentRow = nextRow;
        currentCell = getCellInRow(currentRow, gridInfo.colIndex, gridInfo.targetCenterX);
        if (!currentCell) {
          return {
            filled,
            reason: `다음 행에서 같은 열의 셀을 찾지 못해 ${filled}/${items.length}명까지 입력했습니다.`,
          };
        }
      }

      visitedRows.add(currentRow);
      await nextFrame();
      currentCell.scrollIntoView({ block: 'nearest' });

      const editor = await activateEditorForCell(currentCell);
      if (!editor) {
        return {
          filled,
          reason: `${item.studentNo}번 셀에서 입력창을 열지 못했습니다. 확장 팝업에서 [NEIS 구조 진단]을 실행해 주세요.`,
        };
      }

      editor.focus();
      setNativeValue(editor, item.text);
      flashHighlight(currentCell);
      await sleep(Math.min(50, delayMs));
      commitEditor(editor);

      filled += 1;
      renderProgressBanner(filled, items.length, item.studentNo, '그리드 셀 순회');
      await sendRuntime({
        type: 'REPORT_PROGRESS',
        current: filled,
        total: items.length,
        copyKey: item.copyKey,
        studentNo: item.studentNo,
      });

      if (i < items.length - 1 && !cancelRequested) {
        await sleep(delayMs);
      }
    }

    return { filled, reason: '' };
  }

  async function executeAutofillFromClick(clickedEl) {
    if (isLocallyRunning) return;
    isLocallyRunning = true;
    cancelRequested = false;

    // Capture grid/cell structure SYNCHRONOUSLY before click-to-edit grids replace clickedEl with a dynamic <textarea>
    const preClickGridInfo = findCellAndRow(clickedEl);
    const preClickEditable = resolveEditableFromTarget(clickedEl);

    try {
      let runState = state;
      if (HAS_CHROME_RUNTIME) {
        const claim = await sendRuntime({ type: 'CLAIM_RUN' });
        if (!claim?.ok || !claim.state) {
          isLocallyRunning = false;
          return;
        }
        runState = claim.state;
        state = { ...state, ...runState };
      }

      // Let NEIS's own click handler focus/open cell 1 before inspecting
      await sleep(60);

      const items = runState.items || [];
      const delayMs = Number(runState.delayMs) || 140;
      const strategy = runState.strategy || 'auto';

      const liveTarget = clickedEl.isConnected
        ? clickedEl
        : preClickGridInfo?.cell?.isConnected
          ? preClickGridInfo.cell
          : document.activeElement instanceof HTMLElement
            ? document.activeElement
            : clickedEl;

      const startEditable =
        resolveEditableFromTarget(liveTarget) ||
        (preClickEditable?.isConnected ? preClickEditable : null);
      const columnEditables = startEditable ? collectColumnEditables(startEditable) : [];
      const gridInfo = findCellAndRow(liveTarget) || (preClickGridInfo?.row?.isConnected ? preClickGridInfo : null);

      let result = { filled: 0, reason: '' };

      if (strategy === 'direct') {
        if (columnEditables.length > 0) {
          result = await runDirectFill(columnEditables, items, delayMs);
        } else {
          result = {
            filled: 0,
            reason: '클릭한 위치에서 입력칸을 찾지 못했습니다. 방식을 "그리드 셀" 또는 "자동 감지"로 바꿔 시도해 주세요.',
          };
        }
      } else if (strategy === 'grid') {
        if (gridInfo) {
          result = await runGridFill(gridInfo, items, delayMs);
        } else if (columnEditables.length > 0) {
          result = await runDirectFill(columnEditables, items, delayMs);
        } else {
          result = {
            filled: 0,
            reason: '그리드 행/셀 구조를 감지하지 못했습니다. [NEIS 구조 진단]으로 화면 구조를 확인해 주세요.',
          };
        }
      } else {
        // Auto-detect:
        // If >= 2 editable inputs are aligned vertically in the same column, use Direct Fill.
        // Otherwise, if a repeating grid/table row exists (classic eXBuilder6 single-editor grid), use Grid Fill.
        if (columnEditables.length >= 2) {
          result = await runDirectFill(columnEditables, items, delayMs);
        } else if (gridInfo) {
          result = await runGridFill(gridInfo, items, delayMs);
        } else if (columnEditables.length === 1) {
          result = await runDirectFill(columnEditables, items, delayMs);
        } else {
          result = {
            filled: 0,
            reason:
              '입력칸을 자동 감지하지 못했습니다. 확장 아이콘 → [NEIS 구조 진단] 후 1번 칸을 클릭해 구조를 확인해 주세요.',
          };
        }
      }

      state.mode = 'idle';
      state.items = [];
      renderDoneBanner(result.filled, items.length, cancelRequested, result.reason);

      await sendRuntime({
        type: 'REPORT_DONE',
        filled: result.filled,
        total: items.length,
        cancelled: cancelRequested,
        reason: result.reason,
      });
    } finally {
      isLocallyRunning = false;
      cancelRequested = false;
    }
  }

  // ---------- Privacy-Safe DOM Structure Diagnosis (No Right-Click Needed!) ----------

  function safeStructOf(el) {
    if (!el || !(el instanceof HTMLElement)) return null;
    const rect = el.getBoundingClientRect();
    const safeAttrs = {};
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      if (
        name === 'role' ||
        name === 'type' ||
        name === 'contenteditable' ||
        name === 'aria-rowindex' ||
        name === 'aria-colindex' ||
        name === 'data-rowindex' ||
        name === 'data-colindex' ||
        name === 'data-cell-index' ||
        name === 'data-col' ||
        name === 'data-row'
      ) {
        safeAttrs[name] = attr.value;
      } else if (name.startsWith('data-') || name.startsWith('aria-')) {
        // Record only key presence (never raw value, to prevent any PII leakage)
        safeAttrs[name] = '<present>';
      }
    }
    return {
      tag: el.tagName.toLowerCase(),
      classes: Array.from(el.classList).slice(0, 10),
      attrs: safeAttrs,
      childCount: el.children.length,
      rect: {
        x: Math.round(rect.left),
        y: Math.round(rect.top),
        w: Math.round(rect.width),
        h: Math.round(rect.height),
      },
      scrollableY: el.scrollHeight > el.clientHeight + 6,
    };
  }

  async function runStructureDiagnosis(clickedEl) {
    // Capture structure synchronously BEFORE click-to-edit grids detach clickedEl
    const clickedStruct = safeStructOf(clickedEl);
    const preClickGridInfo = findCellAndRow(clickedEl);
    const preAncestors = [];
    let preCur = clickedEl instanceof HTMLElement ? clickedEl.parentElement : null;
    for (let i = 0; i < 8 && preCur && preCur !== document.documentElement; i++) {
      preAncestors.push(safeStructOf(preCur));
      preCur = preCur.parentElement;
    }

    // Wait briefly so click-to-edit grids open their inline editor
    await sleep(90);

    const activeEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const liveTarget = clickedEl.isConnected
      ? clickedEl
      : preClickGridInfo?.cell?.isConnected
        ? preClickGridInfo.cell
        : activeEl || clickedEl;

    const startEditable = resolveEditableFromTarget(liveTarget);
    const columnEditables = startEditable ? collectColumnEditables(startEditable) : [];
    const gridInfo = findCellAndRow(liveTarget) || preClickGridInfo;

    const report = {
      schemaVersion: 1,
      privacyNote: 'NO_PII_STRUCTURAL_ONLY',
      isIframe: !IS_TOP_FRAME,
      hostType: window.location.hostname.includes('neis.go.kr') ? 'neis.go.kr' : 'test/other',
      clicked: clickedStruct,
      activeElementAfterClick: safeStructOf(activeEl),
      editableCounts: {
        allTextareas: document.querySelectorAll('textarea').length,
        allTextInputs: document.querySelectorAll('input[type="text"], input:not([type])').length,
        allContentEditable: document.querySelectorAll('[contenteditable="true"]').length,
        alignedInSameColumn: columnEditables.length,
      },
      gridDetection: gridInfo
        ? {
            cell: safeStructOf(gridInfo.cell),
            row: safeStructOf(gridInfo.row),
            siblingRowCount: gridInfo.rowParent ? gridInfo.rowParent.children.length : 0,
            colIndex: gridInfo.colIndex,
            hasScrollableAncestor: Boolean(findScrollableAncestor(gridInfo.rowParent)),
          }
        : null,
      ancestors: preAncestors,
    };

    const json = JSON.stringify(report, null, 2);
    state.mode = 'idle';

    try {
      await navigator.clipboard.writeText(json);
    } catch {
      // Clipboard may require focus; popup & banner also allow copying
    }

    await sendRuntime({ type: 'SAVE_DIAGNOSIS', report: json });
    renderDiagnoseResultBanner(json);
  }

  // ---------- Event Listeners ----------

  document.addEventListener(
    'click',
    (event) => {
      if (state.mode !== 'armed' && state.mode !== 'diagnose') return;
      if (hostEl && event.composedPath().includes(hostEl)) return;
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;

      if (state.mode === 'diagnose') {
        void runStructureDiagnosis(target);
      } else if (state.mode === 'armed') {
        void executeAutofillFromClick(target);
      }
    },
    true,
  );

  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape') return;
      if (isLocallyRunning) {
        cancelRequested = true;
      } else if (state.mode === 'armed' || state.mode === 'diagnose') {
        void handleCancel();
      } else if (lastBannerKind === 'done' || lastBannerKind === 'diagnose-result') {
        hideBanner();
      }
    },
    true,
  );

  function applySyncedState(nextState) {
    if (!nextState) return;
    state = { ...state, ...nextState };

    if (state.mode === 'armed') {
      renderArmedBanner();
    } else if (state.mode === 'diagnose') {
      renderDiagnoseBanner();
    } else if (state.mode === 'idle') {
      if (lastBannerKind === 'armed' || lastBannerKind === 'diagnose') {
        hideBanner();
      }
    }
  }

  if (HAS_CHROME_RUNTIME) {
    chrome.runtime.onMessage.addListener((message) => {
      if (!message || typeof message.type !== 'string') return;
      if (message.type === 'SYNC_NEIS_STATE') {
        applySyncedState(message.state);
      }
    });

    // Hydrate state when NEIS tab loads while queue is already armed
    void (async () => {
      const res = await sendRuntime({ type: 'GET_STATE' });
      if (res?.ok && res.state) {
        applySyncedState(res.state);
      }
    })();
  }

  // Expose minimal test/mock hook for mock-neis.html standalone testing
  window.__SG_NEIS_AUTOFILL__ = {
    armLocal(items, options = {}) {
      applySyncedState({
        mode: 'armed',
        items,
        delayMs: options.delayMs ?? 100,
        strategy: options.strategy ?? 'auto',
      });
    },
    startDiagnoseLocal() {
      applySyncedState({ mode: 'diagnose', items: [] });
    },
    cancelLocal() {
      void handleCancel();
    },
    getState() {
      return { ...state, isLocallyRunning };
    },
  };
})();
