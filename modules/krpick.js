/* Korean sea cage unit picker: tap a range (1–100, 101–200 …), then tap the unit.
   Units 1–496. No registration needed.
   Units with live abalone are shaded, using the last sea cage dashboard. */

export const KR_SETS = 31, KR_PER_SET = 16, KR_MAX = KR_SETS * KR_PER_SET;
export const krSet = u => Math.ceil(u / KR_PER_SET);
export const krCage = u => (u - 1) % KR_PER_SET + 1;
export const krLabel = u => `Unit ${u}`;

export const krGlobal = x => (+x.unit - 1) * KR_PER_SET + (+x.petak || 1);

// live count per global unit, from the dashboard (dash keeps KR as unit = set, petak = cage)
export function krLive(dash) {
  if (!dash) { try { dash = JSON.parse(localStorage.getItem('bq_dash_sc') || 'null'); } catch (e) { dash = null; } }
  const out = {};
  ((dash && dash.units) || []).filter(x => x.site === 'KR').forEach(x => {
    const g = krGlobal(x);
    if (+x.count > 0) out[g] = (out[g] || 0) + +x.count;
  });
  return out;
}

/* Opens the picker: tap a range of 100, then tap the unit.
   Resolves with the chosen unit number, or null if closed. */
const RANGE = 100;
export function pickKR(C, opts = {}) {
  const live = opts.live || krLive();
  const n0 = n => (+n || 0).toLocaleString();
  return new Promise(resolve => {
    let from = opts.current ? Math.floor((opts.current - 1) / RANGE) * RANGE + 1 : 0, done = false;
    const back = document.getElementById('sheetBackdrop');
    const oldBack = back.onclick;
    const finish = v => { if (done) return; done = true; back.onclick = oldBack; C.closeSheet(); resolve(v); };
    back.onclick = () => finish(null);

    function rangesHtml() {
      let h = '';
      for (let a = 1; a <= KR_MAX; a += RANGE) {
        const b = Math.min(a + RANGE - 1, KR_MAX);
        let n = 0; for (let u = a; u <= b; u++) if (live[u] > 0) n++;
        h += `<button class="kp-range ${n ? 'live' : ''}" data-from="${a}"><b>Unit ${a}–${b}</b><small>${n ? n + ' ada stok' : 'kosong'}</small></button>`;
      }
      return `<h3>Kolam Korea · Pilih unit</h3><div class="kp-ranges">${h}</div>`;
    }
    function unitsHtml() {
      const to = Math.min(from + RANGE - 1, KR_MAX);
      let h = '';
      for (let u = from; u <= to; u++) {
        const lv = live[u] || 0;
        h += `<button class="kp-cage ${lv ? 'live' : ''} ${u === opts.current ? 'on' : ''}" data-u="${u}"><b>${u}</b>${lv ? `<small>${n0(lv)}</small>` : ''}</button>`;
      }
      return `<h3>Unit ${from}–${to}</h3>
        <button class="btn secondary" data-back style="margin:-4px 0 10px">← Pilih julat lain</button>
        <p class="muted small" style="margin:0 0 10px">Biru = ada abalone (live count).</p>
        <div class="kp-cages">${h}</div>`;
    }
    function paint() {
      C.openSheet(from ? unitsHtml() : rangesHtml());
      const sh = document.getElementById('sheet');
      sh.scrollTop = 0;
      sh.onclick = e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.from) { from = +b.dataset.from; paint(); }
        else if (b.dataset.u) finish(+b.dataset.u);
        else if ('back' in b.dataset) { from = 0; paint(); }
      };
    }
    paint();
  });
}
