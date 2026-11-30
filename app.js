const $ = (selector) => document.querySelector(selector);
const esc = (str) => String(str).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[c]));
const fmt = (num) => (Math.round(num * 100) / 100).toFixed(2) + ' ₼';
const pad = (n) => String(n).padStart(2, '0');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

const MONTHS = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'İyun', 'İyul', 'Avqust', 'Sentyabr', 'Oktyabr', 'Noyabr', 'Dekabr'];
const DEFAULT_CATS = ['Kommunal', 'Kredit/borc', 'Ərzaq', 'Nəqliyyat', 'Təhsil', 'Əyləncə', 'Digər'];
const DEFAULT_INCS = ['Maaş', 'Əlavə iş', 'Digər'];
const STORAGE_PREFIX = 'budce_defteri_v1_';

const now = new Date();
const state = {
  ym: now.getFullYear() + '-' + pad(now.getMonth() + 1),
  tab: 'ops',
  settings: null,
  monthData: null
};

// Tema tənzimləməsi
const savedTheme = localStorage.getItem(STORAGE_PREFIX + 'theme');
if (savedTheme) document.documentElement.dataset.theme = savedTheme;

function toggleTheme() {
  const root = document.documentElement;
  const isDark = root.dataset.theme
    ? root.dataset.theme === 'dark'
    : matchMedia('(prefers-color-scheme: dark)').matches;
  root.dataset.theme = isDark ? 'light' : 'dark';
  localStorage.setItem(STORAGE_PREFIX + 'theme', root.dataset.theme);
}

// Lokal yaddaş funksiyaları
function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + 'settings');
    state.settings = raw ? JSON.parse(raw) : {};
  } catch (e) {
    state.settings = {};
  }
  state.settings.cats = state.settings.cats || [...DEFAULT_CATS];
  state.settings.incs = state.settings.incs || [...DEFAULT_INCS];
  state.settings.rec = state.settings.rec || [];
  state.settings.lot = state.settings.lot || [];
  state.settings.lot.forEach((x) => { x.ppl = x.ppl || []; });
  state.settings.limit = state.settings.limit || 0;
}

function saveSettings() {
  localStorage.setItem(STORAGE_PREFIX + 'settings', JSON.stringify(state.settings));
}

function loadMonth() {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + 'm_' + state.ym);
    state.monthData = raw ? JSON.parse(raw) : {};
  } catch (e) {
    state.monthData = {};
  }
  state.monthData.tx = state.monthData.tx || [];
  state.monthData.paid = state.monthData.paid || {};
  state.monthData.lot = state.monthData.lot || {};
}

function saveMonth() {
  localStorage.setItem(STORAGE_PREFIX + 'm_' + state.ym, JSON.stringify(state.monthData));
}

// Hesablamalar
function calculateStats() {
  const m = state.monthData;
  const res = { inc: 0, exp: 0, pend: 0, cats: {} };
  const addCat = (c, v) => { res.cats[c] = (res.cats[c] || 0) + v; };

  m.tx.forEach((t) => {
    if (t.type === 'inc') {
      res.inc += t.amt;
    } else {
      res.exp += t.amt;
      addCat(t.cat, t.amt);
    }
  });

  state.settings.rec.forEach((x) => {
    const paidAmt = m.paid[x.id];
    if (paidAmt != null) {
      res.exp += paidAmt;
      addCat(x.cat, paidAmt);
    } else {
      res.pend += x.amt;
    }
  });

  state.settings.lot.forEach((x) => {
    const l = m.lot[x.id] || {};
    if (l.paid) {
      res.exp += x.amt;
      addCat('Lotereya', x.amt);
    } else {
      res.pend += x.amt;
    }
    if (l.win) res.inc += l.win;
  });

  res.left = res.inc - res.exp;
  res.net = res.left - res.pend;
  return res;
}

function getDaysInMonth() {
  const [y, mo] = state.ym.split('-').map(Number);
  return new Date(y, mo, 0).getDate();
}

function getDefaultDate() {
  const currentYm = now.getFullYear() + '-' + pad(now.getMonth() + 1);
  return state.ym === currentYm ? state.ym + '-' + pad(now.getDate()) : state.ym + '-01';
}

// UI Render
function render() {
  const stats = calculateStats();
  const [y, mo] = state.ym.split('-').map(Number);
  const valClass = (n) => (n < 0 ? 'neg' : 'pos');

  let html = `
    <header>
      <h1>Büdcə Dəftəri</h1>
      <button data-action="theme" title="Temanı dəyiş">🌓</button>
    </header>
    <div class="row" style="justify-content:space-between;margin-bottom:12px">
      <button data-action="prev-month">‹ Əvvəlki</button>
      <b>${MONTHS[mo - 1]} ${y}</b>
      <button data-action="next-month">Növbəti ›</button>
    </div>
    <div class="cards">
      <div class="card"><small>Gəlir</small><b class="pos">${fmt(stats.inc)}</b></div>
      <div class="card"><small>Ödənilmiş xərc</small><b class="neg">${fmt(stats.exp)}</b></div>
      <div class="card"><small>Qalan pul</small><b class="${valClass(stats.left)}">${fmt(stats.left)}</b></div>
      <div class="card"><small>Hələ ödənməli</small><b class="wr">${fmt(stats.pend)}</b></div>
      <div class="card"><small>Real xalis qalıq</small><b class="${valClass(stats.net)}">${fmt(stats.net)}</b></div>
    </div>
    ${renderLimitBar(stats)}
  `;

  const tabs = [
    ['ops', 'Əməliyyatlar'],
    ['plan', 'Planlı ödənişlər'],
    ['lot', 'Lotereya'],
    ['rep', 'Hesabat'],
    ['set', 'Ayarlar']
  ];

  html += '<nav>' + tabs.map((t) =>
    `<button data-action="tab" data-val="${t[0]}" class="${state.tab === t[0] ? 'active' : ''}">${t[1]}</button>`
  ).join('') + '</nav>';

  const views = {
    ops: renderOps,
    plan: renderPlan,
    lot: renderLot,
    rep: () => renderReport(stats),
    set: renderSettings
  };

  html += views[state.tab]();

  const focusedId = document.activeElement && document.activeElement.id;
  $('#app').innerHTML = html;
  if (focusedId && $('#' + focusedId)) $('#' + focusedId).focus();
}

function renderCategorySelect(id, list) {
  return `
    <select id="${id}" data-action="cat-change">
      ${list.map((c) => `<option>${esc(c)}</option>`).join('')}
      <option value="__new">➕ Yeni əlavə et…</option>
    </select>
  `;
}

function renderLimitBar(stats) {
  const limit = state.settings.limit;
  if (!limit) return '';
  const used = stats.exp + stats.pend;
  const pct = (used / limit) * 100;
  const color = pct > 100 ? 'var(--bad)' : pct > 80 ? 'var(--warn)' : 'var(--ok)';

  return `
    <div class="box">
      <div class="row" style="justify-content:space-between">
        <span>Aylıq büdcə limiti</span>
        <b>${fmt(used)} / ${fmt(limit)}</b>
      </div>
      <div style="height:8px;border-radius:4px;background:var(--bd);margin:6px 0">
        <div style="height:8px;border-radius:4px;width:${Math.min(100, pct)}%;background:${color}"></div>
      </div>
      ${pct > 100
        ? `<small class="neg">Limit ${fmt(used - limit)} aşılıb</small>`
        : `<small>Qalan limit: ${fmt(limit - used)}</small>`}
    </div>
  `;
}

function renderOps() {
  let html = `
    <div class="box">
      <h3>Yeni əməliyyat</h3>
      <div class="row">
        <select id="tx-type" data-action="type-change">
          <option value="exp">Xərc</option>
          <option value="inc">Gəlir</option>
        </select>
        <input id="tx-amt" type="number" min="0" step="0.01" placeholder="Məbləğ ₼">
        <input id="tx-date" type="date" value="${getDefaultDate()}" min="${state.ym}-01" max="${state.ym}-${getDaysInMonth()}">
        <span id="cat-wrap">${renderCategorySelect('tx-cat', state.settings.cats)}</span>
        <input id="new-cat" placeholder="Yeni kateqoriya" style="display:none;width:140px">
        <input id="tx-note" placeholder="Qeyd (istəyə görə)">
        <button class="primary" data-action="add-tx">Əlavə et</button>
      </div>
    </div>
    <div class="box">
      <h3>Bu ayın qeydləri</h3>
  `;

  const list = [...state.monthData.tx].sort((a, b) => b.date.localeCompare(a.date));
  html += list.length
    ? list.map((t) => `
        <div class="item">
          <div class="grow">
            <b>${esc(t.cat)}</b>
            <small>${esc(t.date)}${t.note ? ' · ' + esc(t.note) : ''}</small>
          </div>
          <b class="${t.type === 'inc' ? 'pos' : 'neg'}">${t.type === 'inc' ? '+' : '−'}${fmt(t.amt)}</b>
          <button class="danger" data-action="del-tx" data-val="${t.id}">✕</button>
        </div>
      `).join('')
    : '<div class="empty">Bu ay hələ qeyd yoxdur.</div>';

  return html + '</div>';
}

function renderPlan() {
  const isCurrentMonth = state.ym === now.getFullYear() + '-' + pad(now.getMonth() + 1);
  let html = `
    <div class="box">
      <h3>Təkrarlanan ödəniş əlavə et</h3>
      <div class="row">
        <input id="plan-name" placeholder="Ad (məs. İşıq)">
        <input id="plan-amt" type="number" min="0" step="0.01" placeholder="Məbləğ ₼">
        <input id="plan-day" type="number" min="1" max="31" placeholder="Ayın günü" style="width:110px">
        <span id="cat-wrap">${renderCategorySelect('tx-cat', state.settings.cats)}</span>
        <input id="new-cat" placeholder="Yeni kateqoriya" style="display:none;width:140px">
        <button class="primary" data-action="add-rec">Əlavə et</button>
      </div>
    </div>
    <div class="box">
      <h3>Bu ayın ödənişləri</h3>
  `;

  const list = [...state.settings.rec].sort((a, b) => a.day - b.day);
  html += list.length
    ? list.map((x) => {
        const paid = state.monthData.paid[x.id];
        const day = Math.min(x.day, getDaysInMonth());
        let status = '';
        if (paid != null) {
          status = '<small class="pos">ödənildi</small>';
        } else if (isCurrentMonth) {
          const diff = day - now.getDate();
          status = diff < 0
            ? `<small class="neg">${-diff} gün gecikib</small>`
            : diff === 0
              ? '<small class="wr">bu gün</small>'
              : `<small class="wr">${diff} gün qalıb</small>`;
        }

        return `
          <div class="item">
            <input type="checkbox" data-action="toggle-paid" data-val="${x.id}" ${paid != null ? 'checked' : ''}>
            <div class="grow">
              <b>${esc(x.name)}</b> <small>${day}-ci gün · ${esc(x.cat)}</small><br>${status}
            </div>
            <b>${fmt(x.amt)}</b>
            <button class="danger" data-action="del-rec" data-val="${x.id}">✕</button>
          </div>
        `;
      }).join('')
    : '<div class="empty">Hələ planlı ödəniş yoxdur.</div>';

  return html + '</div>';
}

function renderLot() {
  let html = `
    <div class="box">
      <h3>Aylıq lotereya oyunu əlavə et</h3>
      <div class="row">
        <input id="lot-name" placeholder="Oyunun adı">
        <input id="lot-amt" type="number" min="0" step="0.01" placeholder="Aylıq pay ₼">
        <button class="primary" data-action="add-lot">Əlavə et</button>
      </div>
    </div>
    <div class="box">
      <h3>Bu ay</h3>
  `;

  html += state.settings.lot.length
    ? state.settings.lot.map((x) => {
        const l = state.monthData.lot[x.id] || {};
        const pp = l.pp || {};
        const totalPpl = x.ppl.length;
        const paidCount = x.ppl.filter((p) => pp[p]).length;

        const participantsHtml = `
          <div style="flex-basis:100%;padding-left:28px">
            <small>İştirakçılar: ${paidCount}/${totalPpl} ödəyib${totalPpl ? ' · yığılan ' + fmt(paidCount * x.amt) : ''}</small>
            ${x.ppl.map((p) => `
              <div class="row">
                <label>
                  <input type="checkbox" data-action="toggle-pp" data-val="${x.id}" data-person="${esc(p)}" ${pp[p] ? 'checked' : ''}>
                  ${esc(p)}
                </label>
                <button class="danger" data-action="del-pp" data-val="${x.id}" data-person="${esc(p)}">✕</button>
              </div>
            `).join('')}
            <div class="row" style="margin-top:4px">
              <input id="pp-input-${x.id}" placeholder="Yeni iştirakçı" style="width:150px">
              <button data-action="add-pp" data-val="${x.id}">+</button>
            </div>
          </div>
        `;

        return `
          <div class="item">
            <input type="checkbox" data-action="toggle-lot-paid" data-val="${x.id}" ${l.paid ? 'checked' : ''}>
            <div class="grow">
              <b>${esc(x.name)}</b> <small>pay: ${fmt(x.amt)} · ${l.paid ? 'ödənildi' : 'ödənilməyib'}</small>
            </div>
            <input type="number" min="0" step="0.01" placeholder="Qazanc ₼" value="${l.win || ''}" data-action="lot-win" data-val="${x.id}">
            <button class="danger" data-action="del-lot" data-val="${x.id}">✕</button>
            ${participantsHtml}
          </div>
        `;
      }).join('')
    : '<div class="empty">Hələ oyun yoxdur.</div>';

  return html + '<small style="color:var(--mut)">Ödənilən pay xərcə, yazdığınız qazanc gəlirə əlavə olunur.</small></div>';
}

function renderReport(stats) {
  const entries = Object.entries(stats.cats).sort((a, b) => b[1] - a[1]);
  const maxVal = entries.length ? entries[0][1] : 1;

  return `
    <div class="box">
      <h3>Xərclər kateqoriyalar üzrə</h3>
      ${entries.length
        ? entries.map(([cat, val]) => `
            <div style="margin-bottom:10px">
              <div class="row" style="justify-content:space-between">
                <span>${esc(cat)}</span>
                <b>${fmt(val)}</b>
              </div>
              <div class="bar" style="width:${Math.max(2, (val / maxVal) * 100)}%"></div>
            </div>
          `).join('')
        : '<div class="empty">Məlumat yoxdur.</div>'}
    </div>
  `;
}

function renderSettings() {
  const renderChips = (list, type) => list.length
    ? list.map((c) => `
        <span class="chip">
          ${esc(c)}
          <button class="danger" data-action="del-cat" data-val="${type}" data-person="${esc(c)}">✕</button>
        </span>
      `).join('')
    : '<small>Siyahı boşdur</small>';

  return `
    <div class="box">
      <h3>Aylıq büdcə limiti</h3>
      <div class="row">
        <input id="limit-input" type="number" min="0" step="1" value="${state.settings.limit || ''}" placeholder="Limit ₼ (0 = yoxdur)">
        <button class="primary" data-action="save-limit">Saxla</button>
      </div>
    </div>
    <div class="box">
      <h3>Xərc kateqoriyaları</h3>
      ${renderChips(state.settings.cats, 'exp')}<br>
      <small style="color:var(--mut)">Silinən kateqoriya köhnə qeydlərə təsir etmir. Yenisini Əməliyyatlar bölməsində əlavə edirsiniz.</small>
    </div>
    <div class="box">
      <h3>Gəlir növləri</h3>
      ${renderChips(state.settings.incs, 'inc')}
    </div>
    <div class="box">
      <h3>Hesabat və Ehtiyat Nüsxə</h3>
      <div class="row">
        <button class="primary" data-action="export-xlsx">Bu ayı Excel-ə yüklə</button>
        <button data-action="backup-json">Ehtiyat nüsxə yüklə (JSON)</button>
        <label style="cursor:pointer;border:1px solid var(--bd);border-radius:8px;padding:8px 12px;background:var(--card)">
          Nüsxəni bərpa et
          <input type="file" accept=".json" data-action="restore-json" style="display:none">
        </label>
      </div>
    </div>
  `;
}

// Excel və JSON funksiyaları
function exportExcel() {
  if (typeof XLSX === 'undefined') {
    alert('Excel kitabxanası yüklənmədi. İnternet bağlantısını yoxlayın.');
    return;
  }

  const stats = calculateStats();
  const m = state.monthData;

  const ops = [['Tarix', 'Növ', 'Kateqoriya', 'Məbləğ', 'Qeyd']].concat(
    [...m.tx].sort((a, b) => a.date.localeCompare(b.date)).map((t) => [
      t.date, t.type === 'inc' ? 'Gəlir' : 'Xərc', t.cat, t.amt, t.note || ''
    ])
  );

  const plan = [['Ad', 'Gün', 'Kateqoriya', 'Məbləğ', 'Status']].concat(
    state.settings.rec.map((x) => [
      x.name, x.day, x.cat, x.amt, m.paid[x.id] != null ? 'Ödənilib' : 'Gözləyir'
    ])
  );

  const lot = [['Oyun', 'Aylıq pay', 'Mən ödədim', 'Qazanc', 'Ödəyən iştirakçı', 'İştirakçı sayı']].concat(
    state.settings.lot.map((x) => {
      const l = m.lot[x.id] || {};
      return [x.name, x.amt, l.paid ? 'Bəli' : 'Xeyr', l.win || 0, x.ppl.filter((p) => (l.pp || {})[p]).length, x.ppl.length];
    })
  );

  const summary = [
    ['Göstərici', 'Məbləğ'],
    ['Gəlir', stats.inc],
    ['Ödənilmiş xərc', stats.exp],
    ['Qalan pul', stats.left],
    ['Hələ ödənməli', stats.pend],
    ['Real xalis qalıq', stats.net]
  ];

  const wb = XLSX.utils.book_new();
  [['Xülasə', summary], ['Əməliyyatlar', ops], ['Planlı ödənişlər', plan], ['Lotereya', lot]].forEach(([name, data]) => {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(data), name);
  });

  XLSX.writeFile(wb, `budce-${state.ym}.xlsx`);
}

function backupData() {
  const data = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith(STORAGE_PREFIX)) {
      data[key] = localStorage.getItem(key);
    }
  }
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `budce-yedek-${now.toISOString().slice(0, 10)}.json`;
  a.click();
}

function resolveCategory() {
  const sel = $('#tx-cat');
  if (sel.value === '__new') {
    const name = $('#new-cat').value.trim();
    if (!name) return null;
    const targetList = ($('#tx-type') && $('#tx-type').value === 'inc') ? state.settings.incs : state.settings.cats;
    if (!targetList.includes(name)) {
      targetList.push(name);
      saveSettings();
    }
    return name;
  }
  return sel.value;
}

// Event Listeners
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || el.tagName === 'SELECT' || el.type === 'checkbox' || el.type === 'number' || el.type === 'file') return;

  const action = el.dataset.action;
  const val = el.dataset.val;

  if (action === 'theme') return toggleTheme();
  if (action === 'export-xlsx') return exportExcel();
  if (action === 'backup-json') return backupData();

  if (action === 'save-limit') {
    state.settings.limit = Math.max(0, parseFloat($('#limit-input').value) || 0);
    saveSettings();
    return render();
  }

  if (action === 'del-cat') {
    const list = val === 'inc' ? state.settings.incs : state.settings.cats;
    const idx = list.indexOf(el.dataset.person);
    if (idx > -1) list.splice(idx, 1);
    saveSettings();
    return render();
  }

  if (action === 'add-pp') {
    const game = state.settings.lot.find((z) => z.id === val);
    const name = $('#pp-input-' + val).value.trim();
    if (name && !game.ppl.includes(name)) {
      game.ppl.push(name);
      saveSettings();
    }
    return render();
  }

  if (action === 'del-pp') {
    const game = state.settings.lot.find((z) => z.id === val);
    game.ppl = game.ppl.filter((p) => p !== el.dataset.person);
    saveSettings();
    return render();
  }

  if (action === 'tab') {
    state.tab = val;
    return render();
  }

  if (action === 'prev-month' || action === 'next-month') {
    let [y, m] = state.ym.split('-').map(Number);
    m += action === 'next-month' ? 1 : -1;
    if (m < 1) { m = 12; y--; }
    if (m > 12) { m = 1; y++; }
    state.ym = y + '-' + pad(m);
    loadMonth();
    return render();
  }

  if (action === 'add-tx') {
    const amt = parseFloat($('#tx-amt').value);
    if (!(amt > 0)) return;
    const cat = resolveCategory();
    if (!cat) return;

    state.monthData.tx.push({
      id: uid(),
      type: $('#tx-type').value,
      amt,
      date: $('#tx-date').value || getDefaultDate(),
      cat,
      note: $('#tx-note').value.trim()
    });
    saveMonth();
    return render();
  }

  if (action === 'del-tx') {
    state.monthData.tx = state.monthData.tx.filter((t) => t.id !== val);
    saveMonth();
    return render();
  }

  if (action === 'add-rec') {
    const name = $('#plan-name').value.trim();
    const amt = parseFloat($('#plan-amt').value);
    const day = parseInt($('#plan-day').value, 10);
    if (!name || !(amt > 0) || !(day >= 1 && day <= 31)) return;
    const cat = resolveCategory();
    if (!cat) return;

    state.settings.rec.push({ id: uid(), name, amt, day, cat });
    saveSettings();
    return render();
  }

  if (action === 'del-rec') {
    state.settings.rec = state.settings.rec.filter((x) => x.id !== val);
    saveSettings();
    return render();
  }

  if (action === 'add-lot') {
    const name = $('#lot-name').value.trim();
    const amt = parseFloat($('#lot-amt').value);
    if (!name || !(amt > 0)) return;
    state.settings.lot.push({ id: uid(), name, amt, ppl: [] });
    saveSettings();
    return render();
  }

  if (action === 'del-lot') {
    state.settings.lot = state.settings.lot.filter((x) => x.id !== val);
    saveSettings();
    return render();
  }
});

document.addEventListener('change', (e) => {
  const target = e.target;
  const action = target.dataset.action;
  const val = target.dataset.val;
  if (!action) return;

  if (action === 'cat-change') {
    $('#new-cat').style.display = target.value === '__new' ? '' : 'none';
    return;
  }

  if (action === 'type-change') {
    const list = target.value === 'inc' ? state.settings.incs : state.settings.cats;
    $('#cat-wrap').innerHTML = renderCategorySelect('tx-cat', list);
    $('#new-cat').style.display = 'none';
    return;
  }

  if (action === 'toggle-pp') {
    const l = state.monthData.lot[val] = state.monthData.lot[val] || {};
    l.pp = l.pp || {};
    if (target.checked) l.pp[target.dataset.person] = true;
    else delete l.pp[target.dataset.person];
    saveMonth();
    return render();
  }

  if (action === 'toggle-paid') {
    const rec = state.settings.rec.find((r) => r.id === val);
    if (target.checked) state.monthData.paid[val] = rec.amt;
    else delete state.monthData.paid[val];
    saveMonth();
    return render();
  }

  if (action === 'toggle-lot-paid') {
    state.monthData.lot[val] = Object.assign(state.monthData.lot[val] || {}, { paid: target.checked });
    saveMonth();
    return render();
  }

  if (action === 'lot-win') {
    state.monthData.lot[val] = Object.assign(state.monthData.lot[val] || {}, { win: Math.max(0, parseFloat(target.value) || 0) });
    saveMonth();
    return render();
  }

  if (action === 'restore-json') {
    const file = target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        Object.keys(parsed).forEach((k) => {
          if (k.startsWith(STORAGE_PREFIX)) localStorage.setItem(k, parsed[k]);
        });
        loadSettings();
        loadMonth();
        render();
        alert('Məlumatlar uğurla bərpa edildi!');
      } catch (err) {
        alert('Fayl formatı yanlışdır.');
      }
    };
    reader.readAsText(file);
  }
});

// Başlat
loadSettings();
loadMonth();
render();