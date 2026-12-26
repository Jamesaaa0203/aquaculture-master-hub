/* Tugasan Hari Ini (Today's Tasks)
   - today's tasks for the worker's team, with a count or a status
   - manual routine checks (Siap / Ada masalah)
   - purchase requests (leaders ask, buyer marks bought)
   Data comes from the Daily Work Log script:
   App Config links: daily_log_api (script /exec link) and worker_key */
let C, root, flushing = false, lastFail = false, tab = null;
const QKEY = 'tk_queue_v1';
const $ = s => root.querySelector(s);

const ST = { 'Not started': 'Belum mula', 'In progress': 'Sedang buat', 'Done': 'Siap', 'Waiting': 'Menunggu', 'On track': 'Ikut jadual', 'Behind': 'Lewat' };
const ST_KEY = { 'Not started': 'todo', 'In progress': 'doing', 'Done': 'done', 'Waiting': 'waiting' };

const TABS = [['land', 'Land Farm'], ['sea', 'Sea Farm'], ['office', 'Office']];
function tabOf(cat) {
  const c = String(cat || '').trim();
  return c === 'Land Farm' ? 'land' : c === 'Sea Farm' ? 'sea' : 'office';
}
function defaultTab(me) {
  const t = (me && me.teams) || [];
  return t.indexOf('Land Farm') >= 0 ? 'land' : t.indexOf('Sea Farm') >= 0 ? 'sea' : 'office';
}

/* power outage helpers */
const AREAS = [['Land Farm', 'Ladang darat'], ['Office', 'Pejabat'], ['Staff House', 'Rumah pekerja']];
const areaName = a => (AREAS.find(x => x[0] === a) || [a, a])[1];
function nowLocal() { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); }
const fromInput = v => String(v || '').replace('T', ' ');
const shortTime = s => { const m = String(s || '').match(/^\d{4}-(\d{2})-(\d{2}) (\d{2}:\d{2})/); return m ? `${m[2]}/${m[1]} ${m[3]}` : String(s || ''); };
const CSS = `
.tk-card{border:1px solid rgba(128,128,128,.25);border-radius:14px;padding:12px;margin:0 0 10px}
.tk-card.done{opacity:.7}
.tk-t{font-weight:600}
.tk-m,.tk-n{font-size:13px;opacity:.7;margin-top:2px}
.tk-bar{height:6px;border-radius:3px;background:rgba(128,128,128,.2);margin-top:8px;overflow:hidden}
.tk-bar i{display:block;height:100%;background:var(--mc)}
.tk-s{font-size:13px;margin-top:4px}
.tk-s.ok{color:#10B981}
.tk-s.bad{color:#EF4444}
.tk-row{display:flex;gap:8px;align-items:center;margin-top:8px}
.tk-num{width:80px;flex:0 0 80px}
.tk-unit{flex:1;font-size:13px;opacity:.8}
.tk-btns{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap}
.tk-btns button,.tk-save{flex:1;padding:10px 8px;border-radius:10px;border:1px solid rgba(128,128,128,.35);background:transparent;color:inherit;font:inherit;font-size:14px}
.tk-btns button.on,.tk-save{background:var(--mc);border-color:var(--mc);color:#fff}
.tk-tag{font-size:11px;background:rgba(245,158,11,.2);border-radius:6px;padding:1px 6px;font-weight:500}
.tk-prob{display:flex;gap:6px;margin-top:8px}
.tk-empty{font-size:14px;opacity:.7;margin:0 0 12px}
.tk-card .input{margin-top:6px}
.tk-top{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:0 0 10px;font-size:13px}
.tk-sync{opacity:.75}
.tk-sync.ok{color:#10B981;opacity:1}
.tk-sync.bad{color:#EF4444;opacity:1}
.tk-ref{padding:6px 10px;border-radius:10px;border:1px solid rgba(128,128,128,.35);background:transparent;color:inherit;font:inherit;font-size:13px}
.tk-tabs{display:flex;gap:6px;margin:0 0 10px}
.tk-tabs button{flex:1;padding:9px 4px;border-radius:10px;border:1px solid rgba(128,128,128,.35);background:transparent;color:inherit;font:inherit;font-size:13px}
.tk-tabs button.on{background:var(--mc);border-color:var(--mc);color:#fff}
.tk-view{font-size:12px;opacity:.6;margin-top:6px}
.tk-out{border:2px solid #EF4444;background:rgba(239,68,68,.08);border-radius:14px;padding:12px;margin:0 0 10px}
.tk-out.ok{border:1px solid #10B981;background:rgba(16,185,129,.08);padding:8px 12px}
.tk-outbtn{width:100%;padding:11px;border-radius:12px;border:1.5px dashed rgba(239,68,68,.6);background:transparent;color:#EF4444;font:inherit;font-weight:600;margin:0 0 10px}
.tk-lbl{display:block;font-size:12px;opacity:.7;margin-top:8px}
`;

export async function render(r, ctx) {
  C = ctx; root = r;
  const sel = document.getElementById('nameSel');
  if (sel) sel.addEventListener('change', () => { tab = null; load(); });
  if (!window.__tkOnline) { window.__tkOnline = 1; window.addEventListener('online', () => flush()); }
  await load();
  flush();
}

/* ---------- talking to the Daily Work Log script ---------- */
function links() { return (C.S.cfg && C.S.cfg.links) || {}; }

function call(params) {
  const L = links();
  if (!L.daily_log_api || !L.worker_key) {
    return Promise.reject(new Error('Link belum diset dalam App Config (daily_log_api, worker_key)'));
  }
  // params.name (saved at the time of the tap) wins over the current name
  const url = L.daily_log_api + '?' + new URLSearchParams({ key: L.worker_key, name: C.S.worker || '', ...params });
  // one normal request per update (no automatic second try, so no double saves)
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 60000);
  return fetch(url, { credentials: 'omit', redirect: 'follow', signal: ctl.signal })
    .catch(() => { throw new Error('Tiada sambungan'); })
    .then(r => r.json().catch(() => { throw new Error('Jawapan tidak sah'); }))
    .then(d => {
      clearTimeout(timer);
      if (!d || !d.ok) throw new Error((d && d.error) || 'Gagal');
      return d;
    }, e => { clearTimeout(timer); throw e; });
}

/* ---------- background outbox for this screen ---------- */
function qGet() { try { return JSON.parse(localStorage.getItem(QKEY) || '[]'); } catch (e) { return []; } }
function qSet(q) { try { localStorage.setItem(QKEY, JSON.stringify(q)); } catch (e) {} }

function enqueue(p) {
  const q = qGet();
  q.push({ cid: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), p: { ...p, name: C.S.worker || '' } });
  qSet(q);
  lastFail = false;
  showSync();
  flush();
}

async function flush() {
  if (flushing) return;
  flushing = true;
  let failed = false;
  while (true) {
    const q = qGet();
    if (!q.length) break;
    const item = q[0];
    try {
      await call({ ...item.p, cid: item.cid });
      qSet(qGet().filter(x => x.cid !== item.cid));
    } catch (e) {
      if (e.message === 'Tiada sambungan' || /App Config/.test(e.message)) { failed = true; break; }
      // the script refused this one (e.g. row not found): drop it so the rest can go
      qSet(qGet().filter(x => x.cid !== item.cid));
      C.toast('Tidak disimpan: ' + e.message, 'bad');
    }
    showSync();
  }
  flushing = false;
  lastFail = failed;
  showSync();
  if (failed) { setTimeout(flush, 15000); return; }
  // all sent: refresh quietly from the Sheet, unless the user is typing on this screen
  if (root && root.querySelector('#tkSync') && !root.contains(document.activeElement)) load(true);
}

function showSync() {
  const el = root && root.querySelector('#tkSync');
  if (!el) return;
  const n = qGet().length;
  el.textContent = n ? (lastFail ? `${n} belum dihantar · cuba semula` : `Menghantar ${n}…`) : '✓ Semua disimpan';
  el.className = 'tk-sync' + (n ? (lastFail ? ' bad' : '') : ' ok');
}

/* show a change on screen before the Sheet has it */
function applyLocal(d, p) {
  if (p.action === 'done') {
    const t = d.tasks.find(x => String(x.row) === String(p.row));
    if (!t) return;
    const target = Number(t.target) > 0 ? Number(t.target) : 0;
    if (p.status === 'waiting') t.status = 'Waiting';
    if (p.done != null) {
      t.done = p.done;
      if (target && Number(p.done) >= target) t.status = 'Done';
      else if (Number(p.done) > 0) t.status = 'In progress';
    }
    if (p.pct != null) {
      t.actual = Number(p.pct);
      t.status = Number(p.pct) >= 100 ? 'Done' : Number(p.pct) > 0 ? 'In progress' : 'Not started';
    }
  } else if (p.action === 'routine') {
    const r = d.routine.find(x => x.item === p.item);
    if (r) r.log = { status: p.status, name: p.name || C.S.worker || '', note: p.note };
  } else if (p.action === 'bought') {
    d.requests = d.requests.filter(x => String(x.row) !== String(p.row));
  } else if (p.action === 'temp') {
    d.siteTemp = p.temp;
  } else if (p.action === 'outage_start') {
    d.outages = d.outages || [];
    if (!d.outages.some(o => o.id === p.oid)) {
      d.outages.push({ id: p.oid, area: p.area, start: p.start, end: '', type: p.type, gen: p.gen, by: p.name || C.S.worker || '' });
    }
  } else if (p.action === 'outage_end') {
    const o = (d.outages || []).find(x => x.id === p.oid);
    if (o) {
      o.end = p.end;
      o.mins = Math.max(0, Math.round((new Date(p.end.replace(' ', 'T')) - new Date(o.start.replace(' ', 'T'))) / 60000));
    }
  } else if (p.action === 'request') {
    d.requests.push({ item: p.item, qty: p.qty, unit: p.unit, note: p.note, by: p.name || C.S.worker || '', when: 'baru', row: '' });
  }
}

function jsonp(url) {
  return new Promise((res, rej) => {
    const cb = '__tk' + Date.now() + Math.floor(Math.random() * 1e6);
    const s = document.createElement('script');
    const t = setTimeout(() => { done(); rej(new Error('Tiada sambungan')); }, 60000);
    function done() { clearTimeout(t); delete window[cb]; s.remove(); }
    window[cb] = d => { done(); res(d); };
    s.onerror = () => { done(); rej(new Error('Tiada sambungan')); };
    s.src = url + '&callback=' + cb;
    document.head.appendChild(s);
  });
}

/* ---------- screen ---------- */
async function load(quiet) {
  if (!C.S.worker) {
    root.innerHTML = '<div class="banner warn">Pilih nama di atas dulu.</div>';
    return;
  }
  if (!quiet) root.innerHTML = '<div class="loading">Loading…</div>';
  try {
    const d = await call({ action: 'today', date: C.today() });
    qGet().forEach(x => applyLocal(d, x.p));   // keep taps that are still waiting to send
    draw(d);
  } catch (e) {
    if (quiet) return;
    root.innerHTML = `<div class="banner bad">${C.esc(e.message)}</div><button class="btn" id="tkRetry">Cuba lagi</button>`;
    $('#tkRetry').onclick = () => load();
  }
}
function draw(d) {
  const e = C.esc;
  const tabs = TABS.filter(([k]) => k !== 'office' || d.canOffice !== false);
  if (!tab || !tabs.some(([k]) => k === tab)) tab = defaultTab(d.me);
  if (!tabs.some(([k]) => k === tab)) tab = tabs[0][0];
  const inTab = d.tasks.filter(t => tabOf(t.cat) === tab);

  const tasks = d.tasks.map((t, i) => {
    if (tabOf(t.cat) !== tab) return '';
    const canEdit = t.mine !== false;
    const hasTarget = Number(t.target) > 0;
    const doneVal = t.done === '' || t.done == null ? '' : Number(t.done);
    const pct = hasTarget
      ? Math.min(100, Math.round((Number(t.done) || 0) / Number(t.target) * 100))
      : Math.min(100, Number(t.actual) || 0);
    const body = !canEdit ? '<div class="tk-view">Lihat sahaja · pasukan lain</div>' : hasTarget
      ? `<div class="tk-row">
           <span>${t.flexible || t.multi ? 'Jumlah setakat ini' : 'Siap hari ini'}</span>
           <input class="input tk-num" type="number" inputmode="decimal" min="0" id="tkN${i}" value="${doneVal}" placeholder="0">
           <span class="tk-unit">/ ${e(t.target)} ${e(t.unit)}</span>
         </div>
         <div class="tk-btns"><button class="tk-save" data-act="num" data-i="${i}">Simpan</button></div>`
      : `<div class="tk-btns">${[0, 25, 50, 75, 100]
            .map(v => `<button data-act="pc" data-i="${i}" data-v="${v}" class="${pct === v ? 'on' : ''}">${v}%</button>`)
            .join('')}${t.flexible ? `<button data-act="st" data-i="${i}" data-st="waiting" class="${t.status === 'Waiting' ? 'on' : ''}">Menunggu</button>` : ''}</div>
         <div class="tk-row">
           <span>Atau taip</span>
           <input class="input tk-num" type="number" inputmode="numeric" min="0" max="100" id="tkQ${i}" placeholder="%">
           <button class="tk-save" data-act="pct" data-i="${i}">Simpan</button>
         </div>`;
    return `<div class="tk-card ${t.status === 'Done' ? 'done' : ''}">
      <div class="tk-t">${e(t.task)}${t.flexible ? ' <span class="tk-tag">Fleksibel</span>' : ''}</div>
      <div class="tk-m"><b>${e(t.who)}</b> · ${e(t.cat)}${t.sub ? ' / ' + e(t.sub) : ''}</div>
      ${t.note ? `<div class="tk-n">${e(t.note)}</div>` : ''}
      <div class="tk-bar"><i style="width:${pct}%"></i></div>
      <div class="tk-s ${t.status === 'Behind' ? 'bad' : (t.status === 'On track' || t.status === 'Done') ? 'ok' : ''}">${ST[t.status] || e(t.status)} · ${pct}% / rancangan ${Number(t.planned) || 0}%${hasTarget ? ` · ${doneVal === '' ? 0 : doneVal} / ${e(t.target)} ${e(t.unit)}` : ''}${t.multi && t.end ? ` · hingga ${e(t.end)}` : ''}</div>
      ${body}
    </div>`;
  }).join('');

  const routine = d.routine.map((r, i) => `<div class="tk-card">
      <div class="tk-t">${e(r.item)}</div>
      <div class="tk-m">${e(r.freq)}${r.who ? ' · ' + e(r.who) : ''}</div>
      ${r.log
        ? `<div class="tk-s ${r.log.status === 'Problem' ? 'bad' : 'ok'}">${r.log.status === 'Problem' ? '⚠ Ada masalah' : '✓ Siap'} · ${e(r.log.name)}${r.log.note ? ' · ' + e(r.log.note) : ''}</div>`
        : `<div class="tk-btns">
             <button data-act="rt" data-i="${i}" data-st="Done">Siap</button>
             <button data-act="rtp" data-i="${i}">Ada masalah</button>
           </div>
           <div class="tk-prob" id="tkP${i}" hidden>
             <input class="input" id="tkPN${i}" placeholder="Apa masalahnya?">
             <button class="tk-save" data-act="rt" data-i="${i}" data-st="Problem">Hantar</button>
           </div>`}
    </div>`).join('');

  const reqs = d.requests.map((q, i) => `<div class="tk-card">
      <div class="tk-t">${e(q.item)}${q.qty ? ' · ' + e(q.qty) + ' ' + e(q.unit) : ''}</div>
      <div class="tk-m">${e(q.by)} · ${e(q.when)}${q.note ? ' · ' + e(q.note) : ''}</div>
      ${d.canBuy ? `<div class="tk-btns"><button data-act="buy" data-i="${i}">Dah beli</button></div>` : ''}
    </div>`).join('');

  const reqForm = d.canRequest ? `<div class="tk-card">
      <div class="tk-t">Minta barang</div>
      <input class="input" id="rqItem" placeholder="Barang">
      <div class="tk-row">
        <input class="input" id="rqQty" type="number" inputmode="decimal" placeholder="Kuantiti">
        <input class="input" id="rqUnit" placeholder="Unit (kg, pcs…)">
      </div>
      <input class="input" id="rqNote" placeholder="Nota (pilihan)">
      <div class="tk-btns"><button class="tk-save" data-act="req">Hantar permintaan</button></div>
    </div>` : '';

  const doneCount = inTab.filter(t => t.status === 'Done').length;

  const outs = d.outages || [];
  const outCard = outs.filter(o => !o.end).map(o => `<div class="tk-out">
      <div class="tk-t">⚡ Elektrik putus · ${e(areaName(o.area))}</div>
      <div class="tk-m">Sejak ${e(shortTime(o.start))} · ${o.type === 'Planned' ? 'Dirancang' : 'Tiba-tiba'} · Generator: ${o.gen === 'Yes' ? 'Ya' : 'Tidak'} · ${e(o.by)}</div>
      <div class="tk-btns"><button class="tk-save" data-act="outEndOpen" data-id="${e(o.id)}">Elektrik pulih</button></div>
      <div id="tkOE${e(o.id)}" hidden>
        <span class="tk-lbl">Masa elektrik pulih</span><input class="input" type="datetime-local" id="tkOEt${e(o.id)}" value="${nowLocal()}">
        <span class="tk-lbl">Kesan / nota (pilihan)</span><input class="input" id="tkOEn${e(o.id)}" placeholder="cth: aerasi terhenti 10 minit">
        <div class="tk-btns"><button class="tk-save" data-act="outEnd" data-id="${e(o.id)}">Hantar</button></div>
      </div>
    </div>`).join('')
    + outs.filter(o => o.end).map(o => `<div class="tk-out ok"><div class="tk-s ok">✓ Elektrik pulih ${e(shortTime(o.end))} · ${e(areaName(o.area))} · ${e(o.mins)} minit</div></div>`).join('')
    + `<button class="tk-outbtn" data-act="outOpen">⚡ Lapor elektrik putus</button>
    <div class="tk-card" id="tkOS" hidden>
      <div class="tk-t">Elektrik putus</div>
      <span class="tk-lbl">Kawasan</span><select class="input" id="tkOSa">${AREAS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>
      <span class="tk-lbl">Masa mula</span><input class="input" type="datetime-local" id="tkOSt" value="${nowLocal()}">
      <span class="tk-lbl">Jenis</span><select class="input" id="tkOSy"><option value="Sudden">Tiba-tiba</option><option value="Planned">Dirancang (notis SESB)</option></select>
      <span class="tk-lbl">Generator dihidupkan?</span><select class="input" id="tkOSg"><option value="No">Tidak</option><option value="Yes">Ya</option></select>
      <span class="tk-lbl">Masa generator hidup (jika Ya)</span><input class="input" type="time" id="tkOSgt">
      <div class="tk-btns"><button class="tk-save" data-act="outStart">Hantar</button></div>
    </div>`;

  const canTemp = d.me && (/^den/i.test(d.me.name) || d.me.role === 'Manager');
  const tempCard = canTemp ? `<div class="tk-card">
      <div class="tk-t">Suhu udara 12 tengah hari (°C)</div>
      ${d.siteTemp !== '' && d.siteTemp != null ? `<div class="tk-s ok">✓ Disimpan: ${e(d.siteTemp)} °C</div>` : ''}
      <div class="tk-row">
        <input class="input tk-num" type="number" inputmode="decimal" step="0.1" id="tkTemp" placeholder="cth 30.5">
        <button class="tk-save" data-act="temp">Simpan</button>
      </div>
    </div>` : '';

  root.innerHTML = `<style>${CSS}</style>${outCard}${tempCard}
    <div class="tk-tabs">${tabs.map(([k, label]) => `<button data-act="tab" data-v="${k}" class="${tab === k ? 'on' : ''}">${label} (${d.tasks.filter(t => tabOf(t.cat) === k).length})</button>`).join('')}</div>
    <div class="sec-h"><span>Tugasan hari ini · ${e(d.day)}</span><span>${doneCount}/${inTab.length} siap</span></div>
    <div class="tk-top"><span id="tkSync" class="tk-sync"></span><button class="tk-ref" data-act="refresh">↻ Muat semula</button></div>
    ${inTab.length ? tasks : '<p class="tk-empty">Tiada tugasan untuk pasukan ini hari ini.</p>'}
    ${d.routine.length ? `<div class="sec-h"><span>Rutin</span><span></span></div>${routine}` : ''}
    ${(d.canRequest || d.canBuy) ? `<div class="sec-h"><span>${d.canBuy ? 'Senarai belian' : 'Permintaan barang'}</span><span>${d.requests.length} belum beli</span></div>
      ${reqs || '<p class="tk-empty">Tiada permintaan.</p>'}${reqForm}` : ''}`;

  showSync();

  root.onclick = async ev => {
    const b = ev.target.closest('button[data-act]');
    if (!b) return;
    const i = Number(b.dataset.i), act = b.dataset.act;
    if (act === 'rtp') { $('#tkP' + i).hidden = false; $('#tkPN' + i).focus(); return; }
    if (act === 'refresh') { load(); return; }
    if (act === 'tab') { tab = b.dataset.v; draw(d); return; }
    if (act === 'outOpen') { $('#tkOS').hidden = !$('#tkOS').hidden; return; }
    if (act === 'outEndOpen') { $('#tkOE' + b.dataset.id).hidden = false; return; }

    let p;
    if (act === 'num') {
      const t = d.tasks[i], v = $('#tkN' + i).value;
      if (v === '') { C.toast('Masukkan jumlah'); return; }
      p = { action: 'done', row: t.row, task: t.task, done: v };
    } else if (act === 'pc' || act === 'pct') {
      const t = d.tasks[i];
      const v = act === 'pc' ? b.dataset.v : $('#tkQ' + i).value;
      if (v === '' || Number(v) < 0 || Number(v) > 100) { C.toast('Masukkan 0 hingga 100'); return; }
      p = { action: 'done', row: t.row, task: t.task, pct: v };
    } else if (act === 'st') {
      const t = d.tasks[i];
      p = { action: 'done', row: t.row, task: t.task, status: b.dataset.st };
    } else if (act === 'rt') {
      const r = d.routine[i], st = b.dataset.st;
      const note = st === 'Problem' ? ($('#tkPN' + i).value || '').trim() : '';
      if (st === 'Problem' && !note) { C.toast('Tulis masalahnya'); return; }
      p = { action: 'routine', item: r.item, status: st, note, date: d.day };
    } else if (act === 'temp') {
      const v = $('#tkTemp').value;
      if (v === '') { C.toast('Masukkan suhu'); return; }
      p = { action: 'temp', temp: v, date: d.day };
    } else if (act === 'buy') {
      p = { action: 'bought', row: d.requests[i].row };
    } else if (act === 'req') {
      const item = $('#rqItem').value.trim();
      if (!item) { C.toast('Tulis nama barang'); return; }
      p = { action: 'request', item, qty: $('#rqQty').value, unit: $('#rqUnit').value.trim(), note: $('#rqNote').value.trim() };
    } else if (act === 'outStart') {
      const start = fromInput($('#tkOSt').value);
      if (!start) { C.toast('Masukkan masa mula'); return; }
      const gen = $('#tkOSg').value;
      p = { action: 'outage_start', oid: 'o' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
            area: $('#tkOSa').value, start, type: $('#tkOSy').value, gen, genTime: gen === 'Yes' ? $('#tkOSgt').value : '' };
    } else if (act === 'outEnd') {
      const id = b.dataset.id, o = (d.outages || []).find(x => x.id === id);
      const end = fromInput($('#tkOEt' + id).value);
      if (!end) { C.toast('Masukkan masa pulih'); return; }
      if (o && end < o.start) { C.toast('Masa pulih mesti selepas masa mula'); return; }
      p = { action: 'outage_end', oid: id, end, note: ($('#tkOEn' + id).value || '').trim() };
    } else return;

    if (p.action === 'bought' && !p.row) { C.toast('Tunggu sekejap, permintaan masih dihantar'); return; }
    applyLocal(d, { ...p, name: C.S.worker || '' });
    draw(d);       // show the change straight away
    enqueue(p);    // send to the Sheet in the background
    C.toast('Disimpan', 'good');
  };
}
