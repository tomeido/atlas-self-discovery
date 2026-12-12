export const BANK_VERSION='atlas-1.0';
export const GROUPS={emotional:'정서 반응',social:'사회적 에너지',openness:'경험과 생각의 개방성',cooperation:'관계와 협력',execution:'실행과 자기조절',talent:'재능에 대한 자기관찰',metacognition:'판단과 문제 해결'};
export const DOMAINS={logic:'논리 추론',quantitative:'수리 추론',spatial:'공간 추론',verbal:'언어 추론',causal:'인과 추론',calibration:'확률적 판단'};
export function freshState(previous = null) {
  const now = new Date().toISOString();
  return {
    schemaVersion: 1, bankVersion: BANK_VERSION, startedAt: now, updatedAt: now,
    answers: {}, taskAnswers: {}, taskConfidence: {}, taskSubmitted: false,
    challenges: {}, evidence: {}, context: {}, bookmarks: [], previous,
  };
}
export function facetScore(facet,answers){const entries=facet.items.filter(i=>Number.isInteger(answers[i.id])&&answers[i.id]>=1&&answers[i.id]<=7).map(i=>({item:i,raw:answers[i.id],keyed:i.reverse?8-answers[i.id]:answers[i.id]}));const n=entries.length;const mean=n?entries.reduce((s,x)=>s+x.keyed,0)/n:null;const minimum=Math.ceil(facet.items.length*.75);return{id:facet.id,label:facet.label,group:facet.group,n,total:facet.items.length,minimum,coverage:n/facet.items.length,mean,score:n>=minimum?Math.round((mean-1)/6*100):null,unknown:facet.items.filter(i=>answers[i.id]===0).length,entries};}
export function scoreFacets(facets,state){return facets.map(f=>facetScore(f,state.answers));}
export function taskSummary(tasks,state){const details=tasks.filter(t=>Number.isInteger(state.taskAnswers[t.id])).map(t=>({id:t.id,domain:t.domain,correct:state.taskAnswers[t.id]===t.correct,confidence:Number.isFinite(state.taskConfidence[t.id])?state.taskConfidence[t.id]/100:null}));const calibrated=details.filter(x=>x.confidence!==null);return{n:details.length,total:tasks.length,correct:details.filter(x=>x.correct).length,domains:Object.keys(DOMAINS).map(d=>{const subset=details.filter(x=>x.domain===d);return{id:d,n:subset.length,total:tasks.filter(t=>t.domain===d).length,correct:subset.filter(x=>x.correct).length};}),confidenceN:calibrated.length,meanConfidence:calibrated.length?calibrated.reduce((s,x)=>s+x.confidence,0)/calibrated.length:null,calibrationAccuracy:calibrated.length?calibrated.filter(x=>x.correct).length/calibrated.length:null,brier:calibrated.length?calibrated.reduce((s,x)=>s+(x.confidence-Number(x.correct))**2,0)/calibrated.length:null,details};}
export function qualitySummary(state,checks){const attentions=checks.filter(c=>c.expected!==undefined&&Number.isInteger(state.answers[c.id])&&state.answers[c.id]>0);const pairs=checks.filter(c=>c.original&&state.answers[c.id]>=1&&state.answers[c.original]>=1).map(c=>({original:c.original,repeat:c.id,delta:Math.abs(state.answers[c.id]-state.answers[c.original])}));const vals=Object.entries(state.answers).filter(([id,v])=>!id.startsWith('check_')&&v>=1).map(([,v])=>v);const counts=Array(8).fill(0);vals.forEach(v=>counts[v]++);return{attentionN:attentions.length,attentionMismatch:attentions.filter(c=>state.answers[c.id]!==c.expected).length,pairN:pairs.length,meanPairDifference:pairs.length?pairs.reduce((s,p)=>s+p.delta,0)/pairs.length:null,largePairDifferences:pairs.filter(p=>p.delta>=3).length,mostUsed:vals.length?Math.max(...counts)/vals.length:null};}
export function buildChecks(facets){const chosen=[0,7,12,18,24,30,38,45].filter(i=>facets[i]);return[...chosen.map((idx,j)=>({id:'check_repeat_'+j,text:facets[idx].items[0].text,original:facets[idx].items[0].id})),...[[3,'이 문항은 내용이 아니라 응답 표시를 확인합니다. 3을 선택해 주세요.'],[5,'잠깐 쉬어가며 표시를 확인합니다. 이 문항에서는 5를 선택해 주세요.'],[2,'응답 점검 문항입니다. 이 문항에서는 2를 선택해 주세요.'],[6,'마지막 표시 확인 문항입니다. 여기서는 6을 선택해 주세요.']].map(([expected,text],j)=>({id:'check_attention_'+j,text,expected}))];}
// A new run retains only the self-report comparison. Earlier v1 exports
// included task results and context here. These are discarded on import too.
export function snapshot(facets, _tasks, state) {
  return {
    date: state.updatedAt,
    facets: scoreFacets(facets, state).map(({id, n, score}) => ({id, n, score})),
  };
}

function requireValid(ok, field) {
  if (!ok) throw new Error(`답변 파일의 ‘${field}’ 항목을 확인해 주세요.`);
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;
}

function inRange(n, max) {
  return Number.isInteger(n) && n >= 0 && n <= max;
}

function checkDate(value) {
  const time = typeof value === 'string' ? Date.parse(value) : NaN;
  requireValid(Number.isFinite(time) && new Date(time).toISOString() === value, '저장 시각');
  return value;
}

// Copy only known keys and validated values. No imported report, comparison
// metadata, or unexpected properties should flow directly into the app.
function checkedMap(input, field, check) {
  requireValid(isRecord(input), field);
  const out = {};
  for (const [id, value] of Object.entries(input)) {
    requireValid(check(id, value), field);
    out[id] = value;
  }
  return out;
}

function readPrevious(previous, facets) {
  requireValid(isRecord(previous) && Array.isArray(previous.facets) &&
    previous.facets.length <= facets.length, '이전 회차');
  const remaining = new Map(facets.map(f => [f.id, f.items.length]));
  return {
    date: checkDate(previous.date),
    facets: previous.facets.map(entry => {
      requireValid(isRecord(entry), '이전 회차');
      const {id, n, score} = entry;
      const length = remaining.get(id);
      requireValid(remaining.delete(id) && inRange(n, length) &&
        (n >= Math.ceil(length * .75) ? inRange(score, 100) : score === null), '이전 회차');
      return {id, n, score};
    }),
  };
}

function readPosition(position, facets, tasks, challenges, checks) {
  requireValid(isRecord(position), '마지막 위치');
  const {view, page, taskPage, challengePage, mode, index} = position;
  requireValid(['survey', 'performance', 'frontier', 'evidence', 'results', 'method'].includes(view) &&
    ['focus', 'list'].includes(mode) && inRange(page, facets.length) &&
    inRange(taskPage, tasks.length - 1) && inRange(challengePage, challenges.length - 1) &&
    inRange(index, (page === facets.length ? checks : facets[page].items).length - 1), '마지막 위치');
  return {view, page, taskPage, challengePage, mode, index};
}

export function validateImport(raw, facets, tasks, challenges, checks) {
  if (!isRecord(raw) || raw.schemaVersion !== 1 || raw.bankVersion !== BANK_VERSION) {
    throw new Error('이 검사 버전의 답변 파일이 아닙니다.');
  }
  const out = freshState();
  out.startedAt = checkDate(raw.startedAt);
  out.updatedAt = checkDate(raw.updatedAt);

  const itemIds = new Set([...facets.flatMap(f => f.items.map(i => i.id)), ...checks.map(i => i.id)]);
  out.answers = checkedMap(raw.answers, '자기관찰', (id, v) => itemIds.has(id) && inRange(v, 7));
  const taskIds = new Set(tasks.map(t => t.id));
  out.taskAnswers = checkedMap(raw.taskAnswers, '수행 응답', (id, v) => taskIds.has(id) && inRange(v, 3));
  out.taskConfidence = checkedMap(raw.taskConfidence, '확신도', (id, v) =>
    taskIds.has(id) && Number.isFinite(v) && v >= 0 && v <= 100);
  requireValid(typeof raw.taskSubmitted === 'boolean' &&
    (!raw.taskSubmitted || Object.keys(out.taskAnswers).length > 0), '수행 제출 여부');
  out.taskSubmitted = raw.taskSubmitted;

  const contextKeys = ['sleep', 'fatigue', 'distraction', 'opportunity'];
  out.context = checkedMap(raw.context, '검사 상황', (id, v) =>
    contextKeys.includes(id) && typeof v === 'string' && v.length <= 100);
  const evidenceKeys = ['spatial', 'quantitative', 'verbal', 'systems', 'creative', 'social', 'diary'];
  out.evidence = checkedMap(raw.evidence, '행동 증거', (id, v) =>
    evidenceKeys.includes(id) && typeof v === 'string' && v.length <= 30000);

  requireValid(isRecord(raw.challenges), '난제');
  for (const [id, r] of Object.entries(raw.challenges)) {
    const challenge = challenges.find(c => c.id === id);
    requireValid(challenge && isRecord(r) && typeof r.text === 'string' && r.text.length <= 30000, '난제 답변');
    const ratings = checkedMap(r.ratings, '자기평가', (key, v) =>
      String(+key) === key && inRange(+key, challenge.rubric.length - 1) && inRange(v, 4));
    out.challenges[id] = {text: r.text, ratings};
  }

  if (raw.previous !== null && raw.previous !== undefined) out.previous = readPrevious(raw.previous, facets);
  if (raw.position !== undefined) out.position = readPosition(raw.position, facets, tasks, challenges, checks);
  if (raw.bookmarks !== undefined) {
    const marks = raw.bookmarks;
    requireValid(Array.isArray(marks) && marks.length <= itemIds.size &&
      marks.every(id => itemIds.has(id)) && new Set(marks).size === marks.length, '책갈피');
    out.bookmarks = [...marks];
  }
  return out;
}
