import {GROUPS} from './core.js';
import {$, esc, icon, toast, modal} from './ui.js';
export {sections, nextMissing, renderSurvey, pickSection, help};

const labels=['전혀 그렇지 않다','그렇지 않다','약간 그렇지 않다','중간이다','약간 그렇다','그렇다','매우 그렇다'];
const number=n=>String(n).padStart(3,'0');
const answered=(s,item)=>s.answers[item.id]!==undefined;
const count=(s,f)=>f.items.filter(item=>answered(s,item)).length;

function sections(facets, checks) {
  return [...facets, {label:'응답 점검', group:'checks',items:checks,
    description:'안내한 숫자가 있으면 그 숫자를 선택하세요. 반복되는 문항은 지금의 판단으로 답하세요.'}];
}

function nextMissing(groups,state,start=0) {
  for(let i=0;i<groups.length;i++) {
    const page=(i+start)%groups.length;
    const index=groups[page].items.findIndex(item=>!answered(state,item));
    if(index!==-1)return {page,index};
  }
  return null;
}

function renderSurvey({main,state,groups,save,move,show,automatic,setAutomatic,signal}) {
  const pos=state.position;
  const {page,index,mode}=pos;
  const section=groups[page],items=section.items;
  const checks=page===groups.length-1;
  const focus=mode==='focus';
  const go=(page,index=0,mode=pos.mode,scroll=true)=>move({page,index,mode},scroll);
  const firstOpen=p=>Math.max(0,groups[p].items.findIndex(i=>!answered(state,i)));
  const itemNo=i=>checks?`점검 ${i+1}`:`Q. ${number(page*8+i+1)}`;
  const tag=checks?'반복 · 표시 확인':GROUPS[section.group];
  function question(item,i) {
    const val=state.answers[item.id],marked=state.bookmarks.includes(item.id);
    return `<section class="question" data-index="${i}">
      <div class="between">
        <div class="qno">${itemNo(i)} <span>/ ${checks?12:400}</span></div>
        <div class="row">
          <button class="quiet clear" data-clear="${i}" ${val===undefined?'hidden':''}>선택 해제</button>
          <button class="plain mark" data-mark="${i}" aria-label="문항 북마크" aria-pressed="${marked}" title="북마크">${icon('bookmark',22)}</button>
        </div>
      </div>
      <fieldset><legend><span>${esc(item.text)}</span></legend>
        <div class="scale">
          <div class="answers">${labels.map((l,j)=>`<label class="answer" title="${l}">
            <input type="radio" name="${item.id}" aria-label="${j+1}. ${l}" value="${j+1}" ${val===j+1?'checked':''}>
            <span>${j+1}</span></label>`).join('')}</div>
          <div class="ends"><span>전혀 그렇지 않다</span><span>중간이다</span><span>매우 그렇다</span></div>
        </div>
        <label class="unknown"><input type="radio" name="${item.id}" value="0" ${val===0?'checked':''}>
          <span>${icon('help',17)}판단할 경험이 없어요</span></label>
      </fieldset>
    </section>`;
  }
  main.innerHTML=`
    <div class="panorama">
      <div class="eyebrow">${icon('star',16)} SELF OBSERVATION</div>
      <h1>성격과 사고 습관</h1>
      <p>${checks?esc(section.description):'최근 6개월 동안 평소에 어떻게 행동했는지 떠올려 보세요.'}</p>
      <div class="hero-meta">${icon('layers',17)}400문항 + 점검 12문항 <i></i>${icon('clock',16)}약 80~120분</div>
    </div>
    <div class="survey-toolbar between">
      <button class="section-picker" id="sections" aria-haspopup="dialog" title="전체 문항 탐색">
        ${icon('layers',21)}<span>${tag}</span><i>/</i><strong>${esc(section.label)}</strong>${icon('chevron',17)}
      </button>
      <div class="seg" role="group" aria-label="보기 방식">
        <button data-mode="focus" title="한 문항씩" aria-label="한 문항씩" aria-pressed="${focus}">${icon('focus',17)}<span>한 문항씩</span></button>
        <button data-mode="list" title="목록 보기" aria-label="목록 보기" aria-pressed="${!focus}">${icon('list',18)}<span>목록 보기</span></button>
      </div>
    </div>
    <div class="survey-panel ${focus?'single':'many'}">
      <div id="questions">${focus?question(items[index],index):items.map(question).join('')}</div>
      <div class="pager">
        <button id="prev" class="secondary" ${!page&&(!focus||!index)?'disabled':''}>${focus?'이전':'이전 묶음'}</button>
        <div class="steps" aria-label="묶음 안에서 이동">${items.map((item,i)=>`<button data-step="${i}" title="${itemNo(i)}" class="${answered(state,item)?'answered':''}" ${index===i&&focus?'aria-current="step"':''} aria-label="${i+1}번 문항${answered(state,item)?', 응답 완료':''}"></button>`).join('')}</div>
        <button id="next" class="button">${!focus||index===items.length-1?(checks?'결과 보기':'다음 묶음'):'다음'}</button>
      </div>
    </div>
    <div class="between support">
      <button id="shortcuts" class="quiet">${icon('keyboard',19)}키보드 단축키</button>
      <button class="quiet" id="missing">미응답 찾기</button>
      ${focus?`<label class="auto"><input type="checkbox" id="auto" role="switch" ${automatic?'checked':''}>자동 넘김</label>`:''}
    </div>
    <footer>연구용 초안 · 표준화 전 단계의 자기관찰 도구입니다. 응답은 이 브라우저에만 저장됩니다.</footer>`;
  let timer;
  const stop=()=>clearTimeout(timer);
  signal.addEventListener('abort',stop,{once:true});
  function step(delta) {
    stop();
    const target=index+delta;
    if(focus && target>=0 && target<items.length) return go(page,target,mode,false);
    if(delta===1&&checks) {
      const pending=nextMissing(groups,state);
      if(!pending) return show('results');
      const d=modal('아직 답하지 않은 문항이 있어요',`<p>빈 문항은 점수에서 제외됩니다. 지금까지의 응답으로도 결과를 볼 수 있어요.</p>
        <div class="toolbar"><button class="secondary" id="partial">결과 보기</button>
        <button id="resume" class="button">미응답으로 이동</button></div>`);
      d.querySelector('#partial').onclick=()=>{d.close();show('results');};
      d.querySelector('#resume').onclick=()=>{d.close();go(pending.page,pending.index,'focus');};
      return;
    }
    const p=page+delta;
    if(p<0)return;
    go(p,focus&&delta<0?groups[p].items.length-1:firstOpen(p));
  }
  function update(i,value,advance) {
    stop();
    const id=items[i].id;
    if(value===undefined)delete state.answers[id];else state.answers[id]=value;
    pos.index=i;
    save();
    const stepButton=$('[data-step="'+i+'"]');
    stepButton.classList.toggle('answered',value!==undefined);
    stepButton.setAttribute('aria-label',`${i+1}번 문항${value!==undefined?', 응답 완료':''}`);
    $('[data-clear="'+i+'"]').hidden=value===undefined;
    if(automatic&&advance&&focus&&i<items.length-1)timer=setTimeout(()=>step(1),340);
  }

  main.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>go(page,pos.index,b.dataset.mode));
  $('#prev').onclick=()=>step(-1);
  $('#next').onclick=()=>step(1);
  $('#sections').onclick=()=>pickSection(groups,state,go);
  $('#shortcuts').onclick=help;
  if(focus)$('#auto').onchange=e=>{automatic=e.target.checked;setAutomatic(automatic);};
  $('#missing').onclick=()=>{
    const next=nextMissing(groups,state,page);
    if(next)go(next.page,next.index,'focus');else toast('점검 문항까지 모두 응답했어요.');
  };
  main.querySelectorAll('[data-step]').forEach((b,i)=>b.onclick=()=>go(page,i,'focus',!focus));
  main.querySelectorAll('.question').forEach(q=>{
    const i=+q.dataset.index,item=items[i];
    q.querySelectorAll('input').forEach(input=>{
      input.onchange=()=>update(i,+input.value,!input.matches(':focus-visible'));
    });
    q.querySelector('[data-clear]').onclick=()=>{
      const input=q.querySelector(':checked');
      if(input)input.checked=false;
      update(i,undefined,false);
    };
    const b=q.querySelector('[data-mark]');
    b.onclick=()=>{
      const found=state.bookmarks.indexOf(item.id);
      if(found<0)state.bookmarks.push(item.id);else state.bookmarks.splice(found,1);
      b.setAttribute('aria-pressed',found<0);
      save();
      toast(found<0?'북마크에 추가했어요.':'북마크에서 삭제했어요.');
    };
  });
  if(!focus&&index)requestAnimationFrame(()=>{if(!signal.aborted)$(`[data-index="${index}"]`)?.scrollIntoView({block:'center'});});
  document.addEventListener('pointerdown',stop,{signal});
  document.addEventListener('keydown',e=>{
    if(!focus||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.repeat||document.querySelector('dialog[open]')||e.defaultPrevented)return;
    if(e.target.matches('textarea,select,input:not([type=radio]),[contenteditable]'))return;
    if(/^[0-7]$/.test(e.key)){
      e.preventDefault();
      const input=$(`.question input[value="${e.key}"]`);
      input.checked=true;
      update(index,+input.value,true);
    }else if((e.key==='ArrowLeft'||e.key==='ArrowRight')&&!e.target.matches('input')){
      e.preventDefault();step(e.key==='ArrowLeft'?-1:1);
    }else if(e.key.toLowerCase()==='b')$('.mark').click();
  },{signal});
}

function pickSection(groups,state,go,bookmarked=false) {
  const d=modal(bookmarked?'북마크':'문항 탐색',`
    <label class="search-box">${icon('search')}<input type="search" placeholder="특성 또는 문항 검색" aria-label="특성 또는 문항 검색" autofocus></label>
    <div class="seg filters">${['전체','미응답','완료','북마크'].map((name,i)=>`<button data-filter="${i}">${name}</button>`).join('')}</div>
    <div id="section-list"></div>`,'finder');
  let filter=bookmarked?3:0;
  const search=d.querySelector('input'),list=d.querySelector('#section-list');
  function refresh(){
    const query=search.value.trim().toLowerCase();
    d.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.filter===filter));
    list.innerHTML=groups.map((g,p)=>{
      const n=count(state,g);
      if(filter===1&&n===g.items.length||filter===2&&n<g.items.length)return '';
      const tag=GROUPS[g.group]||'마지막 묶음';
      const matches=(tag+' '+g.label).includes(query);
      const rows=g.items.map((item,i)=>({item,i})).filter(({item})=>{
        if(filter===3&&!state.bookmarks.includes(item.id))return false;
        if(filter===1&&answered(state,item))return false;
        return matches||item.text.toLowerCase().includes(query);
      });
      if(!rows.length)return '';
      if(filter===3||!matches)return rows.map(({item,i})=>`<button data-page="${p}" data-item="${i}">
        <span><small>${esc(g.label)} · ${p===50?'점검 '+(i+1):'Q. '+number(p*8+i+1)}</small>${esc(item.text)}</span>
        ${state.bookmarks.includes(item.id)?icon('bookmark'):''}</button>`).join('');
      const i=rows.find(({item})=>!answered(state,item))?.i??0;
      return `<button data-page="${p}" data-item="${i}"><span><small>${esc(tag)}</small>${esc(g.label)}</span>
        <span class="row">${n===g.items.length?icon('check',16):''}${n} / ${g.items.length}</span></button>`;
    }).join('')||`<p class="empty">${filter===3&&!query?'다시 보고 싶은 문항의 북마크를 눌러 보세요.':'조건에 맞는 문항이 없어요.'}</p>`;
    list.scrollTop=0;
  }
  d.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{filter=+b.dataset.filter;refresh();});
  search.oninput=refresh;
  list.onclick=e=>{
    const b=e.target.closest('button');
    if(!b)return;
    d.close();go(+b.dataset.page,+b.dataset.item,filter===3||search.value.trim()?'focus':state.position.mode);
  };
  refresh();
}

function help() {
  modal('사용 가이드',`<p>한 번에 한 묶음씩 답해 보세요. 판단할 경험이 없다면 해당 선택지는 평균에서 빠집니다. 8개 중 6개 이상의 유효 응답이 있을 때 결과가 열립니다.</p>
    <h3>한 문항씩 보기</h3><p>자동 넘김을 켜면 답을 선택한 뒤 같은 묶음의 다음 문항으로 이동합니다. 묶음의 마지막에서는 잠시 쉬어갈 수 있어요.</p>
    <table><tbody><tr><th>1 – 7</th><td>숫자로 응답</td></tr><tr><th>0</th><td>판단할 경험 없음</td></tr>
    <tr><th>B</th><td>북마크 추가 또는 해제</td></tr><tr><th>좌우 방향키</th><td>이전·다음 문항 이동<br>선택지에 초점이 있으면 응답 변경</td></tr></tbody></table>
    <p>문항 묶음의 이름을 누르면 특성 검색과 미응답 찾기를 사용할 수 있어요. 기기를 옮기기 전에 답변을 파일로 저장해 주세요.</p>`);
}
