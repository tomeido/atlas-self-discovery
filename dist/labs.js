import {DOMAINS} from './core.js';

export const evidenceLabels = {
  spatial: ['공간·설계', '공간 관계, 도면, 형태를 다룬 작업'],
  quantitative: ['수량·분석', '수치 추정, 모델, 계산으로 판단한 작업'],
  verbal: ['언어·설명', '글, 설명, 토론으로 이해를 바꾼 작업'],
  systems: ['시스템·구현', '코드, 공정, 도구, 규칙을 실제로 만든 작업'],
  creative: ['창의·발견', '새 문제를 발견하거나 기존 방식과 다른 해결을 시험한 작업'],
  social: ['협력·영향', '다른 사람과의 조율이나 설득으로 결과를 만든 작업']
};

const contexts = [
  ['sleep', '최근 수면', '평소와 비슷함', '평소보다 부족함', '평소보다 충분함'],
  ['fatigue', '지금 피로', '낮음', '보통', '높음'],
  ['distraction', '집중 환경', '방해가 거의 없음', '간헐적 방해', '방해가 많음'],
  ['opportunity', '최근 6개월의 활동 기회', '충분함', '분야별 차이가 큼', '대체로 부족함']
];

export function renderLab(ctx) {
  const {main, state} = ctx;
  const lab = document.createElement('section');
  lab.className = 'atlas-lab';
  main.replaceChildren(lab);
  const view = state.position.view;
  const render = {performance: renderPerformance, frontier: renderFrontier, evidence: renderEvidence}[view];
  render({...ctx, lab, find: s => lab.querySelector(s)});
}

function heading(kicker, title, instructions) {
  return `<div class="eyebrow">${kicker}</div>
    <h1>${title}</h1>
    <p class="intro">${instructions}</p>`;
}

function navigatorHTML(id, label, index, options) {
  return `<div class="lab-nav">
    <select id="${id}-select" aria-label="${label} 이동">
      ${options.map((text, i) => `<option value="${i}" ${i === index ? 'selected' : ''}>${i+1}. ${text}</option>`).join('')}
    </select>
    <div class="lab-progress">
      <progress aria-label="${label} 작성" max="${options.length}" value="0"></progress>
      <span class="small" role="status" data-count></span>
    </div>
  </div>`;
}

function updateMeter(find, n, label) {
  const meter = find('progress');
  if (meter.value === n && find('[data-count]').textContent) return;
  meter.value = n;
  find('[data-count]').textContent = `${label} ${n} / ${meter.max}`;
}

function paging(id, index, total) {
  return `<div class="lab-pager">
    <button id="${id}-prev" class="secondary" ${index === 0 ? 'disabled' : ''}>이전 과제</button>
    <span class="small muted">${index + 1} / ${total}</span>
    <button id="${id}-next" class="button">${index + 1 === total ? '결과 보기' : '다음 과제'}</button>
  </div>`;
}

function bindPaging({find, state, show}, id, index, total) {
  const go = i => {
    if (i === total) return show('results');
    state.position[`${id}Page`] = i;
    show(state.position.view);
  };
  find(`#${id}-select`).onchange = e => go(Number(e.target.value));
  find(`#${id}-prev`).onclick = () => go(index - 1);
  find(`#${id}-next`).onclick = () => go(index + 1);
  return go;
}

function renderPerformance(ctx) {
  const {lab, find, tasks, state, esc, save, show, confirmAction} = ctx;
  const index = state.position.taskPage;
  const t = tasks[index];
  const {taskAnswers: answers, taskConfidence: confidence, taskSubmitted: locked} = state;
  const letter = i => 'ABCD'[i];
  const unanswered = q => answers[q.id] === undefined;
  const status = q => {
    if (unanswered(q)) return '미응답';
    if (!locked) return '응답함';
    return answers[q.id] === q.correct ? '정답' : '오답';
  };
  const taskName = q => `${DOMAINS[q.domain]} · ${q.title} (${status(q)})`;
  const confidenceLevels = [0, 10, 25, 40, 50, 60, 75, 90, 100];
  if (confidence[t.id] !== undefined && !confidenceLevels.includes(confidence[t.id])) {
    confidenceLevels.push(confidence[t.id]);
    confidenceLevels.sort((a, b) => a - b);
  }

  lab.innerHTML = `
    ${heading('PERFORMANCE', locked ? '수행 과제 다시 보기' : '실제 수행 과제',
      locked ? '이 회차의 제출이 끝났습니다. 선택한 답과 풀이를 비교해 보세요.' :
      '검색·계산기·AI의 도움 없이 풀고, 선택한 답이 맞을 가능성을 예상해 보세요. 시간 제한은 없습니다.')}
    ${navigatorHTML('task', '수행 과제', index, tasks.map(q => esc(taskName(q))))}
    <section class="callout">
      <div class="lab-domain">${esc(DOMAINS[t.domain])}</div>
      <h2>${esc(t.title)}</h2>
      <p class="lab-prompt">${esc(t.prompt)}</p>
      <fieldset>
        <legend class="small muted">${locked ? '선택한 답' : '답 하나를 고르세요.'}</legend>
        <div class="lab-options">
          ${t.options.map((o, i) => `<label class="lab-choice">
            <input type="radio" name="task" value="${i}" ${answers[t.id] === i ? 'checked' : ''} ${locked ? 'disabled' : ''}>
            <b>${letter(i)}</b><span>${esc(o)}</span></label>`).join('')}
        </div>
      </fieldset>
      <div class="lab-confidence">
        <label for="confidence">이 답이 맞을 가능성</label>
        <select id="confidence" ${locked || unanswered(t) ? 'disabled' : ''}>
          <option value="">${locked ? '미입력' : '확신도 선택'}</option>
          ${confidenceLevels.map(v => `<option value="${v}" ${confidence[t.id] === v ? 'selected' : ''}>${v}%</option>`).join('')}
        </select>
        <span class="small muted">확신도를 입력한 답변만 확률 예측 점수에 반영합니다.</span>
      </div>
      ${locked ? `<div class="note"><strong>${status(t)} · 정답 ${letter(t.correct)}</strong>
        <p>${esc(t.explanation)}</p></div>` : ''}
    </section>
    ${paging('task', index, tasks.length)}
    <div class="lab-actions">
      <button id="find-task" class="quiet"></button>
      ${!locked ? '<button id="submit-tasks" class="secondary">수행 답변 제출</button>' : ''}
      ${index + 1 !== tasks.length ? '<button id="view-task-results" class="quiet">결과 보기</button>' : ''}
    </div>
    <p class="small muted">이 과제는 IQ나 영재성을 판정하지 않습니다. 언어, 경험, 피로에 따라 결과가 달라집니다. 속도는 채점하지 않으며, 같은 과제를 다시 풀면 연습 효과가 생깁니다.</p>`;
  const go = bindPaging(ctx, 'task', index, tasks.length);
  const jump = find('#find-task');
  const needsReview = locked ? q => answers[q.id] !== q.correct : unanswered;
  jump.onclick = () => {
    for (let offset = 1; offset < tasks.length; offset++) {
      const i = (index + offset) % tasks.length;
      if (needsReview(tasks[i])) return go(i);
    }
  };
  const result = find('#view-task-results');
  if (result) result.onclick = () => show('results');

  function refresh() {
    const n = Object.keys(answers).length;
    updateMeter(find, n, '응답');
    const count = tasks.filter(needsReview).length;
    jump.textContent = `${locked ? '오답·미응답' : '미응답'} ${count}개${count > Number(needsReview(t)) ? ' · 다음 찾기' : ''}`;
    jump.disabled = count <= Number(needsReview(t));
    if (locked) return;
    find('#task-select').options[index].textContent = `${index + 1}. ${taskName(t)}`;
    find('#confidence').disabled = unanswered(t);
    const submit = find('#submit-tasks');
    submit.disabled = n === 0;
    submit.className = n === tasks.length ? 'button' : 'secondary';
  }
  refresh();
  if (locked) return;

  find('fieldset').onchange = e => {
    answers[t.id] = Number(e.target.value);
    save();
    refresh();
  };
  find('#confidence').onchange = e => {
    if (e.target.value === '') delete confidence[t.id];
    else confidence[t.id] = Number(e.target.value);
    save();
  };
  find('#submit-tasks').onclick = () => {
    const n = Object.keys(answers).length;
    const skipped = tasks.length - n;
    const note = skipped ? `미응답 ${skipped}개는 채점에서 제외합니다. ` : '';
    confirmAction('수행 답변을 제출할까요?',
      `총 ${tasks.length}개 중 ${n}개에 답했습니다. ${note}제출하면 정답이 공개되며 이 회차에서 더 이상 답하거나 수정할 수 없습니다.`,
      () => {
        state.taskSubmitted = true;
        save();
        show('results');
      }, '제출하고 정답 공개');
  };
}

function renderFrontier(ctx) {
  const {lab, find, challenges, state, esc, save} = ctx;
  const index = state.position.challengePage;
  const c = challenges[index];
  const response = state.challenges[c.id];
  const written = item => Boolean(state.challenges[item.id]?.text.trim());
  const label = item => `${item.title}${written(item) ? ' (작성함)' : ''}`;
  lab.innerHTML = `
    ${heading('FRONTIER LAB', '난제 해결 작업실', '해결할 문제를 고르고 아이디어를 검증할 방법을 적어 보세요. 증거 수준은 직접 평가합니다.')}
    ${navigatorHTML('challenge', '난제', index, challenges.map(item => esc(label(item))))}
    <section class="callout">
      <h2>${esc(c.title)}</h2>
      <p class="lab-prompt">${esc(c.prompt)}</p>
      <h3>설계 조건</h3>
      <ul>${c.constraints.map(condition => `<li>${esc(condition)}</li>`).join('')}</ul>
      <label class="lab-field" for="challenge-text">나의 해결안</label>
      <p class="small muted" id="challenge-hint">문제 정의, 가정, 대안, 실패 가능성, 최소 실험, 예상 결과 순으로 정리해 보세요. 실행한 일과 계획을 구분하세요.</p>
      <textarea id="challenge-text" aria-describedby="challenge-hint" rows="8" maxlength="30000" placeholder="가장 먼저 검증하고 싶은 주장은 무엇인가요?"></textarea>
    </section>
    <section class="callout">
      <h2>해결안의 근거 확인하기</h2>
      <p class="small muted">0 증거 없음 · 1 주장만 있음 · 2 근거가 있음 · 3 검증 계획이 있음 · 4 실행 결과까지 기록함</p>
      ${c.rubric.map((item, i) => `<div class="lab-rubric">
        <div><label for="rating-${i}">${esc(item.label)}</label>
          <p id="criterion-${i}" class="small muted">${esc(item.description.split(' 각 항목은')[0])}</p></div>
        <select id="rating-${i}" aria-describedby="criterion-${i}" data-rubric="${i}">
          <option value="">미평가</option>
          ${[0,1,2,3,4].map(v => `<option value="${v}" ${response?.ratings[i] === v ? 'selected' : ''}>${v}단계</option>`).join('')}
        </select>
      </div>`).join('')}
      <p class="small muted">이 기록은 자기평가이며 외부 심사나 창의성 점수로 쓰지 않습니다.</p>
      <div class="note"><strong>다음 실험</strong><p>${esc(c.experiment)}</p></div>
    </section>
    ${paging('challenge', index, challenges.length)}`;
  bindPaging(ctx, 'challenge', index, challenges.length);
  const ensure = () => state.challenges[c.id] ??= {text: '', ratings: {}};
  const refresh = () => {
    updateMeter(find, challenges.filter(written).length, '작성');
    find('#challenge-select').options[index].textContent = `${index + 1}. ${label(c)}`;
  };
  refresh();
  const text = find('#challenge-text');
  text.value = response?.text || '';
  text.oninput = () => {
    const before = written(c);
    ensure().text = text.value;
    if (before !== written(c)) refresh();
    save();
  };
  lab.querySelectorAll('[data-rubric]').forEach(select => {
    select.onchange = () => {
      const {ratings} = ensure();
      const key = select.dataset.rubric;
      if (select.value === '') delete ratings[key];
      else ratings[key] = Number(select.value);
      save();
    };
  });
}

function renderEvidence({lab, state, find, save}) {
  const entries = Object.entries(evidenceLabels);
  const fields = [...entries, ['diary', ['7일 행동 관찰', '날짜, 활동, 투입 시간, 몰입도, 결과, 피드백과 방해 요인']]];
  lab.innerHTML = `
    ${heading('BEHAVIORAL EVIDENCE', '행동 증거와 관찰', '실제로 한 일과 그 결과를 기록하세요. 당시의 환경과 기회도 함께 적으면 점수를 해석할 때 도움이 됩니다.')}
    <section class="callout">
      <h2>이번 회차의 상황</h2>
      <div class="lab-context">
        ${contexts.map(([id, label, ...options]) => `<label>${label}
          <select data-context="${id}">
            <option value="">기록 안 함</option>
            ${options.map(v => `<option ${state.context[id] === v ? 'selected' : ''}>${v}</option>`).join('')}
          </select>
        </label>`).join('')}
      </div>
    </section>
    <section class="callout">
      <h2>최근 6개월의 사례</h2>
      <p class="small muted">상황과 행동, 결과물, 반례, 기회와 제약을 포함해 보세요. 이름이나 연락처 같은 민감한 정보는 생략하세요.</p>
      <p data-notes class="lab-domain" role="status"></p>
      <div class="lab-log">
        ${fields.map(([id, [label, hint]]) => `<div>
          <label class="lab-field" for="note-${id}">${label}</label>
          <p id="hint-${id}" class="small muted">${hint}</p>
          <textarea id="note-${id}" data-evidence="${id}" rows="${id === 'diary' ? 7 : 4}" maxlength="30000" aria-describedby="hint-${id}" placeholder="${
            id === 'diary' ? '날짜별로 한 줄씩, 최소 3일 동안 다른 상황을 관찰해 보세요.' : '기억에 남는 사례 1~3개를 적어 보세요.'}"></textarea>
        </div>`).join('')}
      </div>
      <div class="note"><strong>다른 사람의 관찰을 받고 싶다면</strong>
        <p>완성물 한 개와 기준을 보여주고 강점과 약점이 드러난 구체적인 사례를 물어보세요. 의견이 갈리면 관찰한 상황부터 비교하세요. 여기에 적은 내용은 외부 평가로 자동 인정되지 않습니다.</p>
      </div>
    </section>`;
  const refresh = () => {
    const n = entries.filter(([id]) => state.evidence[id]?.trim()).length;
    const diary = state.evidence.diary?.trim() ? '작성함' : '미작성';
    find('[data-notes]').textContent = `${n} / ${entries.length}개 영역 작성 · 관찰 일지 ${diary}`;
  };
  refresh();
  lab.querySelectorAll('[data-context]').forEach(select => {
    select.onchange = () => {
      state.context[select.dataset.context] = select.value;
      save();
    };
  });
  lab.querySelectorAll('[data-evidence]').forEach(text => {
    const id = text.dataset.evidence;
    text.value = state.evidence[id] || '';
    text.oninput = () => {
      const wasWritten = Boolean(state.evidence[id]?.trim());
      state.evidence[id] = text.value;
      if (wasWritten !== Boolean(text.value.trim())) refresh();
      save();
    };
  });
}
