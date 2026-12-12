import { BANK_VERSION, GROUPS, DOMAINS, scoreFacets, taskSummary, qualitySummary } from './core.js';
import { confirmAction, icon, modal, toast } from './ui.js';

function scoreRows(facets, state) {
  const previous = new Map(state.previous?.facets.map(row => [row.id, row.score]));
  return scoreFacets(facets, state).map((row, i) => {
    const prior = previous.get(row.id) ?? null;
    return {
      ...row, i, facet: facets[i], prior,
      delta: prior === null || row.score === null ? null : row.score - prior,
      left: row.total - row.n - row.unknown,
    };
  });
}

function traitDetail(row, esc, printing = false) {
  const {facet, score, prior, delta, n, total, unknown, minimum, left} = row;
  const status = [
    `유효 응답 ${n} / ${total}개`,
    unknown ? `판단 어려움 ${unknown}개` : '',
    left ? `미응답 ${left}개` : '',
    prior !== null ? `이전 회차 ${prior}점` : '',
    delta !== null ? `차이 ${delta > 0 ? '+' : ''}${delta}점` : '',
  ].filter(Boolean).join(' · ');
  const current = score === null
    ? `최소 ${minimum}개의 유효 응답이 필요합니다. 경험이 적거나 응답이 없다는 사실만으로 능력을 판단할 수 없습니다.`
    : score >= 67 ? facet.high : score <= 33 ? facet.low
    : '응답 평균이 가운데 구간입니다. 중간값을 자주 골랐는지, 상황에 따라 서로 다른 방향으로 답했는지 확인해 보세요.';
  const directions = `<p><strong>높은 방향</strong> ${esc(facet.high)}</p>
    <p><strong>낮은 방향</strong> ${esc(facet.low)}</p>`;
  return `<div class="ar-detail">
    <p class="muted small">${status}</p>
    <p>${esc(facet.description)}</p>
    <p><strong>${score === null ? '해석 보류' : '이번 응답의 의미'}</strong> ${esc(current)}</p>
    ${score === null ? '' : printing ? directions : `<details class="ar-directions">
      <summary>양쪽 방향의 해석 비교</summary>
      ${directions}
    </details>`}
    <div class="ar-experiment"><strong>직접 해 볼 실험</strong><p>${esc(facet.experiment)}</p></div>
    ${printing ? '' : `<div class="toolbar">
      <button class="button" data-experiment="${row.i}">${icon('book',17)} 관찰 일지에 기록</button>
      <button class="secondary" data-facet="${row.i}">${left ? '이 문항 묶음 이어서 답하기' : '내 응답 다시 보기'}</button>
    </div>`}
  </div>`;
}

function traitRow(row, esc) {
  const {score, prior, delta, label, group, n, minimum} = row;
  return `<details class="ar-row">
    <summary>
      <span><span class="ar-label">${esc(label)}</span><span class="ar-group">${esc(GROUPS[group])} · 유효 ${n}개</span></span>
      <span class="ar-track" aria-hidden="true">
        <span style="width:${score ?? 0}%"></span>
        ${prior !== null ? `<i style="left:${prior}%"></i>` : ''}
      </span>
      <span class="ar-number">${score === null ? `<span class="ar-group">유효 ${n} / ${minimum}</span>` : `${score}<small> / 100</small>`}
        ${delta === null ? '' : `<span class="ar-group">이전 대비 ${delta > 0 ? '+' : ''}${delta}</span>`}
      </span>
    </summary>
    ${traitDetail(row, esc)}
  </details>`;
}

function nextStep(rows, checks, state, esc) {
  // Never pressure someone to replace a genuine "no experience" answer.
  const next = rows.filter(r => r.left && r.left + r.n >= r.minimum).sort((a, b) => b.n - a.n)[0]
    ?? rows.find(r => r.left);
  const hasChecks = checks.some(c => state.answers[c.id] === undefined);
  let action;
  if (next) {
    action = `<button class="button" data-facet="${next.i}">${esc(next.label)} ${next.left === next.total ? '시작하기' : '이어서 답하기'}</button>`;
  } else if (hasChecks) {
    action = `<button class="button" data-facet="${rows.length}">응답 점검 이어가기</button>`;
  } else {
    action = state.taskSubmitted
      ? '<button class="button" data-section="evidence">행동 사례 기록하기</button>'
      : '<button class="button" data-section="performance">실제 수행 과제 보기</button>';
  }
  return `<div class="ar-empty">
    <h3>아직 해석할 수 있는 특성이 없어요</h3>
    <p>한 묶음의 8문항 중 6개 이상에 1~7로 답하면 이곳에서 해석과 실험을 확인할 수 있어요.<br>
      판단할 경험이 없다면 그대로 두어도 괜찮아요.</p>
    ${action}
  </div>`;
}

function explorer(rows, esc) {
  const ready = rows.filter(r => r.score !== null);
  const compared = ready.filter(r => r.delta !== null);
  const prior = rows.some(r => r.prior !== null);
  const groups = Object.entries(GROUPS).map(([k, name]) => `<option value="${k}">${esc(name)}</option>`);
  return `<section class="callout ar-explorer" aria-labelledby="ar-title">
    <h2 id="ar-title" tabindex="-1">세부 특성 살펴보기</h2>
    <p class="muted small">특성을 펼치면 응답에 따른 해석과 직접 해 볼 실험이 나옵니다. 해석은 관찰 가설이며 타고난 한계를 정하지 않습니다.</p>
    ${prior ? `<p class="muted small"><span class="ar-prior" aria-hidden="true"></span>
      빈 원은 이전 회차의 환산값입니다. 점수 차이가 의미 있는 변화인지 이 검사만으로는 알 수 없습니다.</p>` : ''}
    <div class="ar-screen">
      <div class="ar-filters">
        <input id="ar-search" type="search" aria-label="특성 검색" placeholder="특성 이름이나 설명 검색" autocomplete="off">
        <select id="ar-group" aria-label="특성 영역"><option value="">전체 영역</option>${groups.join('')}</select>
        <select id="ar-state" aria-label="해석 상태">
          <option value="ready">해석 가능 (${ready.length})</option>
          <option value="pending">해석 보류 (${rows.length - ready.length})</option>
          ${prior ? `<option value="compare">이전과 비교 (${compared.length})</option>` : ''}
          <option value="all">모든 특성 (${rows.length})</option>
        </select>
      </div>
      <div class="ar-filter-meta">
        <span id="ar-count" class="small muted" role="status"></span>
        <button class="quiet" data-reset>필터 초기화</button>
      </div>
      <div id="ar-list"></div>
    </div>
    <div class="ar-print">${rows.map(r => `<article>
      <h3>${esc(r.label)} · ${esc(GROUPS[r.group])} · ${r.score ?? '해석 보류'}${r.score !== null ? ' / 100' : ''}</h3>
      ${traitDetail(r, esc, true)}
    </article>`).join('')}</div>
  </section>`;
}

function bindExplorer(root, rows, checks, state, esc) {
  const search = root.querySelector('#ar-search');
  const group = root.querySelector('#ar-group');
  const status = root.querySelector('#ar-state');
  const list = root.querySelector('#ar-list');
  const normalize = s => s.toLowerCase().replace(/\s+/g, '');
  const match = {
    ready: r => r.score !== null,
    pending: r => r.score === null,
    compare: r => r.delta !== null,
    all: () => true,
  };
  function update() {
    const term = normalize(search.value);
    const visible = rows.filter(r => match[status.value](r)
      && (!group.value || r.group === group.value)
      && normalize(r.label + GROUPS[r.group] + r.facet.description).includes(term));
    if (status.value === 'compare') visible.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
    root.querySelector('#ar-count').textContent = `${visible.length}개 특성${status.value === 'compare' ? ' · 차이가 큰 순서' : ''}`;
    if (visible.length) {
      list.innerHTML = visible.map(r => traitRow(r, esc)).join('');
    } else if (status.value === 'ready' && !rows.some(r => r.score !== null) && !term && !group.value) {
      list.innerHTML = nextStep(rows, checks, state, esc);
    } else {
      list.innerHTML = `<div class="ar-empty"><h3>조건에 맞는 특성이 없어요</h3>
        <p>검색어나 필터를 바꾸거나, 해석을 보류한 특성까지 함께 살펴보세요.</p>
        <button class="secondary" data-all>모든 특성 보기</button></div>`;
    }
  }
  function reset(value) {
    search.value = group.value = '';
    status.value = value;
    update();
    search.focus();
  }
  search.oninput = group.onchange = status.onchange = update;
  root.querySelector('[data-reset]').onclick = () => reset('ready');
  list.onclick = e => { if (e.target.closest('[data-all]')) reset('all'); };
  update();
}

function qualityReport(q, checkPage) {
  const difference = q.meanPairDifference === null ? '계산 전' : `${q.meanPairDifference.toFixed(2)} / 6`;
  return `<section class="callout">
    <h2>응답 점검</h2>
    <dl class="ar-quality">
      <div><dt>표시 확인</dt><dd>${q.attentionN} / 4 응답 · 안내 숫자와 다른 응답 ${q.attentionMismatch}개</dd></div>
      <div><dt>반복 문항</dt><dd>${q.pairN} / 8쌍 비교 · 평균 차이 ${difference} · 3단계 이상 차이 ${q.largePairDifferences}쌍</dd></div>
      <div><dt>가장 많이 고른 값의 비중</dt><dd>${q.mostUsed === null ? '계산 전' : `유효 응답의 ${Math.round(q.mostUsed * 100)}%`}</dd></div>
    </dl>
    <p class="small muted">피로, 상황 변화나 문항 이해 차이에 따라 응답이 달라질 수 있습니다. 반복이나 불일치만으로 부주의나 거짓을 판단할 수 없고, 검사나 개인의 신뢰성을 평가하는 점수로도 쓸 수 없습니다.</p>
    <button class="secondary" data-facet="${checkPage}">점검 문항 보기</button>
  </section>`;
}

function performanceReport(ts, submitted, rows, esc) {
  if (!submitted) return `<section class="callout">
    <h2 tabindex="-1" id="ar-performance">실제 수행 결과</h2>
    <p>현재 ${ts.n} / ${ts.total}개에 답했습니다. 답변을 제출하면 영역별 정답 수와 확신도에 따른 예측 오차가 표시됩니다.</p>
    <button class="secondary" data-section="performance">수행 과제 ${ts.n ? '이어서 보기' : '시작하기'}</button>
  </section>`;
  const pairings = [['quantitative', 'quantitative'], ['spatial', 'spatial'], ['verbal', 'verbal'], ['systems', 'causal']];
  const compared = pairings.map(([fid, did]) => {
    const s = rows.find(r => r.id === fid);
    const d = ts.domains.find(item => item.id === did);
    return `<tr><th scope="row">${esc(s.label)}</th><td>${s.score === null ? '해석 보류' : `${s.score} / 100`}</td>
      <td>${esc(DOMAINS[did])} · ${d.n ? `${d.correct} / ${d.n}` : '미응답'}</td></tr>`;
  });
  const calibration = ts.brier === null ? '<p>답과 확신도를 함께 입력한 문항이 없습니다.</p>' : `
    <p>확신도를 기록한 ${ts.confidenceN}문항에서 평균 예상 정답률은 ${Math.round(ts.meanConfidence * 100)}%,
      실제 정답률은 ${Math.round(ts.calibrationAccuracy * 100)}%였습니다.
      두 값의 차이(예상 − 실제)는 ${((ts.meanConfidence - ts.calibrationAccuracy) * 100).toFixed(1)}%p입니다.</p>
    <p><strong>Brier 점수 ${ts.brier.toFixed(3)} / 1</strong></p>`;
  return `<section class="callout">
    <h2 tabindex="-1" id="ar-performance">실제 수행 결과</h2>
    <div class="table-wrap"><table>
      <thead><tr><th scope="col">영역</th><th scope="col">정답 / 응답</th><th scope="col">응답 / 전체</th></tr></thead>
      <tbody>${ts.domains.map(d => `<tr><th scope="row">${esc(DOMAINS[d.id])}</th>
        <td>${d.n ? `${d.correct} / ${d.n}` : '미응답'}</td><td>${d.n} / ${d.total}</td></tr>`).join('')}</tbody>
    </table></div>
    <p class="small muted">영역별 6문항으로 난이도는 표준화되지 않았습니다. 영역 간 차이를 능력 순위로 해석할 수 없습니다. 미응답은 채점에서 제외했습니다.</p>
    <button class="secondary" data-section="performance">정답과 해설 확인하기</button>
    <h3>정답 확률을 얼마나 잘 예상했나요?</h3>
    ${calibration}
    <p class="small muted">Brier 점수는 각 문항의 예상 확률과 정답 여부(1 또는 0)의 차이를 제곱한 뒤 평균한 값입니다. 0에 가까울수록 예측 오차가 작습니다. 난도와 실력의 영향도 받으므로 자기인식 능력만을 나타내지 않습니다. 확신도를 비워 둔 문항은 제외합니다.${ts.confidenceN < 10 ? ' 현재는 표본이 작아 해석에 특히 주의해야 합니다.' : ''}</p>
    <h3>자기관찰과 수행 비교</h3>
    <div class="table-wrap"><table>
      <thead><tr><th scope="col">특성</th><th scope="col">자기관찰</th><th scope="col">관련 과제 · 정답 / 응답</th></tr></thead>
      <tbody>${compared.join('')}</tbody>
    </table></div>
    <p class="small muted">두 열은 측정 대상과 단위가 다릅니다. 차이가 눈에 띈다면 과대·과소평가로 단정하기 전에 문항 난도, 활동 기회와 최근 사례를 살펴보세요.</p>
  </section>`;
}


function notesReport(state, challenges, entries, esc) {
  // Keep free text in closed disclosures. Printing is opt-in even if they are open.
  const written = challenges.filter(c => state.challenges[c.id]?.text.trim());
  const rated = challenges.filter(c => Object.keys(state.challenges[c.id]?.ratings ?? {}).length);
  const diary = state.evidence.diary?.trim();
  const notes = [];
  for (const c of challenges) {
    const response = state.challenges[c.id];
    if (!written.includes(c) && !rated.includes(c)) continue;
    const ratings = c.rubric.map((criterion, i) => `<li>${esc(criterion.label)} · ${
      response.ratings[i] === undefined ? '미평가' : `${response.ratings[i]} / 4 (자기평가)`
    }</li>`).join('');
    notes.push([c.title, `<p>${esc(response.text)}</p><ul>${ratings}</ul>`]);
  }
  for (const [key, label] of entries) {
    notes.push([label, `<p>${esc(state.evidence[key])}</p>`]);
  }
  if (diary) notes.push(['7일 행동 관찰', `<p>${esc(state.evidence.diary)}</p>`]);
  const context = Object.values(state.context).filter(Boolean);
  if (context.length) notes.push(['이번 회차의 상황', `<p>${context.map(esc).join(' · ')}</p>`]);
  const content = `<section class="callout">
    <h2 tabindex="-1" id="ar-notes">난제 해결과 행동 기록</h2>
    <p>해결안 ${written.length} / ${challenges.length}개 · 행동 사례 ${entries.length} / 6개 영역 · 관찰 일지 ${diary ? '작성함' : '미작성'}</p>
    <p class="small muted">작성 여부만 집계했습니다. 자기평가는 외부 심사와 다르며 독창성이나 완성도는 자동으로 평가하지 않습니다.</p>
    ${notes.map(([title, body]) => `<details class="ar-private ar-screen"><summary>${esc(title)}</summary>${body}</details>`).join('')}
    <div class="toolbar">
      <button class="secondary" data-section="frontier">난제 해결 작업실</button>
      <button class="secondary" data-section="evidence">행동 사례 기록하기</button>
    </div>
    <div id="ar-print-notes" class="ar-print"></div>
  </section>`;
  return {content, notes};
}

function experiments(ready, esc) {
  const top = [...ready].sort((a, b) => b.score - a.score).slice(0, 3);
  const ideas = top.map(row => `<p><strong>${esc(row.label)}</strong> · ${esc(row.facet.experiment)}</p>`).join('');
  return `<section class="callout">
    <h2>다음 2주에 확인해 보기</h2>
    ${top.length ? `<p class="small muted">응답한 특성 중 환산값이 높은 순으로 실험 ${top.length}개를 골랐습니다. 맨 위에 있는 특성이 가장 뛰어난 재능이라는 뜻은 아닙니다.</p>
      <div class="ar-experiment">${ideas}</div>` : ''}
    <ol>
      <li>관심 있는 특성 두 가지를 골라 실험해 보세요.</li>
      <li>완성물, 오류, 소요 시간, 피드백을 적고 예상과 달랐던 사례도 남기세요.</li>
      <li>2~4주 후 비슷한 상황에서 자기보고를 다시 해 보세요. 수치의 차이만으로 변화 여부를 판단하기 어렵습니다.</li>
      <li>같은 과제를 다시 풀면 정답이 기억날 수 있습니다. 반복 수행은 훈련 기록으로 활용하세요.</li>
    </ol>
    <button class="secondary" data-section="evidence">관찰 일지 쓰기</button>
  </section>`;
}

function bindExport(root, notes, esc, downloadReport) {
  const slot = root.querySelector('#ar-print-notes');
  root.querySelector('#download-report').onclick = () => {
    if (!notes.length) return downloadReport();
    confirmAction('보고서 저장', '보고서 파일에 작성한 해결안, 행동 사례, 관찰 일지가 포함됩니다. 개인 기기에 저장할까요?', downloadReport, '저장하기');
  };
  root.querySelector('#print-results').onclick = () => {
    const dialog = modal('결과 인쇄 / PDF 저장', `
      <p>검색이나 필터와 관계없이 전체 특성과 해석을 인쇄합니다.</p>
      ${notes.length ? `<label class="ar-consent"><input type="checkbox" id="ar-include">
        해결안, 행동 사례, 관찰 일지와 검사 상황까지 포함하기</label>` : ''}
      <div class="toolbar confirm"><button class="secondary" data-cancel>취소</button>
        <button class="button" data-print>인쇄하기</button></div>`, 'ar-print-dialog');
    dialog.querySelector('[data-cancel]').onclick = () => dialog.close();
    dialog.querySelector('[data-print]').onclick = () => {
      const include = dialog.querySelector('#ar-include')?.checked;
      dialog.close();
      if (include) {
        slot.innerHTML = notes.map(([title, body]) => `<div class="ar-private"><h3>${esc(title)}</h3>${body}</div>`).join('');
        window.addEventListener('afterprint', () => slot.replaceChildren(), {once: true});
      }
      try {
        window.print();
      } catch (error) {
        slot.replaceChildren();
        throw error;
      }
    };
  };
}

function startExperiment(facet, state, esc, show, save) {
  const date = new Date().toLocaleDateString('ko-KR');
  const previous = state.evidence.diary || '';
  const prefix = (previous ? '\n\n' : '') + `[${date}] ${facet.label}\n${facet.experiment}\n`;
  const space = 30000 - previous.length - prefix.length;
  if (space < 1) return toast('관찰 일지의 남은 공간이 부족합니다. 기록을 백업하고 정리해 주세요.');
  const d = modal('관찰 일지에 기록', `
    <h3>${esc(facet.label)}</h3><p>${esc(facet.experiment)}</p>
    <label for="ar-note">실험 계획 또는 관찰한 결과</label>
    <textarea id="ar-note" maxlength="${space}" rows="4" autofocus placeholder="언제 무엇을 해 볼지, 실제로 어떤 일이 있었는지 적어 보세요."></textarea>
    <p class="small muted">날짜와 실험 내용, 메모를 7일 행동 관찰 일지 끝에 추가합니다.</p>
    <div class="toolbar confirm"><button class="secondary" data-cancel>취소</button>
      <button class="button" data-append>일지에 추가</button></div>`);
  d.querySelector('[data-cancel]').onclick = () => d.close();
  d.querySelector('[data-append]').onclick = () => {
    state.evidence.diary = previous + prefix + d.querySelector('textarea').value.trim();
    d.close();
    save();
    show('evidence');
    const diary = document.querySelector('[data-evidence="diary"]');
    diary.focus({preventScroll:true});
    diary.setSelectionRange(diary.value.length, diary.value.length);
    diary.scrollIntoView({block:'center'});
    toast('일지에 실험을 추가했어요.');
  };
}

export function renderResults({main, state, facets, checks, tasks, challenges, evidenceLabels, esc, show, save, openFacet, downloadReport}) {
  const rows = scoreRows(facets, state);
  const ready = rows.filter(row => row.score !== null);
  const q = qualitySummary(state, checks);
  const ts = taskSummary(tasks, state);
  const evidence = Object.entries(evidenceLabels)
    .filter(([id]) => state.evidence[id]?.trim())
    .map(([id, value]) => [id, Array.isArray(value) ? value[0] : value]);
  const {content, notes} = notesReport(state, challenges, evidence, esc);
  const metrics = [
    ['ar-title', '해석 가능한 특성', ready.length, rows.length],
    ['ar-performance', state.taskSubmitted ? '수행 정답 / 응답' : '수행 응답 · 제출 전', state.taskSubmitted ? ts.correct : ts.n, state.taskSubmitted ? ts.n : ts.total],
    ['ar-notes', '행동 사례 영역', evidence.length, Object.keys(evidenceLabels).length],
  ];
  main.innerHTML = `<div class="atlas-results">
    <div class="ar-heading">
      <h1>나의 결과 지도</h1>
      <div class="toolbar">
        <button id="print-results" class="secondary">인쇄 / PDF</button>
        <button id="download-report" class="button">${icon('download', 18)} 보고서 저장</button>
      </div>
    </div>
    <div class="ar-metrics">
      ${metrics.map(([id, name, value, total]) => `<button data-jump="${id}">
        <span>${name}</span><strong>${value}<small> / ${total}</small></strong>
      </button>`).join('')}
    </div>
    <div class="note">
      <strong>0~100은 응답을 환산한 값입니다.</strong> 각 특성의 8문항 중 6개 이상에 답하면 역채점을 반영한 평균을 0~100으로 바꿉니다.
      백분위나 IQ를 나타내지 않으며, 천재성 총점을 산출하지 않습니다.
      33 이하와 67 이상은 해석을 돕기 위한 임시 구간입니다. 이 검사의 신뢰도와 타당도는 아직 검증되지 않았습니다.
    </div>
    ${explorer(rows, esc)}
    ${experiments(ready, esc)}
    ${qualityReport(q, facets.length)}
    ${performanceReport(ts, state.taskSubmitted, rows, esc)}
    ${content}
    <footer>ATLAS · ${BANK_VERSION} · ${esc(new Date(state.updatedAt).toLocaleString('ko-KR'))}</footer>
  </div>`;

  const root = main.querySelector('.atlas-results');
  bindExplorer(root, rows, checks, state, esc);
  bindExport(root, notes, esc, downloadReport);
  root.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const {facet, section, jump, experiment} = b.dataset;
    if (experiment !== undefined) startExperiment(facets[Number(experiment)], state, esc, show, save);
    if (facet !== undefined) openFacet(Number(facet));
    if (section) show(section);
    if (jump) {
      const target = root.querySelector(`#${jump}`);
      target.focus({preventScroll: true});
      target.scrollIntoView({block: 'start'});
    }
  });
}
