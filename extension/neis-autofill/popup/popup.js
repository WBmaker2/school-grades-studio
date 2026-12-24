/**
 * Popup controller for 생기부 스튜디오 — NEIS 순차 자동입력 도우미
 */

const statusPill = document.getElementById('status-pill');
const queueCountEl = document.getElementById('queue-count');
const neisTabsEl = document.getElementById('neis-tabs');
const statusDescEl = document.getElementById('status-desc');
const btnCancel = document.getElementById('btn-cancel');
const btnOpenMock = document.getElementById('btn-open-mock');
const optStrategy = document.getElementById('opt-strategy');
const optDelay = document.getElementById('opt-delay');
const btnDiagnose = document.getElementById('btn-diagnose');
const diagBox = document.getElementById('diag-box');
const diagPre = document.getElementById('diag-pre');
const btnCopyDiag = document.getElementById('btn-copy-diag');
const manualLines = document.getElementById('manual-lines');
const btnManualArm = document.getElementById('btn-manual-arm');
const toastEl = document.getElementById('toast');

let latestDiagnosis = '';

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  setTimeout(() => {
    toastEl.classList.add('hidden');
  }, 2400);
}

function renderState(res) {
  const st = res?.state || { mode: 'idle', items: [], delayMs: 140, strategy: 'auto' };
  const neisCount = res?.neisTabsCount || 0;

  queueCountEl.textContent = `${st.items?.length || 0}명`;
  neisTabsEl.textContent = `${neisCount}개`;
  optStrategy.value = st.strategy || 'auto';
  optDelay.value = String(st.delayMs || 140);

  statusPill.className = `pill ${st.mode}`;
  if (st.mode === 'armed') {
    statusPill.textContent = '대기 중';
    statusDescEl.innerHTML =
      'NEIS 탭으로 이동해 <b>1번 학생 평어 입력칸</b>을 한 번 클릭하세요.';
    btnCancel.disabled = false;
  } else if (st.mode === 'running') {
    statusPill.textContent = '입력 중';
    statusDescEl.textContent = '순차 자동입력이 진행 중입니다. (ESC로 즉시 중단 가능)';
    btnCancel.disabled = false;
  } else if (st.mode === 'diagnose') {
    statusPill.textContent = '진단 중';
    statusDescEl.innerHTML =
      'NEIS 탭에서 <b>1번 평어 입력칸</b>을 한 번 클릭하면 구조만 안전하게 추출합니다.';
    btnCancel.disabled = false;
  } else {
    statusPill.textContent = '대기';
    statusDescEl.innerHTML =
      '생기부 스튜디오 미니 창에서 <b>[NEIS 자동입력]</b> 버튼을 누르면 대기 모드가 켜집니다.';
    btnCancel.disabled = true;
  }

  latestDiagnosis = res?.lastDiagnosis || '';
  if (latestDiagnosis) {
    diagPre.textContent = latestDiagnosis;
    diagBox.classList.remove('hidden');
  } else {
    diagBox.classList.add('hidden');
  }
}

async function refresh() {
  const res = await chrome.runtime.sendMessage({ type: 'GET_STATE' });
  renderState(res);
}

optStrategy.addEventListener('change', async () => {
  await chrome.runtime.sendMessage({
    type: 'UPDATE_OPTIONS',
    strategy: optStrategy.value,
    delayMs: Number(optDelay.value) || 140,
  });
  showToast('감지 방식을 저장했습니다.');
});

optDelay.addEventListener('change', async () => {
  await chrome.runtime.sendMessage({
    type: 'UPDATE_OPTIONS',
    strategy: optStrategy.value,
    delayMs: Number(optDelay.value) || 140,
  });
  showToast('입력 속도를 저장했습니다.');
});

btnCancel.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'CANCEL_QUEUE' });
  await refresh();
  showToast('대기 모드를 취소했습니다.');
});

btnOpenMock.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'OPEN_MOCK_NEIS' });
  window.close();
});

btnDiagnose.addEventListener('click', async () => {
  const res = await chrome.runtime.sendMessage({ type: 'START_DIAGNOSE' });
  await refresh();
  if ((res?.neisTabsCount || 0) === 0) {
    showToast('열린 NEIS 탭이 없습니다. NEIS 탭을 먼저 열어주세요.');
  } else {
    showToast('NEIS 탭에서 1번 입력칸을 한 번 클릭하세요!');
  }
});

btnCopyDiag.addEventListener('click', async () => {
  if (!latestDiagnosis) return;
  await navigator.clipboard.writeText(latestDiagnosis);
  showToast('진단 JSON을 클립보드에 복사했습니다.');
});

btnManualArm.addEventListener('click', async () => {
  const lines = manualLines.value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    showToast('먼저 한 줄 이상 입력해 주세요.');
    return;
  }

  const items = lines.map((text, idx) => ({
    studentNo: idx + 1,
    text,
  }));

  const res = await chrome.runtime.sendMessage({
    type: 'ARM_QUEUE',
    items,
    title: '직접 붙여넣기 테스트',
    strategy: optStrategy.value,
    delayMs: Number(optDelay.value) || 140,
  });
  await refresh();
  if (res?.ok) {
    showToast(`${items.length}명 대기 준비 완료! NEIS 1번 칸을 클릭하세요.`);
  } else {
    showToast(res?.error || '대기 준비에 실패했습니다.');
  }
});

void refresh();
