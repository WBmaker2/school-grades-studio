/**
 * 모의 NEIS 테스트 페이지 스크립트 (구조 A: Table + textarea / 구조 B: eXBuilder6 스타일 클릭 에디터 그리드)
 */

const MOCK_STUDENTS = [
  { no: 1, name: '김가명', level: '매우잘함' },
  { no: 2, name: '이나명', level: '매우잘함' },
  { no: 3, name: '박다명', level: '잘함' },
  { no: 4, name: '최라명', level: '잘함' },
  { no: 5, name: '정마명', level: '보통' },
  { no: 6, name: '강바명', level: '매우잘함' },
  { no: 7, name: '조사명', level: '잘함' },
  { no: 8, name: '윤아명', level: '매우잘함' },
];

const SAMPLE_COMMENTS = [
  '분수의 덧셈과 뺄셈 원리를 정확히 이해하고 다양한 실생활 문제를 논리적으로 해결함.',
  '글의 중심 생각을 근거와 함께 명확히 정리하며 모둠 토의에서 경청하는 태도가 돋보임.',
  '관찰 탐구 활동에 성실히 참여하고 실험 결과를 표와 그래프로 체계적으로 기록함.',
  '다양한 표현 기법을 활용하여 자신의 생각을 창의적인 작품으로 완성하는 역량이 우수함.',
  '기초 연산 원리를 차근차근 익히며 스스로 오류를 점검하고 수정하려는 노력이 돋보임.',
  '역사적 사건의 배경과 결과를 자료를 통해 분석하고 자신의 의견을 조리 있게 발표함.',
  '규칙을 준수하며 협동 활동에 적극 참여하고 친구들과 원활하게 소통함.',
  '탐구 주제를 스스로 설정하고 관련 정보를 수집하여 핵심 내용을 명료하게 요약함.',
];

const tableABody = document.getElementById('table-a-body');
const gridBBody = document.getElementById('grid-b-body');
const panelA = document.getElementById('panel-a');
const panelB = document.getElementById('panel-b');
const tabA = document.getElementById('tab-a');
const tabB = document.getElementById('tab-b');
const modeHint = document.getElementById('mode-hint');
const filledSummary = document.getElementById('filled-summary');
const eventLog = document.getElementById('event-log');
const chkBlockRightClick = document.getElementById('chk-block-rightclick');

let activeTab = 'A';
const gridBValues = MOCK_STUDENTS.map(() => '');

function neisBytes(text) {
  let total = 0;
  for (const ch of text) {
    total += ch.charCodeAt(0) > 127 ? 3 : 1;
  }
  return total;
}

function updateSummary() {
  let count = 0;
  if (activeTab === 'A') {
    const areas = tableABody.querySelectorAll('textarea.neis-textarea');
    areas.forEach((ta) => {
      if (ta.value.trim().length > 0) count += 1;
    });
  } else {
    count = gridBValues.filter((v) => v.trim().length > 0).length;
  }
  filledSummary.textContent = `입력됨: ${count} / ${MOCK_STUDENTS.length}명`;
}

function renderStructureA() {
  tableABody.innerHTML = '';
  for (const st of MOCK_STUDENTS) {
    const tr = document.createElement('tr');
    tr.dataset.rowindex = String(st.no - 1);

    const tdNo = document.createElement('td');
    tdNo.className = 'center';
    tdNo.textContent = `${st.no}번`;

    const tdName = document.createElement('td');
    tdName.className = 'center';
    tdName.textContent = st.name;

    const tdLevel = document.createElement('td');
    tdLevel.className = 'center';
    tdLevel.textContent = st.level;

    const tdText = document.createElement('td');
    const ta = document.createElement('textarea');
    ta.className = 'neis-textarea';
    ta.placeholder = `${st.no}번 평어 입력...`;
    ta.dataset.studentNo = String(st.no);

    const tdByte = document.createElement('td');
    tdByte.className = 'center';
    const badge = document.createElement('span');
    badge.className = 'byte-badge';
    badge.textContent = '0B';
    tdByte.appendChild(badge);

    ta.addEventListener('input', () => {
      badge.textContent = `${neisBytes(ta.value)}B`;
      eventLog.textContent = `이벤트 로그: [구조 A] ${st.no}번 input 이벤트 감지 (${ta.value.length}자)`;
      updateSummary();
    });

    tdText.appendChild(ta);
    tr.append(tdNo, tdName, tdLevel, tdText, tdByte);
    tableABody.appendChild(tr);
  }
}

function renderStructureB() {
  gridBBody.innerHTML = '';
  for (let idx = 0; idx < MOCK_STUDENTS.length; idx++) {
    const st = MOCK_STUDENTS[idx];
    const row = document.createElement('div');
    row.className = 'cl-grid-row';
    row.setAttribute('role', 'row');
    row.setAttribute('data-rowindex', String(idx));

    const cNo = document.createElement('div');
    cNo.className = 'cl-grid-cell center';
    cNo.setAttribute('role', 'gridcell');
    cNo.setAttribute('data-colindex', '0');
    cNo.textContent = `${st.no}번`;

    const cName = document.createElement('div');
    cName.className = 'cl-grid-cell center';
    cName.setAttribute('role', 'gridcell');
    cName.setAttribute('data-colindex', '1');
    cName.textContent = st.name;

    const cLevel = document.createElement('div');
    cLevel.className = 'cl-grid-cell center';
    cLevel.setAttribute('role', 'gridcell');
    cLevel.setAttribute('data-colindex', '2');
    cLevel.textContent = st.level;

    const cComment = document.createElement('div');
    cComment.className = 'cl-grid-cell comment-cell';
    cComment.setAttribute('role', 'gridcell');
    cComment.setAttribute('data-colindex', '3');

    const cByte = document.createElement('div');
    cByte.className = 'cl-grid-cell center';
    cByte.setAttribute('role', 'gridcell');
    cByte.setAttribute('data-colindex', '4');
    const byteSpan = document.createElement('span');
    byteSpan.className = 'byte-badge';
    byteSpan.textContent = `${neisBytes(gridBValues[idx])}B`;
    cByte.appendChild(byteSpan);

    const renderDisplay = () => {
      cComment.innerHTML = '';
      const disp = document.createElement('div');
      disp.className = gridBValues[idx] ? 'cell-display' : 'cell-display empty';
      disp.textContent = gridBValues[idx] || '(클릭하여 평어 입력)';
      cComment.appendChild(disp);
      byteSpan.textContent = `${neisBytes(gridBValues[idx])}B`;
      updateSummary();
    };

    const openEditor = () => {
      if (cComment.querySelector('textarea.cl-textarea')) return;
      cComment.innerHTML = '';
      const ta = document.createElement('textarea');
      ta.className = 'cl-textarea';
      ta.value = gridBValues[idx];

      ta.addEventListener('input', () => {
        gridBValues[idx] = ta.value;
        byteSpan.textContent = `${neisBytes(ta.value)}B`;
        eventLog.textContent = `이벤트 로그: [구조 B] ${st.no}번 동적 에디터 input 감지 (${ta.value.length}자)`;
        updateSummary();
      });

      ta.addEventListener('blur', () => {
        gridBValues[idx] = ta.value;
        renderDisplay();
      });

      cComment.appendChild(ta);
      ta.focus();
    };

    cComment.addEventListener('click', openEditor);
    renderDisplay();

    row.append(cNo, cName, cLevel, cComment, cByte);
    gridBBody.appendChild(row);
  }
}

tabA.addEventListener('click', () => {
  activeTab = 'A';
  tabA.classList.add('active');
  tabB.classList.remove('active');
  panelA.classList.remove('hidden');
  panelB.classList.add('hidden');
  modeHint.innerHTML =
    '<b>구조 A 테스트:</b> 모든 행에 <code>&lt;textarea&gt;</code>가 미리 배치된 표 형태입니다. 1번 입력칸을 한 번 클릭하면 8번까지 순차 입력됩니다.';
  updateSummary();
});

tabB.addEventListener('click', () => {
  activeTab = 'B';
  tabB.classList.add('active');
  tabA.classList.remove('active');
  panelB.classList.remove('hidden');
  panelA.classList.add('hidden');
  modeHint.innerHTML =
    '<b>구조 B 테스트 (eXBuilder6 모방):</b> 평소엔 셀이 텍스트만 보여주고 <b>클릭한 1칸만 동적으로 <code>&lt;textarea&gt;</code>가 열리는 그리드</b>입니다. 1번 셀을 클릭해보세요.';
  updateSummary();
});

document.getElementById('btn-clear-all').addEventListener('click', () => {
  tableABody.querySelectorAll('textarea.neis-textarea').forEach((ta) => {
    ta.value = '';
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  });
  for (let i = 0; i < gridBValues.length; i++) gridBValues[i] = '';
  renderStructureB();
  eventLog.textContent = '이벤트 로그: 전체 비움';
  updateSummary();
});

document.getElementById('btn-sample-arm').addEventListener('click', () => {
  const sampleItems = SAMPLE_COMMENTS.map((text, idx) => ({
    studentNo: idx + 1,
    text,
  }));
  window.__SG_NEIS_AUTOFILL__?.armLocal(sampleItems, { delayMs: 90, strategy: 'auto' });
  eventLog.textContent = '이벤트 로그: 샘플 8명 대기 모드 활성화 — 1번 평어 칸을 클릭하세요!';
});

document.getElementById('btn-local-diag').addEventListener('click', () => {
  window.__SG_NEIS_AUTOFILL__?.startDiagnoseLocal();
  eventLog.textContent = '이벤트 로그: 구조 진단 모드 활성화 — 1번 평어 칸을 클릭하세요!';
});

document.addEventListener('contextmenu', (e) => {
  if (chkBlockRightClick.checked) {
    e.preventDefault();
    eventLog.textContent = '이벤트 로그: 우클릭 차단됨 (실제 NEIS와 동일한 환경 — 확장 팝업의 구조 진단을 사용하세요)';
  }
});

renderStructureA();
renderStructureB();
updateSummary();
