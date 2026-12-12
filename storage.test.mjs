import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {buildChecks, freshState, snapshot, taskSummary, validateImport} from './dist/core.js';
import {createStorage} from './dist/storage.js';

const bank = name => JSON.parse(readFileSync(new URL(`./dist/${name}.json`, import.meta.url), 'utf8'));
const facets = [...bank('personality-bank').facets, ...bank('talent-bank')];
const tasks = bank('performance-bank');
const challenges = bank('frontier-challenges');
const checks = buildChecks(facets);
const restore = raw => validateImport(raw, facets, tasks, challenges, checks);
const itemId = facets[0].items[0].id;
const taskId = tasks[0].id;
const challengeId = challenges[0].id;
const pos = {view: 'survey', page: 0, taskPage: 35, challengePage: 7, mode: 'focus', index: 7};
const key = 'atlas-discovery-v1';

function memoryStorage() {
  const records = new Map();
  return {
    getItem: k => records.get(k) ?? null,
    setItem: (k, v) => records.set(k, v),
    removeItem: k => records.delete(k),
  };
}

test('legacy exports keep real timestamps, zeroes, notes, and answers without importing computed reports', () => {
  const state = freshState();
  delete state.bookmarks;
  state.startedAt = '2026-10-08T16:00:00.000Z';
  state.updatedAt = '2026-10-17T12:37:25.565Z';
  state.answers[itemId] = 0;
  state.answers[checks[0].id] = 7;
  state.taskAnswers[taskId] = 0;
  state.taskConfidence[taskId] = 0;
  state.taskSubmitted = true;
  state.context.sleep = '평소와 비슷함';
  state.evidence.diary = '한 줄\n두 줄';
  state.challenges[challengeId] = {text: '기록', ratings: {0: 0}};
  const expected = snapshot(facets, tasks, state);
  assert.deepEqual(Object.keys(expected).sort(), ['date', 'facets']);
  const legacy = {
    ...state,
    report: {facets: [{score: 99}]},
    previous: {...expected, tasks: taskSummary(tasks, state), context: state.context},
  };
  const actual = restore(JSON.parse(JSON.stringify(legacy)));
  assert.deepEqual(actual, {...state, bookmarks: [], previous: expected});
});

test('position and bookmarks round trip without retaining mutable references', () => {
  const state = {...freshState(), position: {...pos}, bookmarks: [itemId, checks[11].id]};
  for (const view of ['survey', 'performance', 'frontier', 'evidence', 'results', 'method']) {
    state.position.view = view;
    assert.deepEqual(restore(state), state);
  }
  state.position = {...pos, mode: 'list', page: 50, index: 11};
  const actual = restore(state);
  assert.deepEqual(actual, state);
  state.position.index = 0;
  state.bookmarks.length = 0;
  assert.equal(actual.position.index, 11);
  assert.equal(actual.bookmarks.length, 2);
});

test('invalid positions and bookmarks cannot strand navigation on import', () => {
  const state = freshState();
  for (const bad of [
    {view: 'bad'}, {mode: 'bad'}, {page: 51}, {page: -1}, {index: 8},
    {page: 50, index: 12}, {taskPage: 36}, {challengePage: 8}, {taskPage: 1.5},
  ]) assert.throws(() => restore({...state, position: {...pos, ...bad}}));
  for (const bookmarks of [null, {}, [taskId], ['bad'], [itemId, itemId]]) {
    assert.throws(() => restore({...state, bookmarks}));
  }
});

test('invalid records fail as a whole instead of silently discarding answers', () => {
  const state = freshState();
  assert.throws(() => restore({schemaVersion: 1, bankVersion: state.bankVersion}));
  for (const data of [
    {answers: null}, {evidence: []}, {context: 'text'}, {startedAt: 'invalid'},
    {updatedAt: '2026-02-31T00:00:00.000Z'}, {taskAnswers: []}, {taskConfidence: {[taskId]: '90'}},
    {taskSubmitted: true}, {taskSubmitted: 'false'}, {answers: {[itemId]: 0.5}},
    {evidence: {diary: 'a'.repeat(30001)}}, {context: {sleep: {}}},
    {answers: JSON.parse('{"__proto__":1}')}, {challenges: {unknown: {text: '', ratings: {}}}},
    {challenges: {[challengeId]: {text: 'valid', ratings: {'01': 2}}}},
    {challenges: {[challengeId]: {text: 'valid', ratings: {0: 5}}}},
    {previous: {date: state.updatedAt, facets: [{id: facets[0].id, n: 2, score: 100}]}},
  ]) assert.throws(() => restore({...state, ...data}), /답변 파일/);
});

test('a stale tab cannot save over, erase, or resurrect a changed run', () => {
  const storage = memoryStorage();
  const first = createStorage(storage, key);
  const second = createStorage(storage, key);
  assert.equal(first.load(), null);
  assert.equal(second.load(), null);
  const state = freshState();
  first.save(state);
  assert.equal(first.changed(), false);
  assert.equal(second.changed(), true);
  assert.throws(() => second.save(freshState()), {code: 'conflict'});
  assert.throws(() => second.clear(), {code: 'conflict'});
  assert.deepEqual(second.load(), state);
  second.clear();
  assert.equal(second.changed(), false);
  assert.throws(() => first.save(state), {code: 'conflict'});
  assert.equal(storage.getItem(key), null);
});

test('unreadable data remains untouched unless explicitly replaced, including across tabs', () => {
  const storage = memoryStorage();
  const store = createStorage(storage, key);
  for (const text of ['{broken', 'null', '']) {
    storage.setItem(key, text);
    assert.throws(() => store.load(), SyntaxError);
    assert.equal(store.changed(), false);
    assert.equal(storage.getItem(key), text);
  }
  storage.setItem(key, JSON.stringify(freshState()));
  assert.throws(() => store.clear(), {code: 'conflict'});
  store.load();
  store.clear();
  assert.equal(store.load(), null);
});

test('quota, blocked reads, and failed removals propagate without advancing the baseline', () => {
  const storage = memoryStorage();
  const store = createStorage(storage, key);
  const state = freshState();
  store.save(state);
  storage.setItem = () => { throw new Error('quota'); };
  storage.removeItem = () => { throw new Error('remove'); };
  assert.throws(() => store.save({...state, answers: {[itemId]: 1}}), /quota/);
  assert.equal(store.changed(), false);
  assert.throws(() => store.clear(), /remove/);
  assert.equal(store.changed(), false);
  assert.deepEqual(store.load(), state);
  storage.getItem = () => { throw new Error('blocked'); };
  assert.throws(() => store.load(), /blocked/);
  assert.throws(() => store.changed(), /blocked/);
  assert.throws(() => store.save(state), /blocked/);
});
