/* Tugasan Hari Ini (Today's Tasks)
   - today's tasks for the worker's team, with a count or a status
   - manual routine checks (Siap / Ada masalah)
   - purchase requests (leaders ask, buyer marks bought)
   Data comes from the Daily Work Log script:
   App Config links: daily_log_api (script /exec link) and worker_key */
let C, root;
const $ = s => root.querySelector(s);

const ST = { 'Not started': 'Belum mula', 'In progress': 'Sedang buat', 'Done': 'Siap', 'Waiting': 'Menunggu', 'On track': 'Ikut jadual', 'Behind': 'Lewat' };
const ST_KEY = { 'Not started': 'todo', 'In progress': 'doing', 'Done': 'done', 'Waiting': 'waiting' };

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
`;

export async function render(r, ctx) {
  C = ctx; root = r;
  const sel = document.getElementById('nameSel');
  if (sel) sel.addEventListener('change', () => load());
  await load();
}

/* ---------- talking to the Daily Work Log script ---------- */
function links() { return (C.S.cfg && C.S.cfg.links) || {}; }

function call(params) {
  const L = links();
  if (!L.daily_log_api || !L.worker_key) {
    return Promise.reject(new Error('Link belum diset dalam App Config (daily_log_api, worker_key)'));
  }
  const url = L.daily_log_api + '?' + new URLSearchParams({ ...params, key: L.worker_key, name: C.S.worker || '' });
  return fetch(url, { credentials: 'omit', redirect: 'follow' })
    .then(r => r.json())
    .catch(() => jsonp(url))
    .then(d => {
      if (!d || !d.ok) throw new Error((d && d.error) || 'Gagal');
      return d;
    });
}

function jsonp(url) {
  return new Promise((res, rej) => {
    const cb = '__tk' + Date.now() + Math.floor(Math.random() * 1e6);
    const s = document.createElement('script');
    const t = setTimeout(() => { done(); rej(new Error('Tiada sambungan')); }, 25000);
    function done() { clearTimeout(t); delete window[cb]; s.remove(); }
    window[cb] = d => { done(); res(d); };
    s.onerror = () => { done(); rej(new Error('Tiada sambungan')); };
    s.src = url + '&callback=' + cb;
    document.head.appendChild(s);
  });
}

/* ---------- screen ---------- */
async function load() {
  if (!C.S.worker) {
    root.innerHTML = '<div class="banner warn">Pilih nama di atas dulu.</div>';
    return;
  }
  root.innerHTML = '<div class="loading">Loading…</div>';
  try {
    draw(await call({ action: 'today', date: C.today() }));
  } catch (e) {
    root.innerHTML = `<div class="banner bad">${C.esc(e.message)}</div><button class="btn" id="tkRetry">Cuba lagi</button>`;
    $('#tkRetry').onclick = load;
  }
}

function draw(d) {
  const e = C.esc;

  const tasks = d.tasks.map((t, i) => {
    const hasTarget = Number(t.target) > 0;
    const doneVal = t.done === '' || t.done == null ? '' : Number(t.done);
    const pct = hasTarget
      ? Math.min(100, Math.round((Number(t.done) || 0) / Number(t.target) * 100))
      : Math.min(100, Number(t.actual) || 0);
    const body = hasTarget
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
      <div class="tk-m">${e(t.who)} · ${e(t.cat)}${t.sub ? ' / ' + e(t.sub) : ''}</div>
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

  const doneCount = d.tasks.filter(t => t.status === 'Done').length;

  const canTemp = d.me && (/^den/i.test(d.me.name) || d.me.role === 'Manager');
  const tempCard = canTemp ? `<div class="tk-card">
      <div class="tk-t">Suhu udara 12 tengah hari (°C)</div>
      ${d.siteTemp !== '' && d.siteTemp != null ? `<div class="tk-s ok">✓ Disimpan: ${e(d.siteTemp)} °C</div>` : ''}
      <div class="tk-row">
        <input class="input tk-num" type="number" inputmode="decimal" step="0.1" id="tkTemp" placeholder="cth 30.5">
        <button class="tk-save" data-act="temp">Simpan</button>
      </div>
    </div>` : '';

  root.innerHTML = `<style>${CSS}</style>${tempCard}
    <div class="sec-h"><span>Tugasan hari ini · ${e(d.day)}</span><span>${doneCount}/${d.tasks.length} siap</span></div>
    ${tasks || '<p class="tk-empty">Tiada tugasan untuk hari ini.</p>'}
    ${d.routine.length ? `<div class="sec-h"><span>Rutin</span><span></span></div>${routine}` : ''}
    ${(d.canRequest || d.canBuy) ? `<div class="sec-h"><span>${d.canBuy ? 'Senarai belian' : 'Permintaan barang'}</span><span>${d.requests.length} belum beli</span></div>
      ${reqs || '<p class="tk-empty">Tiada permintaan.</p>'}${reqForm}` : ''}`;

  root.onclick = async ev => {
    const b = ev.target.closest('button[data-act]');
    if (!b) return;
    const i = Number(b.dataset.i), act = b.dataset.act;
    if (act === 'rtp') { $('#tkP' + i).hidden = false; $('#tkPN' + i).focus(); return; }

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
    } else return;

    b.disabled = true;
    try {
      await call(p);
      C.toast('Disimpan', 'good');
      load();
    } catch (err) {
      C.toast(err.message, 'bad');
      b.disabled = false;
    }
  };
}
