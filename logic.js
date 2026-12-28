let objects = [];
let countryNames = {};
let tagDescriptions = {};
let translate = {};
let filtered = [];
let page = 0;
const perPage = 60;
let sortBy = 'records-desc';
let query = '';
let activeTag = '';
let activeCountry = '';
let tagSort = false;

const gridEl = document.getElementById('grid');
const paginationEl = document.getElementById('pagination');
const statsEl = document.getElementById('stats');
const searchEl = document.getElementById('search');
const tagFilterEl = document.getElementById('tagFilter');
const countryFilterEl = document.getElementById('countryFilter');
const sortEl = document.getElementById('sortBy');
const tagSortEl = document.getElementById('tagSort');
const modalEl = document.getElementById('modal');

function loc(v) {
  if (v == null) return '';
  return String(v).replace(/\bUnknown\b/gi, 'Неизвестно');
}

function countryFlag(code) {
  if (!code || code.length !== 2) return '🏳️';
  const c = code.toUpperCase();
  return String.fromCodePoint(...[...c].map(ch => 0x1F1E6 + ch.charCodeAt(0) - 65));
}

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function norm(s) {
  return String(s == null ? '' : s).trim().toLowerCase();
}

function tr(key) { return loc(translate[key] || key); }

function cname(c) { return loc(countryNames[c] || c); }

function formatNum(n) {
  if (typeof n !== 'number') return String(n);
  if (n >= 1e9) return (n / 1e9).toFixed(1).replace('.0', '') + 'B';
  if (n >= 1e6) return (n / 1e6).toFixed(1).replace('.0', '') + 'M';
  if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace('.0', '') + 'K';
  return String(n);
}

function formatFull(n) {
  if (typeof n !== 'number') return String(n);
  return n.toLocaleString('ru-RU').replace(/\u00A0/g, ' ');
}

function totalRecords(o) {
  return Object.values(o.Data || {}).reduce((s, v) => s + (typeof v === 'number' ? v : 0), 0);
}

function allTagsOf(o) {
  return [...(o.MainTags || []), ...(o.IndexPrimaryTags || []), ...(o.IndexSecondaryTags || [])];
}

function recordsForTag(o, tag) {
  const tagName = norm(tr(tag));
  for (const [k, v] of Object.entries(o.Data || {})) {
    if (typeof v !== 'number') continue;
    if (k === tag || norm(k) === norm(tag) || norm(tr(k)) === tagName) {
      return { value: v, exact: true };
    }
  }
  return { value: totalRecords(o), exact: false };
}

function recordsMetric(o) {
  if (tagSort && activeTag) return recordsForTag(o, activeTag).value;
  return totalRecords(o);
}

function initFromData(data) {
  objects = Array.isArray(data.objects) ? data.objects : [];
  countryNames = data.countryNames || {};
  tagDescriptions = data.tagDescriptions || {};
  translate = data.translate || {};

  const tags = new Set();
  const countries = new Set();
  for (const o of objects) {
    allTagsOf(o).forEach(t => tags.add(t));
    (o.Countries || []).forEach(c => countries.add(c));
  }

  tagFilterEl.innerHTML = '<option value="">Все теги</option>';
  [...tags].sort((a, b) => tr(a).localeCompare(tr(b), 'ru')).forEach(t => {
    const opt = document.createElement('option');
    opt.value = t;
    opt.textContent = tr(t);
    tagFilterEl.appendChild(opt);
  });

  countryFilterEl.innerHTML = '<option value="">Все страны</option>';
  [...countries].sort((a, b) => cname(a).localeCompare(cname(b), 'ru')).forEach(c => {
    const opt = document.createElement('option');
    opt.value = c;
    opt.textContent = cname(c) + ' (' + c + ')';
    countryFilterEl.appendChild(opt);
  });

  applyFilters();
}

function applyFilters() {
  const q = query.trim().toLowerCase();
  if (tagSort && !activeTag) {
    filtered = [];
    page = 0;
    render();
    return;
  }
  filtered = objects.filter(o => {
    if (activeTag && !allTagsOf(o).includes(activeTag)) return false;
    if (activeCountry && !(o.Countries || []).includes(activeCountry)) return false;
    if (q) {
      const hay = (loc(o.Name) + ' ' + loc(o.Description)).toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  sortObjects();
  page = 0;
  render();
}

function sortObjects() {
  const num = v => (typeof v === 'number' ? v : parseInt(v, 10) || 0);
  const str = v => (typeof v === 'string' ? v : '');
  const cmp = {
    'records-desc': (a, b) => recordsMetric(b) - recordsMetric(a),
    'records-asc': (a, b) => recordsMetric(a) - recordsMetric(b),
    'name': (a, b) => loc(a.Name).localeCompare(loc(b.Name), 'ru'),
    'name-desc': (a, b) => loc(b.Name).localeCompare(loc(a.Name), 'ru'),
    'year-desc': (a, b) => num(b.Year) - num(a.Year),
    'year-asc': (a, b) => num(a.Year) - num(b.Year),
    'fields-desc': (a, b) => Object.keys(b.Data || {}).length - Object.keys(a.Data || {}).length,
    'fields-asc': (a, b) => Object.keys(a.Data || {}).length - Object.keys(b.Data || {}).length,
    'countries-desc': (a, b) => (b.Countries || []).length - (a.Countries || []).length,
    'countries-asc': (a, b) => (a.Countries || []).length - (b.Countries || []).length,
    'tags-desc': (a, b) => allTagsOf(b).length - allTagsOf(a).length,
    'tags-asc': (a, b) => allTagsOf(a).length - allTagsOf(b).length,
    'date-desc': (a, b) => str(b.Date).localeCompare(str(a.Date)),
    'date-asc': (a, b) => str(a.Date).localeCompare(str(b.Date)),
  }[sortBy];
  if (cmp) filtered.sort(cmp);
}

function tagTitle(key) {
  const t = tr(key);
  const d = tagDescriptions[key];
  return d ? loc(t + ' — ' + loc(d)) : t;
}

function buildCard(o) {
  const card = document.createElement('div');
  card.className = 'card';
  card.tabIndex = 0;
  card.setAttribute('role', 'button');

  const emoji = document.createElement('div');
  emoji.className = 'emoji';
  emoji.textContent = o.Emoji || '📄';

  const body = document.createElement('div');
  body.className = 'card-body';

  const title = document.createElement('div');
  title.className = 'card-title';
  title.textContent = loc(o.Name) || '—';
  title.title = loc(o.Name);
  body.appendChild(title);

  if (o.Description) {
    const desc = document.createElement('div');
    desc.className = 'card-desc';
    desc.textContent = loc(o.Description);
    desc.title = loc(o.Description);
    body.appendChild(desc);
  }

  const tagsWrap = document.createElement('div');
  tagsWrap.className = 'card-tags';
  (o.MainTags || []).forEach(t => {
    const s = document.createElement('span');
    s.className = 'tag';
    s.textContent = tr(t);
    s.title = tagTitle(t);
    tagsWrap.appendChild(s);
  });
  (o.IndexPrimaryTags || []).forEach(t => {
    const s = document.createElement('span');
    s.className = 'tag tag-primary';
    s.textContent = tr(t);
    s.title = tagTitle(t);
    tagsWrap.appendChild(s);
  });
  (o.IndexSecondaryTags || []).forEach(t => {
    const s = document.createElement('span');
    s.className = 'tag tag-secondary';
    s.textContent = tr(t);
    s.title = tagTitle(t);
    tagsWrap.appendChild(s);
  });
  if (tagsWrap.children.length) body.appendChild(tagsWrap);

  const meta = document.createElement('div');
  meta.className = 'card-meta';

  const countries = o.Countries || [];
  if (countries.length) {
    const wrap = document.createElement('span');
    wrap.className = 'meta-item';
    const show = countries.slice(0, 3);
    show.forEach(c => {
      const cs = document.createElement('span');
      cs.className = 'country';
      cs.title = cname(c);
      cs.textContent = countryFlag(c) + ' ' + cname(c);
      wrap.appendChild(cs);
    });
    if (countries.length > show.length) {
      const more = document.createElement('span');
      more.className = 'more';
      more.textContent = '+' + (countries.length - show.length);
      more.title = countries.slice(show.length).map(c => cname(c)).join(', ');
      wrap.appendChild(more);
    }
    meta.appendChild(wrap);
  }

  if (o.Year) {
    const y = document.createElement('span');
    y.className = 'meta-item';
    y.textContent = '📅 ' + loc(o.Year);
    meta.appendChild(y);
  }

  if (meta.children.length) body.appendChild(meta);

  const dataEntries = Object.entries(o.Data || {});
  if (dataEntries.length) {
    const dataWrap = document.createElement('div');
    dataWrap.className = 'card-data';
    dataEntries.slice(0, 4).forEach(([k, v]) => {
      const chip = document.createElement('span');
      chip.className = 'data-chip';
      chip.textContent = tr(k) + ' ' + formatNum(v);
      chip.title = (tr(k) !== k ? k + ' — ' : '') + formatFull(v) + ' записей';
      dataWrap.appendChild(chip);
    });
    if (dataEntries.length > 4) {
      const more = document.createElement('span');
      more.className = 'data-chip more';
      more.textContent = '+' + (dataEntries.length - 4);
      more.title = dataEntries.slice(4).map(([k, v]) => tr(k) + ': ' + formatFull(v)).join('\n');
      dataWrap.appendChild(more);
    }
    body.appendChild(dataWrap);
  }

  card.appendChild(emoji);
  card.appendChild(body);
  card.addEventListener('click', () => openModal(o));
  card.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openModal(o);
    }
  });
  return card;
}

function render() {
  const total = filtered.length;
  const pages = Math.max(1, Math.ceil(total / perPage));
  if (page >= pages) page = pages - 1;
  const start = page * perPage;
  const end = Math.min(start + perPage, total);

  gridEl.innerHTML = '';

  if (tagSort && !activeTag) {
    gridEl.innerHTML = '<div class="empty"><h3>Выберите тег</h3>Выберите тег в фильтре, чтобы увидеть источники и их сортировку по записям.</div>';
    statsEl.innerHTML = 'Режим по тегу: <b>тег не выбран</b>';
    paginationEl.innerHTML = '';
    return;
  }

  if (total === 0) {
    gridEl.innerHTML = '<div class="empty">Ничего не найдено. Попробуйте изменить фильтры.</div>';
    statsEl.innerHTML = 'Найдено: <b>0</b> из <b>' + objects.length + '</b>';
    paginationEl.innerHTML = '';
    return;
  }

  const frag = document.createDocumentFragment();
  for (let i = start; i < end; i++) {
    frag.appendChild(buildCard(filtered[i]));
  }
  gridEl.appendChild(frag);

  if (tagSort && activeTag) {
    let sum = 0;
    let exactCount = 0;
    filtered.forEach(o => {
      const r = recordsForTag(o, activeTag);
      sum += r.value;
      if (r.exact) exactCount++;
    });
    const note = exactCount === total
      ? 'по полю тега'
      : (exactCount === 0 ? 'общая сумма источников' : 'по полю тега — ' + exactCount + ' из ' + total + ', остальные общие');
    statsEl.innerHTML =
      'Тег «<b>' + escapeHtml(tr(activeTag)) + '</b>»: источников <b>' + formatFull(total) +
      '</b>, записей <b>' + formatFull(sum) + '</b> (' + note + ')';
  } else {
    statsEl.innerHTML = 'Показано <b>' + (start + 1) + '–' + end + '</b> из <b>' + total + '</b>' +
      (total !== objects.length ? ' (всего ' + objects.length + ')' : '');
  }

  renderPagination(pages);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderPagination(pages) {
  paginationEl.innerHTML = '';
  if (pages <= 1) return;

  const mkBtn = (label, p, active, disabled) => {
    const b = document.createElement('button');
    b.textContent = label;
    if (active) b.classList.add('active');
    if (disabled) b.disabled = true;
    b.addEventListener('click', () => { page = p; render(); });
    return b;
  };

  paginationEl.appendChild(mkBtn('«', Math.max(0, page - 1), false, page === 0));

  const set = new Set();
  for (let p = 0; p < Math.min(2, pages); p++) set.add(p);
  for (let p = page - 2; p <= page + 2; p++) if (p >= 0 && p < pages) set.add(p);
  for (let p = Math.max(0, pages - 2); p < pages; p++) set.add(p);
  const sorted = [...set].sort((a, b) => a - b);

  let last = -1;
  for (const p of sorted) {
    if (last !== -1 && p - last > 1) {
      const sp = document.createElement('span');
      sp.className = 'ellipsis';
      sp.textContent = '…';
      paginationEl.appendChild(sp);
    }
    paginationEl.appendChild(mkBtn(String(p + 1), p, p === page, false));
    last = p;
  }

  paginationEl.appendChild(mkBtn('»', Math.min(pages - 1, page + 1), false, page === pages - 1));
}

function openModal(o) {
  const dataEntries = Object.entries(o.Data || {});
  const totalRec = totalRecords(o);
  const allTags = [
    ...(o.MainTags || []).map(t => ({ t, cls: 'tag' })),
    ...(o.IndexPrimaryTags || []).map(t => ({ t, cls: 'tag tag-primary' })),
    ...(o.IndexSecondaryTags || []).map(t => ({ t, cls: 'tag tag-secondary' })),
  ];
  const countries = o.Countries || [];

  const dataHtml = dataEntries.length
    ? '<div class="data-table">' + dataEntries.map(([k, v]) =>
        '<div class="data-row">' +
          '<span class="key"><span>' + escapeHtml(tr(k)) + '</span>' +
            (tr(k) !== k ? '<span class="raw">' + escapeHtml(k) + '</span>' : '') +
          '</span>' +
          '<span class="val">' + formatFull(v) + '</span>' +
        '</div>'
      ).join('') + '</div>'
    : '<div class="no-fields">— нет полей —</div>';

  modalEl.innerHTML =
    '<div class="modal-content" role="dialog" aria-modal="true">' +
      '<button class="modal-close" type="button" aria-label="Закрыть">✕</button>' +
      '<div class="modal-header">' +
        '<div class="modal-emoji">' + escapeHtml(o.Emoji || '📄') + '</div>' +
        '<div style="min-width:0">' +
          '<h2>' + escapeHtml(loc(o.Name) || '—') + '</h2>' +
          '<p class="modal-desc">' + escapeHtml(loc(o.Description)) + '</p>' +
        '</div>' +
      '</div>' +
      '<div class="modal-meta">' +
        (o.Date ? '<div><strong>Дата</strong>' + escapeHtml(loc(o.Date)) + '</div>' : '') +
        (o.Year ? '<div><strong>Год</strong>' + escapeHtml(loc(o.Year)) + '</div>' : '') +
        (countries.length ? '<div><strong>Страны (' + countries.length + ')</strong>' + countries.map(c => countryFlag(c) + ' ' + escapeHtml(cname(c))).join(', ') + '</div>' : '') +
        (totalRec > 0 ? '<div><strong>Всего записей</strong>' + formatFull(totalRec) + '</div>' : '') +
      '</div>' +
      (allTags.length ? '<div class="modal-tags">' + allTags.map(({ t, cls }) => '<span class="' + cls + '" title="' + escapeHtml(tagTitle(t)) + '">' + escapeHtml(tr(t)) + '</span>').join('') + '</div>' : '') +
      '<div class="modal-data">' +
        '<h3>Поля данных <span class="count-badge">' + dataEntries.length + '</span></h3>' +
        dataHtml +
      '</div>' +
    '</div>';

  modalEl.classList.add('open');
  modalEl.querySelector('.modal-close').addEventListener('click', closeModal);
  modalEl.addEventListener('click', e => { if (e.target === modalEl) closeModal(); });
}

function closeModal() {
  modalEl.classList.remove('open');
  modalEl.innerHTML = '';
}

searchEl.addEventListener('input', () => { query = searchEl.value; applyFilters(); });
tagFilterEl.addEventListener('change', () => { activeTag = tagFilterEl.value; applyFilters(); });
countryFilterEl.addEventListener('change', () => { activeCountry = countryFilterEl.value; applyFilters(); });
sortEl.addEventListener('change', () => { sortBy = sortEl.value; applyFilters(); });
tagSortEl.addEventListener('change', () => { tagSort = tagSortEl.checked; applyFilters(); });

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeModal();
});

gridEl.innerHTML = Array(6).fill('<div class="skeleton"></div>').join('');
initFromData(window.LEAKOSINT_DATA);