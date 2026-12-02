/* Prospecção de Sites — tela principal */
const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = (u) => /^https?:\/\//i.test(String(u || '')) ? String(u) : '';

let CONFIG = null;
let PAGE = 1;
let STATS = null;
const LEVEL = { alta: 'Alta', media: 'Média', baixa: 'Baixa' };

async function api(url, opts = {}) {
  const res = await fetch(url, {
    ...opts,
    headers: opts.body ? { 'Content-Type': 'application/json' } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined
  });
  if (res.status === 401) { window.location.href = '/login'; throw new Error('Faça login.'); }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Erro ${res.status}`);
  return json;
}

function formatPhone(d) {
  if (!d) return '';
  return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
}
const photoUrl = (name, w = 400) => `/api/photo?name=${encodeURIComponent(name)}&w=${w}`;
const segLabel = (id) => CONFIG.segments.find(s => s.id === id)?.label || id;
const stars = (r) => r ? `★ ${Number(r).toFixed(1).replace('.', ',')}` : 'sem nota';
const instaSearch = (l) => `https://www.google.com/search?q=${encodeURIComponent(`site:instagram.com "${l.name}" ${l.city || ''}`)}`;
const when = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const activeTab = () => document.querySelector('.tab.active')?.dataset.tab;

// ─── Abas ─────────────────────────────────────────────────────────────────────
document.querySelectorAll('.tab').forEach(t => t.addEventListener('click', () => {
  document.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x === t));
  document.querySelectorAll('.panel').forEach(p => p.classList.toggle('active', p.id === `tab-${t.dataset.tab}`));
  if (t.dataset.tab === 'empresas') loadLeads();
  else if (t.dataset.tab === 'whatsapp') { loadAutosend(); if (fonteAtual() === 'voz') loadVoices(); }
  else updatePlan();
}));

$('#btn-logout').addEventListener('click', async () => { await api('/api/logout', { method: 'POST' }); window.location.href = '/login'; });

// ─── Empresas ─────────────────────────────────────────────────────────────────
const FILTERS = ['q', 'segment', 'state', 'city', 'site', 'rating', 'status', 'sort'];
const CHECKS = ['complaints', 'mobile', 'photos'];

function currentQuery() {
  const p = new URLSearchParams();
  for (const f of FILTERS) {
    const v = $(`#f-${f}`).value;
    if (!v) continue;
    if (f === 'rating') { const [kind, n] = v.split(':'); p.set(kind === 'max' ? 'maxRating' : 'minRating', n); }
    else p.set(f, v);
  }
  for (const c of CHECKS) if ($(`#f-${c}`).checked) p.set(c, '1');
  return p;
}

function renderKpis(s) {
  const k = (label, value, cls = '') => `<div class="kpi ${cls}"><small>${esc(label)}</small><strong>${esc(value)}</strong></div>`;
  $('#kpis').innerHTML = [
    k('Empresas', s.total),
    k('Sem site próprio', s.noSite, 'good'),
    ...CONFIG.segments.map(seg => k(seg.label, s.bySegment[seg.id] || 0)),
    k('Com celular', s.mobile),
    k('Com fotos', s.withPhotos),
    k('Mensagem enviada', s.byStatus?.contatado || 0),
    k('Responderam', s.byStatus?.respondeu || 0, 'good')
  ].join('');
  setWaiting(s.byStatus?.respondeu || 0);
}

/** Número de empresas que responderam e esperam você, na aba do WhatsApp. */
function setWaiting(n) {
  const b = $('#wa-badge');
  b.hidden = !n;
  b.textContent = n;
  b.title = `${n} empresa(s) responderam e esperam você`;
}

function fillStateCity(s) {
  const st = $('#f-state'), ct = $('#f-city');
  const curS = st.value, curC = ct.value;
  const ufs = Object.keys(s.byState).sort();
  st.innerHTML = '<option value="">Todos os estados</option>' + ufs.map(uf => `<option value="${esc(uf)}">${esc(uf)} (${s.byState[uf]})</option>`).join('');
  st.value = ufs.includes(curS) ? curS : '';
  const list = st.value ? (s.cities[st.value] || []) : [...new Set(Object.values(s.cities).flat())].sort();
  ct.innerHTML = '<option value="">Todas as cidades</option>' + list.map(c => `<option>${esc(c)}</option>`).join('');
  ct.value = list.includes(curC) ? curC : '';
}

function card(l) {
  const site = l.intel.site;
  const img = l.photo
    ? `<img loading="lazy" src="${photoUrl(l.photo)}" alt="Foto de ${esc(l.name)}">`
    : `<div class="no-photo">${esc(segLabel(l.segment))}</div>`;
  const wa = l.mobile ? `<a class="btn btn-wa btn-sm" target="_blank" rel="noopener" data-wa-open="${esc(l.id)}" href="https://wa.me/55${esc(l.phone)}">WhatsApp</a>` : '';
  return `<article class="emp" data-id="${esc(l.id)}">
    <div class="emp-photo">${img}${l.photoCount > 1 ? `<span class="photo-count">${l.photoCount} fotos</span>` : ''}</div>
    <div class="emp-body">
      <div class="emp-tags">
        <span class="tag seg-${esc(l.segment)}">${esc(segLabel(l.segment))}</span>
        <span class="tag site-${esc(site.kind)}">${esc(site.label)}</span>
        <span class="tag lvl-${esc(l.intel.level)}">Prioridade ${LEVEL[l.intel.level]}</span>
        ${l.complaintCount ? `<span class="tag complaint">${l.complaintCount} reclamaç${l.complaintCount > 1 ? 'ões' : 'ão'}</span>` : ''}
        ${l.status !== 'novo' ? `<span class="tag st-${esc(l.status)}">${esc(CONFIG.statuses[l.status] || l.status)}</span>` : ''}
      </div>
      <h3 class="emp-name">${esc(l.name)}</h3>
      <div class="emp-meta">${esc([l.bairro, l.city, l.uf].filter(Boolean).join(' · '))}</div>
      <div class="emp-meta"><span class="rating">${stars(l.rating)}</span> ${l.ratingCount ? `(${l.ratingCount} avaliações)` : ''} ${l.priceLevel ? `· ${esc(l.priceLevel)}` : ''}</div>
      <div class="emp-meta phone">${l.phone ? esc(formatPhone(l.phone)) + (l.mobile ? ' <span class="badge">celular</span>' : '') : '<span class="muted">sem telefone</span>'}</div>
      ${l.lastReply ? `<div class="emp-reply${l.status === 'sem_interesse' ? ' neg' : ''}"><strong>Respondeu:</strong> ${esc(l.lastReply.text) || '<em>(mídia ou mensagem sem texto)</em>'}</div>` : ''}
      ${l.notes ? `<div class="emp-notes">${esc(l.notes)}</div>` : ''}
      <div class="emp-actions">
        <button class="btn btn-primary btn-sm" data-open="${esc(l.id)}">Ver tudo</button>
        ${wa}
        ${safeUrl(l.mapsUrl) ? `<a class="btn btn-ghost btn-sm" target="_blank" rel="noopener" href="${esc(l.mapsUrl)}">Maps</a>` : ''}
        ${safeUrl(l.instagram) ? `<a class="btn btn-ghost btn-sm" target="_blank" rel="noopener" href="${esc(l.instagram)}">Instagram</a>` : ''}
      </div>
    </div>
  </article>`;
}

async function loadLeads() {
  const q = currentQuery();
  q.set('page', PAGE);
  $('#btn-csv').href = `/api/leads.csv?${currentQuery()}`;
  let data;
  try { data = await api(`/api/leads?${q}`); } catch (e) { $('#lead-list').innerHTML = `<p class="error">${esc(e.message)}</p>`; return; }
  STATS = data.stats;
  renderKpis(data.stats);
  fillStateCity(data.stats);
  $('#list-count').textContent = `${data.total} empresa(s) encontradas com esses filtros.`;
  $('#lead-list').innerHTML = data.items.length ? data.items.map(card).join('')
    : `<div class="empty card"><h3>Nenhuma empresa aqui ainda</h3><p class="muted">Vá em <strong>Buscar no Google</strong>, escolha os nichos e as cidades e clique em Buscar.</p></div>`;
  const pages = Math.ceil(data.total / data.pageSize);
  $('#pager').innerHTML = pages > 1
    ? `<button class="btn btn-ghost btn-sm" ${PAGE <= 1 ? 'disabled' : ''} data-page="${PAGE - 1}">‹ Anterior</button>
       <span class="muted">Página ${PAGE} de ${pages}</span>
       <button class="btn btn-ghost btn-sm" ${PAGE >= pages ? 'disabled' : ''} data-page="${PAGE + 1}">Próxima ›</button>`
    : '';
}

let typing;
for (const f of FILTERS) {
  $(`#f-${f}`).addEventListener(f === 'q' ? 'input' : 'change', () => {
    clearTimeout(typing);
    typing = setTimeout(() => { PAGE = 1; loadLeads(); }, f === 'q' ? 300 : 0);
  });
}
$('#f-state').addEventListener('change', () => { $('#f-city').value = ''; });
for (const c of CHECKS) $(`#f-${c}`).addEventListener('change', () => { PAGE = 1; loadLeads(); });

// Atalho: sem site + nota baixa + reclamações (quem mais precisa melhorar a imagem)
function setFilters(values) {
  for (const f of FILTERS) $(`#f-${f}`).value = values[f] ?? (f === 'site' ? 'sem' : f === 'sort' ? 'prioridade' : '');
  for (const c of CHECKS) $(`#f-${c}`).checked = Boolean(values[c]);
  PAGE = 1;
  loadLeads();
}
$('#preset-bad').addEventListener('click', () => setFilters({
  site: 'sem', rating: 'max:4.3', complaints: true, sort: 'nota_baixa', segment: $('#f-segment').value, state: $('#f-state').value, city: $('#f-city').value
}));
$('#preset-clear').addEventListener('click', () => setFilters({}));
$('#pager').addEventListener('click', (e) => {
  const b = e.target.closest('[data-page]');
  if (b) { PAGE = Number(b.dataset.page); loadLeads(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
});
$('#lead-list').addEventListener('click', (e) => {
  const b = e.target.closest('[data-open]');
  if (b) openDetail(b.dataset.open);
  else if (e.target.closest('.emp-photo')) openDetail(e.target.closest('.emp').dataset.id);
});

// ─── Ficha completa ───────────────────────────────────────────────────────────
let CURRENT = null;

function yesNo(list) {
  if (!list || !list.length) return '<span class="muted">Não informado pelo Google</span>';
  return `<div class="flags">${list.map(x => `<span class="flag ${x.value ? 'yes' : 'no'}">${x.value ? '✓' : '✕'} ${esc(x.label)}</span>`).join('')}</div>`;
}

function section(title, body) { return `<section class="d-sec"><h3>${esc(title)}</h3>${body}</section>`; }

function renderDetail(l) {
  CURRENT = l;
  $('#d-name').textContent = l.name;
  $('#d-sub').textContent = [segLabel(l.segment), l.category !== segLabel(l.segment) ? l.category : '', [l.city, l.uf].filter(Boolean).join(' - ')].filter(Boolean).join(' · ');
  const i = l.intel;
  const photos = l.photos || [];
  const gallery = photos.length
    ? `<div class="gallery">${photos.map((p, idx) => `<button class="thumb" data-photo="${idx}"><img loading="lazy" src="${photoUrl(p.name)}" alt="Foto ${idx + 1} de ${esc(l.name)}"></button>`).join('')}</div>
       <p class="muted small">Fotos do Google Maps. Clique para ampliar. Para usar no site do cliente, peça autorização ou use as fotos que ele mesmo enviar.</p>`
    : '<p class="muted">O Google não tem fotos desta empresa.</p>';
  // Para montar a prévia do site: fotos em boa qualidade + ficha em texto, num clique
  const kitBox = `<div class="actions kit">
      <a class="btn btn-primary btn-sm" href="/api/leads/${esc(encodeURIComponent(l.id))}/kit.zip" download>📥 Baixar ${photos.length ? 'fotos e dados' : 'dados'} para o site (.zip)</a>
      <button class="btn btn-ghost btn-sm" id="d-copy" type="button">📋 Copiar dados</button>
      <span class="muted small" id="d-copy-msg" aria-live="polite"></span>
    </div>`;

  const contact = `<dl class="info">
    <dt>Telefone</dt><dd>${l.phone ? `<strong>${esc(l.phoneFormatted)}</strong> ${l.mobile ? '<span class="badge">celular</span>' : '<span class="badge">fixo</span>'}` : '<span class="muted">não informado</span>'}</dd>
    ${l.phoneIntl ? `<dt>Internacional</dt><dd>${esc(l.phoneIntl)}</dd>` : ''}
    <dt>Site no Google</dt><dd>${safeUrl(l.website) ? `<a target="_blank" rel="noopener" href="${esc(l.website)}">${esc(l.website)}</a>` : '<span class="muted">nenhum</span>'} <span class="tag site-${esc(i.site.kind)}">${esc(i.site.label)}</span></dd>
    <dt>Instagram</dt><dd>${l.instagramFromGoogle
      ? `<a target="_blank" rel="noopener" href="${esc(l.instagramFromGoogle)}">${esc(l.instagramFromGoogle)}</a> <span class="muted small">(do Google)</span>`
      : `${safeUrl(l.instagram) ? `<a target="_blank" rel="noopener" href="${esc(l.instagram)}">${esc(l.instagram)}</a> <span class="muted small">(salvo por você)</span><br>` : ''}
        <div class="insta-edit">
          <input id="d-insta" placeholder="@perfil ou link do Instagram" value="${esc(l.instagramManual ? `@${l.instagramManual.split('/')[3]}` : '')}">
          <button class="btn btn-ghost btn-sm" id="d-insta-save">Salvar</button>
        </div>
        <a class="small" target="_blank" rel="noopener" href="${esc(instaSearch(l))}">Procurar no Google ›</a> <span class="muted small" id="d-insta-msg"></span>`}</dd>
  </dl>
  <div class="actions">
    ${l.mobile ? `<a class="btn btn-wa" target="_blank" rel="noopener" data-wa-open="${esc(l.id)}" href="https://wa.me/55${esc(l.phone)}">Abrir WhatsApp</a>` : ''}
    ${l.phone ? `<a class="btn btn-ghost" href="tel:+55${esc(l.phone)}">Ligar</a>` : ''}
    ${safeUrl(l.mapsUrl) ? `<a class="btn btn-ghost" target="_blank" rel="noopener" href="${esc(l.mapsUrl)}">Ver no Google Maps</a>` : ''}
  </div>`;

  const address = `<dl class="info">
    <dt>Endereço</dt><dd>${esc(l.address || '—')}</dd>
    ${l.bairro ? `<dt>Bairro</dt><dd>${esc(l.bairro)}</dd>` : ''}
    <dt>Cidade</dt><dd>${esc([l.city, l.stateName].filter(Boolean).join(' - ') || '—')}</dd>
    ${l.cep ? `<dt>CEP</dt><dd>${esc(l.cep)}</dd>` : ''}
    ${l.lat != null ? `<dt>Coordenadas</dt><dd>${esc(Number(l.lat).toFixed(6))}, ${esc(Number(l.lng).toFixed(6))}</dd>` : ''}
    ${l.plusCode ? `<dt>Plus Code</dt><dd>${esc(l.plusCode)}</dd>` : ''}
  </dl>`;

  const price = l.priceRange
    ? `R$ ${l.priceRange.start ?? '?'} a R$ ${l.priceRange.end ?? '?'} por pessoa`
    : (l.priceLevel || '');
  const google = `<dl class="info">
    <dt>Nota</dt><dd><span class="rating big">${stars(l.rating)}</span> ${l.ratingCount ? `de ${l.ratingCount} avaliações` : ''}</dd>
    ${l.category ? `<dt>Categoria</dt><dd>${esc(l.category)}</dd>` : ''}
    ${price ? `<dt>Preço</dt><dd>${esc(price)}</dd>` : ''}
    ${l.summary ? `<dt>Descrição</dt><dd>${esc(l.summary)}</dd>` : ''}
    <dt>Dados do Google de</dt><dd>${l.fetchedAt ? new Date(l.fetchedAt).toLocaleString('pt-BR') : '—'}</dd>
  </dl>`;

  const hours = l.hours && l.hours.length
    ? `<ul class="hours">${l.hours.map(h => `<li>${esc(h)}</li>`).join('')}</ul>`
    : '<p class="muted">Horário não informado no Google.</p>';

  const reviews = l.reviews && l.reviews.length
    ? [...l.reviews].sort((a, b) => Number(b.complaint) - Number(a.complaint)).map(r => `<blockquote class="review${r.complaint ? ' complaint' : ''}">
        <div><strong>${esc(r.author)}</strong> <span class="rating">${r.rating ? '★'.repeat(Math.round(r.rating)) : ''}</span> <span class="muted small">${esc(r.when)}</span>${r.complaint ? ' <span class="tag complaint">reclamação</span>' : ''}</div>
        <p>${esc(r.text) || '<span class="muted">(sem texto)</span>'}</p>
      </blockquote>`).join('') + '<p class="muted small">O Google mostra no máximo 5 avaliações por empresa (as mais relevantes), então pode haver outras reclamações no Google Maps. Use as boas como depoimentos no site e as reclamações como argumento na conversa.</p>'
    : '<p class="muted">Sem avaliações com texto.</p>';

  const via = { automatico: ' pelo envio automático', celular: ' pelo celular' };
  const history = [
    l.contactedAt ? `<p class="small">💬 Mensagem enviada em <strong>${esc(when(l.contactedAt))}</strong>${via[l.contactedVia] || ''}.</p>` : '',
    l.autoMessage ? `<details class="small"><summary>Ver a mensagem enviada</summary><div class="bubble">${esc(l.autoMessage)}</div></details>` : '',
    l.autoAudioText ? `<details class="small"><summary>Ver o que o áudio falou</summary><div class="bubble bubble-audio">🎤 ${esc(l.autoAudioText)}</div></details>` : '',
    l.lastReply ? `<p class="small">↩️ Respondeu em <strong>${esc(when(l.lastReply.at))}</strong>: “${esc(l.lastReply.text) || '(mídia ou mensagem sem texto)'}”</p>` : ''
  ].join('');
  const notes = `${history}<div class="row">
      <label>Status
        <select id="d-status">${Object.entries(CONFIG.statuses).map(([k, v]) => `<option value="${k}" ${k === l.status ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>
      </label>
    </div>
    <label class="block">Anotações<textarea id="d-notes" rows="3" placeholder="Ex.: falei com o dono, pediu proposta">${esc(l.notes)}</textarea></label>
    <label class="check d-autoskip"><input type="checkbox" id="d-autoskip" ${l.autoSkip ? 'checked' : ''}> Não enviar mensagem automática para esta empresa</label>
    <p class="muted small">Empresas com anotações, ou que você abriu no WhatsApp por aqui, também ficam fora do envio automático.</p>
    <div class="actions">
      <button class="btn btn-primary btn-sm" id="d-save">Salvar</button>
      <button class="btn btn-ghost btn-sm" id="d-refresh">Atualizar dados do Google</button>
      <button class="btn btn-ghost btn-sm danger" id="d-delete">Excluir empresa</button>
      <span class="muted small" id="d-msg"></span>
    </div>`;

  $('#d-body').innerHTML = `
    <div class="score">
      <div class="score-num lvl-${esc(i.level)}">${i.score}<small>pontos</small></div>
      <div><strong>Prioridade ${LEVEL[i.level]}</strong><div class="muted small">${esc(i.reasons.join(' · '))}</div></div>
    </div>
    ${section(`Fotos (${photos.length})`, gallery + kitBox)}
    <div class="d-cols">
      ${section('Contato', contact)}
      ${section('Endereço', address)}
    </div>
    <div class="d-cols">
      ${section('No Google', google)}
      ${section('Horário de funcionamento', hours)}
    </div>
    ${section('Serviços', yesNo(l.services))}
    <div class="d-cols">
      ${section('Formas de pagamento', yesNo(l.payment))}
      ${section('Estacionamento', yesNo(l.parking))}
    </div>
    ${section('Acessibilidade', yesNo(l.accessibility))}
    ${section(`Avaliações (${(l.reviews || []).length})${l.complaintCount ? ` · ${l.complaintCount} com reclamação` : ''}`, reviews)}
    ${section('Suas anotações', notes)}`;
}

async function openDetail(id) {
  try {
    renderDetail(await api(`/api/leads/${encodeURIComponent(id)}`));
    $('#detail').showModal();
    $('#d-body').scrollTop = 0;
  } catch (e) { alert(e.message); }
}

$('#d-close').addEventListener('click', () => $('#detail').close());
$('#detail').addEventListener('close', () => { loadLeads(); if (activeTab() === 'whatsapp') loadAutosend(); });

// Abriu o WhatsApp de uma empresa por aqui: ela sai do envio automático (para não receber duas mensagens)
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-wa-open]');
  if (a) fetch(`/api/leads/${encodeURIComponent(a.dataset.waOpen)}/whatsapp-aberto`, { method: 'POST', keepalive: true }).catch(() => {});
});
$('#d-body').addEventListener('click', async (e) => {
  const t = e.target.closest('button');
  if (!t || !CURRENT) return;
  const msg = (s) => { const m = $('#d-msg'); if (m) m.textContent = s; };
  if (t.dataset.photo) return openViewer(Number(t.dataset.photo));
  if (t.id === 'd-copy') {
    const out = $('#d-copy-msg');
    try {
      const res = await fetch(`/api/leads/${encodeURIComponent(CURRENT.id)}/dados.txt`);
      if (!res.ok) throw new Error(`Erro ${res.status}`);
      await navigator.clipboard.writeText(await res.text());
      out.textContent = 'Copiado ✓ É só colar na conversa.';
    } catch (err) { out.textContent = `Não deu para copiar (${err.message}). Use o botão de baixar.`; }
  }
  if (t.id === 'd-insta-save') {
    try {
      renderDetail(await api(`/api/leads/${CURRENT.id}`, { method: 'PATCH', body: { instagram: $('#d-insta').value } }));
      $('#d-insta-msg').textContent = 'Salvo ✓';
    } catch (err) { $('#d-insta-msg').textContent = err.message; }
  }
  if (t.id === 'd-save') {
    try {
      renderDetail(await api(`/api/leads/${CURRENT.id}`, { method: 'PATCH', body: { status: $('#d-status').value, notes: $('#d-notes').value, autoSkip: $('#d-autoskip').checked } }));
      msg('Salvo ✓');
    } catch (err) { msg(err.message); }
  }
  if (t.id === 'd-refresh') {
    t.disabled = true; msg('Buscando no Google...');
    try { renderDetail(await api(`/api/leads/${CURRENT.id}/refresh`, { method: 'POST' })); msg('Dados atualizados ✓'); }
    catch (err) { msg(err.message); t.disabled = false; }
  }
  if (t.id === 'd-delete') {
    if (!confirm(`Excluir "${CURRENT.name}" da lista?`)) return;
    try { await api(`/api/leads/${CURRENT.id}`, { method: 'DELETE' }); $('#detail').close(); }
    catch (err) { msg(err.message); }
  }
});

// Visualizador de fotos
let VIEW = 0;
function showPhoto() {
  const p = CURRENT.photos[VIEW];
  $('#viewer-img').src = photoUrl(p.name, 1200);
  $('#viewer-img').alt = `Foto ${VIEW + 1} de ${CURRENT.name}`;
  const authors = (p.authors || []).map(a => a.name).filter(Boolean).join(', ');
  $('#viewer-credit').textContent = `${VIEW + 1} de ${CURRENT.photos.length}${authors ? ` · Foto: ${authors}` : ''} · Google Maps`;
}
function openViewer(i) { VIEW = i; showPhoto(); $('#viewer').showModal(); }
$('#viewer-prev').addEventListener('click', () => { VIEW = (VIEW - 1 + CURRENT.photos.length) % CURRENT.photos.length; showPhoto(); });
$('#viewer-next').addEventListener('click', () => { VIEW = (VIEW + 1) % CURRENT.photos.length; showPhoto(); });
$('#viewer-close').addEventListener('click', () => $('#viewer').close());

// ─── Buscar no Google ─────────────────────────────────────────────────────────
function searchBody() {
  return {
    segments: [...document.querySelectorAll('#g-segments input:checked')].map(x => x.value),
    areas: $('#g-areas').value.split('\n').map(s => s.trim()).filter(Boolean),
    maxCalls: Number($('#g-max').value) || 30,
    onlyWithoutSite: $('#g-nosite').checked,
    redo: $('#g-redo').checked,
    minPopulation: Number($('#g-minpop').value) || 0
  };
}

let planTimer;
function updatePlan() {
  clearTimeout(planTimer);
  planTimer = setTimeout(async () => {
    const b = searchBody();
    if (!b.segments.length || !b.areas.length) { $('#g-plan').textContent = 'Escolha ao menos um nicho e uma cidade.'; return; }
    try {
      const p = await api('/api/google/plan', { method: 'POST', body: b });
      $('#g-plan').textContent = `${p.queries} busca(s) a fazer (${p.segments} nicho(s) × ${p.areas} lugar(es))` +
        (p.skippedRecent ? `, ${p.skippedRecent} já feita(s) nos últimos 30 dias` : '') +
        `. Cada busca usa de 1 a 3 consultas; esta rodada para em ${b.maxCalls} consultas.`;
    } catch (e) { $('#g-plan').textContent = e.message; }
  }, 250);
}

$('#g-segments').addEventListener('change', updatePlan);
$('#g-areas').addEventListener('input', updatePlan);
$('#g-max').addEventListener('input', updatePlan);
$('#g-redo').addEventListener('change', updatePlan);
$('#g-minpop').addEventListener('change', updatePlan);

$('#btn-fill-state').addEventListener('click', async () => {
  try {
    const d = await api(`/api/cities?uf=${encodeURIComponent($('#g-uf').value)}&min=${$('#g-minpop').value}`);
    const cur = $('#g-areas').value.split('\n').map(s => s.trim()).filter(Boolean);
    const add = d.cities.map(c => `${c.name}, ${d.uf}`).filter(c => !cur.includes(c));
    $('#g-areas').value = [...cur, ...add].join('\n');
    updatePlan();
  } catch (e) { alert(e.message); }
});

$('#btn-save-areas').addEventListener('click', async () => {
  await api('/api/settings', { method: 'PUT', body: { areas: $('#g-areas').value } });
  $('#btn-save-areas').textContent = 'Salvo ✓';
  setTimeout(() => { $('#btn-save-areas').textContent = 'Salvar lista de cidades'; }, 1500);
});

$('#btn-search').addEventListener('click', async () => {
  const btn = $('#btn-search'), out = $('#g-result');
  btn.disabled = true; btn.textContent = 'Buscando... (pode levar alguns minutos)';
  out.hidden = true;
  try {
    await api('/api/settings', { method: 'PUT', body: { areas: $('#g-areas').value } });
    const r = await api('/api/google/search', { method: 'POST', body: searchBody() });
    out.className = 'result ok';
    out.innerHTML = `<strong>${r.added} empresa(s) nova(s)</strong> sem site próprio, ${r.updated} atualizada(s).
      <div class="muted small">${r.calls} consulta(s) ao Google · ${r.queriesDone} busca(s) concluída(s) · ${r.withSite} ignorada(s) por já terem site · ${r.closed} fechada(s)</div>
      ${r.queriesLeft ? `<div class="small">Faltam ${r.queriesLeft} busca(s). Clique em <strong>Buscar</strong> de novo para continuar.</div>` : ''}
      ${r.errors.length ? `<div class="error small">${r.errors.map(esc).join('<br>')}</div>` : ''}
      <div class="actions"><button class="btn btn-primary btn-sm" id="go-list">Ver empresas</button></div>`;
  } catch (e) {
    out.className = 'result error';
    out.textContent = e.message;
  }
  out.hidden = false;
  btn.disabled = false; btn.textContent = 'Buscar';
  updatePlan();
});
$('#g-result').addEventListener('click', (e) => {
  if (e.target.id === 'go-list') document.querySelector('.tab[data-tab="empresas"]').click();
});

// ─── WhatsApp automático ──────────────────────────────────────────────────────
const WA_LABEL = { off: 'Desconectado', starting: 'Conectando...', qr: 'Aguardando a leitura do QR Code', connected: 'Conectado', reconnecting: 'Reconectando...', error: 'Erro' };
const DAY_LABEL = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const RESULT_LABEL = { enviada: 'Enviada', sem_whatsapp: 'Sem WhatsApp', erro: 'Erro', manual: 'Enviada pelo celular' };
const COM_LABEL = { 'texto+audio': 'texto e áudio', audio: 'só áudio' };
const fonteAtual = () => CONFIG?.settings?.audioFonte || 'gravacao';
/** O que cada formato faz, conforme a fonte do áudio (a sua gravação ou a voz do computador). */
function modeInfo(mode) {
  if (mode === 'texto') return 'Cada empresa recebe a mensagem de texto do nicho dela.';
  if (fonteAtual() === 'voz') {
    return mode === 'audio'
      ? 'Cada empresa recebe só um áudio com a voz do computador falando o nome dela. Se a voz falhar, a empresa volta para a fila.'
      : 'Cada empresa recebe um texto curto e, alguns segundos depois, um áudio com a voz do computador falando o nome dela. Se a voz falhar, vai a mensagem de texto completa.';
  }
  return mode === 'audio'
    ? 'Cada empresa recebe só a sua gravação. Como ela é a mesma para todas, o nome da empresa não aparece: "Texto curto e depois áudio" costuma funcionar melhor.'
    : 'Cada empresa recebe um texto curto com o nome dela e, alguns segundos depois, a sua gravação, como um áudio gravado na hora.';
}
let modeSaving = false;
let AS = null;            // última situação do envio automático
let asTimer = null;
let asFormDirty = false;  // não apaga as regras que você está editando
let limitsDirty = false;  // nem a quantidade que você está digitando

const show = (sel, visible) => { $(sel).hidden = !visible; };
function setBar(sel, value, max) { $(sel).style.width = `${Math.min(100, max ? Math.round((value / max) * 100) : 0)}%`; }
const checkedIn = (sel) => [...document.querySelectorAll(`${sel} input:checked`)].map(i => i.value);

function renderWhatsapp(wa) {
  const pill = $('#wa-pill');
  pill.textContent = WA_LABEL[wa.status] || wa.status;
  pill.className = `pill pill-${wa.status}`;
  show('#wa-connected', wa.status === 'connected');
  show('#wa-qr-box', wa.status === 'qr' && Boolean(wa.qrDataUrl));
  if (wa.qrDataUrl && $('#wa-qr').getAttribute('src') !== wa.qrDataUrl) $('#wa-qr').src = wa.qrDataUrl;
  $('#wa-number').textContent = wa.phone ? `${wa.phone}${wa.name ? ' · ' + wa.name : ''}` : '';
  $('#wa-since').textContent = wa.connectedAt ? `Conectado desde ${when(wa.connectedAt)}` : '';
  $('#wa-msg').textContent = wa.status === 'qr' ? 'O QR Code muda a cada poucos segundos; esta tela atualiza sozinha.' : (wa.lastError || '');
  show('#btn-wa-connect', ['off', 'error'].includes(wa.status));
  show('#btn-wa-newqr', ['qr', 'reconnecting', 'error'].includes(wa.status));
  show('#btn-wa-logout', ['connected', 'reconnecting'].includes(wa.status) || wa.hasSession);
}

function renderAutosendStatus(st) {
  $('#as-message').textContent = st.message;
  $('#as-status').className = `as-status st-${st.state}`;
  $('#as-hour').textContent = `${st.hourCount} / ${st.hourLimit}`;
  $('#as-day').textContent = `${st.dayCount} / ${st.dayLimit}`;
  $('#as-queue').textContent = st.queue;
  setBar('#as-hour-bar', st.hourCount, st.hourLimit);
  setBar('#as-day-bar', st.dayCount, st.dayLimit);
  const tg = $('#btn-as-toggle');
  tg.textContent = st.enabled ? 'Pausar envio' : 'Ligar envio automático';
  tg.className = st.enabled ? 'btn btn-ghost' : 'btn btn-primary';
  updateCountdown();
}

function updateCountdown() {
  const st = AS?.status;
  if (!st || !st.nextAt) { $('#as-next').textContent = ''; return; }
  const secs = Math.max(0, Math.round((new Date(st.nextAt).getTime() - Date.now()) / 1000));
  const m = Math.floor(secs / 60), s2 = secs % 60;
  $('#as-next').textContent = `Próximo envio em ${m ? m + ' min ' : ''}${s2} s`;
}
setInterval(updateCountdown, 1000);

/**
 * Intervalo médio real entre mensagens, em segundos: a hora dividida pelo máximo por hora, variando
 * 25% para mais ou para menos, mas nunca menos de 1 minuto (com 60 por hora, a média fica em ~64 s).
 */
function averageGapSeconds(h) {
  const a = 3600 / h;
  const u0 = 60 / a; // abaixo deste sorteio, vale o mínimo de 1 minuto
  if (u0 <= 0.75) return a;
  if (u0 >= 1.25) return 60;
  return (60 * (u0 - 0.75) + a * (1.25 ** 2 - u0 ** 2) / 2) / 0.5;
}

/** Explica o que a quantidade escolhida significa na prática (atualiza enquanto você digita). */
function renderLimitInfo() {
  const lim = AS?.limits;
  if (!lim) return;
  const h = Math.min(Math.max(Math.round(Number($('#as-hourly').value)) || 0, 0), lim.maxPerHour);
  const d = Math.min(Math.max(Math.round(Number($('#as-daily').value)) || 0, 0), lim.maxPerDay);
  if (!h || !d) { $('#as-limit-info').textContent = 'Escolha de 1 a 60 por hora e de 1 a 500 por dia.'; show('#as-limit-warn', false); return; }
  const gap = averageGapSeconds(h);
  const every = gap >= 120 ? `${Math.round(gap / 60)} minutos` : gap >= 75 ? `${Math.round(gap)} segundos` : '1 minuto';
  const [sh, sm] = ($('#as-start').value || '09:00').split(':').map(Number);
  const [eh, em] = ($('#as-end').value || '18:00').split(':').map(Number);
  const windowH = Math.max(0, (eh * 60 + em - (sh * 60 + sm)) / 60);
  const possible = Math.floor(Math.min(h, 3600 / gap) * windowH);
  const hora = (v) => { const [hh, mm] = v.split(':').map(Number); return mm ? `${hh}h${String(mm).padStart(2, '0')}` : `${hh}h`; };
  const range = `${hora($('#as-start').value || '09:00')} às ${hora($('#as-end').value || '18:00')}`;
  $('#as-limit-info').textContent = `Cerca de 1 mensagem a cada ${every} (os intervalos variam um pouco). ` +
    (d < possible ? `O envio para quando chegar em ${d} no dia (com esse ritmo, das ${range}, daria até ${possible}).`
      : d > possible ? `Das ${range}, nesse ritmo, dá para mandar no máximo ${possible} por dia: para chegar a ${d}, aumente o máximo por hora ou o horário de envio.`
        : `Das ${range}, dá exatamente ${d} por dia.`);
  const rec = lim.recommended;
  show('#as-limit-warn', h > rec.hour || d > rec.day);
  $('#as-limit-warn').textContent = `⚠️ Acima do recomendado para chip novo (até ${rec.hour} por hora e ${rec.day} por dia nas primeiras semanas). Quanto mais mensagens, maior o risco de o WhatsApp bloquear o número: aumente aos poucos, semana a semana.`;
}

function renderMode(cfg) {
  if (!modeSaving) $('#as-mode').value = cfg.mode || 'texto';
  $('#as-mode-info').textContent = modeInfo($('#as-mode').value);
}

function renderLimits(cfg) {
  renderMode(cfg);
  if (limitsDirty) return;
  $('#as-hourly').value = cfg.hourlyLimit;
  $('#as-daily').value = cfg.dailyLimit;
  renderLimitInfo();
}

function renderAutosendForm(cfg, available) {
  renderLimits(cfg);
  if (asFormDirty) return;
  $('#as-start').value = cfg.start;
  $('#as-end').value = cfg.end;
  $('#as-nosite').checked = cfg.onlyWithoutSite !== false;
  $('#as-cities').value = (cfg.cities || []).join('\n');
  $('#as-days').innerHTML = DAY_LABEL.map((d, i) => `<label class="chip"><input type="checkbox" value="${i}"${cfg.days.includes(i) ? ' checked' : ''}> ${d}</label>`).join('');
  $('#as-segments').innerHTML = CONFIG.segments.map(sg => `<label class="chip"><input type="checkbox" value="${esc(sg.id)}"${cfg.segments.includes(sg.id) ? ' checked' : ''}> ${esc(sg.label)} <span class="muted">· ${available.bySegment[sg.id] || 0}</span></label>`).join('');
  // Estados: os que têm empresas na fila (com a quantidade) + os já escolhidos
  const ufs = [...new Set([...Object.keys(available.byState), ...(cfg.states || [])])].sort();
  const nameOf = (uf) => CONFIG.states.find(x => x.uf === uf)?.name || uf;
  $('#as-states').innerHTML = ufs.length
    ? ufs.map(uf => `<label class="chip"><input type="checkbox" value="${esc(uf)}"${(cfg.states || []).includes(uf) ? ' checked' : ''}> ${esc(nameOf(uf))} <span class="muted">· ${available.byState[uf] || 0}</span></label>`).join('')
    : '<p class="muted small">Os estados aparecem aqui quando houver empresas que podem receber mensagem.</p>';
}

function renderNext(list, total) {
  $('#as-next-list').innerHTML = list.length
    ? `<ol class="next-list">${list.map(n => `
        <li>
          <div class="next-info">
            <strong>${esc(n.name)}</strong> <span class="tag seg-${esc(n.segment)}">${esc(segLabel(n.segment))}</span>
            <div class="muted small">${esc([n.city, n.uf].filter(Boolean).join(' - '))} · ${n.rating ? `${stars(n.rating)}${n.ratingCount ? ` (${n.ratingCount})` : ''}` : 'sem nota'} · ${n.score} pontos</div>
          </div>
          <span class="next-actions">
            <button class="btn btn-ghost btn-sm" data-ver="${esc(n.id)}">Ver</button>
            <button class="btn btn-ghost btn-sm" data-tirar="${esc(n.id)}">Tirar da fila</button>
          </span>
        </li>`).join('')}</ol>
      ${total > list.length ? `<p class="muted small">E mais ${total - list.length} empresa(s) na fila.</p>` : ''}`
    : '<p class="muted">Nenhuma empresa na fila com essas regras. Busque mais empresas em <strong>Buscar no Google</strong> ou mude as regras.</p>';
  const first = list[0];
  show('#as-first-msg-box', Boolean(first && (first.message || first.audioText)));
  show('#as-first-msg', Boolean(first && first.message));
  show('#as-first-audio', Boolean(first && first.audioText));
  if (first && first.message) $('#as-first-msg').textContent = first.message;
  if (first && first.audioText) $('#as-first-audio').textContent = `🎤 O áudio fala: ${first.audioText}`;
}

function renderAutosendLists(data) {
  $('#as-log').innerHTML = data.log.length ? data.log.map(e => `
    <tr><td>${esc(when(e.at))}</td><td>${esc(e.name)}<div class="muted small">${esc(formatPhone(e.phone))}</div></td>
    <td><span class="badge res-${esc(e.result)}">${esc(RESULT_LABEL[e.result] || e.result)}${COM_LABEL[e.com] ? ` · ${esc(COM_LABEL[e.com])}` : ''}</span>${e.error ? `<div class="muted small">${esc(e.error)}</div>` : ''}${e.aviso ? `<div class="muted small">⚠️ ${esc(e.aviso)}</div>` : ''}</td></tr>`).join('')
    : '<tr><td colspan="3" class="muted">Nenhum envio ainda.</td></tr>';
  $('#as-replies').innerHTML = data.replies.length ? data.replies.map(r => `
    <div class="reply${r.optOut ? ' optout' : ''}">
      <div class="reply-head"><strong>${esc(r.name)}</strong> <span class="muted small">${esc(when(r.at))}</span>
        ${r.optOut ? '<span class="badge res-erro">Não quer contato</span>' : '<span class="badge res-enviada">Respondeu</span>'}</div>
      <div class="reply-text">${esc(r.text) || '<em class="muted">(mídia ou mensagem sem texto)</em>'}</div>
      <div class="actions">
        <button class="btn btn-ghost btn-sm" data-ver="${esc(r.leadId)}">Ver empresa</button>
        <a class="btn btn-wa btn-sm" href="https://wa.me/55${esc(r.phone)}" target="_blank" rel="noopener noreferrer">Abrir conversa</a>
      </div>
    </div>`).join('') : '<p class="muted">Quando alguém responder, aparece aqui e sai da fila automática.</p>';
}

async function loadAutosend() {
  clearTimeout(asTimer);
  try {
    const data = await api('/api/autosend');
    AS = data;
    renderWhatsapp(data.whatsapp);
    renderAutosendStatus(data.status);
    renderAutosendForm(data.config, data.available);
    renderLimitInfo();
    renderNext(data.next, data.status.queue);
    renderAutosendLists(data);
    setWaiting(data.waiting);
  } catch (err) { /* tenta de novo */ }
  if (activeTab() === 'whatsapp') {
    const fast = AS && ['starting', 'qr', 'reconnecting'].includes(AS.whatsapp.status);
    asTimer = setTimeout(loadAutosend, fast ? 2000 : 5000);
  }
}

['#as-start', '#as-end', '#as-cities'].forEach(sel => $(sel).addEventListener('input', () => { asFormDirty = true; renderLimitInfo(); }));
['#as-hourly', '#as-daily'].forEach(sel => $(sel).addEventListener('input', () => { limitsDirty = true; renderLimitInfo(); }));

$('#btn-limits-save').addEventListener('click', async () => {
  const msg = $('#as-limits-msg');
  try {
    AS = await api('/api/autosend', { method: 'PUT', body: { hourlyLimit: Number($('#as-hourly').value), dailyLimit: Number($('#as-daily').value) } });
    limitsDirty = false;
    renderLimits(AS.config);
    renderAutosendStatus(AS.status);
    msg.textContent = `Salvo ✓ Máximo de ${AS.config.hourlyLimit} por hora e ${AS.config.dailyLimit} por dia.`;
    setTimeout(() => { msg.textContent = ''; }, 4000);
  } catch (err) { msg.textContent = err.message; }
});
['#as-days', '#as-states', '#as-segments', '#as-nosite'].forEach(sel => $(sel).addEventListener('change', () => { asFormDirty = true; }));

$('#btn-wa-connect').addEventListener('click', async () => {
  try { renderWhatsapp(await api('/api/whatsapp/connect', { method: 'POST', body: {} })); loadAutosend(); } catch (err) { alert(err.message); }
});
$('#btn-wa-newqr').addEventListener('click', async () => {
  try { renderWhatsapp(await api('/api/whatsapp/connect', { method: 'POST', body: { forceNew: true } })); loadAutosend(); } catch (err) { alert(err.message); }
});
$('#btn-wa-logout').addEventListener('click', async () => {
  if (!confirm('Desconectar este WhatsApp? O envio automático será pausado.')) return;
  try { renderWhatsapp(await api('/api/whatsapp/logout', { method: 'POST' })); loadAutosend(); } catch (err) { alert(err.message); }
});
$('#btn-as-toggle').addEventListener('click', async () => {
  const enable = !AS?.status?.enabled;
  try {
    AS = await api('/api/autosend', { method: 'PUT', body: { enabled: enable } });
    renderAutosendStatus(AS.status);
  } catch (err) { alert(err.message); }
});
$('#btn-as-save').addEventListener('click', async () => {
  try {
    AS = await api('/api/autosend', { method: 'PUT', body: {
      start: $('#as-start').value, end: $('#as-end').value,
      onlyWithoutSite: $('#as-nosite').checked, days: checkedIn('#as-days').map(Number), segments: checkedIn('#as-segments'),
      states: checkedIn('#as-states'), cities: $('#as-cities').value.split('\n').map(c => c.trim()).filter(Boolean)
    } });
    asFormDirty = false;
    renderAutosendForm(AS.config, AS.available);
    renderAutosendStatus(AS.status);
    renderNext(AS.next, AS.status.queue);
    $('#as-save-msg').textContent = 'Regras salvas ✓';
    setTimeout(() => { $('#as-save-msg').textContent = ''; }, 2500);
  } catch (err) { $('#as-save-msg').textContent = err.message; }
});

$('#tab-whatsapp').addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.ver) openDetail(b.dataset.ver);
  if (b.dataset.tirar) {
    b.disabled = true;
    try { await api(`/api/leads/${encodeURIComponent(b.dataset.tirar)}`, { method: 'PATCH', body: { autoSkip: true } }); loadAutosend(); }
    catch (err) { alert(err.message); b.disabled = false; }
  }
});

// Mensagens
function renderMessages() {
  const s = CONFIG.settings;
  $('#m-sender').value = s.senderName || '';
  $('#m-templates').innerHTML = CONFIG.segments.map(seg => `
    <div class="tpl">
      <div class="tpl-head">
        <strong>${esc(seg.label)}</strong>
        <span class="tpl-actions">
          <button class="btn btn-ghost btn-sm" type="button" data-exemplo="${esc(seg.id)}">Ver como fica</button>
          <button class="btn btn-ghost btn-sm" type="button" data-padrao="${esc(seg.id)}">Voltar ao texto padrão</button>
        </span>
      </div>
      <textarea rows="12" maxlength="2000" data-tpl="${esc(seg.id)}" aria-label="Mensagem para ${esc(seg.label)}">${esc(s.templates[seg.id] || '')}</textarea>
      <div class="tpl-preview" id="prev-${esc(seg.id)}" hidden></div>
    </div>`).join('');
}

async function showExample(seg) {
  const box = $(`#prev-${seg}`);
  box.hidden = false;
  box.innerHTML = '<p class="muted small">Montando o exemplo...</p>';
  try {
    const r = await api('/api/autosend/exemplo', { method: 'POST', body: { segment: seg, template: $(`[data-tpl="${seg}"]`).value, senderName: $('#m-sender').value } });
    const who = r.lead.example ? `uma empresa de exemplo (${esc(r.lead.name)}, nota ${esc(String(r.lead.rating).replace('.', ','))})` : `a próxima da fila: <strong>${esc(r.lead.name)}</strong>`;
    box.innerHTML = `
      ${r.unknown.length ? `<p class="error small">Variável desconhecida: {${esc(r.unknown[0])}}. Ela sairia com as chaves para o cliente.</p>` : ''}
      ${r.missingName ? '<p class="error small">Preencha "Seu nome": sem ele a mensagem sairia "Aqui é , da GBL".</p>' : ''}
      <p class="muted small">Exemplo com ${who}. ${r.versions > 1 ? `São ${r.versions} versões; cada envio sorteia uma.` : 'Só 1 versão: todas as mensagens vão sair iguais.'}</p>
      ${r.messages.map((m, i) => `${r.versions > 1 ? `<div class="muted small">Versão ${i + 1}</div>` : ''}<div class="bubble">${esc(m)}</div>`).join('')}`;
  } catch (err) { box.innerHTML = `<p class="error small">${esc(err.message)}</p>`; }
}

$('#m-templates').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.exemplo) showExample(b.dataset.exemplo);
  if (b.dataset.padrao) {
    if (!confirm('Trocar o texto desta mensagem pelo texto padrão?')) return;
    $(`[data-tpl="${b.dataset.padrao}"]`).value = CONFIG.defaultTemplates[b.dataset.padrao];
    showExample(b.dataset.padrao);
  }
});

$('#btn-save-msgs').addEventListener('click', async () => {
  const templates = {};
  document.querySelectorAll('#m-templates textarea').forEach(t => { templates[t.dataset.tpl] = t.value; });
  try {
    CONFIG.settings = await api('/api/settings', { method: 'PUT', body: { senderName: $('#m-sender').value, templates } });
    renderMessages();
    $('#m-save-msg').textContent = 'Mensagens salvas ✓';
    setTimeout(() => { $('#m-save-msg').textContent = ''; }, 2500);
    loadAutosend();
  } catch (err) { $('#m-save-msg').textContent = err.message; }
});

// Formato da primeira mensagem (salva na hora; com áudio, o servidor confere a voz se o envio estiver ligado)
$('#as-mode').addEventListener('change', async () => {
  const msg = $('#as-mode-msg');
  modeSaving = true;
  $('#as-mode-info').textContent = modeInfo($('#as-mode').value);
  try {
    AS = await api('/api/autosend', { method: 'PUT', body: { mode: $('#as-mode').value } });
    msg.textContent = 'Formato salvo ✓';
    renderNext(AS.next, AS.status.queue);
    renderAutosendStatus(AS.status);
  } catch (err) {
    msg.textContent = err.message;
    if (AS) $('#as-mode').value = AS.config.mode;
  } finally {
    modeSaving = false;
    setTimeout(() => { msg.textContent = ''; }, 6000);
  }
});

// ─── Áudio: a sua gravação ou a voz do computador ─────────────────────────────
let vozesCarregadas = false;

async function loadVoices() {
  if (vozesCarregadas) return;
  const sel = $('#v-voice');
  const err = $('#v-voices-msg');
  try {
    const r = await api('/api/voz/vozes');
    const atual = CONFIG.settings.voz?.voice || r.padrao;
    const nomes = r.vozes.map(v => v.name);
    sel.innerHTML = (nomes.includes(atual) ? '' : `<option value="${esc(atual)}">${esc(atual)}</option>`) +
      r.vozes.map(v => `<option value="${esc(v.name)}">${esc(v.label)}</option>`).join('');
    sel.value = atual;
    err.hidden = true;
    vozesCarregadas = true;
  } catch (e) {
    sel.innerHTML = `<option value="${esc(CONFIG.settings.voz?.voice || '')}">${esc(CONFIG.settings.voz?.voice || 'Voz padrão')}</option>`;
    err.textContent = `Não consegui carregar as vozes: ${e.message}`;
    err.hidden = false;
  }
}

function renderFonte(fonte = fonteAtual()) {
  document.querySelectorAll('input[name="audio-fonte"]').forEach(r => { r.checked = r.value === fonte; });
  document.querySelectorAll('#card-audio .so-voz').forEach(el => { el.hidden = fonte !== 'voz'; });
  document.querySelectorAll('#card-audio .so-gravacao').forEach(el => { el.hidden = fonte !== 'gravacao'; });
  $('#btn-save-audio').textContent = fonte === 'voz' ? 'Salvar textos e voz' : 'Salvar texto curto';
  $('#as-mode-info').textContent = modeInfo($('#as-mode').value);
}

function roteiro() {
  const nome = (CONFIG.settings.senderName || '').trim() || '[seu nome]';
  return `Oi, tudo bem? Aqui é ${nome}, da GBL. Eu crio sites para empresas, e vi que vocês ainda não têm um site próprio. ` +
    'Um site ajuda o cliente a encontrar vocês no Google, ver os serviços e chamar no WhatsApp com um clique. ' +
    'Se quiser, eu monto uma prévia do site de vocês, sem compromisso nenhum, para você ver como ficaria. ' +
    'Se tiver interesse, é só me responder aqui. E se não fizer sentido, me avisa que eu não mando mais mensagem, tá bom? Um abraço!';
}

let roteiroAberto = false;
function renderAudio() {
  const s = CONFIG.settings;
  renderFonte();
  $('#roteiro-texto').textContent = `🎤 ${roteiro()}`;
  // Na primeira vez (sem gravação ainda), o roteiro já aparece aberto
  if (!roteiroAberto) { roteiroAberto = true; $('.roteiro').open = !(s.gravacoes?.geral || []).length; }
  renderGravacoes();
  $('#voz-off').hidden = CONFIG.vozConfigured;
  $('#v-rate').value = String(s.voz?.rate || 1);
  $('#v-intro').value = s.audioIntro || '';
  $('#v-test-seg').innerHTML = CONFIG.segments.map(sg => `<option value="${esc(sg.id)}">${esc(sg.label)}</option>`).join('');
  $('#v-templates').innerHTML = CONFIG.segments.map(seg => `
    <div class="tpl">
      <div class="tpl-head">
        <strong>O que o áudio fala: ${esc(seg.label)}</strong>
        <span class="tpl-actions">
          <button class="btn btn-ghost btn-sm" type="button" data-ouvir="${esc(seg.id)}">▶ Ouvir exemplo</button>
          <button class="btn btn-ghost btn-sm" type="button" data-apadrao="${esc(seg.id)}">Voltar ao texto padrão</button>
        </span>
      </div>
      <textarea rows="6" maxlength="1200" data-atpl="${esc(seg.id)}" aria-label="O que o áudio fala para ${esc(seg.label)}">${esc(s.audioTemplates?.[seg.id] || '')}</textarea>
      <div class="tpl-preview" id="aprev-${esc(seg.id)}" hidden></div>
    </div>`).join('');
}

async function ouvirExemplo(seg) {
  const box = $(`#aprev-${seg}`);
  box.hidden = false;
  box.innerHTML = '<p class="muted small">Gerando o áudio com a voz do Google...</p>';
  try {
    const r = await api('/api/autosend/audio-exemplo', { method: 'POST', body: {
      segment: seg, script: $(`[data-atpl="${seg}"]`).value, senderName: $('#m-sender').value, voice: $('#v-voice').value, rate: Number($('#v-rate').value)
    } });
    const who = r.lead.example ? `uma empresa de exemplo (${esc(r.lead.name)})` : `a próxima da fila: <strong>${esc(r.lead.name)}</strong>`;
    box.innerHTML = `
      ${r.missingName ? '<p class="error small">Preencha "Seu nome" em Mensagens: sem ele o áudio fala "Meu nome é , sou da GBL".</p>' : ''}
      <p class="muted small">Exemplo com ${who}:</p>
      <audio controls src="data:audio/ogg;base64,${r.audioBase64}"></audio>
      <div class="bubble bubble-audio">🎤 ${esc(r.texto)}</div>`;
    const player = box.querySelector('audio');
    player.play().catch(() => {});
  } catch (err) { box.innerHTML = `<p class="error small">${esc(err.message)}</p>`; }
}

$('#v-templates').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.ouvir) ouvirExemplo(b.dataset.ouvir);
  if (b.dataset.apadrao) {
    if (!confirm('Trocar este texto pelo texto padrão?')) return;
    $(`[data-atpl="${b.dataset.apadrao}"]`).value = CONFIG.defaultAudioTemplates[b.dataset.apadrao];
  }
});
$('#v-intro-padrao').addEventListener('click', () => {
  if (confirm('Trocar o texto curto pelo texto padrão?')) $('#v-intro').value = CONFIG.defaultAudioIntro;
});

$('#btn-save-audio').addEventListener('click', async () => {
  const audioTemplates = {};
  document.querySelectorAll('#v-templates textarea').forEach(t => { audioTemplates[t.dataset.atpl] = t.value; });
  // Sem as vozes carregadas (como na sua gravação), não mexe na voz escolhida
  const voice = $('#v-voice').value;
  try {
    CONFIG.settings = await api('/api/settings', { method: 'PUT', body: {
      audioTemplates, audioIntro: $('#v-intro').value, ...(voice ? { voz: { voice, rate: Number($('#v-rate').value) } } : {})
    } });
    renderAudio();
    $('#v-save-msg').textContent = 'Salvo ✓';
    setTimeout(() => { $('#v-save-msg').textContent = ''; }, 2500);
    loadAutosend();
  } catch (err) { $('#v-save-msg').textContent = err.message; }
});

$('#btn-test-send').addEventListener('click', async () => {
  const out = $('#v-test-msg');
  const btn = $('#btn-test-send');
  btn.disabled = true;
  out.textContent = 'Enviando o teste...';
  try {
    const r = await api('/api/autosend/teste', { method: 'POST', body: { phone: $('#v-test-phone').value, segment: $('#v-test-seg').value, mode: $('#as-mode').value } });
    out.textContent = `Teste enviado ✓ (${r.foiAudio ? (r.texto ? 'texto e áudio' : 'só áudio') : 'só texto'}, com a empresa de exemplo "${r.empresa}"). Confira no seu WhatsApp.`;
  } catch (err) { out.textContent = err.message; }
  btn.disabled = false;
});

// ─── Gravações com a sua voz ──────────────────────────────────────────────────
const GRAV_MAX = 3;
const GRAV_LIMITE_S = 120;
let REC = null; // gravação em andamento ou esperando você ouvir e salvar: { espaco, recorder, stream, chunks, blob, url, ... }

const fmtSeg = (s) => { const t = Math.round(Number(s) || 0); return t < 60 ? `${t} s` : `${Math.floor(t / 60)} min ${String(t % 60).padStart(2, '0')} s`; };
const slotEl = (espaco) => document.querySelector(`#card-audio .grav[data-espaco="${espaco}"]`);

function slotHtml(espaco) {
  const lst = CONFIG.settings.gravacoes?.[espaco] || [];
  const cheio = lst.length >= GRAV_MAX;
  const geral = espaco === 'geral';
  const titulo = geral ? 'Gravação geral' : `Gravação para ${segLabel(espaco)}`;
  const sub = geral ? 'vale para todos os nichos' : '';
  return `
    <div class="grav" data-espaco="${esc(espaco)}">
      <div class="grav-head"><strong>${esc(titulo)}</strong> <span class="muted small">${esc(sub)}</span></div>
      ${lst.length ? `<ol class="grav-lista">${lst.map((g, i) => `
        <li>
          <span class="grav-nome">Versão ${i + 1} <span class="muted">· ${fmtSeg(g.seconds)}</span></span>
          <audio controls preload="metadata" src="/api/gravacoes/${esc(espaco)}/${esc(g.id)}.ogg" aria-label="${esc(titulo)}, versão ${i + 1}"></audio>
          <button class="btn btn-ghost btn-sm danger" type="button" data-apagar="${esc(g.id)}">Apagar</button>
        </li>`).join('')}</ol>`
        : `<p class="muted small grav-vazio">${geral ? 'Nenhuma gravação ainda. Grave a sua para usar os formatos com áudio.' : 'Sem gravação própria: as empresas deste nicho recebem a geral.'}</p>`}
      <div class="grav-acoes">
        <button class="btn btn-primary" type="button" data-gravar${cheio ? ' disabled' : ''}>● Gravar</button>
        <label class="btn btn-ghost file-btn${cheio ? ' is-disabled' : ''}">Enviar arquivo de áudio
          <input type="file" accept="audio/*,.ogg,.opus,.m4a,.mp3,.wav,.aac,.amr,.webm" data-arquivo${cheio ? ' disabled' : ''}></label>
      </div>
      ${cheio ? `<p class="muted small">Já tem ${GRAV_MAX} versões (o máximo): apague uma para gravar outra.</p>` : ''}
      <div class="grav-rec" hidden>
        <span class="rec-dot" aria-hidden="true"></span><span>Gravando</span> <strong class="rec-tempo">0:00</strong>
        <span class="grav-rec-acoes">
          <button class="btn btn-primary btn-sm" type="button" data-parar>■ Parar</button>
          <button class="btn btn-ghost btn-sm" type="button" data-descartar>Cancelar</button>
        </span>
      </div>
      <div class="grav-previa" hidden>
        <p class="small"><strong>Ouça antes de salvar:</strong></p>
        <audio controls aria-label="Gravação nova"></audio>
        <div class="actions">
          <button class="btn btn-primary" type="button" data-salvar>Salvar gravação</button>
          <button class="btn btn-ghost" type="button" data-gravar>Gravar de novo</button>
          <button class="btn btn-ghost" type="button" data-descartar>Descartar</button>
        </div>
      </div>
      <p class="small grav-msg" aria-live="polite"></p>
    </div>`;
}

/** Desenha os espaços de gravação (sem mexer no que está gravando ou esperando você salvar). */
function renderGravacoes() {
  const desenhar = (box, espacos) => {
    if (!box.children.length) { box.innerHTML = espacos.map(slotHtml).join(''); return; }
    espacos.forEach(e => { if (!(REC && REC.espaco === e)) renderSlot(e); });
  };
  desenhar($('#grav-geral'), ['geral']);
  desenhar($('#grav-nichos'), CONFIG.segments.map(sg => sg.id));
}

function renderSlot(espaco) {
  const el = slotEl(espaco);
  if (el) el.outerHTML = slotHtml(espaco);
}

function gravMsg(espaco, texto, erro = false) {
  const el = slotEl(espaco)?.querySelector('.grav-msg');
  if (!el) return;
  el.textContent = texto;
  el.classList.toggle('error', erro);
}

function tipoDeGravacao() {
  if (!window.MediaRecorder) return '';
  return ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm'].find(t => MediaRecorder.isTypeSupported?.(t)) || '';
}

function mostrar(espaco, parte) {
  const slot = slotEl(espaco);
  if (!slot) return;
  slot.querySelector('.grav-acoes').hidden = parte !== 'acoes';
  slot.querySelector('.grav-rec').hidden = parte !== 'gravando';
  slot.querySelector('.grav-previa').hidden = parte !== 'previa';
}

async function iniciarGravacao(espaco) {
  if (REC && REC.espaco !== espaco) {
    gravMsg(espaco, `Termine primeiro a outra gravação (${REC.espaco === 'geral' ? 'a geral' : segLabel(REC.espaco)}): salve ou descarte.`, true);
    return;
  }
  descartarGravacao();
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    gravMsg(espaco, 'Este navegador não grava áudio. Grave no celular (pelo gravador ou pelo próprio WhatsApp) e use "Enviar arquivo de áudio".', true);
    return;
  }
  gravMsg(espaco, 'Permita o uso do microfone, se o navegador perguntar.');
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch (e) {
    gravMsg(espaco, e.name === 'NotAllowedError' || e.name === 'SecurityError'
      ? 'O navegador não deixou usar o microfone. Clique no cadeado ao lado do endereço do site, permita o microfone e clique em "Gravar" de novo.'
      : e.name === 'NotFoundError' ? 'Nenhum microfone encontrado. Conecte um microfone ou grave no celular e use "Enviar arquivo de áudio".'
        : `Não consegui usar o microfone (${e.message || e.name}).`, true);
    return;
  }
  const tipo = tipoDeGravacao();
  let recorder;
  try {
    recorder = new MediaRecorder(stream, tipo ? { mimeType: tipo, audioBitsPerSecond: 64000 } : undefined);
  } catch (e) {
    stream.getTracks().forEach(t => t.stop());
    gravMsg(espaco, `Não consegui gravar neste navegador (${e.message}). Use "Enviar arquivo de áudio".`, true);
    return;
  }
  const rec = { espaco, recorder, stream, chunks: [], inicio: Date.now(), timer: null, blob: null, url: null };
  REC = rec;
  recorder.ondataavailable = (e) => { if (e.data && e.data.size) rec.chunks.push(e.data); };
  recorder.onstop = () => {
    clearInterval(rec.timer);
    rec.stream.getTracks().forEach(t => t.stop());
    if (REC !== rec) return; // descartada
    rec.blob = new Blob(rec.chunks, { type: recorder.mimeType || tipo || 'audio/webm' });
    rec.url = URL.createObjectURL(rec.blob);
    slotEl(espaco).querySelector('.grav-previa audio').src = rec.url;
    mostrar(espaco, 'previa');
    gravMsg(espaco, rec.autoParou ? 'Parei em 2 minutos, o máximo. Ouça e salve, ou grave de novo mais curto (o ideal é uns 30 segundos).' : '');
  };
  recorder.start(250);
  mostrar(espaco, 'gravando');
  gravMsg(espaco, 'Pode falar. Quando terminar, clique em "Parar".');
  const tempo = slotEl(espaco).querySelector('.rec-tempo');
  const passo = () => {
    const seg = Math.floor((Date.now() - rec.inicio) / 1000);
    tempo.textContent = `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')}`;
    if (seg >= GRAV_LIMITE_S && recorder.state === 'recording') { rec.autoParou = true; recorder.stop(); }
  };
  passo();
  rec.timer = setInterval(passo, 250);
}

function pararGravacao() {
  if (REC?.recorder.state === 'recording') REC.recorder.stop();
}

function descartarGravacao() {
  if (!REC) return;
  const rec = REC;
  REC = null;
  clearInterval(rec.timer);
  if (rec.recorder.state === 'recording') rec.recorder.stop();
  rec.stream.getTracks().forEach(t => t.stop());
  if (rec.url) URL.revokeObjectURL(rec.url);
  const audio = slotEl(rec.espaco)?.querySelector('.grav-previa audio');
  if (audio) { audio.pause(); audio.removeAttribute('src'); }
  mostrar(rec.espaco, 'acoes');
  gravMsg(rec.espaco, '');
}

/** Manda o áudio (gravado aqui ou um arquivo) para o servidor converter e guardar. */
async function enviarAudio(espaco, blob) {
  const slot = slotEl(espaco);
  const campos = [...slot.querySelectorAll('button, input')];
  const antes = campos.map(c => c.disabled);
  campos.forEach(c => { c.disabled = true; });
  gravMsg(espaco, 'Convertendo e conferindo o áudio...');
  try {
    const res = await fetch(`/api/gravacoes/${encodeURIComponent(espaco)}`, { method: 'POST', headers: { 'Content-Type': blob.type || 'application/octet-stream' }, body: blob });
    if (res.status === 401) { window.location.href = '/login'; return; }
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || `Erro ${res.status}`);
    if (REC && REC.espaco === espaco) descartarGravacao();
    CONFIG.settings.gravacoes = json.gravacoes;
    renderSlot(espaco);
    const nova = json.gravacoes[espaco][json.gravacoes[espaco].length - 1];
    gravMsg(espaco, `Gravação salva ✓ (${fmtSeg(nova.seconds)}, já sem o silêncio do começo e do fim). Agora mande um teste para o seu WhatsApp, aqui embaixo.`);
    loadAutosend();
  } catch (err) {
    campos.forEach((c, i) => { c.disabled = antes[i]; });
    gravMsg(espaco, err.message, true);
  }
}

$('#card-audio').addEventListener('click', async (e) => {
  const b = e.target.closest('.grav button');
  if (!b) return;
  const espaco = b.closest('.grav').dataset.espaco;
  if (b.hasAttribute('data-gravar')) iniciarGravacao(espaco);
  else if (b.hasAttribute('data-parar')) pararGravacao();
  else if (b.hasAttribute('data-descartar')) descartarGravacao();
  else if (b.hasAttribute('data-salvar') && REC?.blob) enviarAudio(espaco, REC.blob);
  else if (b.dataset.apagar) {
    if (!confirm('Apagar esta gravação?')) return;
    try {
      const r = await api(`/api/gravacoes/${encodeURIComponent(espaco)}/${encodeURIComponent(b.dataset.apagar)}`, { method: 'DELETE' });
      CONFIG.settings.gravacoes = r.gravacoes;
      if (!(REC && REC.espaco === espaco)) renderSlot(espaco);
      gravMsg(espaco, 'Gravação apagada.');
      loadAutosend();
    } catch (err) { gravMsg(espaco, err.message, true); }
  }
});

$('#card-audio').addEventListener('change', async (e) => {
  const inp = e.target.closest('input[data-arquivo]');
  if (inp) {
    const espaco = inp.closest('.grav').dataset.espaco;
    const f = inp.files && inp.files[0];
    inp.value = '';
    if (!f) return;
    if (REC && REC.espaco === espaco) descartarGravacao();
    if (f.size > 15 * 1024 * 1024) { gravMsg(espaco, 'Arquivo grande demais (máximo 15 MB). Envie um áudio menor, em mp3 ou m4a.', true); return; }
    enviarAudio(espaco, f);
    return;
  }
  if (e.target.name === 'audio-fonte') {
    const fonte = e.target.value;
    const msg = $('#fonte-msg');
    try {
      CONFIG.settings = await api('/api/settings', { method: 'PUT', body: { audioFonte: fonte } });
      renderFonte();
      msg.textContent = fonte === 'voz' ? 'Usando a voz do computador ✓' : 'Usando a sua gravação ✓';
      if (fonte === 'voz') loadVoices();
      loadAutosend();
    } catch (err) {
      msg.textContent = err.message;
      renderFonte();
    }
    setTimeout(() => { msg.textContent = ''; }, 4000);
  }
});

// ─── Início ───────────────────────────────────────────────────────────────────
(async function init() {
  CONFIG = await api('/api/config');
  $('#f-segment').innerHTML += CONFIG.segments.map(s => `<option value="${s.id}">${esc(s.label)}</option>`).join('');
  $('#f-status').innerHTML += Object.entries(CONFIG.statuses).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
  $('#g-segments').innerHTML = CONFIG.segments.map(s =>
    `<label class="chip"><input type="checkbox" value="${s.id}" checked> ${esc(s.label)} <span class="muted small">(${s.terms.map(esc).join(', ')})</span></label>`).join('');
  $('#g-areas').value = CONFIG.settings.areas.join('\n');
  $('#g-uf').innerHTML = CONFIG.states.map(s => `<option value="${s.uf}" ${s.uf === 'SC' ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
  $('#google-off').hidden = CONFIG.googleConfigured;
  renderMessages();
  renderAudio();
  loadLeads();
})();
