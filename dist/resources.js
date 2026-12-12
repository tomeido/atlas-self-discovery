import {BANK_VERSION,DOMAINS,scoreFacets,taskSummary} from './core.js';
export {renderMethod,reportText,registerTools};

function renderMethod({main,method,esc,manage}) {
  const list=(title,arr)=>`<section class="callout"><h2>${title}</h2><ol>${arr.map(s=>
    `<li>${esc(typeof s==='string'?s.replace(/^\d+\.\s*/,''):s.description||JSON.stringify(s))}</li>`).join('')}</ol></section>`;
  main.innerHTML=`<div class="method">
    <div class="eyebrow">METHODS & LIMITS</div>
    <h1>설계와 해석 근거</h1>
    <p class="intro">ATLAS는 자기관찰을 위한 연구용 초안입니다. 문항은 이 도구를 위해 작성했으며, 아직 표준화된 검사로 검증되지 않았습니다.</p>
    <section class="callout"><h2>구성과 채점</h2>
    <div class="table-wrap"><table><thead><tr><th>영역</th><th>구성</th><th>해석</th></tr></thead><tbody>
    <tr><td>성격</td><td>30축 × 8문항</td><td>정서·사회성·개방성·협력·실행의 연속적 성향</td></tr>
    <tr><td>재능과 사고</td><td>20축 × 8문항</td><td>행동에 대한 자기관찰</td></tr>
    <tr><td>응답 점검</td><td>반복 8 + 표시 확인 4</td><td>응답을 다시 검토할 단서</td></tr>
    <tr><td>수행</td><td>6영역 × 6과제</td><td>이 과제에서의 정확도와 확률 예측</td></tr>
    <tr><td>난제 해결</td><td>개방형 작업 8개</td><td>해결안과 검증 계획, 실행 증거의 자기평가</td></tr>
    <tr><td>행동 증거</td><td>6분야 사례 + 7일 기록</td><td>상황·기회·결과를 확인할 자료</td></tr></tbody></table></div>
    <p>각 축은 정방향 6문항과 역방향 2문항으로 구성합니다. 역문항은 8에서 응답값을 빼고, 평균에서 1을 뺀 뒤 6으로 나눠 100을 곱해 반올림합니다. 경험 없음과 미응답은 평균에서 제외합니다.</p>
    <p>8개 중 유효 응답이 6개 이상인 경우에만 표시합니다. 6개와 67/33 기준은 해석을 돕기 위한 임시 기준입니다. 환산값은 백분위나 IQ를 의미하지 않습니다.</p></section>
    ${list('설계 원칙',method.principles)}${list('해석의 한계',method.limitations)}${list('정확도를 검증하려면',method.validationPlan)}
    <section class="callout"><h2>참고한 연구와 공식 자료</h2>
    <p>아래 자료는 설계 원리를 뒷받침합니다. 이 도구 자체의 타당성은 별도 검증이 필요합니다.</p>
    <ol>${method.sources.map(s=>`<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a><br>${esc(s.claim)}</li>`).join('')}</ol></section>
    <section class="callout"><h2>개인정보와 저장</h2>
    <p>응답은 현재 브라우저의 로컬 저장소에만 보관하며 서버로 전송하지 않습니다. 다른 기기에는 자동으로 동기화되지 않습니다. 브라우저 데이터 삭제 또는 사생활 보호 모드 종료 시 기록이 사라질 수 있으니 중요한 기록은 파일로 내보내세요.</p>
    <button class="secondary" id="method-data">백업과 기록 삭제</button></section></div>`;
  main.querySelector('#method-data').onclick=manage;
}

function reportText({facets,tasks,state,challenges,evidenceLabels,method}){
  const scores=scoreFacets(facets,state),ts=taskSummary(tasks,state);
  const note=text=>text.split(/\r?\n/).map(line=>'    '+line).join('\n');
  return [
    '# ATLAS · 성격과 재능 탐색 보고서',`마지막 기록 ${state.updatedAt}`,`검사 버전 ${BANK_VERSION}`,'',
    '규준과 신뢰도, 타당도가 확인되지 않은 연구용 초안입니다. 0~100은 원응답 환산값입니다. 백분위나 IQ를 나타내지 않습니다.','',
    ...scores.flatMap((s,i)=>{
      const f=facets[i],prev=state.previous?.facets.find(x=>x.id===s.id)?.score;
      return [`## ${f.label}`,`유효 응답 ${s.n}/8 · 환산값 ${s.score??'해석 보류'}${prev!=null?' · 이전 회차 '+prev:''}`,
        f.description,`높은 방향 — ${f.high}`,`낮은 방향 — ${f.low}`,`확인 실험 — ${f.experiment}`,''];
    }),
    '## 수행 결과',state.taskSubmitted?`정답 ${ts.correct}/${ts.n}응답 (전체 36). 확신도 표본 ${ts.confidenceN}. Brier ${ts.brier??'없음'}`:'미제출',
    ...ts.domains.map(d=>`${DOMAINS[d.id]} · ${state.taskSubmitted?(d.n?d.correct+'/'+d.n:'미응답'):'미제출'} (전체 ${d.total})`),'',
    '## 난제 답변',...challenges.flatMap(c=>{
      const r=state.challenges[c.id];
      return r && (r.text||Object.keys(r.ratings).length)?[`### ${c.title}`,'',note(r.text),'',...c.rubric.map((rr,i)=>`${rr.label} · ${r.ratings[i]??'미평가'} (자기평가)`),'']:[];
    }),
    '## 행동 증거',...Object.entries(state.evidence).flatMap(([id,v])=>v?[`### ${evidenceLabels[id]?.[0]||'7일 관찰'}`,'',note(v),'']:[]),
    '## 이번 회차의 상황','',note(Object.values(state.context).filter(Boolean).join(' · ')||'미기록'),'',
    '## 해석 한계',...method.limitations,'## 참고 자료',...method.sources.map(s=>`${s.title} — ${s.url} — ${s.claim}`)
  ].join('\n');
}

function registerTools({show,selfCount,facets,getState}){
  const context=document.modelContext;
  if(!context?.registerTool)return;
  const lifecycle=new AbortController();
  window.addEventListener('pagehide',()=>lifecycle.abort(),{once:true});
  function add(tool){
    try{Promise.resolve(context.registerTool(tool,{signal:lifecycle.signal})).catch(()=>{});}catch{/* Optional browser support. */}
  }
  add({
    name:'read_assessment_progress',title:'검사 진행 읽기',
    description:'현재 브라우저의 검사 진행 수와 해석 가능한 축 수를 읽습니다. 원응답은 반환하지 않습니다.',
    inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true},
    execute(input){
      if(!input||typeof input!=='object'||Object.keys(input).length)throw new Error('빈 객체를 입력하세요.');
      const state=getState();
      return {selfReportAnswered:selfCount(),checkAnswered:Object.keys(state.answers).length-selfCount(),
        interpretableFacets:scoreFacets(facets,state).filter(s=>s.score!==null).length,
        performanceAnswered:Object.keys(state.taskAnswers).length,performanceSubmitted:state.taskSubmitted};
    }
  });
  const names=['survey','performance','frontier','evidence','results','method'];
  add({
    name:'open_assessment_section',title:'검사 영역 열기',description:'응답을 변경하지 않고 선택한 검사 화면을 엽니다.',
    inputSchema:{type:'object',properties:{section:{type:'string',enum:names}},required:['section'],additionalProperties:false},
    annotations:{readOnlyHint:false},
    execute(input){
      if(!input||Object.keys(input).length!==1||!names.includes(input.section))throw new Error('유효한 영역을 선택하세요.');
      show(input.section);return{openedSection:input.section};
    }
  });
}
