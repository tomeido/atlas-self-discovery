import {freshState,scoreFacets,taskSummary,qualitySummary,buildChecks,snapshot,validateImport} from './core.js';
import {createStorage} from './storage.js';
import {$,esc,icon,toast,modal,confirmAction} from './ui.js';
import {sections,nextMissing,renderSurvey,pickSection,help} from './survey.js';
import {renderLab,evidenceLabels} from './labs.js';
import {renderResults} from './results.js';
import {renderMethod,reportText,registerTools} from './resources.js';

const KEY='atlas-discovery-v1';
const main=$('#main');
const views={
  survey:['compass','자기관찰'],
  performance:['puzzle','수행 과제'],
  frontier:['lab','난제 해결'],
  evidence:['book','행동 기록'],
  results:['chart','나의 결과 지도'],
  method:['info','설계와 해석 근거'],
};
let facets,tasks,challenges,checks,groups,method,state,store,controller;
let storageIssue='',automatic=true,dirty=false;
const selfCount=()=>Object.keys(state.answers).filter(k=>!k.startsWith('check_')).length;
const parse=raw=>validateImport(raw,facets,tasks,challenges,checks);
const preference=(name,value)=>{
  try {
    if(value===undefined)return localStorage.getItem('atlas-ui-'+name);
    localStorage.setItem('atlas-ui-'+name,value);
  } catch { /* Preferences are optional. The data status is handled separately. */ }
};
function setTheme(theme){
  const dark=theme==='dark';
  document.documentElement.dataset.theme=dark?'dark':'light';
  $('#theme').innerHTML=icon(dark?'sun':'moon');
  $('#theme').title=dark?'라이트 모드':'다크 모드';
  $('#theme').setAttribute('aria-label',$('#theme').title);
}
setTheme(preference('theme'));

function restorePosition(record){
  const missing=nextMissing(groups,record);
  record.position??={
    view:missing?'survey':'results',mode:'focus',taskPage:0,challengePage:0,
    ...(missing||{page:50,index:0})
  };
  state=record;
}
function reportIssue(code=''){
  storageIssue=code;
  const w=$('#storage-warning');
  w.hidden=!code;
  const message={
    conflict:'다른 탭에서 기록이 바뀌어 저장을 멈췄어요. 이 탭의 답변을 내보낸 뒤 최신 기록을 여세요.',
    damaged:'기존 기록을 읽지 못해 자동 저장을 멈췄어요. 원본을 백업한 뒤 기록 관리에서 복원하세요.',
    blocked:'이 브라우저에 저장할 수 없어요. 창을 닫기 전에 답변을 내보내세요.'
  }[code];
  w.innerHTML=code?`<span>${message}</span><button class="secondary" id="recover">${
    code==='conflict'?'최신 기록 열기':code==='damaged'?'원본 백업':'저장 재시도'}</button>`:'';
  if(code)$('#recover').onclick=()=>{
    if(code==='conflict')return confirmAction('최신 기록을 열까요?','이 탭에만 남은 변경 사항은 사라집니다. 필요한 답변을 먼저 내보내세요.',()=>{dirty=false;location.reload();},'최신 기록 열기');
    if(code==='damaged')return download(localStorage.getItem(KEY),'ATLAS-recovery.json','application/json');
    if(!store)return toast('저장소를 사용할 수 없어요. 답변 파일을 내보내세요.');
    storageIssue='';save(false);
  };
  $('#save-status').innerHTML=code?`${icon('info',18)}저장 중단`:`${icon('cloud',19)}<span>이 브라우저에 자동 저장</span>`;
}
function save(edit=true){
  if(edit){state.updatedAt=new Date().toISOString();dirty=true;}
  updateCounts();
  if(storageIssue)return;
  try{store.save(state);dirty=false;if(!$('#storage-warning').hidden)reportIssue();}
  catch(err){reportIssue(err.code==='conflict'?'conflict':'blocked');}
}
function updateCounts(){
  const n=selfCount();
  $('#overall').textContent=`${n} / 400 문항`;
  $('#pct').textContent=(n>0&&n<4?'<1':Math.floor(100*n/400))+'%';
  $('#total').value=n;
  $('#marks-count').textContent=state.bookmarks.length;
  $('#performance-count').textContent=Object.keys(state.taskAnswers).length+' / 36';
  $('#frontier-count').textContent=Object.values(state.challenges).filter(c=>c.text.trim()).length+' / 8';
  $('#survey-count').textContent=n+' / 400';
}
function show(view,scroll=true,persist=true){
  const p=state.position;
  p.view=view;
  if(persist)save(false);else updateCounts();
  controller?.abort();
  controller=new AbortController();
  document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-current',b.dataset.view===view?'page':'false'));
  $('#crumbs').innerHTML=`<span>${['results','method'].includes(view)?'해석':'자기 탐색'}</span><i>/</i>${views[view][1]}`;
  document.title=`${views[view][1]} · ATLAS`;
  const ctx={main,state,facets,tasks,challenges,checks,groups,method,esc,show,icon,save,confirmAction,signal:controller.signal};
  if(view==='survey')renderSurvey({...ctx,move,automatic,setAutomatic:value=>{
    automatic=value;preference('automatic',String(value));
  }});
  else if(view==='results')renderResults({...ctx,evidenceLabels,downloadReport,openFacet:page=>{
    const i=groups[page].items.findIndex(item=>state.answers[item.id]===undefined);
    move({page,index:Math.max(0,i),mode:'list'});
  }});
  else if(view==='method')renderMethod({...ctx,manage});
  else renderLab(ctx);
  if(scroll)window.scrollTo(0,0);
  if(persist)main.focus({preventScroll:true});
}
function move(position,scroll=true){
  Object.assign(state.position,position);
  show('survey',scroll);
}

function replaceRecord(record,clear=false){
  try{
    if(!store)throw new Error();
    if(clear)store.clear();else store.save(record);
    dirty=false;reportIssue();
  }catch(err){
    if(err.code==='conflict'||storageIssue==='conflict'){
      reportIssue('conflict');return;
    }
    if(clear||storageIssue==='damaged')return toast('저장 기록을 바꾸지 못했어요. 기존 기록을 유지합니다.');
    // A browser with storage disabled can still open and export a file.
    dirty=true;reportIssue('blocked');
  }
  restorePosition(record);
  show(state.position.view,true,false);
}
function manage(){
  const d=modal('기록 관리',`<p class="muted">이 브라우저에만 답변을 저장합니다. 기기를 옮기거나 새 회차를 시작하기 전에 파일로 보관하세요.</p>
    <div class="actions">
      <button data-act="backup">${icon('download')}답변 내보내기 (.json)</button>
      <button data-act="import">${icon('upload')}이전 답변 불러오기</button>
      <button data-act="reset">${icon('reset')}새 회차 시작</button>
      <button data-act="clear" class="danger">${icon('trash')}모든 기록 삭제</button>
    </div>`);
  d.querySelector('[data-act=backup]').onclick=()=>{d.close();exportAnswers();};
  d.querySelector('[data-act=import]').onclick=()=>{d.close();$('#import-file').click();};
  d.querySelector('[data-act=reset]').onclick=()=>{
    d.close();confirmAction('새 회차를 시작할까요?','현재 응답과 작업 기록, 북마크가 지워지고 자기관찰 점수만 비교용으로 남습니다. 필요한 답변은 먼저 내보내세요.',
      ()=>replaceRecord(freshState(snapshot(facets,tasks,state))),'새 회차 시작');
  };
  d.querySelector('[data-act=clear]').onclick=()=>{
    d.close();confirmAction('이 브라우저의 기록을 모두 삭제할까요?','현재 답변과 이전 회차의 비교 기록이 모두 지워집니다. 내보낸 파일은 남습니다.',
      ()=>replaceRecord(freshState(),true),'모두 삭제');
  };
}
async function importAnswers(e){
  const file=e.target.files[0];
  e.target.value='';
  if(!file)return;
  if(file.size>5000000)return toast('5MB 이하의 답변 파일만 불러올 수 있습니다.');
  try{
    const incoming=parse(JSON.parse(await file.text()));
    const n=Object.keys(incoming.answers).filter(id=>!id.startsWith('check_')).length;
    confirmAction('이전 답변을 불러올까요?',`자기관찰 ${n}문항과 수행 ${Object.keys(incoming.taskAnswers).length}개가 있는 기록입니다. 현재 회차를 이 파일로 교체합니다. 필요한 답변은 먼저 내보내세요.`,
      ()=>replaceRecord(incoming),'불러오기');
  }catch(err){toast(err instanceof SyntaxError?'올바른 JSON 파일을 선택하세요.':err.message);}
}
function download(content,name,type){
  const u=URL.createObjectURL(new Blob([content],{type}));
  const a=document.createElement('a');
  a.href=u;a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(u),1000);
}
function exportAnswers(){
  const data={...state,report:{
    facets:scoreFacets(facets,state).map(({entries,...s})=>s),
    performance:state.taskSubmitted?taskSummary(tasks,state):null,
    quality:qualitySummary(state,checks)
  }};
  download(JSON.stringify(data,null,2),`ATLAS-answers-${new Date().toISOString().slice(0,10)}.json`,'application/json');
  toast('개인 기록이 포함된 답변 파일을 안전하게 보관하세요.');
}
function downloadReport(){
  const md=reportText({facets,tasks,state,challenges,evidenceLabels,method});
  download(md,`ATLAS-report-${new Date().toISOString().slice(0,10)}.md`,'text/markdown;charset=utf-8');
  toast('보고서에 직접 쓴 기록이 포함되어 있어요.');
}

function navigation(){
  function nav(name,count=false){
    const [glyph,label]=views[name];
    return `<button class="nav" data-view="${name}">${icon(glyph)}<span>${label}</span>${count?`<small id="${name}-count"></small>`:''}</button>`;
  }
  $('#navigation').innerHTML=`
    <div class="caption">탐색</div>${nav('survey',true)}${nav('performance',true)}${nav('frontier',true)}${nav('evidence')}
    <div class="caption">내 기록</div>${nav('results')}
    <button class="nav" id="marks">${icon('bookmark')}북마크<small id="marks-count"></small></button>
    ${nav('method')}`;
  $('#help').innerHTML=icon('help')+'사용 가이드';
  $('#data-menu').innerHTML=icon('folder')+'기록 관리';
  $('#backup').innerHTML=icon('download',17)+'<span>답변 내보내기</span>';
  $('#backup').setAttribute('aria-label','답변 내보내기');
  $('#backup').title='답변 내보내기';
  $('#menu').innerHTML=icon('menu',22);
  function route(b){
    if(b.dataset.view)show(b.dataset.view);
    else if(b.hasAttribute('data-home'))show('survey');
    else if(b.id==='help')help();
    else if(b.id==='data-menu')manage();
    else if(b.id==='marks')pickSection(groups,state,(page,index)=>move({page,index,mode:'focus'}),true);
  }
  document.querySelectorAll('#rail button, [data-home]').forEach(b=>b.onclick=()=>route(b));
  $('#menu').onclick=()=>{
    const d=modal('탐색 메뉴','<div id="drawer"></div>','drawer');
    // Reuse the actual controls so that counts and enabled states stay in sync.
    const rail=$('#rail');
    d.querySelector('#drawer').append(rail);
    const putBack=()=>{document.body.prepend(rail);};
    d.addEventListener('close',putBack,{once:true});
    d.addEventListener('click',e=>{
      if(e.target.closest('#rail button')){putBack();d.close();}
    },true);
  };
  $('#backup').onclick=exportAnswers;
  $('#import-file').onchange=importAnswers;
  $('#theme').onclick=()=>{
    const theme=document.documentElement.dataset.theme==='dark'?'light':'dark';
    preference('theme',theme);setTheme(theme);
  };
}

async function boot(){
  try{
    const data=await Promise.all(['personality-bank','talent-bank','performance-bank','frontier-challenges','methodology'].map(async name=>{
      const r=await fetch(name+'.json');
      if(!r.ok)throw new Error('문항 자료를 읽지 못했습니다.');
      return r.json();
    }));
    facets=[...data[0].facets,...data[1]];tasks=data[2];challenges=data[3];method=data[4];
    checks=buildChecks(facets);groups=sections(facets,checks);
    if(facets.length!==50||tasks.length!==36||challenges.length!==8)throw new Error('문항 구성에 오류가 있습니다.');
    automatic=preference('automatic')!=='false';
    navigation();
    let record;
    try{
      store=createStorage(localStorage,KEY);
      const raw=store.load();
      if(raw)record=parse(raw);
      reportIssue();
    }catch(e){reportIssue(!store||e.name==='SecurityError'?'blocked':'damaged');}
    restorePosition(record??freshState());
    show(state.position.view,false,false);
    registerTools({show,selfCount,facets,getState:()=>state});
    window.addEventListener('storage',e=>{
      if(e.key!==null&&e.key!==KEY)return;
      try{if(store?.changed())reportIssue('conflict');}catch{reportIssue('blocked');}
    });
    window.addEventListener('beforeunload',e=>{
      if(dirty){e.preventDefault();e.returnValue=true;}
    });
  }catch(err){
    main.innerHTML=`<h1>문항을 불러오지 못했습니다</h1><p>${esc(err.message)}</p><button class="button" id="retry">다시 시도</button>`;
    $('#retry').onclick=()=>location.reload();
  }
}
boot();
