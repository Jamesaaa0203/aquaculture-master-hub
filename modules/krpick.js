/* Korean sea cage unit picker: tap a set, then tap a cage.
   31 sets × 16 cages = Units 1–496. No registration needed.
   Units with live abalone are shaded, using the last sea cage dashboard. */

export const KR_SETS = 31, KR_PER_SET = 16, KR_MAX = KR_SETS * KR_PER_SET;
export const krSet = u => Math.ceil(u / KR_PER_SET);
export const krCage = u => (u - 1) % KR_PER_SET + 1;
export const krLabel = u => `Unit ${u} · Set ${krSet(u)} cage ${krCage(u)}`;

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

/* Opens the picker. Resolves with the chosen unit number, or null if closed. */
export function pickKR(C, opts = {}) {
  const live = opts.live || krLive();
  const n0 = n => (+n || 0).toLocaleString();
  return new Promise(resolve => {
    let set = opts.current ? krSet(opts.current) : 0, done = false;
    const finish = v => { if (done) return; done = true; C.closeSheet(); resolve(v); };
    const back = document.getElementById('sheetBackdrop');
    const oldBack = back.onclick;
    back.onclick = () => { back.onclick = oldBack; finish(null); };

    function setsHtml() {
      const ids = Array.from({ length: KR_SETS }, (_, i) => i + 1);
      const rows = []; for (let i = 0; i < ids.length; i += 5) rows.push(ids.slice(i, i + 5).reverse());
      const tile = s => {
        let n = 0; for (let c = 1; c <= KR_PER_SET; c++) if (live[(s - 1) * KR_PER_SET + c] > 0) n++;
        return `<button class="kp-set ${n ? 'live' : ''}" data-set="${s}"><b>${s}</b><small>${n ? n + ' stocked' : 'empty'}</small></button>`;
      };
      return `<h3>Kolam Korea · Pilih set</h3>
        <div class="ocean">Open ocean</div>
        <div class="kp-sets">${rows.map(r => Array(5 - r.length).fill('<span></span>').join('') + r.map(tile).join('')).join('')}</div>
        <div class="mycages">Malaysian cages →</div>`;
    }
    function cagesHtml() {
      const first = (set - 1) * KR_PER_SET;
      let h = '';
      for (let c = 1; c <= KR_PER_SET; c++) {
        const u = first + c, lv = live[u] || 0;
        h += `<button class="kp-cage ${lv ? 'live' : ''} ${u === opts.current ? 'on' : ''}" data-u="${u}">
          <b>${u}</b><small>${lv ? n0(lv) + ' live' : 'cage ' + c}</small></button>`;
      }
      return `<h3>Set ${set} · Pilih unit</h3>
        <p class="muted small" style="margin:-6px 0 10px">Unit ${first + 1}–${first + KR_PER_SET}. Shaded = ada abalone.</p>
        <div class="kp-cages">${h}</div>
        <button class="btn secondary" data-back style="margin-top:12px">← Tukar set</button>`;
    }
    function paint() {
      C.openSheet(set ? cagesHtml() : setsHtml());
      document.getElementById('sheet').onclick = e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.set) { set = +b.dataset.set; paint(); }
        else if (b.dataset.u) { back.onclick = oldBack; finish(+b.dataset.u); }
        else if ('back' in b.dataset) { set = 0; paint(); }
      };
    }
    paint();
  });
}
