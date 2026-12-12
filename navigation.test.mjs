import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {freshState, buildChecks, validateImport} from './dist/core.js';
import {sections, nextMissing} from './dist/survey.js';
import {reportText} from './dist/resources.js';
import {evidenceLabels} from './dist/labs.js';
import {renderResults} from './dist/results.js';
import {esc} from './dist/ui.js';

const load=name=>JSON.parse(readFileSync(new URL('./dist/'+name+'.json', import.meta.url)));
const facets=[...load('personality-bank').facets,...load('talent-bank')];
const checks=buildChecks(facets);
const groups=sections(facets,checks);
const tasks=load('performance-bank');
const challenges=load('frontier-challenges');
const method=load('methodology');

test('resume covers all 400 items and 12 checks, including unknown answers and wraparound',()=>{
  const state=freshState();
  groups.forEach((group,page)=>{
    group.items.forEach((item,index)=>{
      assert.deepEqual(nextMissing(groups,state),{page,index});
      state.answers[item.id]=0;
    });
  });
  assert.equal(nextMissing(groups,state),null);
  delete state.answers[groups[8].items[7].id];
  assert.deepEqual(nextMissing(groups,state,50),{page:8,index:7});
});

test('upgrading old exports retains all answer maps and does not require a position',()=>{
  const state=freshState();
  delete state.bookmarks;
  for(const group of groups)for(const item of group.items)state.answers[item.id]=4;
  tasks.forEach((t,i)=>{state.taskAnswers[t.id]=i%4;state.taskConfidence[t.id]=0;});
  state.taskSubmitted=true;
  const restored=validateImport(state,facets,tasks,challenges,checks);
  assert.deepEqual(restored,{...state,bookmarks:[]});
  assert.equal(nextMissing(groups,restored),null);
});

test('reports preserve zeroes and journal lines and never release a score before submission',()=>{
  const state=freshState();
  const build=()=>reportText({facets,tasks,state,challenges,evidenceLabels,method});
  state.taskAnswers[tasks[0].id]=tasks[0].correct;
  state.taskConfidence[tasks[0].id]=0;
  state.evidence.diary='첫째 날\n# 메모';
  state.challenges[challenges[0].id]={text:'',ratings:{0:0}};
  const text=build();
  assert.ok(text.includes('    첫째 날\n    # 메모'));
  assert.ok(text.includes('0 (자기평가)'));
  assert.ok(text.includes('## 수행 결과\n미제출'));
  assert.ok(!text.includes('정답 1/1응답'));
  state.taskSubmitted=true;
  assert.ok(build().includes('정답 1/1응답'));
  assert.equal(typeof renderResults,'function');
  assert.equal(esc('<script>"&'), '&lt;script&gt;&quot;&amp;');
});
