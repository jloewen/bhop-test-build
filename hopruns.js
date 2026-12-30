// The B-hop replays: runs without a mistake in them, on the levels where hopping is easiest and hardest. They are not raced against. HOPDATA (hopruns_d.js): [heading, [[level, [{ k: what it is best at, r: [samples, time, packed], h: hops, c: longest chain, v: top speed }]]]]
const HopRuns = (() => {
  function page(el, watch) {
    if (!HOPDATA.length) { el.textContent = 'No runs yet'; return; }
    el.innerHTML = HOPDATA.map(([name, L], g) => `<h3>${name}</h3><div class="hopl">${L.map(([id, R], l) => `<div><span>${Levels.list.find(d => d.id === id).name}</span>${R.map((q, n) => `<button data-at="${g},${l},${n}"><span>${q.k}<b>${q.r[1].toFixed(2)}</b></span><small>${q.h} hops, ${q.c} in a row</small></button>`).join('')}</div>`).join('')}</div>`).join('');
    el.onclick = e => { const b = e.target.closest('button'); if (!b) return; const [g, l, n] = b.dataset.at.split(',').map(Number), [id, R] = HOPDATA[g][1][l], d = Levels.list.find(q => q.id === id), r = Rivals.from(d, 0, R[n].r); watch({ ...r, lv: id, title: d.name, name: d.name + ', ' + R[n].k.toLowerCase(), secs: (r.n - 1) / r.hz, best: true }); };
  }
  document.head.insertAdjacentHTML('beforeend', '<style>#hopruns{max-width:1180px;margin:auto}#hopruns h3{margin:0 0 14px}#hopruns .hopl+h3{margin-top:30px}.hopl{display:grid;gap:10px}.hopl>div{display:grid;grid-template-columns:minmax(150px,.8fr) repeat(3,minmax(0,1fr));gap:10px;align-items:center;font-size:22px}.hopl button{display:grid;gap:6px;text-align:left;padding:11px 14px;margin:0;font-size:21px}.hopl button>span{display:flex;justify-content:space-between;gap:10px}.hopl b{font-weight:400;color:var(--gold)}.hopl small{font-size:17px;line-height:1.1;opacity:.85}@media(max-width:900px){.hopl>div{grid-template-columns:1fr}}</style>');
  return { page };
})();
