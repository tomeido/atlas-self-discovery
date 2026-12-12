export { $, esc, icon, toast, modal, confirmAction };

const paths = {
  menu:'M3 6h18M3 12h18M3 18h18',
  panel:'M4 4h16q1 0 1 1v14q0 1-1 1H4q-1 0-1-1V5q0-1 1-1ZM9 4v16',
  compass:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Zm-6-4-2.6 5.4L8 16l2.6-5.4Z',
  puzzle:'M9 3H4v6a3 3 0 1 0 0 6v6h5a3 3 0 1 1 6 0h5v-6a3 3 0 1 0 0-6V3h-5a3 3 0 1 1-6 0Z',
  lab:'M9 3h6M10 3v6L4 19q-1 2 2 2h12q3 0 2-2L14 9V3M8 14h8',
  book:'M5 4q0-1 2-1h12v17H7q-3 0-3-3V5Zm0 14q0-2 3-2h11M9 7h6m-6 4h4',
  map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2Zm6-2v16m6-14v16',
  chart:'M4 21h16M6 16v-6m6 6V4m6 12v-4',
  bookmark:'M5 5q0-2 2-2h10q2 0 2 2v16l-7-4.5L5 21Z',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 11v5m0-9v.2',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9 9a3 3 0 1 1 5 2.25Q12 12.5 12 14m0 3v.1',
  folder:'M3 6q0-2 2-2h5l2 3h7q2 0 2 2v9q0 2-2 2H5q-2 0-2-2ZM3 10h18',
  cloud:'M6 18a5 5 0 0 1-.7-9.9 7 7 0 0 1 13.5 1.4A4.3 4.3 0 0 1 19 18m-11-3 3 3 5-6',
  moon:'M20.8 14.2A9 9 0 0 1 9.8 3.3 9 9 0 1 0 20.8 14.2Z',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
  upload:'M12 15V3m-5 5 5-5 5 5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
  reset:'M3 11a9 9 0 1 1 2 7M3 5v6h6',
  trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  close:'M5 5l14 14M5 19 19 5',
  chevron:'M6 9l6 6 6-6',
  check:'m4 12 5 5L20 6',
  layers:'M2 8l10-5 10 5-10 5L2 8Zm1 5 9 4.5 9-4.5M3 17l9 4.5 9-4.5',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 6v6l4 2',
  list:'M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5',
  focus:'M3 9V5q0-2 2-2h4m6 0h4q2 0 2 2v4m0 6v4q0 2-2 2h-4m-6 0H5q-2 0-2-2v-4M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  star:'M12 2q1 9 10 10-9 1-10 10Q11 13 2 12q9-1 10-10Z',
  keyboard:'M2 5h20v14H2ZM6 9h.1m4 0h.1m4 0h.1m4 0h.1M6 12h.1m4 0h.1m4 0h.1m4 0h.1M8 15h8',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6'
};
function icon(name, size=20) {
  return `<svg class="icon" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]||paths.star}"/></svg>`;
}
const $ = s=>document.querySelector(s);
const esc = s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let timer;
function toast(text) {
  clearTimeout(timer);
  $('#toast').textContent=text;
  $('#toast').hidden=false;
  timer=setTimeout(()=>$('#toast').hidden=true,3300);
}
function modal(title, body, className='') {
  const d=document.createElement('dialog');
  d.className=className;
  d.setAttribute('aria-labelledby','dialog-title');
  d.innerHTML=`<div class="between dialog-head"><h2 id="dialog-title">${esc(title)}</h2>
    <button class="plain" data-close aria-label="닫기">${icon('close')}</button></div>${body}`;
  document.body.append(d);
  d.querySelector('[data-close]').onclick=()=>d.close();
  d.addEventListener('close',()=>d.remove());
  d.onclick=e=>{
    const box=d.getBoundingClientRect();
    if(e.target===d && (e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom))d.close();
  };
  d.showModal();
  return d;
}
function confirmAction(title,text,action,button='확인') {
  const d=modal(title,`<p>${esc(text)}</p><div class="toolbar confirm">
    <button class="secondary" data-cancel>취소</button>
    <button class="button" data-confirm>${esc(button)}</button></div>`);
  d.querySelector('[data-cancel]').onclick=()=>d.close();
  d.querySelector('[data-confirm]').onclick=()=>{d.close();action();};
}
