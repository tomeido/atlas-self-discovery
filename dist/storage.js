// Compare the exact stored text, not parsed state. Validation can discard
// computed fields, and an older tab must not overwrite a newer tab's work.
export function createStorage(storage, key) {
  let last = null;

  function changed() {
    return storage.getItem(key) !== last;
  }

  function checkCurrent() {
    if (changed()) {
      const error = new Error('다른 창에서 저장 기록이 바뀌었습니다.');
      error.code = 'conflict';
      throw error;
    }
  }

  return {
    changed,
    load() {
      // Remember the bytes even on a parse error, so explicit recovery can
      // replace the broken record only if nobody else has repaired it first.
      last = storage.getItem(key);
      if (last === null) return null;
      const raw = JSON.parse(last);
      if (raw === null) throw new SyntaxError('저장 기록이 비어 있습니다.');
      return raw;
    },
    save(state) {
      const text = JSON.stringify(state);
      if (text === undefined || text === 'null') throw new TypeError('저장할 답변이 없습니다.');
      checkCurrent();
      storage.setItem(key, text);
      last = text;
    },
    clear() {
      checkCurrent();
      storage.removeItem(key);
      last = null;
    },
  };
}
