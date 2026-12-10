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
  if (!res.ok) throw Object.assign(new Error(json.error || `Erro ${res.status}`), { status: res.status, data: json });
  return json;
}

function formatPhone(d) {
  if (!d) return '';
  return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
}
// Nichos antigos não são mais buscados, mas as empresas que tiveram contato continuam com o nome deles
const segLabel = (id) => [...CONFIG.segments, ...(CONFIG.segmentosAntigos || [])].find(s => s.id === id)?.label || id;
const stars = (r) => r ? `★ ${Number(r).toFixed(1).replace('.', ',')}` : 'sem nota';
const instaSearch = (l) => `https://www.google.com/search?q=${encodeURIComponent(`site:instagram.com "${l.name}" ${l.city || ''}`)}`;
const when = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const activeTab = () => document.querySelector('.tab.active')?.dataset.tab;

// ─── Abas ─────────────────────────────────────────────────────────────────────
document.querySelectorAll('.tab').forEach(t => t.addEventListener('click', () => {
  document.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x === t));
  document.querySelectorAll('.panel').forEach(p => p.classList.toggle('active', p.id === `tab-${t.dataset.tab}`));
  if (t.dataset.tab === 'empresas') loadLeads();
  else if (t.dataset.tab === 'whatsapp') { loadAutosend(); if (SUB === 'aprovar') loadAprovar(); }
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
    ...(CONFIG.segmentosAntigos || []).filter(seg => s.bySegment[seg.id]).map(seg => k(seg.label, s.bySegment[seg.id])),
    k('Com celular', s.mobile),
    k('Com fotos', s.withPhotos),
    k('Mensagem enviada', s.byStatus?.contatado || 0),
    k('Responderam', s.byStatus?.respondeu || 0, 'good')
  ].join('');
  setWaiting(s.byStatus?.respondeu || 0);
}

/** Número de empresas que responderam e esperam você, na aba do WhatsApp. */
function setWaiting(n) {
  for (const b of [$('#wa-badge'), $('#sub-badge')]) {
    b.hidden = !n;
    b.textContent = n;
    b.title = `${n} empresa(s) responderam e esperam você`;
  }
}

// ─── Abas do WhatsApp automático (Painel, Aprovar, Fila, Respostas, Histórico, Mensagens e IA, Regras) ───
const SUBS = ['painel', 'aprovar', 'fila', 'respostas', 'historico', 'mensagens', 'regras'];
let SUB = 'painel';
function abrirSub(sub) {
  const alvo = SUBS.includes(sub) ? sub : 'painel';
  SUB = alvo;
  document.querySelectorAll('.subtab').forEach(b => {
    const on = b.dataset.sub === alvo;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', String(on));
  });
  document.querySelectorAll('.subpanel').forEach(p => p.classList.toggle('active', p.dataset.sub === alvo));
  try { localStorage.setItem('wa-sub', alvo); } catch (e) { /* sem armazenamento: tudo bem */ }
  if (alvo === 'aprovar' && CONFIG && activeTab() === 'whatsapp') loadAprovar();
}
document.querySelectorAll('.subtab').forEach(b => b.addEventListener('click', () => { abrirSub(b.dataset.sub); window.scrollTo({ top: 0 }); }));
abrirSub((() => { try { return localStorage.getItem('wa-sub'); } catch (e) { return null; } })());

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
  // As fotos do Google não ficam guardadas (regra do Google): a lista mostra só quantas a empresa tem
  const img = `<div class="no-photo">${esc(segLabel(l.segment))}</div>`;
  const wa = l.mobile ? `<a class="btn btn-wa btn-sm" target="_blank" rel="noopener" data-wa-open="${esc(l.id)}" href="https://wa.me/55${esc(l.phone)}">WhatsApp</a>` : '';
  return `<article class="emp" data-id="${esc(l.id)}">
    <div class="emp-photo">${img}${l.photoCount ? `<span class="photo-count">${l.photoCount >= 10 ? '10+' : l.photoCount} foto${l.photoCount > 1 ? 's' : ''} no Google</span>` : ''}</div>
    <div class="emp-body">
      <div class="emp-tags">
        <span class="tag seg-${esc(l.segment)}">${esc(segLabel(l.segment))}</span>
        <span class="tag site-${esc(site.kind)}">${esc(site.label)}</span>
        <span class="tag lvl-${esc(l.intel.level)}">Prioridade ${LEVEL[l.intel.level]}</span>
        ${l.complaintCount ? `<span class="tag complaint">${l.complaintCount} reclamaç${l.complaintCount > 1 ? 'ões' : 'ão'}</span>` : ''}
        ${l.status !== 'novo' ? `<span class="tag st-${esc(l.status)}">${esc(CONFIG.statuses[l.status] || l.status)}</span>` : ''}
        ${l.previaAberturas ? `<span class="tag previa-aberta">👀 Abriu a prévia${l.previaAberturas > 1 ? ` (${l.previaAberturas}x)` : ''}</span>` : ''}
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

// ─── Site da empresa (montado pela IA): situação, notas, capturas e estratégia ──
const nota = (n) => (n == null ? '—' : String(n).replace('.', ','));
const ACAO_LABEL = { pedido: 'Pedido', agendamento: 'Agendamento', orcamento: 'Orçamento', reserva: 'Reserva', contato: 'Contato' };
const dataCurta = (iso) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '');
const etapaTexto = (p) => (p && p.etapa ? `${p.etapa.texto}${p.etapa.rodada > 1 ? ` (rodada ${p.etapa.rodada})` : ''}...` : 'Na fila para montar...');
const exportarUrl = (id) => `/api/leads/${encodeURIComponent(id)}/previa/exportar.zip`;

/**
 * Exporta o .zip de um site com as fotos reais: sem nenhuma foto autorizada pela empresa, o sistema pergunta antes (as
 * do Google não podem ir para outro site) e só exporta com o seu OK ("publicar sem fotos").
 */
async function exportarZip(id, botao, out) {
  const url = exportarUrl(id);
  botao.disabled = true;
  out('Montando o .zip...');
  try {
    let res = await fetch(url);
    if (res.status === 409) {
      const j = await res.json().catch(() => ({}));
      if (j.codigo !== 'sem_fotos') throw new Error(j.error || 'Erro 409');
      if (!confirm(j.error)) { out(''); return; }
      res = await fetch(`${url}?semFotos=1`);
    }
    if (res.status === 401) { window.location.href = '/login'; return; }
    if (!res.ok) { const j = await res.json().catch(() => ({})); throw new Error(j.error || `Erro ${res.status}`); }
    const nome = (/filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '') || [])[1] || 'site.zip';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(await res.blob());
    a.download = nome;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    out('.zip pronto ✓');
  } catch (err) {
    out(err.message);
  } finally {
    botao.disabled = false;
  }
}

// Os 7 status do site (o padrão de qualidade: média 9,5 ou mais, nenhum critério abaixo de 9 e as condições da liberação)
function situacaoPill(p) {
  if (!p || !p.existe) return '';
  if (p.montando) return `<span class="pill st-${esc(p.status || 'em_desenvolvimento')}">${esc(p.statusTexto || 'Montando')}</span>`;
  if (p.desativadaEm) return '<span class="pill sit-desativada">Desativado</span>';
  if (!p.valida) return '<span class="pill sit-desativada">Expirado</span>';
  if (p.status) return `<span class="pill st-${esc(p.status)}">${esc(p.statusTexto || p.status)}</span>`;
  return `<span class="pill sit-${esc(p.situacao)}">${esc(p.situacaoTexto || p.situacao)}</span>`;
}

/** As condições da liberação automática: o que passou e o motivo do que falhou. */
function liberacaoHtml(p) {
  const lib = p && p.liberacao;
  if (!lib || p.montando) return '';
  if (lib.ok) return '<p class="lib-ok small"><strong>Liberação automática:</strong> passou em todas as condições. Pode sair sozinho (com "Aprovar antes" desligado).</p>';
  const item = (i) => `<li class="${i.ok ? 'lib-sim' : 'lib-nao'}"><span class="lib-marca" aria-hidden="true">${i.ok ? '✓' : '✗'}</span> <span>${esc(i.nome)}${i.ok ? '' : `: <span class="muted">${esc(i.motivo)}</span>`}</span></li>`;
  return `<details class="small liberacao"${p.status === 'reprovado' ? '' : ' open'}>
      <summary><strong>Por que não sai sozinho</strong> <span class="muted">(${lib.falhas.length} de ${lib.itens.length} condições)</span></summary>
      <ul class="lib-lista">${lib.itens.map(item).join('')}</ul>
    </details>`;
}

// A marca dos critérios técnicos: a nota vem das medições do navegador (testes e celular lento), não da opinião da IA
const MARCA_MEDIDO = '<span class="tag-medido" title="Nota calculada pelas medições do navegador, não pela opinião da IA">medido</span>';
const classeNota = (n) => (n == null ? '' : n >= 9 ? 'n-ok' : n >= 7 ? 'n-medio' : 'n-baixo');

function notasHtml(q) {
  if (!q) return '';
  if (q.media == null) {
    return `<p class="muted small">${q.semConferencia ? 'Sem conferência no navegador (o Chromium não está instalado no servidor), então sem nota.' : `Sem nota da IA${q.revisaoErro ? ` (${esc(q.revisaoErro)})` : ''}.`}</p>`;
  }
  const nova = q.metodo === 'avaliador';
  const baixas = q.notas.filter(n => n.nota != null && n.nota < 9);
  const extra = nova
    ? (q.confirmada ? '<span class="conf-ok">confirmada por uma segunda avaliação</span>' : '<span class="conf-nao">ainda não confirmada por uma segunda avaliação</span>')
    : q.rodadas > 1 ? `${q.rodadas} rodadas (a IA melhorou o projeto)` : '';
  return `<div class="notas">
      <p class="notas-resumo"><strong>Nota ${nota(q.media)}</strong> <span class="muted small">menor nota ${nota(q.minima)} · meta: média 9,5 e nada abaixo de 9${extra ? ` · ${extra}` : ''}</span></p>
      <ul class="notas-lista">${q.notas.map(n => `<li class="${classeNota(n.nota)}" title="${esc(n.justificativa || n.motivo || '')}"><span>${esc(n.nome)}${n.medido ? ` ${MARCA_MEDIDO}` : ''}</span><strong>${nota(n.nota)}</strong></li>`).join('')}</ul>
      ${baixas.length ? `<details class="small notas-motivos" open><summary>O que ficou abaixo de 9</summary><ul>${baixas.map(n => `<li><strong>${esc(n.nome)} (${nota(n.nota)}):</strong> ${esc(n.problema || n.motivo)}${n.onde ? ` <span class="muted">Onde: ${esc(n.onde)}.</span>` : ''}${n.correcao ? ` <span class="muted">Correção: ${esc(n.correcao)}</span>` : ''}</li>`).join('')}</ul></details>` : ''}
      ${(q.inventado || []).length ? `<p class="ap-erro small"><strong>Pode ser informação inventada</strong> (não está na ficha): ${esc(q.inventado.join('; '))}</p>` : ''}
      ${q.resumo ? `<p class="small notas-texto">${esc(q.resumo)}</p>` : ''}
      ${nova ? justificativasHtml(q) : ''}
    </div>`;
}

/** A avaliação nova: a justificativa e as evidências de cada nota, os pontos fortes e os textos a reescrever. */
function justificativasHtml(q) {
  const item = (n) => `<li><strong>${esc(n.nome)} (${nota(n.nota)})</strong>${n.medido ? ` ${MARCA_MEDIDO}` : ''}: ${esc(n.justificativa || n.motivo || '')}${(n.evidencias || []).length ? ` <span class="muted">Evidências: ${esc(n.evidencias.join(' · '))}</span>` : ''}${n.comparacao ? ` <span class="muted">${esc(n.comparacao)}</span>` : ''}</li>`;
  const fortes = q.pontosFortes || [];
  const reescrever = q.reescrever || [];
  return `<details class="small notas-just"><summary>Justificativa e evidências de cada nota</summary><ul>${q.notas.map(item).join('')}</ul></details>
    ${fortes.length ? `<details class="small notas-just"><summary>Pontos fortes (a correção preserva)</summary><ul>${fortes.map(f => `<li>${esc(f)}</li>`).join('')}</ul></details>` : ''}
    ${reescrever.length ? `<details class="small notas-just"><summary>Textos a reescrever (${reescrever.length})</summary><ul>${reescrever.map(r => `<li>${r.onde ? `<strong>${esc(r.onde)}:</strong> ` : ''}"${esc(r.texto)}"${r.motivo ? ` <span class="muted">${esc(r.motivo)}</span>` : ''}</li>`).join('')}</ul></details>` : ''}`;
}

function capturasHtml(p) {
  const cap = (nome) => (p.capturas || []).find(c => c.nome === nome);
  const cel = cap('celular-topo.jpg');
  const pc = cap('computador-topo.jpg');
  if (!cel && !pc) {
    if (p.capturasApagadas) return '<p class="muted small">As capturas saíram: elas mostravam fotos do Google, que não podem ficar guardadas. A próxima conferência faz capturas novas (com blocos cinza no lugar das fotos do Google). Para ver o site, use <strong>Abrir site</strong>.</p>';
    return p.qualidade && p.qualidade.semConferencia ? '<p class="muted small">Sem capturas: o navegador não está instalado no servidor.</p>' : '';
  }
  const img = (c, cls, alt) => (c ? `<a class="cap ${cls}" href="${esc(c.url)}" target="_blank" rel="noopener" title="Abrir em tamanho real"><img loading="lazy" src="${esc(c.url)}" alt="${esc(alt)}"></a>` : '');
  const pagina = (nome, txt) => { const c = cap(nome); return c ? `<a href="${esc(c.url)}" target="_blank" rel="noopener">${txt}</a>` : ''; };
  const inteiras = [pagina('celular-pagina.jpg', 'celular'), pagina('computador-pagina.jpg', 'computador')].filter(Boolean);
  // Barbearia: o agendamento online e o painel do dono (demonstração), no celular
  const agenda = [pagina('celular-agendar.jpg', 'agendamento'), pagina('celular-painel.jpg', 'painel do dono')].filter(Boolean);
  return `<div class="caps">${img(cel, 'cap-cel', 'O site no celular')}${img(pc, 'cap-pc', 'O site no computador')}</div>
    ${inteiras.length ? `<p class="muted small">Página inteira: ${inteiras.join(' · ')}</p>` : ''}
    ${agenda.length ? `<p class="muted small">No celular: ${agenda.join(' · ')}</p>` : ''}`;
}

// ─── Avaliação e correção (a metodologia nova): o ciclo, os botões, as rodadas, o antes e depois e as evidências ──
const NIVEIS_CICLO = { 1: 'ajuste pontual', 2: 'reformular a seção', 3: 'recompor a abertura e a composição' };
const FOCOS_ORDEM = ['impacto', 'mobile', 'personalizacao', 'textos', 'fluidez', 'primeira_dobra'];
const nomeAcaoQualidade = (acao) => ((CONFIG.previa && CONFIG.previa.focos) || {})[acao] || acao;
const maiusc = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
/** O site está no Avaliar e corrigir (ou numa correção focada, ou em Reavaliar), e não na montagem? */
const emCicloDe = (p) => Boolean((p.metodologia && p.metodologia.emCiclo) || (p.etapa && p.etapa.id === 'fila_qualidade'));
const origemCiclo = (c) => (c.montagem ? 'na montagem do site' : c.origem === 'robo' ? 'pelo robô' : 'por você');

/** O último ciclo (Avaliar e corrigir, uma correção focada ou Reavaliar): a nota inicial, a última e a melhor (a que está no ar). */
function cicloResumoHtml(q) {
  const c = q && q.ciclo;
  if (!c) return '';
  const nt = (x) => (x && x.media != null ? `${nota(x.media)} <small>menor ${nota(x.minima)}</small>` : '—');
  const bloco = (titulo, x, cls = '', extra = '') => `<div class="${cls}"><span class="muted">${titulo}</span><strong class="${x ? classeNota(x.minima) : ''}">${nt(x)}</strong><span class="muted">${x ? `versão ${x.n}${extra}` : ''}</span></div>`;
  return `<div class="ciclo-box small">
      <p><strong>${esc(c.nome)}</strong> <span class="muted">${esc(origemCiclo(c))}${c.fim ? ` · ${esc(when(c.fim))}` : ''}${c.maxRodadas ? ` · ${c.rodadas} de ${c.maxRodadas} rodada${c.maxRodadas > 1 ? 's' : ''}` : ''}${c.custo ? ` · US$ ${usd(c.custo)}` : ''}</span></p>
      <div class="ciclo-notas">
        ${bloco('Inicial', c.inicial)}
        ${c.ultima && (!c.melhor || c.ultima.n !== c.melhor.n) && (!c.inicial || c.ultima.n !== c.inicial.n) ? bloco('Última tentativa', c.ultima) : ''}
        ${bloco('Melhor (no ar)', c.melhor, 'ciclo-melhor', c.confirmada ? ', confirmada' : '')}
      </div>
      ${c.parada ? `<p class="muted">${esc(c.parada)}</p>` : ''}
    </div>`;
}

/**
 * Os botões da metodologia nova (ficha e aba Aprovar): Avaliar e corrigir, as correções focadas e Reavaliar. Não
 * aparecem nos sites já enviados; desligados, com o motivo, quando não valem para este site.
 */
function acoesQualidadeHtml(l, p) {
  const m = p.metodologia;
  if (!m || !p.existe || l.contactedAt || p.montando) return '';
  const fora = p.desativadaEm ? 'O site está desativado: reative para avaliar.' : !p.valida ? 'O site expirou: refaça o site (o link continua o mesmo).' : '';
  const corrigir = fora || m.corrigir;
  const reavaliar = fora || m.reavaliar;
  if (corrigir && reavaliar) return `<p class="muted small qualidade-acoes">${esc(corrigir)}</p>`;
  const botao = (acao, cls, motivo) => `<button class="btn ${cls} btn-sm" type="button" data-qualidade="${acao}"${motivo ? ` disabled title="${esc(motivo)}"` : ''}>${esc(nomeAcaoQualidade(acao))}</button>`;
  return `<div class="qualidade-acoes">
      <p class="small"><strong>Avaliação e correção</strong> <span class="muted">A IA avalia o site montado com evidências (capturas, testes e textos) e corrige só o que ficou abaixo do padrão. Fica sempre a melhor versão, e o link continua o mesmo.</span></p>
      <div class="actions">${botao('ciclo', 'btn-primary', corrigir)}<span class="muted small">até ${m.rodadas} rodada${m.rodadas > 1 ? 's' : ''} (cerca de US$ 0,50 cada)</span></div>
      <div class="actions qualidade-focos">${FOCOS_ORDEM.map(a => botao(a, 'btn-ghost', corrigir)).join('')}${botao('reavaliar', 'btn-ghost', reavaliar)}</div>
      ${corrigir && !reavaliar ? `<p class="muted small">${esc(corrigir)}</p>` : ''}
      ${m.reconferir && m.reconferirMotivo === 'pedidos' ? '<p class="small"><strong>Este site ganhou os pedidos online</strong> (cardápio com carrinho, finalização, acompanhamento e painel de pedidos). A nota é de antes deles: clique em Avaliar e corrigir para avaliar de novo agora. Com o robô ligado, ele faz isso sozinho, antes de qualquer envio.</p>'
        : m.reconferir && m.reconferirMotivo === 'fotos' ? '<p class="small"><strong>Este site segue agora a regra das fotos reais</strong>: nada desenhado no lugar de foto (sem a ilustração da abertura, sem quadro com as iniciais e sem ícone grande no lugar da foto de um item). A nota é de antes: clique em Avaliar e corrigir para avaliar de novo agora. Com o robô ligado, ele faz isso sozinho, antes de qualquer envio.</p>'
        : m.reconferir && m.reconferirMotivo === 'composicao' ? '<p class="small"><strong>A primeira dobra deste site ganhou outra composição na tela</strong> (o lado da foto no computador e o arranjo do celular), para não repetir a dos outros sites. A nota e a comparação são de antes: clique em Avaliar e corrigir para avaliar de novo agora. Com o robô ligado, ele faz isso sozinho, antes de qualquer envio.</p>'
        : m.reconferir ? '<p class="small"><strong>Esta nota veio de uma conferência com erro do sistema, já corrigido</strong> (o crédito das fotos do Google e o bloco do endereço). Clique em Avaliar e corrigir para avaliar de novo agora. Com o robô ligado, ele faz isso sozinho.</p>'
        : m.esperaRobo ? '<p class="muted small">Com o robô ligado, ele passa este site pelo ciclo antes de ele poder sair sozinho.</p>' : ''}
    </div>`;
}

/** As evidências da conferência nova: cada teste (passou ou falhou, com o detalhe), o celular lento, a rolagem, o que some no celular e os textos. */
function evidenciasHtml(p) {
  const c = p.conferencia;
  if (!c || !Array.isArray(c.testes)) return '';
  const t = c.testes;
  const falhos = t.filter(x => !x.ok).length;
  const passaram = t.filter(x => x.ok && !x.naoSeAplica).length;
  const linha = (x) => `<li class="${x.naoSeAplica ? '' : x.ok ? 'lib-sim' : 'lib-nao'}"><span class="lib-marca" aria-hidden="true">${x.naoSeAplica ? '–' : x.ok ? '✓' : '✗'}</span> <span>${esc(x.nome)} <span class="muted">(${x.largura} px${x.essencial ? '' : ', secundário'}${x.naoSeAplica ? ', não se aplica' : ''})</span>${x.detalhe ? `: <span class="muted">${esc(x.detalhe)}</span>` : ''}</span></li>`;
  const seg = (ms) => `${String(Math.round((ms || 0) / 100) / 10).replace('.', ',')} s`;
  const d = c.desempenho;
  const ca = c.carregamento;
  const r = c.rolagem;
  const tx = c.textos;
  const lista = (x) => (Array.isArray(x) ? x : []);
  const partes = [
    d || ca ? `<p><strong>Desempenho no celular lento</strong> <span class="muted">(processador 4x mais lento e rede 4G)</span>: nota ${d ? d.nota : '—'}${ca ? ` · maior elemento (LCP) ${seg(ca.lcpMs)} · mudança de layout (CLS) ${nota(ca.cls)} · bloqueio (TBT) ${ca.tbtMs} ms · peso inicial ${ca.pesoKb} KB` : ''}${d && lista(d.motivos).length ? `<br><span class="muted">${esc(d.motivos.join(' '))}</span>` : ''}</p>` : '',
    r ? `<p><strong>Rolagem no celular lento</strong>: ${r.atrasados} de ${r.quadros} quadros atrasados, maior pausa ${r.maiorQuadroMs} ms, mudança de layout ${nota(r.clsRolagem)}${r.revelacao && r.revelacao.blocos ? ` · blocos que aparecem ao rolar: ${r.revelacao.mediaMs} ms em média${r.revelacao.nunca ? `, <strong>${r.revelacao.nunca} não apareceram</strong>` : ''}` : ''}</p>` : '',
    lista(c.escondidos).length ? `<p class="ap-aviso"><strong>Aparece no computador e some no celular:</strong> ${esc(c.escondidos.join('; '))}</p>` : '',
    tx ? `<p><strong>Textos da página</strong>: o nome aparece ${tx.nome || 0} vez(es) e a cidade ${tx.cidade || 0}${lista(tx.repetidas).length ? ` · frases repetidas: ${esc(tx.repetidas.join('; '))}` : ''}${lista(tx.genericas).length ? ` · expressões genéricas: ${esc(tx.genericas.join(', '))}` : ''}${lista(tx.longos).length ? ` · títulos com mais de 4 linhas no celular: ${esc(tx.longos.map(x => x.texto || x).join('; '))}` : ''}${lista(tx.suspeitos).length ? `<br><span class="ap-erro">Pode ser informação inventada: ${esc(tx.suspeitos.join('; '))}</span>` : ''}</p>` : ''
  ].filter(Boolean);
  return `<details class="small evidencias"><summary><strong>Evidências dos testes</strong> <span class="muted">(${passaram} passaram, ${falhos} falharam${(c.telas || []).length ? ` · larguras ${c.telas.join(', ')} px` : ''})</span></summary>
      <ul class="lib-lista">${t.map(linha).join('')}</ul>
      ${partes.join('')}
    </details>`;
}

// As versões do site (os ciclos, as rodadas e as capturas de cada versão) vêm à parte, quando você abre o quadro
const VERSOES = new Map(); // id da empresa → { chave, dados }
const chaveVersoes = (p) => { const q = p.qualidade || {}; const c = q.ciclo || {}; return [q.versao, c.id, c.fim, p.versaoSite].join('|'); };

function versoesBoxHtml(l, p) {
  const q = p.qualidade;
  if (!q || !q.ciclo || p.montando) return '';
  const chave = chaveVersoes(p);
  const cache = VERSOES.get(l.id);
  return `<details class="small versoes" data-versoes="${esc(l.id)}" data-chave="${esc(chave)}"><summary><strong>Rodadas, correções e antes e depois</strong></summary>
      <div class="versoes-corpo">${cache && cache.chave === chave ? versoesHtml(cache.dados) : '<p class="muted">Carregando...</p>'}</div>
    </details>`;
}

async function carregarVersoes(det) {
  const id = det.dataset.versoes;
  const chave = det.dataset.chave;
  const cache = VERSOES.get(id);
  if (cache && cache.chave === chave && !det.querySelector('.versoes-corpo > p.muted:only-child')) return;
  const preencher = (html) => document.querySelectorAll('details[data-versoes]').forEach(x => {
    if (x.dataset.versoes === id && x.dataset.chave === chave) x.querySelector('.versoes-corpo').innerHTML = html;
  });
  try {
    const dados = cache && cache.chave === chave ? cache.dados : await api(`/api/leads/${encodeURIComponent(id)}/previa/versoes`);
    VERSOES.set(id, { chave, dados });
    preencher(versoesHtml(dados));
  } catch (err) { preencher(`<p class="error">${esc(err.message)}</p>`); }
}
// O evento "toggle" não sobe: a captura no documento pega o de todos os quadros (ficha e aba Aprovar)
document.addEventListener('toggle', (e) => {
  const d = e.target;
  if (d instanceof HTMLDetailsElement && d.open && d.dataset.versoes) carregarVersoes(d);
}, true);

function versoesHtml(d) {
  if (!d || !(d.ciclos || []).length) return '<p class="muted">Ainda não há rodadas guardadas.</p>';
  const porN = new Map((d.versoes || []).map(v => [v.n, v]));
  return d.ciclos.slice(0, 3).map((c, i) => cicloDetalheHtml(c, porN, i === 0)).join('');
}

function cicloDetalheHtml(c, porN, aberto) {
  const v = (x) => (x ? porN.get(x.n) || null : null);
  const ini = v(c.inicial);
  const ult = v(c.ultima);
  const mel = v(c.melhor);
  const cab = `${esc(c.nome)} · ${esc(when(c.inicio))} · ${esc(origemCiclo(c))}${c.maxRodadas ? ` · ${c.rodadas} de ${c.maxRodadas} rodada${c.maxRodadas > 1 ? 's' : ''}` : ''}${c.inicial && c.melhor ? ` · ${nota(c.inicial.media)} → ${nota(c.melhor.media)}` : ''}${c.interrompido ? ' · não terminou' : !c.fim ? ' · em andamento' : ''}`;
  return `<details class="ciclo-det"${aberto ? ' open' : ''}><summary>${cab}</summary>
      ${c.parada ? `<p class="muted">${esc(c.parada)}</p>` : ''}
      ${tabelaNotasHtml([['Inicial', ini], ['Última', ult], ['Melhor', mel]])}
      ${rodadasHtml(c)}
      ${antesDepoisHtml(ini, mel)}
    </details>`;
}

/** As notas por critério da versão inicial, da última e da melhor (uma coluna por versão). */
function tabelaNotasHtml(papeis) {
  const cols = [];
  for (const [nome, v] of papeis) {
    if (!v || !(v.notas || []).length) continue;
    const ja = cols.find(x => x.v.n === v.n);
    if (ja) ja.nomes.push(nome.toLowerCase()); else cols.push({ v, nomes: [nome] });
  }
  if (!cols.length) return '';
  const base = cols[0].v.notas;
  return `<div class="tabela-rolagem"><table class="notas-tabela">
      <thead><tr><th scope="col">Critério</th>${cols.map(x => `<th scope="col">${esc(x.nomes.join(' e '))}<br><span class="muted">versão ${x.v.n}</span></th>`).join('')}</tr></thead>
      <tbody>${base.map(n0 => `<tr><th scope="row">${esc(n0.nome)}${n0.medido ? ` ${MARCA_MEDIDO}` : ''}</th>${cols.map(x => { const n = x.v.notas.find(y => y.id === n0.id) || {}; return `<td class="${classeNota(n.nota)}" title="${esc(n.problema || n.justificativa || '')}">${nota(n.nota)}</td>`; }).join('')}</tr>`).join('')}
        <tr class="notas-media"><th scope="row">Média</th>${cols.map(x => `<td>${nota(x.v.media)}</td>`).join('')}</tr></tbody>
    </table></div>`;
}

/** Cada rodada: o nível, o plano (causa → ação), as correções aceitas e as recusadas (com o motivo) e o efeito. */
function rodadasHtml(c) {
  const t = c.tentativas || [];
  if (!t.length) return '';
  const ops = (r) => r.operacoes || { aceitas: [], recusadas: [] };
  return `<ol class="rodadas">${t.map(r => `<li>
      <p><strong>Rodada ${r.rodada}</strong> <span class="muted">nível ${r.nivel} (${esc(NIVEIS_CICLO[r.nivel] || '')})${r.versao ? ` · versão ${r.versao}` : ''}${r.custo ? ` · US$ ${usd(r.custo)}` : ''}</span>: ${esc(maiusc(r.efeito))}.</p>
      ${(r.plano || []).length ? `<p class="muted">Plano: ${r.plano.map(x => `${esc(x.criterio)}: ${esc(x.causa)} → ${esc(x.acao)}`).join(' · ')}</p>` : ''}
      ${ops(r).aceitas.length ? `<ul class="ops ops-sim">${ops(r).aceitas.map(o => `<li><span aria-hidden="true">✓</span> ${esc(o)}</li>`).join('')}</ul>` : ''}
      ${ops(r).recusadas.length ? `<ul class="ops ops-nao">${ops(r).recusadas.map(o => `<li><span aria-hidden="true">✗</span> Recusada: ${esc(o)}</li>`).join('')}</ul>` : ''}
    </li>`).join('')}</ol>`;
}

/** As capturas de antes (versão inicial) e de depois (a melhor), lado a lado: as primeiras telas e as seções. */
function antesDepoisHtml(a, b) {
  if (!a || !b || a.n === b.n) return '';
  const cap = (v, nome) => (v.capturas || []).find(x => x.nome === nome);
  const pares = [];
  const par = (titulo, nomes) => {
    for (const nome of nomes) {
      const x = cap(a, nome);
      const y = cap(b, nome);
      if (x && y) { pares.push([titulo, x, y]); return; }
    }
  };
  par('Primeira tela no celular', ['celular-390-topo.jpg', 'celular-topo.jpg']);
  par('Primeira tela no computador', ['computador-topo.jpg']);
  const secA = (a.conferencia && a.conferencia.secoes) || [];
  const secB = (b.conferencia && b.conferencia.secoes) || [];
  const secoes = [];
  for (const s of secB) {
    const s0 = secA.find(x => x.id === s.id);
    if (!s0) continue;
    for (const [campo, onde] of [['celular', 'celular'], ['computador', 'computador']]) {
      const x = s0[campo] && cap(a, s0[campo]);
      const y = s[campo] && cap(b, s[campo]);
      if (x && y) secoes.push([`Seção ${s.titulo || s.id} no ${onde}`, x, y]);
    }
  }
  if (!pares.length && !secoes.length) return '';
  const img = (c, alt) => `<a class="cap" href="${esc(c.url)}" target="_blank" rel="noopener" title="Abrir em tamanho real"><img loading="lazy" src="${esc(c.url)}" alt="${esc(alt)}"></a>`;
  const linha = ([t, x, y]) => `<figure class="antes-depois"><figcaption>${esc(t)}</figcaption><div class="ad-par">
      <div><span class="muted">Antes (versão ${a.n})</span>${img(x, `${t}, antes`)}</div>
      <div><span class="muted">Depois (versão ${b.n})</span>${img(y, `${t}, depois`)}</div></div></figure>`;
  return `<div class="ad-lista"><p><strong>Antes e depois</strong></p>${pares.map(linha).join('')}
      ${secoes.length ? `<details><summary>As seções (${secoes.length})</summary>${secoes.slice(0, 12).map(linha).join('')}</details>` : ''}</div>`;
}

/** Avaliar e corrigir, as correções focadas e Reavaliar (ficha e aba Aprovar): em segundo plano, a tela acompanha. */
const CONFIRMA_QUALIDADE = {
  ciclo: (n, m) => `Avaliar e corrigir o site da ${n}? A IA avalia com evidências e corrige só o que ficou abaixo do padrão, em até ${m.rodadas} rodada${m.rodadas > 1 ? 's' : ''} (cerca de US$ 0,50 cada; no máximo US$ 6 por site). Leva de 5 a 8 minutos por rodada. Fica sempre a melhor versão, e o link continua o mesmo.`,
  reavaliar: (n) => `Reavaliar o site da ${n}? A IA avalia de novo, com capturas e testes novos, sem mudar nada (cerca de US$ 0,30 a 0,70).`,
  foco: (n, m, acao) => `${nomeAcaoQualidade(acao)} no site da ${n}? Uma correção focada e uma reavaliação (cerca de US$ 0,50 a 1). Fica a melhor versão, e o link continua o mesmo.`
};
async function acaoQualidade(t, l, acao, { out, depois }) {
  const p = l.previa || {};
  const m = p.metodologia || { rodadas: 5 };
  const texto = (CONFIRMA_QUALIDADE[acao] || CONFIRMA_QUALIDADE.foco)(l.name, m, acao);
  if (!confirm(texto)) return;
  t.disabled = true;
  out('Começando...');
  try {
    const novo = await api(`/api/leads/${encodeURIComponent(l.id)}/qualidade/${encodeURIComponent(acao)}`, { method: 'POST' });
    out('');
    await depois(novo);
  } catch (err) {
    t.disabled = false;
    out(err.message);
  }
}

function estrategiaHtml(p) {
  const a = p.analise;
  if (!a) return '';
  return `<dl class="info estrategia">
      ${a.dor ? `<dt>Dor</dt><dd>${esc(a.dor)}</dd>` : ''}
      ${a.acao ? `<dt>Ação principal</dt><dd>${esc(ACAO_LABEL[a.acao] || a.acao)}</dd>` : ''}
      ${a.posicionamento ? `<dt>Posicionamento</dt><dd>${esc(a.posicionamento)}</dd>` : ''}
      ${a.oportunidades && a.oportunidades.length ? `<dt>Oportunidades</dt><dd><ul>${a.oportunidades.map(o => `<li>${esc(o)}</li>`).join('')}</ul></dd>` : ''}
      ${p.estilo && !p.criativo ? `<dt>Visual</dt><dd>${esc(p.estilo)}</dd>` : ''}
    </dl>`;
}

function historicoHtml(p) {
  const h = p.historico || [];
  if (!h.length) return '';
  return `<details class="small hist"><summary>Histórico do site (${h.length})</summary>
    <ul>${h.map(e => `<li><span class="muted">${esc(when(e.em))}</span> <strong>${esc(e.titulo)}</strong>${e.detalhe ? ` · ${esc(e.detalhe)}` : ''}</li>`).join('')}</ul></details>`;
}

/**
 * Motor novo: a direção criativa do site (o conceito, por que combina, a paleta, as fontes, a primeira dobra e a ordem
 * das seções) e o site anterior mais parecido. As cores vão em SVG (a política de segurança não deixa estilo no HTML).
 */
function criativoHtml(p) {
  const c = p.criativo;
  if (!c) return '';
  const cor = (h) => `<svg class="cor" width="14" height="14" viewBox="0 0 14 14" role="img" aria-label="${esc(h)}"><rect x="0.5" y="0.5" width="13" height="13" rx="3" fill="${esc(h)}" stroke="#9ca3af"/></svg>`;
  const modo = { escuro: 'fundo escuro', colorido: 'fundo colorido' }[c.paleta.modo] || 'fundo claro';
  const s = p.semelhanca;
  const outro = s ? (s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.nome)}</a>` : esc(s.nome)) : '';
  return `<div class="criativo-box"><p class="small"><strong>Direção criativa</strong>${c.origem === 'padrao' ? ' <span class="muted">(sem IA: a primeira da lista curta)</span>' : ''}</p>
    <dl class="info estrategia">
      <dt>Conceito</dt><dd><strong>${esc(c.direcao)}</strong>${c.conceito && c.conceito !== c.direcao ? ` · ${esc(c.conceito)}` : ''}${c.resumo ? `<br><span class="muted">${esc(c.resumo)}</span>` : ''}</dd>
      ${c.porque ? `<dt>Por que combina</dt><dd>${esc(c.porque)}</dd>` : ''}
      <dt>Paleta</dt><dd class="cores">${(c.paleta.cores || []).map(cor).join('')} <span class="muted">${modo}</span></dd>
      <dt>Fontes</dt><dd>${esc(c.fontes)}</dd>
      <dt>Primeira dobra</dt><dd>${esc(c.primeiraDobra)}</dd>
      <dt>Ordem</dt><dd>${(c.ordem || []).map(esc).join(' › ')}</dd>
      ${s ? `<dt>Mais parecido com</dt><dd>${outro} (${s.pct}%)${s.parecido ? ' · <strong>parecido demais</strong>' : ''}</dd>` : ''}
    </dl></div>`;
}

/**
 * Motor novo: o aviso do site parecido demais com um anterior (ele não sai sozinho pelo envio automático), do site
 * feito antes da direção criativa ou que espera as fotos reais, que o robô refaz, e do site refeito com as fotos novas
 * (espera a sua aprovação).
 */
function parecidoHtml(p) {
  if (p.fotosAprovar) return '<p class="ap-aviso small"><strong>Refeito com as fotos novas da empresa.</strong> Confira e aprove: ele não sai sozinho pelo envio automático antes da sua aprovação.</p>';
  if (p.esperaFotos) {
    const porque = { novas: 'A empresa mandou fotos novas', banco: 'Este site usa imagens de banco', antes: 'Feito antes da regra das fotos reais' }[p.esperaFotos] || 'Espera as fotos reais';
    return `<p class="muted small">${porque}: com o robô ligado, ele refaz este site só com as fotos da própria empresa antes de ele sair sozinho (o link continua o mesmo).</p>`;
  }
  if (p.esperaMotor) return '<p class="muted small">Feito antes do motor novo: com o robô ligado, ele refaz este site com uma direção criativa própria antes de ele sair sozinho (o link continua o mesmo).</p>';
  const s = p.semelhanca;
  if (!s || !s.parecido) return '';
  return `<p class="ap-aviso small"><strong>Parecido demais com o site de ${esc(s.nome)} (${s.pct}%)</strong>${s.iguais && s.iguais.length ? ` em: ${esc(s.iguais.slice(0, 5).join(', '))}` : ''}. Não sai sozinho pelo envio automático: refaça o site ou aprove assim mesmo.</p>`;
}

/** O que confirmar antes de aprovar ('' = nada): o site em "Aguardando revisão manual" (o que falhou na liberação). */
function confirmarAprovar(p) {
  if (p.status !== 'revisao_manual') return '';
  const falhas = ((p.liberacao && p.liberacao.falhas) || []).map(f => `- ${f.nome}: ${f.motivo}`);
  return `Este site não passou no padrão de qualidade e está em "Aguardando revisão manual"${falhas.length ? `:\n${falhas.slice(0, 6).join('\n')}\n` : '. '}Aprovar mesmo assim?`;
}

/** O .zip do site: o do consultório só sai com a versão oficial ativada, com o responsável técnico e o CRO (CFO). */
const zipLiberado = (l) => l.segment !== 'odontologia' || Boolean(l.oficial && l.oficial.existe && l.oficial.consultorio && l.oficial.consultorio.cro);

/** Botões do site (ficha e aba Aprovar): data-site="..." com o id da empresa no cartão. */
function acoesSiteHtml(l, p, { abrir = true, attr = 'data-site' } = {}) {
  if (!p.existe) return '';
  const botao = (acao, texto) => `<button class="btn btn-ghost btn-sm" type="button" ${attr}="${acao}">${texto}</button>`;
  return [
    abrir && p.valida && !p.desativadaEm ? `<a class="btn btn-ghost btn-sm" href="${esc(p.url)}" target="_blank" rel="noopener">Abrir site</a>` : '',
    abrir && p.valida && !p.desativadaEm && p.urlPainel ? `<a class="btn btn-ghost btn-sm" href="${esc(p.urlPainel)}" target="_blank" rel="noopener">Abrir painel</a>` : '',
    p.valida ? botao('copiar', 'Copiar link') : '',
    !l.contactedAt ? botao('refazer', 'Refazer site') : '',
    p.valida && !p.desativadaEm && p.versao === 2 ? botao('validar', 'Validar link') : '',
    p.desativadaEm ? botao('reativar', 'Reativar') : botao('desativar', 'Desativar'),
    // Site com as fotos reais: o botão pergunta antes de exportar sem nenhuma foto autorizada pela empresa
    zipLiberado(l) && p.marcaFotos ? botao('exportar', 'Exportar (.zip)')
    : zipLiberado(l)
      ? `<a class="btn btn-ghost btn-sm" href="${esc(exportarUrl(l.id))}" download>Exportar (.zip)</a>`
      : '<button class="btn btn-ghost btn-sm" type="button" disabled title="Consultório: ative a versão oficial com o nome e o CRO do responsável técnico para exportar o site">Exportar (.zip)</button>'
  ].join('');
}

/** O site desta empresa, na ficha. */
/** Nome curto da etapa em que a montagem parou. */
// A melhoria é a IA refazendo o projeto; o ajuste da estrutura (odontologia) é parte da conferência
const passoDaEtapa = (id) => (id === 'melhorando' ? 'projeto' : id === 'ajustando' ? 'conferindo' : id);
const nomeEtapa = (id) => ([...ETAPAS_ORDEM, ...ETAPAS_NOVA, ...ETAPAS_CICLO].find(([k]) => k === passoDaEtapa(id)) || [])[1] || '';

/** Não deu para montar o site (sem site para mostrar). */
function falhaSemSiteHtml(f) {
  const et = nomeEtapa(f.etapa);
  return `<p class="ap-erro small"><strong>Não deu para montar o site${et ? ` (parou na etapa ${esc(et)})` : ''}.</strong> ${esc(f.motivo || 'Erro desconhecido.')}</p>`;
}

/** A última montagem não terminou, e o site que aparece é o anterior? */
const falhaNoAnterior = (p) => Boolean(p.falha && p.existe && p.falha.inicio && p.criadaEm && p.criadaEm < p.falha.inicio);

/** Aviso da última montagem que não terminou, quando há um site para mostrar. */
function falhaHtml(p) {
  const f = p.falha;
  if (!f || !p.existe) return '';
  return falhaNoAnterior(p)
    ? `<p class="ap-aviso small"><strong>A última tentativa de refazer não deu certo:</strong> ${esc(f.motivo)} O site abaixo é o anterior, que continua como estava.</p>`
    : `<p class="ap-aviso small"><strong>A montagem não terminou:</strong> ${esc(f.motivo)}</p>`;
}

/** Barbearia: o segundo link da mensagem (o painel do dono, em demonstração). */
function linkPainelHtml(p, cls = 'previa-link') {
  return p.valida && p.urlPainel ? `<p class="${cls}"><span class="muted">Painel:</span> <a href="${esc(p.urlPainel)}" target="_blank" rel="noopener">${esc(p.urlPainel)}</a></p>` : '';
}
/** Barbearia: quantas vezes a empresa abriu o painel (contado à parte do site). */
function aberturasPainelHtml(p) {
  if (!p.urlPainel) return '';
  const n = p.aberturasPainel || 0;
  return n ? ` · painel <strong>aberto ${n} ${n === 1 ? 'vez' : 'vezes'}</strong> (última: ${esc(when(p.ultimaAberturaPainelEm))})` : ' · painel ainda não aberto';
}

function previaHtml(l) {
  const p = l.previa || {};
  if (!CONFIG.previa.configurada) return '<p class="muted small">Para criar os sites, o sistema precisa de um endereço público (no Railway ele vem sozinho). Veja o README.</p>';
  if (p.montando) {
    const emCiclo = emCicloDe(p);
    return `<div class="montando"><span class="spin" aria-hidden="true"></span><div><strong>${emCiclo ? 'Avaliando e corrigindo o site' : 'Montando o site'}</strong><div class="muted small">${esc(etapaTexto(p))}</div></div></div>
      ${passosHtml(p)}
      <p class="muted small">${emCiclo
    ? 'Cada rodada leva de 5 a 8 minutos: conferência no navegador, avaliação com evidências e a correção do que ficou abaixo do padrão. No fim fica a melhor versão, com o mesmo link. Pode fechar a ficha: o resultado aparece aqui e na aba Aprovar.'
    : 'Leva alguns minutos: fotos, projeto da IA, conferência no navegador, nota, link validado e a mensagem. Pode fechar a ficha: o site aparece na aba Aprovar.'}</p>`;
  }
  if (!p.existe) {
    return `${p.falha ? `${falhaSemSiteHtml(p.falha)}<p class="muted small">Em ${esc(when(p.falha.em))}. Nada foi enviado para a empresa.</p>` : ''}
      <div class="actions">
        <button class="btn btn-primary btn-sm" type="button" data-site="refazer">${p.falha ? 'Tentar de novo' : 'Criar o site'}</button>
        <span class="muted small" id="d-previa-msg" aria-live="polite"></span>
      </div>
      <p class="muted small">A IA analisa a ficha e as fotos desta empresa no Google, monta um site completo e personalizado (em modo demonstração), confere no navegador e dá nota de 0 a 10. Custa cerca de US$ 0,20 a 0,30.</p>`;
  }
  const antiga = p.situacao === 'antiga';
  const status = p.desativadaEm ? `Desativado em ${esc(dataCurta(p.desativadaEm))}: a página mostra "demonstração indisponível".`
    : !p.valida ? `Expirou em ${esc(dataCurta(p.expiraEm))}. Refazer mantém o mesmo link.`
      : `Vale até ${esc(dataCurta(p.expiraEm))} · ${p.fotos} foto${p.fotos === 1 ? '' : 's'} do Google · ${p.aberturas ? `<strong>aberto ${p.aberturas} ${p.aberturas === 1 ? 'vez' : 'vezes'}</strong> (última: ${esc(when(p.ultimaAberturaEm))})` : 'ainda não foi aberto pela empresa'}${aberturasPainelHtml(p)}`;
  return `<div class="site-head">${situacaoPill(p)} ${p.qualidade && p.qualidade.media != null ? `<strong>Nota ${nota(p.qualidade.media)}</strong>` : ''} ${p.combinacao ? `<span class="muted small">${esc(p.combinacao.split(', seções')[0])}</span>` : ''}</div>
    ${p.valida ? `<p class="previa-link">${p.urlPainel ? '<span class="muted">Site:</span> ' : ''}<a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.url)}</a></p>` : ''}
    ${linkPainelHtml(p)}
    <p class="muted small">${status}</p>
    ${antiga ? '<p class="notice small">Site do modelo antigo (sem projeto da IA, conferência e nota). Clique em <strong>Refazer site</strong> para ganhar o visual novo; o link continua o mesmo.</p>' : ''}
    ${falhaHtml(p)}
    ${p.aviso ? `<p class="ap-aviso small">${esc(p.aviso)}</p>` : ''}
    ${parecidoHtml(p)}
    ${p.linkErro ? `<p class="ap-erro small">${esc(p.linkErro)}</p>` : ''}
    ${p.origem === 'padrao' && !antiga ? '<p class="muted small">Projeto padrão do nicho (a IA não conseguiu montar o projeto).</p>' : ''}
    <div class="site-cols">
      <div>${capturasHtml(p)}</div>
      <div>${notasHtml(p.qualidade)}${cicloResumoHtml(p.qualidade)}${liberacaoHtml(p)}${estrategiaHtml(p)}${criativoHtml(p)}</div>
    </div>
    <div class="actions">${acoesSiteHtml(l, p)}<span class="muted small" id="d-previa-msg" aria-live="polite"></span></div>
    <p class="muted small">Você abrindo por aqui não conta como abertura. Refazer mantém o mesmo link (e pede aprovação de novo).</p>
    ${acoesQualidadeHtml(l, p)}
    ${versoesBoxHtml(l, p)}
    ${evidenciasHtml(p)}
    ${padraoHtml(p)}
    ${historicoHtml(p)}`;
}

/** Odontologia: o padrão de qualidade da revisão (este site é o padrão, ou usar este site como padrão). */
function padraoHtml(p) {
  const pd = p.padrao;
  if (!pd || p.versao !== 2) return '';
  if (pd.capturando) {
    return `<div class="montando padrao-box"><span class="spin" aria-hidden="true"></span><div><strong>Guardando este site como padrão de qualidade</strong>
      <div class="muted small">O sistema confere o site no navegador e guarda as capturas e as medições (leva cerca de 3 minutos).</div></div></div>`;
  }
  const botao = (acao, texto) => `<button class="btn btn-ghost btn-sm" type="button" data-site="${acao}">${texto}</button>`;
  const desde = (a) => `desde ${esc(dataCurta(a.marcadoEm))}${a.automatico ? ', marcado sozinho pelo nome' : ''}`;
  const texto = pd.esteSite
    ? `<strong>Este site é o padrão de qualidade da odontologia</strong> (${desde(pd.atual)}): a revisão compara o acabamento de cada site novo de odontologia com ele.`
    : pd.atual ? `Padrão de qualidade da odontologia: <strong>${esc(pd.atual.nome)}</strong> (${desde(pd.atual)}).`
      : 'Ainda não há padrão de qualidade da odontologia: a revisão dos sites novos não tem com o que comparar.';
  const acao = pd.esteSite ? botao('tirar-padrao', 'Tirar padrão') : !pd.motivo && !pd.outroCapturando ? botao('padrao', 'Usar como padrão de qualidade') : '';
  const porque = !pd.esteSite && !pd.atual && pd.motivo ? `<p class="muted small">Este site não pode ser o padrão agora: ${esc(pd.motivo)}</p>` : '';
  return `<div class="padrao-box"><p class="small">${texto}</p>${porque}
    ${pd.erro ? `<p class="ap-erro small">Não deu para guardar este site como padrão: ${esc(pd.erro)}</p>` : ''}
    ${acao ? `<div class="actions">${acao}</div>` : ''}</div>`;
}

const waLink = (l, texto) => `https://wa.me/55${encodeURIComponent(l.phone)}?text=${encodeURIComponent(texto)}`;

/** Aprovar cada site antes do envio? (Mensagens; padrão: sim) */
const aprovarAntes = () => !CONFIG.settings || CONFIG.settings.aprovarAntes !== false;

/** Por que este site ainda não pode ser aprovado ('' = pode). */
function bloqueioAprovar(p) {
  if (!p.ligada) return '';
  if (p.montando) return 'O site ainda está sendo montado.';
  if (!p.existe || p.versao !== 2) return 'Esta empresa ainda não tem o site novo: clique em Refazer site.';
  if (p.desativadaEm) return 'O site está desativado: reative para aprovar.';
  if (p.status === 'reprovado' || p.situacao === 'com_erro') return 'O site foi reprovado (erro técnico) e não pode ser enviado: refaça o site.';
  if (!p.pronta) return p.valida ? 'O link do site não foi validado: clique em Validar link ou refaça o site.' : 'O site expirou: refaça o site (o link continua o mesmo).';
  return '';
}

/** Aprovação do site e da mensagem (ficha): com "Aprovar antes" ligado, o robô só envia o que você aprovou. */
function aprovacaoHtml(l) {
  const p = l.previa || {};
  if (l.aprovada) {
    return `<p class="ap-ok small"><strong>Aprovada</strong>${p.aprovadaEm ? ` em ${esc(when(p.aprovadaEm))}` : ''}: sai no envio automático, na vez dela. Mudar a mensagem ou refazer o site pede aprovação de novo.</p>
      <div class="actions"><button class="btn btn-ghost btn-sm" type="button" data-site="desaprovar">Desfazer aprovação</button></div>`;
  }
  // A aprovação que você tinha dado deixou de valer porque a nota caiu (o site foi avaliado de novo, com a mesma página)
  const perdida = p.aprovacaoPerdidaPelaNota ? `<p class="ap-erro small"><strong>A sua aprovação não vale mais:</strong> o site foi avaliado de novo e ficou abaixo do padrão (${p.qualidade && Number.isFinite(p.qualidade.minima) ? `menor nota ${esc(String(p.qualidade.minima))}` : 'nota menor que 9'}). O robô não manda site abaixo do padrão que você não viu: aprove de novo, se quiser mandar assim.</p>` : '';
  if (!aprovarAntes() && !perdida) return '';
  const bloqueio = bloqueioAprovar(p);
  if (bloqueio) return `<p class="ap-erro small">${esc(bloqueio)}</p>`;
  return `${perdida}<div class="actions"><button class="btn btn-primary btn-sm" type="button" data-site="aprovar">Aprovar ${p.ligada ? 'site e mensagem' : 'mensagem'}</button>
      <span class="muted small">${p.status === 'revisao_manual' ? 'O site está em "Aguardando revisão manual" (veja por que não sai sozinho).' : 'O texto da caixa vai como está.'}</span></div>`;
}

/** Mensagem de prospecção escrita pela IA para esta empresa. */
function iaHtml(l) {
  const m = l.mensagemIA || {};
  const p = l.previa || {};
  if (l.contactedAt) return '<p class="muted small">Esta empresa já foi abordada. A mensagem enviada fica em "Suas anotações".</p>';
  if (!CONFIG.ia.configurada) return '<p class="muted small">Coloque a chave da IA (ANTHROPIC_API_KEY) nas variáveis do Railway para a IA escrever as mensagens. Veja o README.</p>';
  if (p.montando && !m.texto) return '<p class="muted small">A IA escreve a mensagem no fim da montagem do site, já com o link (veja o andamento em "Site da empresa").</p>';
  if (!m.texto) {
    return `${m.erro ? `<p class="error small">A última tentativa não deu certo: ${esc(m.erro)}</p>` : ''}
      ${m.desatualizada ? '<p class="muted small">A mensagem escrita antes é de antes de mudar as instruções, o modelo, o seu nome, os dados da empresa ou o site. Escreva de novo.</p>' : ''}
      <div class="actions">
        <button class="btn btn-primary btn-sm" id="d-ia-escrever" type="button"${m.escrevendo ? ' disabled' : ''}>${m.escrevendo ? 'A IA está escrevendo...' : (p.ligada && !(p.existe && p.versao === 2 && p.valida) ? 'Montar o site e escrever a mensagem' : 'Escrever mensagem')}</button>
        <span class="muted small" id="d-ia-msg" aria-live="polite"></span>
      </div>
      <p class="muted small">A IA lê os dados desta empresa no Google e escreve uma mensagem só para ela${p.ligada ? ', com o link do site' : ''}.</p>`;
  }
  return `<textarea id="d-ia-texto" rows="8" maxlength="2000" aria-label="Mensagem para ${esc(l.name)}">${esc(m.texto)}</textarea>
    <p class="muted small">${m.editada ? 'Editada por você: é enviada como está.' : `Argumento: ${esc(m.argumento || '—')}`}${m.dadosUsados && m.dadosUsados.length ? ` · Usou: ${esc(m.dadosUsados.join('; '))}` : ''}</p>
    ${p.montando ? '<p class="muted small">O site está sendo refeito: a mensagem nova sai no fim da montagem.</p>' : aprovacaoHtml(l)}
    <div class="actions">
      ${l.mobile ? `<a class="btn btn-wa btn-sm" id="d-ia-wa" target="_blank" rel="noopener" data-wa-open="${esc(l.id)}" href="${esc(waLink(l, m.texto))}">Abrir no WhatsApp com a mensagem</a>` : ''}
      <button class="btn btn-ghost btn-sm" id="d-ia-salvar" type="button">Salvar edição</button>
      <button class="btn btn-ghost btn-sm" id="d-ia-outra" type="button">Escrever outra</button>
      <button class="btn btn-ghost btn-sm" id="d-ia-copiar" type="button">Copiar</button>
      <span class="muted small" id="d-ia-msg" aria-live="polite"></span>
    </div>
    <p class="muted small">No envio automático, é esta a mensagem que a empresa recebe (a saudação acompanha o horário). Abrir no WhatsApp por aqui tira a empresa do envio automático.</p>`;
}

// ─── Versão oficial do agendamento (barbearia ou consultório que fechou) ──────
// A senha inicial (ou a nova) aparece uma vez só: fica aqui até fechar a ficha.
let SENHA_MOSTRADA = null;
const PEND_OK = { servicos: 'Serviços revisados', profissionais: 'Profissional cadastrado', horario: 'Horário confirmado' };
const PEND_OK_OD = { ...PEND_OK, servicos: 'Atendimentos revisados' };

/**
 * Consultório: o responsável técnico e o CRO (obrigatórios para ativar e para exportar o .zip) e os textos opcionais
 * (especialidades registradas, formação e o texto aprovado pelo consultório). Os mesmos campos antes e depois de ativar.
 */
function consultorioForm(k = {}, aberto = false) {
  const campo = (id, rotulo, ctrl, ajuda = '') => `<div class="of-campo"><label class="small" for="${id}">${rotulo}</label>${ctrl}${ajuda ? `<span class="muted small">${ajuda}</span>` : ''}</div>`;
  const opcionais = Boolean(k.especialidades || k.formacao || k.texto);
  return `<div class="of-consultorio">
      <div class="of-campos2">
        ${campo('d-od-resp', 'Responsável técnico (nome completo)', `<input id="d-od-resp" maxlength="120" autocomplete="off" value="${esc(k.responsavel || '')}">`)}
        ${campo('d-od-cro', 'CRO do responsável técnico', `<input id="d-od-cro" maxlength="24" autocomplete="off" placeholder="Ex.: SP 12345" value="${esc(k.cro || '')}">`)}
      </div>
      <details class="of-opcionais"${opcionais || aberto ? ' open' : ''}><summary class="small">Opcional: especialidades registradas, formação e texto do consultório</summary>
        ${campo('d-od-esp', 'Especialidades registradas no CRO', `<input id="d-od-esp" maxlength="200" autocomplete="off" placeholder="Ex.: Ortodontia" value="${esc(k.especialidades || '')}">`, 'Só especialidades com registro no conselho.')}
        ${campo('d-od-form', 'Formação', `<input id="d-od-form" maxlength="200" autocomplete="off" value="${esc(k.formacao || '')}">`)}
        ${campo('d-od-texto', 'Texto aprovado pelo consultório', `<textarea id="d-od-texto" maxlength="600" rows="3">${esc(k.texto || '')}</textarea>`, 'Sem promessas de resultado, preços nem avaliações (regras do CFO).')}
      </details>
    </div>`;
}
const consultorioDoForm = () => ({
  responsavel: ($('#d-od-resp') || {}).value || '', cro: ($('#d-od-cro') || {}).value || '',
  especialidades: ($('#d-od-esp') || {}).value || '', formacao: ($('#d-od-form') || {}).value || '', texto: ($('#d-od-texto') || {}).value || ''
});

/**
 * Consultório: fotos autorizadas pelo consultório (retrato de cada profissional e fotos reais do consultório). Entram só
 * no site oficial (.zip), nunca na demonstração. Cada envio exige a caixa da autorização; "Remover" apaga os arquivos.
 */
const LOCAIS_FOTO = { recepcao: 'Recepção', sala: 'Sala de atendimento', equipamentos: 'Equipamentos', fachada: 'Fachada', ambiente: 'Ambiente' };
function fotosOficialHtml(l, o) {
  const fotos = o.fotos || [];
  const id = encodeURIComponent(l.id);
  const lim = o.fotosLimite || 9;
  const nCons = fotos.filter(f => f.tipo === 'consultorio').length;
  const pessoas = o.retratosPossiveis || [];
  const item = (f) => `<li class="of-foto${f.valeNoSite ? '' : ' of-foto-fora'}">
        <img src="/api/leads/${id}/oficial/fotos/${encodeURIComponent(f.id)}/480" alt="${esc(f.alt)}" loading="lazy" width="88" height="${Math.round(88 * (f.h || 1) / (f.w || 1))}">
        <span class="small"><strong>${esc(f.tipo === 'retrato' ? `Retrato: ${f.nome}` : LOCAIS_FOTO[f.local] || 'Consultório')}</strong><br><span class="muted">autorização registrada em ${esc(dataCurta(f.autorizadoEm))}</span>${!f.valeNoSite
    ? `<br><span class="of-foto-aviso">Fora do site: ${esc(f.nome)} não está mais ${f.quem === 'rt' ? 'como responsável técnico' : 'na agenda'} com esse nome.</span>`
    : f.tipo === 'retrato' && f.quem !== 'rt' && !o.agendaAberta ? '<br><span class="muted">Na equipe do site, aparece quando a agenda estiver aberta.</span>' : ''}</span>
        <button class="btn btn-ghost btn-sm" type="button" data-oficial="foto-remover" data-foto="${esc(f.id)}">Remover</button>
      </li>`;
  return `<div class="of-site of-fotos"><p class="small"><strong>Fotos autorizadas pelo consultório</strong> <span class="muted">(só no site oficial, nunca na demonstração)</span></p>
      <p class="muted small">Retratos dos dentistas e fotos reais do consultório enviadas por ele. No site oficial (.zip), os retratos entram na seção do profissional e da equipe, e as fotos do consultório no topo, em "Sobre" e em "Estrutura", sem o selo de imagem ilustrativa.</p>
      ${fotos.length ? `<ul class="of-fotos-lista">${fotos.map(item).join('')}</ul>` : ''}
      <div class="of-foto-form">
        <div class="of-campos2">
          <div class="of-campo"><label class="small" for="d-foto-tipo">Tipo</label><select id="d-foto-tipo"><option value="consultorio">Foto do consultório (${nCons} de ${lim})</option>${pessoas.length ? '<option value="retrato">Retrato de um profissional</option>' : ''}</select></div>
          <div class="of-campo" id="d-foto-local-campo"><label class="small" for="d-foto-local">Onde foi tirada</label><select id="d-foto-local">${Object.entries(LOCAIS_FOTO).map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></div>
          <div class="of-campo" id="d-foto-quem-campo" hidden><label class="small" for="d-foto-quem">De quem é o retrato</label><select id="d-foto-quem">${pessoas.map(p => `<option value="${esc(p.quem)}">${esc(p.nome)}${p.rt ? ' (responsável técnico)' : ''}</option>`).join('')}</select></div>
        </div>
        <div class="of-campo"><label class="small" for="d-foto-alt">Descrição da foto (opcional)</label><input id="d-foto-alt" maxlength="140" autocomplete="off" placeholder="Ex.: Recepção com poltronas e balcão"></div>
        <div class="of-campo"><label class="small" for="d-foto-arq">Arquivo (JPEG ou PNG, até 12 MB)</label><input id="d-foto-arq" type="file" accept="image/jpeg,image/png"></div>
        <img id="d-foto-previa" class="of-foto-previa" alt="Prévia da foto escolhida" hidden>
        <label class="of-autorizo small"><input type="checkbox" id="d-foto-autorizo"> O consultório autorizou o uso desta foto no site oficial, e as pessoas que aparecem nela também autorizaram.</label>
        <div class="actions"><button class="btn btn-ghost btn-sm" type="button" data-oficial="foto-enviar">Enviar foto</button><span class="muted small" id="d-foto-msg" aria-live="polite"></span></div>
      </div>
    </div>`;
}

/** Envia a foto escolhida: a imagem pura no corpo (a api() manda JSON) e os dados no endereço. */
async function enviarFotoOficial(t) {
  const l = CURRENT;
  const out = (s) => { const m = $('#d-foto-msg'); if (m) m.textContent = s; };
  const arq = ($('#d-foto-arq') || {}).files ? $('#d-foto-arq').files[0] : null;
  if (!arq) return out('Escolha o arquivo da foto.');
  if (!$('#d-foto-autorizo').checked) return out('Marque a autorização do consultório (e das pessoas da foto) antes de enviar.');
  if (arq.size > 12 * 1024 * 1024) return out('A foto passa de 12 MB. Peça uma versão menor ao consultório.');
  const tipo = $('#d-foto-tipo').value;
  const q = new URLSearchParams({ tipo, autorizado: '1', alt: ($('#d-foto-alt') || {}).value || '' });
  if (tipo === 'retrato') q.set('quem', $('#d-foto-quem').value); else q.set('local', $('#d-foto-local').value);
  t.disabled = true;
  out('Enviando e preparando a foto...');
  try {
    const res = await fetch(`/api/leads/${encodeURIComponent(l.id)}/oficial/fotos?${q}`, { method: 'POST', headers: { 'Content-Type': arq.type || 'application/octet-stream' }, body: arq });
    if (res.status === 401) { window.location.href = '/login'; return; }
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(json.error || `Erro ${res.status}`), { data: json });
    atualizarFicha(json.ficha, { oficial: true });
    out('Foto salva ✓ Exporte o .zip de novo para o site mostrar.');
  } catch (err) {
    t.disabled = false;
    if (err.data && err.data.ficha) atualizarFicha(err.data.ficha, { oficial: true });
    out(err.message);
  }
}

/** "Remover": apaga os arquivos da foto; ela sai do site oficial na próxima exportação do .zip. */
async function removerFotoOficial(t) {
  const out = (s) => { const m = $('#d-foto-msg'); if (m) m.textContent = s; };
  if (!confirm('Remover esta foto? Os arquivos são apagados, e ela sai do site oficial quando você exportar o .zip de novo.')) return;
  t.disabled = true;
  try {
    const r = await api(`/api/leads/${encodeURIComponent(CURRENT.id)}/oficial/fotos/${encodeURIComponent(t.dataset.foto)}`, { method: 'DELETE' });
    atualizarFicha(r.ficha, { oficial: true });
    out('Foto removida. Exporte o .zip de novo para o site oficial ficar sem ela.');
  } catch (err) {
    t.disabled = false;
    out(err.message);
  }
}

// Fotos autorizadas: o tipo escolhe o campo (onde foi tirada / de quem é), e a foto escolhida aparece em prévia
$('#d-body').addEventListener('change', (e) => {
  const form = e.target.closest && e.target.closest('.of-foto-form');
  if (!form) return;
  form.dataset.dirty = '1';
  if (e.target.id === 'd-foto-tipo') {
    const retrato = e.target.value === 'retrato';
    $('#d-foto-local-campo').hidden = retrato;
    $('#d-foto-quem-campo').hidden = !retrato;
  }
  if (e.target.id === 'd-foto-arq') {
    const img = $('#d-foto-previa');
    const arq = e.target.files && e.target.files[0];
    img.hidden = true;
    img.removeAttribute('src');
    $('#d-foto-msg').textContent = '';
    if (!arq) return;
    if (!/^image\/(jpeg|png)$/.test(arq.type)) { $('#d-foto-msg').textContent = /hei[cf]/i.test(arq.type + arq.name) ? 'Foto em HEIC não é aceita. No iPhone, peça a foto em JPEG (Ajustes › Câmera › Formatos › "Mais compatível").' : 'Escolha uma foto em JPEG ou PNG.'; return; }
    if (arq.size > 12 * 1024 * 1024) { $('#d-foto-msg').textContent = 'A foto passa de 12 MB. Peça uma versão menor ao consultório.'; return; }
    // Prévia por data URL (a política de segurança da tela não aceita blob:)
    const leitor = new FileReader();
    leitor.onload = () => { if (e.target.files[0] === arq) { img.src = leitor.result; img.hidden = false; } };
    leitor.readAsDataURL(arq);
  }
});

function oficialHtml(l) {
  const o = l.oficial;
  if (!o) return '';
  const od = o.nicho === 'odontologia';
  const tx = (barbearia, odonto) => (od ? odonto : barbearia);
  const msg = '<span class="muted small" id="d-oficial-msg" aria-live="polite"></span>';
  if (!o.existe && od) {
    return `<p class="small">Para quando o consultório fechar com você. Liga o <strong>agendamento de verdade</strong> (grava no servidor, sem horário duplicado, com confirmação na hora ou pelo consultório e código para consultar, cancelar e remarcar) e o <strong>painel do consultório com senha</strong>. A agenda começa fechada para pacientes: o consultório confere os atendimentos (duração e tipo de confirmação), cadastra os profissionais, confere o horário e abre.</p>
      <p class="small">Preencha com os dados que o consultório confirmou. O nome e o CRO do responsável técnico vão no rodapé do site oficial (exigência do CFO): sem eles, o .zip do site não sai.</p>
      ${consultorioForm()}
      ${o.motivos && o.motivos.length ? `<ul class="of-motivos small">${o.motivos.map(m => `<li>${esc(m)}</li>`).join('')}</ul>` : ''}
      <div class="actions"><button class="btn btn-primary btn-sm" type="button" data-oficial="ativar"${o.podeAtivar ? '' : ' disabled'}>Ativar versão oficial</button>${msg}</div>`;
  }
  if (!o.existe) {
    return `<p class="small">Para quando a barbearia fechar com você. Liga o <strong>agendamento de verdade</strong> (grava no servidor, sem horário duplicado, com código para consultar, cancelar e remarcar) e o <strong>painel do dono com senha</strong>. A agenda começa fechada para clientes: o dono revisa os serviços (duração e preço), cadastra a equipe, confere o horário e abre.</p>
      ${o.motivos && o.motivos.length ? `<ul class="of-motivos small">${o.motivos.map(m => `<li>${esc(m)}</li>`).join('')}</ul>` : ''}
      <div class="actions"><button class="btn btn-primary btn-sm" type="button" data-oficial="ativar"${o.podeAtivar ? '' : ' disabled'}>Ativar versão oficial</button>${msg}</div>`;
  }
  if (o.danificada) {
    return `<p class="ap-erro small"><strong>O arquivo da agenda está danificado.</strong> O agendamento online e o painel ficam fora do ar (nada é apagado) até você restaurar a cópia de segurança: a versão de antes da última mudança ou, sem ela, a cópia do dia.</p>
      <div class="actions"><button class="btn btn-primary btn-sm" type="button" data-oficial="restaurar">Restaurar a cópia de segurança</button>${msg}</div>`;
  }
  const u = o.urls || {};
  const senha = SENHA_MOSTRADA && SENHA_MOSTRADA.id === l.id ? SENHA_MOSTRADA.senha : '';
  const estado = o.situacao === 'suspensa' ? '<span class="pill pill-error">Conta suspensa</span>'
    : o.agendaAberta ? `<span class="pill pill-connected">Agenda aberta para ${tx('clientes', 'pacientes')}</span>` : `<span class="pill pill-qr">Agenda fechada para ${tx('clientes', 'pacientes')}</span>`;
  const pend = o.pendencias || [];
  const pronta = pend.length > 0 && pend.every(p => p.ok);
  const c = o.contagens || {};
  const botao = (acao, texto, extra = '') => `<button class="btn btn-ghost btn-sm" type="button" data-oficial="${acao}"${extra}>${texto}</button>`;
  const link = (rotulo, url, chave) => (url ? `<dt>${rotulo}</dt><dd><a href="${esc(url)}" target="_blank" rel="noopener">${esc(url)}</a> ${botao(`copiar-${chave}`, 'Copiar')}</dd>` : '');
  return `<p class="of-estado">${estado} <span class="muted small">ativada em ${esc(dataCurta(o.criadaEm))}</span></p>
    ${senha ? `<div class="of-senha" role="status"><p><strong>${tx('Senha do painel do dono', 'Senha do painel do consultório')}</strong> (aparece só agora):</p>
      <p class="of-senha-linha"><code id="d-oficial-senha">${esc(senha)}</code> ${botao('copiar-senha', 'Copiar senha')}</p>
      <p class="muted small">${tx('Passe ao dono junto com o link do painel e peça para ele trocar por uma senha só dele (botão "Senha" no painel). Se perder, gere outra.',
    'Passe ao consultório junto com o link do painel e peça para trocar por uma senha só do consultório (botão "Senha" no painel). Se perder, gere outra.')}</p></div>` : ''}
    <dl class="info of-links">
      ${link('Agendamento', u.agendar, 'agendar')}
      ${link(tx('Painel do dono', 'Painel do consultório'), u.painel, 'painel')}
      ${u.curto ? `<dt>Link curto</dt><dd>${esc(u.curto)} <span class="muted small">(leva ao site do cliente, se informado abaixo; sem ele, ao agendamento)</span></dd>` : ''}
      <dt>Senha</dt><dd>${o.senhaInicial ? tx('o dono ainda usa a senha inicial', 'o consultório ainda usa a senha inicial') : `${tx('trocada pelo dono', 'trocada pelo consultório')}${o.senhaTrocadaEm ? ` em ${esc(dataCurta(o.senhaTrocadaEm))}` : ''}`}</dd>
      <dt>Números</dt><dd>${c.servicosAtivos || 0} ${c.servicosAtivos === 1 ? tx('serviço ativo', 'atendimento ativo') : tx('serviços ativos', 'atendimentos ativos')}${c.servicosRevisar ? ` (${c.servicosRevisar} a revisar)` : ''} · ${c.profissionaisAtivos || 0} ${c.profissionaisAtivos === 1 ? 'profissional' : 'profissionais'} · ${c.futuros || 0} ${c.futuros === 1 ? 'agendamento futuro' : 'agendamentos futuros'}${od ? ` · ${c.solicitacoes || 0} ${c.solicitacoes === 1 ? 'solicitação aguardando' : 'solicitações aguardando'}` : ''} · ${c.pelaInternet30 || 0} pelo site nos últimos 30 dias</dd>
    </dl>
    ${!o.agendaAberta && o.situacao !== 'suspensa' ? `<p class="small"><strong>Para abrir a agenda:</strong></p><ul class="of-pend small">${pend.map(p => `<li class="${p.ok ? 'ok' : 'falta'}">${p.ok ? '✓' : '✕'} ${esc(p.ok ? ((od ? PEND_OK_OD : PEND_OK)[p.id] || 'Pronto') : p.texto)}</li>`).join('')}</ul>
      <p class="muted small">${tx('Quem completa isso é o dono, no painel.', 'Quem completa isso é o consultório, no painel.')} Você também pode entrar no painel daqui (logado no sistema), com o aviso "Acesso da GBL".</p>` : ''}
    ${od ? `<div class="of-site"><p class="small"><strong>Responsável técnico e textos do site oficial</strong></p>${consultorioForm(o.consultorio || {})}
      <div class="actions">${botao('consultorio', 'Salvar dados do consultório')}</div></div>
    ${fotosOficialHtml(l, o)}` : ''}
    <div class="of-site"><label class="small" for="d-oficial-site">Endereço do site do cliente (opcional)</label>
      <div class="insta-edit"><input id="d-oficial-site" type="url" inputmode="url" placeholder="${tx('https://www.barbearia.com.br', 'https://www.consultorio.com.br')}" value="${esc(o.siteUrl || '')}">${botao('site', 'Salvar')}</div></div>
    <div class="actions">
      ${o.situacao === 'suspensa' ? '' : o.agendaAberta ? botao('fechar', 'Fechar agenda') : botao('abrir', 'Abrir agenda', pronta ? '' : ' disabled title="Falta completar a lista acima"')}
      ${botao('senha', 'Gerar nova senha')}
      ${o.situacao === 'suspensa' ? botao('reativar', 'Reativar conta') : botao('suspender', 'Suspender conta')}
      ${msg}
    </div>
    <p class="muted small">${tx('O site oficial continua saindo pelo "Exportar (.zip)" em "Site da empresa": com a versão oficial ativa, os botões de agendar do .zip levam a este agendamento de verdade.',
    'O site oficial sai pelo "Exportar (.zip)" em "Site da empresa", com o responsável técnico e o CRO no rodapé e sem tratamentos de exemplo. Com a agenda aberta, os botões de agendar do .zip levam a este agendamento de verdade.')}</p>
    ${(o.eventos || []).length ? `<details class="small hist"><summary>Histórico da versão oficial (${o.eventos.length})</summary>
      <ul>${o.eventos.map(e => `<li><span class="muted">${esc(when(e.em))}</span> ${esc(e.texto)}${e.por === 'dono' ? ` <span class="muted">${tx('(dono)', '(consultório)')}</span>` : ''}</li>`).join('')}</ul></details>` : ''}`;
}

/** Botões do quadro "Versão oficial". */
async function acaoOficial(t, acao) {
  const l = CURRENT;
  const id = encodeURIComponent(l.id);
  const o = l.oficial || {};
  const out = (s) => { const m = $('#d-oficial-msg'); if (m) m.textContent = s; };
  if (acao === 'foto-enviar') return enviarFotoOficial(t);
  if (acao === 'foto-remover') return removerFotoOficial(t);
  if (acao.startsWith('copiar-')) {
    const v = acao === 'copiar-senha' ? (SENHA_MOSTRADA && SENHA_MOSTRADA.senha) : (o.urls || {})[acao.slice(7)];
    try { await navigator.clipboard.writeText(v || ''); out('Copiado ✓'); } catch (err) { out('Não deu para copiar: selecione e copie.'); }
    return;
  }
  const od = o.nicho === 'odontologia';
  const confirma = od ? {
    ativar: `Ativar a versão oficial do consultório ${l.name}? O agendamento de verdade e o painel com senha passam a existir, com a agenda fechada para pacientes até o consultório revisar tudo e abrir.`,
    senha: 'Gerar uma nova senha? A senha atual para de valer e todos os aparelhos do consultório saem do painel.',
    fechar: 'Fechar a agenda para pacientes? Ninguém agenda pelo site até abrir de novo. Os agendamentos feitos continuam valendo.',
    suspender: 'Suspender a conta? O agendamento online e o painel do consultório saem do ar até você reativar. Nada é apagado.',
    restaurar: 'Restaurar a cópia de segurança da agenda? Volta a versão de antes da última mudança (ou, sem ela, a cópia do dia): o que mudou depois dela se perde. O arquivo danificado fica guardado. Se a cópia estiver incompleta, a agenda fica fechada para pacientes até o consultório conferir.'
  }[acao] : {
    ativar: `Ativar a versão oficial da ${l.name}? O agendamento de verdade e o painel com senha passam a existir, com a agenda fechada para clientes até o dono revisar tudo e abrir.`,
    senha: 'Gerar uma nova senha? A senha atual para de valer e todos os aparelhos do dono saem do painel.',
    fechar: 'Fechar a agenda para clientes? Ninguém agenda pelo site até abrir de novo. Os agendamentos feitos continuam valendo.',
    suspender: 'Suspender a conta? O agendamento online e o painel do dono saem do ar até você reativar. Nada é apagado.',
    restaurar: 'Restaurar a cópia de segurança da agenda? Volta a versão de antes da última mudança (ou, sem ela, a cópia do dia): o que mudou depois dela se perde. O arquivo danificado fica guardado. Se a cópia estiver incompleta, a agenda fica fechada para clientes até o dono conferir.'
  }[acao];
  if (confirma && !confirm(confirma)) return;
  // Consultório: o responsável técnico e o CRO vão junto na ativação; depois, "Salvar dados do consultório"
  const rota = acao === 'site' ? `/api/leads/${id}/oficial` : acao === 'consultorio' ? `/api/leads/${id}/oficial/consultorio` : `/api/leads/${id}/oficial/${acao}`;
  const body = acao === 'site' ? { siteUrl: ($('#d-oficial-site') || {}).value || '' }
    : acao === 'consultorio' || (acao === 'ativar' && od) ? { consultorio: consultorioDoForm() } : undefined;
  t.disabled = true;
  out(acao === 'ativar' ? 'Ativando...' : 'Salvando...');
  for (const el of document.querySelectorAll('.of-consultorio [aria-invalid]')) el.removeAttribute('aria-invalid');
  try {
    const r = await api(rota, { method: acao === 'site' || acao === 'consultorio' ? 'PUT' : 'POST', body });
    if (r.senha) SENHA_MOSTRADA = { id: l.id, senha: r.senha };
    atualizarFicha(r.ficha, { oficial: true });
    out({ ativar: 'Versão oficial ativada ✓ Copie a senha agora.', senha: 'Nova senha gerada ✓ Copie agora.', abrir: 'Agenda aberta ✓', fechar: 'Agenda fechada.', suspender: 'Conta suspensa.', reativar: 'Conta reativada ✓', restaurar: 'Agenda restaurada ✓', site: 'Endereço salvo ✓', consultorio: 'Dados do consultório salvos ✓ Exporte o .zip de novo para o site mostrar.' }[acao] || 'Pronto ✓');
  } catch (err) {
    t.disabled = false;
    if (err.data && err.data.ficha) { atualizarFicha(err.data.ficha); }
    // Os campos do consultório com problema ficam marcados (o texto do erro diz o que conferir)
    const campos = (err.data && err.data.campos) || {};
    const ids = { responsavel: 'd-od-resp', cro: 'd-od-cro', especialidades: 'd-od-esp', formacao: 'd-od-form', texto: 'd-od-texto' };
    for (const k of Object.keys(campos)) { const el = $(`#${ids[k]}`); if (el) el.setAttribute('aria-invalid', 'true'); }
    if (campos.especialidades || campos.formacao || campos.texto) { const d = $('.of-opcionais'); if (d) d.open = true; }
    out(err.message);
  }
}

function renderDetail(l) {
  CURRENT = l;
  $('#d-name').textContent = l.name;
  $('#d-sub').textContent = [segLabel(l.segment), l.category !== segLabel(l.segment) ? l.category : '', [l.city, l.uf].filter(Boolean).join(' - ')].filter(Boolean).join(' · ');
  const i = l.intel;
  // As fotos do Google não ficam guardadas (regra do Google): a ficha mostra quantas são e, no botão, as fotos ao vivo
  const fg = l.fotosGoogle || { total: (l.photos || []).length, daEmpresa: 0 };
  FOTOS_VIVO = [];
  const gallery = fg.total
    ? `<p>${fg.total >= 10 ? 'Pelo menos 10 fotos' : `${fg.total} foto${fg.total > 1 ? 's' : ''}`} no Google Maps${fg.daEmpresa ? ` (${fg.daEmpresa} publicada${fg.daEmpresa > 1 ? 's' : ''} pela própria empresa)` : ''}.</p>
       <div class="actions"><button class="btn btn-ghost btn-sm" id="d-fotos-google" type="button">🖼️ Ver fotos do Google (ao vivo)</button></div>
       <div id="d-fotos-google-lista" aria-live="polite"></div>
       <p class="muted small">As fotos do Google aparecem só ao vivo, com o crédito de quem publicou: a regra do Google não permite baixar nem guardar as fotos. Cada foto mostrada conta no limite de fotos do Google por dia (Mensagens e IA). Para o site oficial, use fotos enviadas ou autorizadas pela empresa.</p>`
    : '<p class="muted">O Google não tem fotos desta empresa.</p>';
  // A ficha em texto e em JSON, num clique (as fotos do Google não vão: a regra do Google não permite)
  const kitBox = `<div class="actions kit">
      <a class="btn btn-primary btn-sm" href="/api/leads/${esc(encodeURIComponent(l.id))}/kit.zip" download>📥 Baixar dados (.zip)</a>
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
      </blockquote>`).join('') + '<p class="muted small">O Google mostra no máximo 5 avaliações por empresa (as mais relevantes), então pode haver outras reclamações no Google Maps. Use as reclamações como argumento na conversa (o site não mostra avaliações).</p>'
    : '<p class="muted">Sem avaliações com texto.</p>';

  const via = { automatico: ' pelo envio automático', celular: ' pelo celular' };
  const history = [
    l.contactedAt ? `<p class="small">💬 Mensagem enviada em <strong>${esc(when(l.contactedAt))}</strong>${via[l.contactedVia] || ''}.</p>` : '',
    l.autoMessage ? `<details class="small"><summary>Ver a mensagem enviada</summary><div class="bubble">${esc(l.autoMessage)}</div></details>` : '',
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
      <button class="btn btn-ghost btn-sm danger" id="d-delete"${l.oficial && l.oficial.existe ? ' disabled title="Barbearia com a versão oficial ativada: não pode ser excluída"' : ''}>Excluir empresa</button>
      <span class="muted small" id="d-msg"></span>
    </div>`;

  $('#d-body').innerHTML = `
    <div class="score">
      <div class="score-num lvl-${esc(i.level)}">${i.score}<small>pontos</small></div>
      <div><strong>Prioridade ${LEVEL[i.level]}</strong><div class="muted small">${esc(i.reasons.join(' · '))}</div></div>
    </div>
    ${section('Mensagem de prospecção', `<div id="d-ia">${iaHtml(l)}</div>`)}
    ${section('Site da empresa', `<div id="d-previa">${previaHtml(l)}</div>`)}
    ${l.oficial ? section('Versão oficial do agendamento', `<div id="d-oficial">${oficialHtml(l)}</div>`) : ''}
    ${section(`Fotos (${fg.total >= 10 ? '10+' : fg.total})`, gallery + kitBox)}
    ${section('Fotos da empresa (autorizadas)', '<div id="d-fotos-reais"><p class="muted small">Carregando as fotos…</p></div>')}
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
  carregarFotosReais();
}

async function openDetail(id) {
  try {
    renderDetail(await api(`/api/leads/${encodeURIComponent(id)}`));
    $('#detail').showModal();
    $('#d-body').scrollTop = 0;
    acompanharFicha();
  } catch (e) { alert(e.message); }
}

$('#d-close').addEventListener('click', () => $('#detail').close());
$('#detail').addEventListener('close', () => { SENHA_MOSTRADA = null; });
$('#detail').addEventListener('close', () => { clearTimeout(fichaTimer); loadLeads(); if (activeTab() === 'whatsapp') { loadAutosend(); if (SUB === 'aprovar') loadAprovar(); } });

// Abriu o WhatsApp de uma empresa por aqui: ela sai do envio automático (para não receber duas mensagens)
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-wa-open]');
  if (a) fetch(`/api/leads/${encodeURIComponent(a.dataset.waOpen)}/whatsapp-aberto`, { method: 'POST', keepalive: true }).catch(() => {});
});
// O link "Abrir no WhatsApp com a mensagem" acompanha o que você está editando
$('#d-body').addEventListener('input', (e) => {
  // Consultório: o que você digita no responsável técnico e no CRO não some quando a ficha se atualiza sozinha
  const k = e.target.closest && e.target.closest('.of-consultorio, .of-foto-form');
  if (k) k.dataset.dirty = '1';
  if (e.target.id !== 'd-ia-texto' || !CURRENT) return;
  e.target.dataset.dirty = '1';
  const a = $('#d-ia-wa');
  if (a) a.href = waLink(CURRENT, e.target.value);
});

/**
 * Mostra a ficha atualizada (site e mensagem) sem perder o que você está digitando na mensagem.
 * Enquanto o site é montado, a ficha se atualiza sozinha a cada 2,5 s.
 */
let fichaTimer = null;
function atualizarFicha(l, { forcar = false, oficial = false } = {}) {
  CURRENT = l;
  if ($('#d-previa')) $('#d-previa').innerHTML = previaHtml(l);
  const of = $('#d-oficial');
  if (of && (forcar || oficial || !of.querySelector('.of-consultorio[data-dirty], .of-foto-form[data-dirty]'))) of.innerHTML = oficialHtml(l);
  const ta = $('#d-ia-texto');
  if (forcar || !ta || !ta.dataset.dirty) { if ($('#d-ia')) $('#d-ia').innerHTML = iaHtml(l); }
  acompanharFicha();
}
function acompanharFicha() {
  clearTimeout(fichaTimer);
  const l = CURRENT;
  if (!l || !l.previa || !(l.previa.montando || (l.previa.padrao && l.previa.padrao.capturando) || (l.mensagemIA && l.mensagemIA.escrevendo))) return;
  fichaTimer = setTimeout(async () => {
    if (!$('#detail').open || CURRENT !== l) return;
    try {
      const novo = await api(`/api/leads/${encodeURIComponent(l.id)}`);
      if ($('#detail').open && CURRENT === l) atualizarFicha(novo);
    } catch (e) { acompanharFicha(); }
  }, 2500);
}

/** Botões do site e da aprovação (ficha). */
async function acaoSite(t, acao) {
  const l = CURRENT;
  const id = encodeURIComponent(l.id);
  const p = l.previa || {};
  const out = (s) => { const m = acao === 'aprovar' || acao === 'desaprovar' ? $('#d-ia-msg') : $('#d-previa-msg'); if (m) m.textContent = s; };
  if (acao === 'copiar') {
    try { await navigator.clipboard.writeText(p.url); out('Link copiado ✓'); }
    catch (err) { out('Não deu para copiar: selecione o link e copie.'); }
    return;
  }
  if (acao === 'exportar') return exportarZip(l.id, t, out);
  if (acao === 'refazer' && p.existe && !confirm(`Refazer o site da ${l.name}? A IA monta de novo (cerca de US$ 0,20 a 0,30), o link continua o mesmo e a mensagem precisa ser aprovada de novo.`)) return;
  if (acao === 'desativar' && !confirm('Desativar o site? O link passa a mostrar "demonstração indisponível" e a empresa sai do envio até você reativar.')) return;
  if (acao === 'aprovar' && confirmarAprovar(p) && !confirm(confirmarAprovar(p))) return;
  const atualPadrao = p.padrao && p.padrao.atual;
  if (acao === 'padrao' && !confirm(`Usar o site da ${l.name} como padrão de qualidade da odontologia? A revisão de cada site novo de odontologia passa a comparar o acabamento com ele${atualPadrao ? ` (no lugar de ${atualPadrao.nome})` : ''}.`)) return;
  if (acao === 'tirar-padrao' && !confirm('Tirar este site do padrão de qualidade? A revisão dos sites novos de odontologia deixa de comparar com ele.')) return;
  const rotas = {
    refazer: `/api/leads/${id}/previa`, validar: `/api/leads/${id}/previa/validar`, desativar: `/api/leads/${id}/previa/desativar`,
    reativar: `/api/leads/${id}/previa/reativar`, aprovar: `/api/leads/${id}/aprovar`, desaprovar: `/api/leads/${id}/desaprovar`,
    padrao: `/api/leads/${id}/padrao`, 'tirar-padrao': `/api/leads/${id}/padrao/tirar`
  };
  if (!rotas[acao]) return;
  t.disabled = true;
  out({ refazer: 'Começando...', validar: 'Conferindo o link...' }[acao] || '');
  try {
    const body = acao === 'aprovar' && $('#d-ia-texto') ? { mensagem: $('#d-ia-texto').value } : undefined;
    const novo = await api(rotas[acao], { method: 'POST', body });
    atualizarFicha(novo, { forcar: acao === 'aprovar' || acao === 'desaprovar' || acao === 'refazer' });
    out({ validar: 'Link funcionando ✓', aprovar: 'Aprovada ✓', desativar: 'Site desativado.', reativar: 'Site no ar de novo ✓', 'tirar-padrao': 'Padrão retirado.' }[acao] || '');
  } catch (err) {
    t.disabled = false;
    if (err.data && err.data.ficha) atualizarFicha(err.data.ficha);
    out(err.message);
  }
}

/** Escreve (ou escreve outra) a mensagem desta empresa e mostra a ficha atualizada. */
async function escreverMensagem(nova) {
  const out = $('#d-ia-msg');
  document.querySelectorAll('#d-ia button').forEach(b => { b.disabled = true; });
  if (out) out.textContent = 'A IA está escrevendo (leva alguns segundos)...';
  try {
    const l = await api(`/api/leads/${encodeURIComponent(CURRENT.id)}/mensagem`, { method: 'POST', body: { nova } });
    atualizarFicha(l, { forcar: true }); // com a prévia ligada, escrever a mensagem monta o site antes
  } catch (err) {
    document.querySelectorAll('#d-ia button').forEach(b => { b.disabled = false; });
    if ($('#d-ia-msg')) $('#d-ia-msg').textContent = err.message;
  }
}

$('#d-body').addEventListener('click', async (e) => {
  const t = e.target.closest('button');
  if (!t || !CURRENT) return;
  const msg = (s) => { const m = $('#d-msg'); if (m) m.textContent = s; };
  if (t.dataset.photo) return openViewer(Number(t.dataset.photo));
  if (t.id === 'd-fotos-google') return verFotosGoogle(t);
  if (t.id === 'd-ia-escrever') return escreverMensagem(false);
  if (t.dataset.site) return acaoSite(t, t.dataset.site);
  if (t.dataset.qualidade) {
    return acaoQualidade(t, CURRENT, t.dataset.qualidade, {
      out: (s) => { const m = $('#d-previa-msg'); if (m) m.textContent = s; },
      depois: async (novo) => atualizarFicha(novo, { forcar: true })
    });
  }
  if (t.dataset.oficial) return acaoOficial(t, t.dataset.oficial);
  if (t.id === 'd-ia-outra') {
    if (CURRENT.mensagemIA?.editada && !confirm('Escrever outra no lugar da sua edição?')) return;
    return escreverMensagem(true);
  }
  if (t.id === 'd-ia-salvar') {
    const out = $('#d-ia-msg');
    try {
      const l = await api(`/api/leads/${encodeURIComponent(CURRENT.id)}/mensagem`, { method: 'PUT', body: { mensagem: $('#d-ia-texto').value } });
      atualizarFicha(l, { forcar: true });
      $('#d-ia-msg').textContent = l.aprovada || !aprovarAntes() ? 'Edição salva ✓' : 'Edição salva ✓ Aprove de novo para enviar.';
    } catch (err) { out.textContent = err.message; }
    return;
  }
  if (t.id === 'd-ia-copiar') {
    const out = $('#d-ia-msg');
    try { await navigator.clipboard.writeText($('#d-ia-texto').value); out.textContent = 'Copiada ✓'; }
    catch (err) { out.textContent = 'Não deu para copiar: selecione o texto e copie.'; }
    return;
  }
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

// ─── Fotos do Google, ao vivo (nada fica guardado; cada foto mostrada conta no limite do dia) ──────────────────
let FOTOS_VIVO = [];
const fotoVivoUrl = (j, w) => `/api/leads/${encodeURIComponent(CURRENT.id)}/fotos-google/${j}?w=${w}`;
const linkSeguro = (texto, href) => (/^https:\/\//i.test(href || '') ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer nofollow">${esc(texto)}</a>` : esc(texto));
async function verFotosGoogle(b) {
  const box = $('#d-fotos-google-lista');
  b.disabled = true;
  box.innerHTML = '<p class="muted small">Pedindo a lista de fotos ao Google…</p>';
  try {
    const r = await api(`/api/leads/${encodeURIComponent(CURRENT.id)}/fotos-google`);
    if (!r.configurado) { box.innerHTML = '<p class="muted small">A chave do Google não está configurada neste servidor.</p>'; b.disabled = false; return; }
    FOTOS_VIVO = r.fotos || [];
    const resta = Math.max(0, r.limite.porDia - r.limite.hoje);
    box.innerHTML = FOTOS_VIVO.length
      ? `<div class="gallery">${FOTOS_VIVO.map((f, j) => `<button class="thumb" type="button" data-photo="${j}"><img loading="lazy" src="${esc(fotoVivoUrl(j, 400))}" alt="Foto ${j + 1} de ${esc(CURRENT.name)}${f.daEmpresa ? ' (publicada pela empresa)' : ''}"></button>`).join('')}</div>
         <p class="muted small">Fotos do Google Maps, ao vivo. Clique para ampliar e ver quem publicou. ${resta < FOTOS_VIVO.length ? `<strong>Restam ${resta} fotos do Google hoje</strong> (as outras aparecem em cinza).` : `Hoje: ${r.limite.hoje} de ${r.limite.porDia} fotos do Google.`}</p>`
      : '<p class="muted small">O Google não mandou nenhuma foto desta empresa agora.</p>';
    b.hidden = true;
  } catch (err) {
    box.innerHTML = `<p class="error small">${esc(err.message)}</p>`;
    b.disabled = false;
  }
}

// Visualizador de fotos
let VIEW = 0;
function showPhoto() {
  const f = FOTOS_VIVO[VIEW];
  if (!f) return;
  $('#viewer-img').src = fotoVivoUrl(VIEW, 1200);
  $('#viewer-img').alt = `Foto ${VIEW + 1} de ${CURRENT.name}`;
  const autores = (f.autores || []).map(a => linkSeguro(a.nome, a.uri)).join(', ');
  $('#viewer-credit').innerHTML = `${VIEW + 1} de ${FOTOS_VIVO.length}${autores ? ` · Foto: ${autores}` : ''} · Google Maps${f.denunciar ? ` · ${linkSeguro('Denunciar a foto', f.denunciar)}` : ''}`;
}
function openViewer(i) { VIEW = i; showPhoto(); $('#viewer').showModal(); }
$('#viewer-prev').addEventListener('click', () => { if (!FOTOS_VIVO.length) return; VIEW = (VIEW - 1 + FOTOS_VIVO.length) % FOTOS_VIVO.length; showPhoto(); });
$('#viewer-next').addEventListener('click', () => { if (!FOTOS_VIVO.length) return; VIEW = (VIEW + 1) % FOTOS_VIVO.length; showPhoto(); });
$('#viewer-close').addEventListener('click', () => $('#viewer').close());

// ─── Fotos da empresa autorizadas (todos os nichos) ─────────────────────────────────────────────────────────
// Enviadas por você (com a autorização da empresa), pelo dono (pela página do link) ou importadas do Perfil da Empresa
// no Google. Cada foto passa pela análise (src/fotos-reais.js): aprovada, para revisar, recusada ou repetida. Você muda
// a categoria, a função na página e o texto alternativo, aprova, recusa ou remove. Enquanto alguma foto está em
// análise, a lista se atualiza sozinha (sem apagar o que você está editando nem as fotos escolhidas para enviar).
let FR_TIMER = null;
const ORIGEM_FR = { painel: 'Enviada por você', dono: 'Enviada pelo dono', gbp: 'Do Perfil da Empresa no Google' };
const PROBLEMA_FR = { desfocada: 'desfocada', escura: 'escura', estourada: 'com luz estourada', baixa_resolucao: 'menos de 1200 px (não serve para a abertura)', proporcao: 'formato muito alongado' };
const CLASSE_FR = { aprovada: 'fr-ok', revisar: 'fr-revisar', recusada: 'fr-fora', duplicada: 'fr-fora', analisando: 'fr-analisando' };
const frUrl = (id, sufixo = '') => `/api/leads/${encodeURIComponent(id)}/fotos-reais${sufixo}`;
const frLinkUrl = (id) => `/api/leads/${encodeURIComponent(id)}/fotos-link`;
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

async function carregarFotosReais() {
  clearTimeout(FR_TIMER);
  const id = CURRENT && CURRENT.id;
  if (!id || !$('#d-fotos-reais')) return;
  try {
    const r = await api(frUrl(id));
    const box = $('#d-fotos-reais');
    if (!box || !CURRENT || CURRENT.id !== id) return;
    const escolhidas = (($('#d-fr-arq') || {}).files || []).length;
    if (!box.querySelector('[data-fr-sujo]') && !escolhidas) box.innerHTML = fotosReaisHtml(id, r);
    if (r.contagem.analisando > 0) FR_TIMER = setTimeout(() => { if ($('#detail').open && CURRENT && CURRENT.id === id) carregarFotosReais(); }, 4000);
  } catch (err) {
    const box = $('#d-fotos-reais');
    if (box && CURRENT && CURRENT.id === id) box.innerHTML = `<p class="error small">${esc(err.message)}</p>`;
  }
}

/** As fotos no site e o robô que refaz o site com elas (as fotos reais: src/previa.js infoFotos). */
function fotosNoSiteHtml(s) {
  if (!s) return '';
  const usa = s.marca
    ? `O site usa ${plural(s.autorizadas, 'foto autorizada', 'fotos autorizadas')} e ${plural(s.google, 'foto do Google', 'fotos do Google')}.`
    : 'O site foi feito antes das fotos reais.';
  let robo = '';
  if (s.refazendo) robo = '<strong>Refazendo o site com as fotos agora.</strong>';
  else if (s.espera === 'novas') robo = '<strong>Na fila para refazer</strong> com as fotos novas: o robô refaz o site e ele volta para a sua aprovação (o link continua o mesmo).';
  else if (s.espera === 'banco') robo = '<strong>Na fila para refazer</strong>: este site usa imagens de banco. O robô refaz com as fotos da própria clínica antes de ele sair sozinho.';
  else if (s.espera === 'antes') robo = '<strong>Na fila para refazer</strong>: o robô refaz este site com as fotos reais antes de ele sair sozinho.';
  else if (s.novas && s.esperandoNovidade) robo = `${plural(s.novas, 'foto nova', 'fotos novas')}: o robô refaz o site 30 minutos depois da última foto (no máximo 1 vez por dia).`;
  else if (s.novas && s.amanha) robo = `${plural(s.novas, 'foto nova', 'fotos novas')}: o robô já refez este site hoje e refaz de novo amanhã (ou clique em Refazer site).`;
  else if (s.novas) robo = `${plural(s.novas, 'foto nova ainda fora do site', 'fotos novas ainda fora do site')}: clique em Refazer site para usar.`;
  if (s.robo && !s.refazendo) {
    const quando = s.robo.em ? ` em ${esc(when(s.robo.em))}` : '';
    if (s.robo.resultado === 'refeito') robo += ` Site refeito com as fotos${quando}.${s.robo.aprovar ? ' <strong>Espera a sua aprovação</strong> antes de sair.' : ''}`;
    else if (s.robo.resultado === 'mantido') robo += ` Não deu para refazer com as fotos${quando} (${esc(s.robo.motivo)}); o site anterior continua.`;
  }
  return `<p class="small fr-site">${usa}${robo ? ` ${robo}` : ''}</p>`;
}

function fotosReaisHtml(id, r) {
  const opcoes = (lista, escolhida, automatica) => `<option value="">Automática${automatica && lista[automatica] ? ` (${esc(lista[automatica])})` : ''}</option>` +
    Object.entries(lista).map(([v, t]) => `<option value="${esc(v)}"${v === escolhida ? ' selected' : ''}>${esc(t)}</option>`).join('');
  const item = (f) => {
    const a = f.analise;
    const problemas = (f.problemas || []).map(p => PROBLEMA_FR[p] || p);
    const ve = a && (a.ve || []).length ? ` Na foto: ${a.ve.map(v => `${v.item}${v.confianca === 'baixa' ? ' (talvez)' : ''}`).join(', ')}.` : '';
    const campos = f.status === 'analisando' ? '<p class="muted">Analisando a foto…</p>' : `<div class="fr-campos">
        <label class="small">Categoria<select data-fr-campo="categoria">${opcoes(r.categorias, f.categoriaEscolhida, f.categoriaAnalise)}</select></label>
        <label class="small">Função na página<select data-fr-campo="funcao">${opcoes(r.funcoes, f.funcaoEscolhida, f.funcaoAutomatica)}</select></label>
        <label class="small fr-alt">Texto alternativo (em branco: o da análise)<input data-fr-campo="alt" maxlength="125" value="${esc(f.altEscolhido)}" placeholder="${esc(f.altAnalise || 'O que se vê na foto')}"></label>
      </div>
      <div class="actions">
        <button class="btn btn-ghost btn-sm" type="button" data-fr="salvar">Salvar</button>
        ${f.status !== 'aprovada' ? '<button class="btn btn-ghost btn-sm" type="button" data-fr="aprovar">Aprovar</button>' : ''}
        ${f.status === 'aprovada' || f.status === 'revisar' ? '<button class="btn btn-ghost btn-sm" type="button" data-fr="recusar">Recusar</button>' : ''}
        <button class="btn btn-ghost btn-sm" type="button" data-fr="analisar">Analisar de novo</button>
        <button class="btn btn-ghost btn-sm danger" type="button" data-fr="remover">Remover</button>
      </div>`;
    // Pessoas reconhecíveis (ou crianças) sem a autorização delas: aprovar pergunta antes
    const pessoas = a && a.pessoas && !f.pessoasAutorizadas ? (a.pessoas.criancas ? 'criancas' : a.pessoas.identificaveis ? 'pessoas' : '') : '';
    return `<li class="fr-foto ${CLASSE_FR[f.status] || ''}" data-fr-foto="${esc(f.id)}"${pessoas ? ` data-fr-pessoas="${pessoas}"` : ''}>
      <img src="${esc(frUrl(id, `/${encodeURIComponent(f.id)}/480.webp`))}" alt="${esc(f.alt || 'Foto da empresa')}" loading="lazy" width="120" height="${Math.round(120 * (f.h || 3) / (f.w || 4))}">
      <div class="fr-info small">
        <p><strong>${esc(f.rotuloStatus)}</strong>${f.motivo ? ` · ${esc(f.motivo)}` : ''}</p>
        <p class="muted">${esc(ORIGEM_FR[f.origem] || f.origem)} em ${esc(when(f.em))} · ${f.w} × ${f.h} px${problemas.length ? ` · ${esc(problemas.join(', '))}` : ''}${f.pessoasAutorizadas ? ' · as pessoas da foto autorizaram' : ''}</p>
        ${a ? `<p class="muted">${esc(a.resumo || '')}${esc(ve)} Qualidade ${a.qualidade.nota}/10.</p>` : ''}
        ${campos}
      </div>
    </li>`;
  };
  const c = r.contagem;
  const partes = [plural(c.aprovada, 'aprovada', 'aprovadas')];
  if (c.revisar) partes.push(`<strong>${plural(c.revisar, 'para você revisar', 'para você revisar')}</strong>`);
  if (c.analisando) partes.push(`${c.analisando} em análise`);
  if (c.recusada) partes.push(plural(c.recusada, 'recusada', 'recusadas'));
  if (c.duplicada) partes.push(plural(c.duplicada, 'repetida', 'repetidas'));
  const resumo = r.fotos.length ? `${partes.join(' · ')} · ${r.fotos.length} de ${r.max} fotos` : 'Nenhuma foto ainda.';
  const link = !r.podeLink
    ? '<p class="muted small">O link para o dono mandar as fotos aparece quando a empresa tiver o site de demonstração.</p>'
    : r.link
      ? `<div class="fr-link">
          <label class="small" for="d-fr-link"><strong>Link para o dono mandar as fotos</strong> (vale até ${esc(dataCurta(r.link.expira))})</label>
          <input id="d-fr-link" readonly value="${esc(r.link.url)}">
          <div class="actions">
            <button class="btn btn-ghost btn-sm" type="button" data-fr="copiar-link">Copiar link para o dono</button>
            <button class="btn btn-ghost btn-sm" type="button" data-fr="criar-link">Trocar o link</button>
            <button class="btn btn-ghost btn-sm danger" type="button" data-fr="cancelar-link">Cancelar o link</button>
            <span class="muted small" id="d-fr-link-msg" aria-live="polite"></span>
          </div>
          <p class="muted small">${r.gbp ? 'Pela página do link, o dono também pode importar as fotos do Perfil da Empresa no Google (só as publicadas pela empresa, nunca as dos clientes).' : 'A importação do Perfil da Empresa no Google aparece na página do dono quando estiver configurada (veja o README).'}</p>
        </div>`
      : `<div class="actions"><button class="btn btn-ghost btn-sm" type="button" data-fr="criar-link">Criar link para o dono</button><span class="muted small" id="d-fr-link-msg" aria-live="polite"></span></div>
         <p class="muted small">O dono abre a página do link no celular e manda as fotos${r.gbp ? ' ou importa do Perfil da Empresa no Google' : ''}. O link vale 14 dias, e você pode cancelar.</p>`;
  return `<p class="muted small">Fotos reais que a empresa autorizou. Cada foto passa pela análise da IA (qualidade, o que aparece, pessoas e dados pessoais) e pela sua revisão. As aprovadas entram no site, cada uma no lugar da função dela e antes das do Google (que não entram aqui).</p>
    <p class="small fr-resumo">${resumo}</p>
    ${fotosNoSiteHtml(r.site)}
    ${r.fotos.length ? `<ul class="fr-lista">${r.fotos.map(item).join('')}</ul>` : ''}
    <div class="fr-envio">
      <label class="small" for="d-fr-arq"><strong>Enviar fotos</strong> (JPEG, PNG ou WebP, até 20 MB cada)</label>
      <input id="d-fr-arq" type="file" accept="image/jpeg,image/png,image/webp" multiple>
      <label class="fr-autorizo small"><input type="checkbox" id="d-fr-autorizo"> <span>${esc(r.autorizacao.gbl)}</span></label>
      <label class="fr-autorizo small"><input type="checkbox" id="d-fr-pessoas"> <span>${esc(r.autorizacao.pessoas)}</span></label>
      <div class="actions"><button class="btn btn-primary btn-sm" type="button" data-fr="enviar">Enviar fotos</button><span class="muted small" id="d-fr-msg" aria-live="polite"></span></div>
    </div>
    ${link}`;
}

/** O tipo da foto (pelo navegador ou pela extensão do nome). */
function tipoDaFoto(arq) {
  if (arq.type) return arq.type.toLowerCase();
  const n = String(arq.name || '').toLowerCase();
  if (/\.jpe?g$/.test(n)) return 'image/jpeg';
  if (/\.png$/.test(n)) return 'image/png';
  if (/\.webp$/.test(n)) return 'image/webp';
  return /\.hei[cf]$/.test(n) ? 'image/heic' : 'application/octet-stream';
}

async function enviarFotosReais(id, out) {
  const entrada = $('#d-fr-arq');
  const arqs = [...((entrada && entrada.files) || [])];
  if (!arqs.length) return out('Escolha as fotos.');
  if (!$('#d-fr-autorizo').checked) return out('Marque a autorização da empresa antes de enviar.');
  const pessoas = $('#d-fr-pessoas').checked ? '1' : '0';
  const erros = [];
  let enviadas = 0;
  for (const [i, arq] of arqs.entries()) {
    out(`Enviando ${i + 1} de ${arqs.length}…`);
    const tipo = tipoDaFoto(arq);
    if (/hei[cf]/.test(tipo)) { erros.push(`${arq.name}: foto em HEIC não é aceita (no iPhone, exporte em JPEG).`); continue; }
    if (arq.size > 20 * 1024 * 1024) { erros.push(`${arq.name}: passa de 20 MB.`); continue; }
    const res = await fetch(frUrl(id, `?autorizado=1&pessoas=${pessoas}`), { method: 'POST', headers: { 'Content-Type': tipo }, body: arq });
    if (res.status === 401) { window.location.href = '/login'; return; }
    if (res.ok) { enviadas++; continue; }
    const j = await res.json().catch(() => ({}));
    erros.push(`${arq.name}: ${j.error || `erro ${res.status}`}`);
    if (res.status === 409) break; // limite de fotos da empresa
  }
  entrada.value = '';
  await carregarFotosReais();
  out(`${enviadas ? `${plural(enviadas, 'foto recebida', 'fotos recebidas')} ✓ A análise leva alguns segundos por foto.` : ''}${erros.length ? ` ${erros.join(' ')}` : ''}`.trim());
}

async function acaoFotosReais(t) {
  const id = CURRENT && CURRENT.id;
  if (!id) return;
  const acao = t.dataset.fr;
  const li = t.closest('[data-fr-foto]');
  const foto = li ? li.dataset.frFoto : '';
  const out = (s) => { const m = $('#d-fr-msg'); if (m) m.textContent = s; };
  const outLink = (s) => { const m = $('#d-fr-link-msg'); if (m) m.textContent = s; };
  const fotoUrl = (sufixo = '') => frUrl(id, `/${encodeURIComponent(foto)}${sufixo}`);
  const recarregar = () => { if (li) delete li.dataset.frSujo; return carregarFotosReais(); };
  t.disabled = true;
  try {
    if (acao === 'enviar') return await enviarFotosReais(id, out);
    if (acao === 'criar-link') {
      if ($('#d-fr-link') && !confirm('Trocar o link? O link atual deixa de funcionar na hora (as fotos já enviadas ficam).')) return;
      await api(frLinkUrl(id), { method: 'POST' });
      await carregarFotosReais();
      return outLink('Link criado ✓ Copie e mande para o dono.');
    }
    if (acao === 'cancelar-link') {
      if (!confirm('Cancelar o link do dono? Ele deixa de funcionar na hora (as fotos já enviadas ficam).')) return;
      await api(frLinkUrl(id), { method: 'DELETE' });
      return await carregarFotosReais();
    }
    if (acao === 'copiar-link') {
      const campo = $('#d-fr-link');
      try { await navigator.clipboard.writeText(campo ? campo.value : ''); outLink('Link copiado ✓ Mande para o dono pelo WhatsApp.'); }
      catch (err) { if (campo) campo.select(); outLink('Não deu para copiar: o link está selecionado, copie com Ctrl+C.'); }
      return;
    }
    if (!foto) return;
    if (acao === 'salvar') {
      const campo = (k) => { const x = li.querySelector(`[data-fr-campo="${k}"]`); return x ? x.value : ''; };
      await api(fotoUrl(), { method: 'PUT', body: { categoria: campo('categoria'), funcao: campo('funcao'), alt: campo('alt') } });
      return await recarregar();
    }
    if (acao === 'aprovar') {
      const pergunta = (criancas) => (criancas
        ? 'Aparecem crianças nesta foto. Os responsáveis por elas autorizaram o uso da imagem no site?'
        : 'Aparecem pessoas que dá para reconhecer nesta foto. Elas autorizaram o uso da imagem delas no site?');
      const pessoas = li.dataset.frPessoas;
      if (pessoas && !confirm(pergunta(pessoas === 'criancas'))) return;
      try {
        await api(fotoUrl(), { method: 'PUT', body: pessoas ? { status: 'aprovada', pessoas: true } : { status: 'aprovada' } });
      } catch (err) {
        // A análise mudou depois que a lista foi aberta: o servidor pede a autorização das pessoas
        if (pessoas || !(err.status === 422 && /autorizaram/.test(err.message))) throw err;
        if (!confirm(pergunta(/crianças/.test(err.message)))) return;
        await api(fotoUrl(), { method: 'PUT', body: { status: 'aprovada', pessoas: true } });
      }
      return await recarregar();
    }
    if (acao === 'recusar') { await api(fotoUrl(), { method: 'PUT', body: { status: 'recusada' } }); return await recarregar(); }
    if (acao === 'analisar') { await api(fotoUrl('/analisar'), { method: 'POST' }); return await recarregar(); }
    if (acao === 'remover') {
      if (!confirm('Remover esta foto? Os arquivos dela são apagados.')) return;
      await api(fotoUrl(), { method: 'DELETE' });
      return await recarregar();
    }
  } catch (err) {
    if (!li) { (acao.includes('link') ? outLink : out)(err.message); return; }
    let p = li.querySelector('.fr-erro');
    if (!p) { p = document.createElement('p'); p.className = 'fr-erro error'; li.querySelector('.fr-info').appendChild(p); }
    p.textContent = err.message;
  } finally {
    t.disabled = false;
  }
}
$('#d-body').addEventListener('click', (e) => {
  const t = e.target.closest && e.target.closest('[data-fr]');
  if (t && CURRENT) acaoFotosReais(t);
});
function marcarFotoEditada(e) {
  const li = e.target.closest && e.target.closest('[data-fr-foto]');
  if (li && e.target.matches('[data-fr-campo]')) li.dataset.frSujo = '1';
}
$('#d-body').addEventListener('input', marcarFotoEditada);
$('#d-body').addEventListener('change', marcarFotoEditada);
$('#detail').addEventListener('close', () => clearTimeout(FR_TIMER));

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
const RESULT_LABEL = { enviada: 'Enviada', sem_whatsapp: 'Sem WhatsApp', erro: 'Erro', manual: 'Enviada pelo celular', cancelada: 'Não enviada' };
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
  // Depois de ler o QR (sessão salva), "Gerar outro QR" apagaria a conexão que está terminando de abrir
  show('#btn-wa-newqr', wa.status === 'qr' || wa.status === 'error' || (wa.status === 'reconnecting' && !wa.hasSession));
  show('#btn-wa-logout', ['connected', 'reconnecting'].includes(wa.status) || wa.hasSession);
}

function renderAutosendStatus(st) {
  $('#as-message').textContent = st.message;
  // Falta algo que se resolve em outra aba: atalho direto
  // (o freio mostra o relatório e o botão Continuar na aba Aprovar; o limite das fotos se aumenta em Mensagens e IA)
  const ir = st.state === 'aguardando_aprovacao' || st.state === 'falha_montagem' || st.state === 'freio' ||
    ((st.state === 'preparando' || st.state === 'limite_sites' || st.state === 'limite_ia') && /aprovação|separad/.test(st.message)) ? 'aprovar'
    : ['sem_nome', 'sem_ia', 'limite_ia', 'limite_sites', 'limite_fotos'].includes(st.state) ? 'mensagens' : '';
  const goto = $('#as-goto');
  goto.hidden = !ir;
  goto.dataset.ir = ir;
  goto.textContent = ir === 'aprovar' ? 'Abrir Aprovar' : 'Abrir Mensagens e IA';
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

/** Lista "Pronto para enviar": o que precisa estar certo antes do primeiro envio real. */
let prontoFaltavam = -1;
function renderPronto(p) {
  if (!p) return;
  const itens = [
    ['WhatsApp conectado', p.whatsapp ? 'sim' : 'nao', p.whatsapp ? 'O chip de prospecção está conectado.' : 'Conecte pelo QR Code, no quadro Conexão.'],
    ['Seu nome nas mensagens', p.nome ? 'sim' : 'nao', p.nome ? 'Preenchido em Mensagens e IA.' : 'Preencha "Seu nome" em Mensagens e IA.'],
    ['Chave da IA', p.ia ? 'sim' : 'nao', p.ia ? 'A IA monta os sites e escreve as mensagens.' : 'Crie ANTHROPIC_API_KEY em Variables, no Railway.'],
    ['Volume dos dados', p.volume ? 'sim' : 'nao', p.volume
      ? (p.railway ? `Volume do Railway em ${p.volumePasta}: os dados continuam depois de cada publicação.` : `Dados guardados em ${p.volumePasta}.`)
      : p.volumeAviso],
    ['Endereço público dos sites', !p.endereco ? 'nao' : p.siteNaMensagem ? 'sim' : 'aviso', !p.endereco
      ? 'Gere um domínio no Railway (Settings → Networking) ou crie PREVIA_URL: sem ele, as mensagens saem sem o site.'
      : p.siteNaMensagem ? 'O link do site vai na mensagem e é testado antes de cada envio.' : 'O site está desligado em Mensagens e IA: as mensagens saem sem o link.'],
    ['Navegador que confere os sites', p.navegador ? 'sim' : 'aviso', p.navegador ? 'Cada site é conferido no celular, no tablet e no computador.' : 'Sem o Chromium, os sites ficam sem conferência visual. Publique pelo Dockerfile do projeto.'],
    ['Aprovar antes de enviar', p.aprovarAntes ? 'sim' : 'aviso', p.aprovarAntes ? 'Só sai o que você aprovar na aba Aprovar.' : 'Aprovação desligada: o robô envia sozinho só os sites "Aprovados" no padrão (média 9,5 ou mais e nada abaixo de 9).']
  ];
  const faltam = itens.filter(i => i[1] === 'nao').length;
  const avisos = itens.filter(i => i[1] === 'aviso').length;
  const box = $('#as-pronto');
  box.className = `pronto ${faltam ? 'falta' : 'ok'}`;
  $('#as-pronto-resumo').textContent = faltam ? `Antes de ligar: ${faltam === 1 ? 'falta 1 item' : `faltam ${faltam} itens`}`
    : `✓ Pronto para enviar${avisos ? ` (${avisos === 1 ? '1 aviso' : `${avisos} avisos`})` : ''}`;
  const rotulo = { sim: 'Pronto', nao: 'Falta', aviso: 'Aviso' };
  $('#as-pronto-lista').innerHTML = itens.map(([titulo, st, txt]) => `
    <li class="${st}"><span class="ic" aria-hidden="true">${st === 'sim' ? '✓' : st === 'nao' ? '✕' : '!'}</span>
      <div><span class="sr-only">${rotulo[st]}: </span><strong>${esc(titulo)}</strong><small>${esc(txt)}</small></div></li>`).join('');
  // Abre sozinha quando falta algo (sem brigar com quem abriu ou fechou)
  if (faltam !== prontoFaltavam) { box.open = faltam > 0; prontoFaltavam = faltam; }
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

function renderLimits(cfg) {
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

/** Onde a empresa está: pronta para sair, montando, esperando a sua aprovação ou ainda não preparada. */
function situacaoFila(n) {
  const p = n.previa || {};
  if (p.montando) return `<span class="tag t-info"><span class="spin spin-sm" aria-hidden="true"></span> ${esc(etapaTexto(p))}</span>`;
  if (n.escrevendo) return '<span class="tag t-info">A IA está escrevendo...</span>';
  if (n.podeEnviar) return '<span class="tag t-ok">Pronta para sair</span>';
  if (n.mensagemErro) return `<span class="tag t-aviso" title="${esc(n.mensagemErro)}">Não deu certo: tenta de novo depois</span>`;
  if (n.preparada && n.message) {
    if (p.ligada && (p.status === 'reprovado' || p.situacao === 'com_erro')) return '<span class="tag t-aviso">Site reprovado: refaça</span>';
    if (p.ligada && p.existe && !p.pronta) return '<span class="tag t-aviso">Link do site não validado</span>';
    if (aprovarAntes()) return '<span class="tag t-aviso">Esperando a sua aprovação</span>';
    return '<span class="tag t-aviso">Abaixo do padrão: não sai sozinha</span>';
  }
  return '<span class="tag">Ainda não preparada</span>';
}

function renderNext(list, total) {
  $('#as-next-list').innerHTML = list.length
    ? `<ol class="next-list">${list.map(n => `
        <li>
          <div class="next-info">
            <strong>${esc(n.name)}</strong> <span class="tag seg-${esc(n.segment)}">${esc(segLabel(n.segment))}</span> ${situacaoFila(n)}
            <div class="muted small">${esc([n.city, n.uf].filter(Boolean).join(' - '))} · ${n.rating ? `${stars(n.rating)}${n.ratingCount ? ` (${n.ratingCount})` : ''}` : 'sem nota'} · ${n.score} pontos${n.previa && n.previa.qualidade && n.previa.qualidade.media != null ? ` · site nota ${nota(n.previa.qualidade.media)}` : ''}</div>
          </div>
          <span class="next-actions">
            <button class="btn btn-ghost btn-sm" data-ver="${esc(n.id)}">Ver</button>
            <button class="btn btn-ghost btn-sm" data-tirar="${esc(n.id)}">Tirar da fila</button>
          </span>
        </li>`).join('')}</ol>
      ${total > list.length ? `<p class="muted small">E mais ${total - list.length} empresa(s) na fila.</p>` : ''}`
    : '<p class="muted">Nenhuma empresa na fila com essas regras. Busque mais empresas em <strong>Buscar no Google</strong> ou mude as regras.</p>';
  const first = list[0];
  show('#as-first-msg-box', Boolean(first));
  if (first) renderFirstMsg(first);
}

// Mensagem da próxima da fila: a IA escreve pouco antes do envio, ou agora, se você pedir
let firstBusy = false;
function renderFirstMsg(f) {
  const write = $('#btn-first-write');
  write.dataset.lead = f.id;
  $('#btn-first-edit').dataset.lead = f.id;
  if (firstBusy) return; // pedido em andamento: a atualização automática não mexe
  write.dataset.nova = f.message ? '1' : '';
  write.textContent = f.message ? 'Escrever outra' : 'Escrever agora';
  write.disabled = Boolean(f.escrevendo) || !CONFIG.ia.configurada;
  $('#as-first-msg-body').innerHTML = f.message
    ? `<p class="muted small">Para <strong>${esc(f.name)}</strong>${f.editada ? ' (editada por você)' : ''}:</p>
       <div class="bubble">${esc(f.message)}</div>
       ${f.argumento ? `<p class="muted small">Argumento: ${esc(f.argumento)}</p>` : ''}
       ${f.previaUrl ? `<p class="small"><a href="${esc(f.previaUrl)}" target="_blank" rel="noopener">Ver o site ›</a>${f.previa && f.previa.urlPainel ? ` · <a href="${esc(f.previa.urlPainel)}" target="_blank" rel="noopener">Ver o painel ›</a>` : ''}</p>` : ''}
       ${!f.podeEnviar && aprovarAntes() && !f.aprovada ? '<p class="muted small">Só sai depois que você aprovar (aba <strong>Aprovar</strong>).</p>' : ''}`
    : `<p class="muted small">${f.previa && f.previa.montando ? `Montando o site de <strong>${esc(f.name)}</strong> (${esc(etapaTexto(f.previa).toLowerCase())}). A mensagem sai no fim, com o link.`
      : f.escrevendo ? `A IA está escrevendo a mensagem de <strong>${esc(f.name)}</strong>...`
      : CONFIG.ia.configurada ? `A mensagem de <strong>${esc(f.name)}</strong> ainda não foi escrita. A IA escreve um pouco antes do envio, ou agora, se você quiser ver antes.`
        : 'Coloque a chave da IA no Railway para as mensagens serem escritas (veja "Mensagens").'}</p>`;
}

$('#btn-first-write').addEventListener('click', async (e) => {
  const b = e.currentTarget;
  const out = $('#as-first-msg-status');
  if (!b.dataset.lead) return;
  firstBusy = true;
  b.disabled = true;
  out.textContent = 'A IA está escrevendo (leva alguns segundos)...';
  try {
    await api(`/api/leads/${encodeURIComponent(b.dataset.lead)}/mensagem`, { method: 'POST', body: { nova: b.dataset.nova === '1' } });
    out.textContent = '';
  } catch (err) { out.textContent = err.message; }
  firstBusy = false;
  loadAutosend();
});
$('#as-goto').addEventListener('click', (e) => abrirSub(e.currentTarget.dataset.ir || 'mensagens'));
$('#btn-first-edit').addEventListener('click', (e) => { if (e.currentTarget.dataset.lead) openDetail(e.currentTarget.dataset.lead); });

function renderAutosendLists(data) {
  $('#as-log').innerHTML = data.log.length ? data.log.map(e => `
    <tr><td>${esc(when(e.at))}</td><td>${esc(e.name)}<div class="muted small">${esc(formatPhone(e.phone))}</div></td>
    <td><span class="badge res-${esc(e.result)}">${esc(RESULT_LABEL[e.result] || e.result)}${e.comPrevia ? ' (com site)' : ''}</span>${e.aprovada ? ' <span class="muted small">aprovada por você</span>' : ''}${e.error ? `<div class="muted small">${esc(e.error)}</div>` : ''}</td></tr>`).join('')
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
    renderPronto(data.pronto);
    renderAutosendForm(data.config, data.available);
    renderLimitInfo();
    renderNext(data.next, data.status.queue);
    renderAutosendLists(data);
    renderGasto(data.ia);
    setWaiting(data.waiting);
    setAprovarBadge(data.aprovar);
    renderSitesInfo();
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
    renderPronto(AS.pronto);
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

// Mensagens (escritas pela IA)
const usd = (v) => (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function renderMessages() {
  const s = CONFIG.settings;
  $('#m-sender').value = s.senderName || '';
  $('#m-modelo').innerHTML = CONFIG.ia.modelos.map(m => `<option value="${esc(m.id)}">${esc(m.nome)}</option>`).join('');
  $('#m-modelo').value = s.iaModelo;
  $('#m-limite').value = s.iaLimiteMes;
  $('#m-instrucoes').value = s.iaInstrucoes;
  $('#ia-off').hidden = CONFIG.ia.configurada;
  $('#m-previa').checked = s.previaLigada !== false;
  $('#m-previa').disabled = !CONFIG.previa.configurada;
  $('#m-previa-info').textContent = CONFIG.previa.configurada
    ? `Os sites ficam em ${CONFIG.previa.base}/p/... (fora do Google, em modo demonstração: nada vira pedido de verdade) e valem 30 dias. A mensagem só sai com o site publicado e o link validado.`
    : 'Para mandar o site, o sistema precisa de um endereço público: no Railway ele já vem sozinho; no seu computador, use a variável PREVIA_URL (veja o README).';
  $('#m-modelo-site').innerHTML = CONFIG.ia.modelos.map(m => `<option value="${esc(m.id)}">${esc(m.nome)}</option>`).join('');
  $('#m-modelo-site').value = s.iaModeloSite || CONFIG.previa.modeloSitePadrao;
  $('#m-sites-dia').value = s.sitesPorDia;
  $('#m-sites-dia').max = CONFIG.previa.sitesPorDiaMax;
  $('#m-google-fotos').value = s.googleFotosPorDia;
  $('#m-google-fotos').max = CONFIG.googleFotos.porDiaMax;
  $('#m-aprovar').checked = s.aprovarAntes !== false;
  $('#m-metodologia').checked = s.metodologiaNova === true;
  $('#m-rodadas').value = s.rodadasQualidade || 5;
  $('#m-rodadas').max = CONFIG.previa.rodadasMax || 8;
  $('#m-refazer-dia').value = s.refazerPorDia || 5;
  $('#m-refazer-dia').max = CONFIG.previa.refazerPorDiaMax || 50;
  renderSitesInfo();
  renderModeloInfo();
}

const CUSTO_SITE = { 'claude-opus-5-5': 'cerca de US$ 0,20 a 0,30', 'claude-sonnet-5-5': 'cerca de US$ 0,10 a 0,15', 'claude-haiku-5-5': 'menos de US$ 0,01' };
function renderSitesInfo() {
  $('#m-sites').hidden = !$('#m-previa').checked || !CONFIG.previa.configurada;
  const custo = CUSTO_SITE[$('#m-modelo-site').value] || '';
  const hoje = AS && AS.aprovar ? ` Hoje: ${AS.aprovar.sitesHoje} de ${AS.aprovar.sitesPorDia} sites montados.` : '';
  $('#m-sites-info').textContent = `${custo ? `Cada site custa ${custo} (projeto, conferência com nota e mensagem; 2 rodadas, ou 3 quando fica com 8).` : ''}${hoje} ${CONFIG.previa.navegador
    ? 'Conferência no navegador: instalada (capturas de celular, tablet e computador).'
    : 'Conferência no navegador: o Chromium não está instalado neste servidor, então os sites ficam sem capturas e sem nota.'}`;
  const gf = CONFIG.googleFotos;
  const porDia = Number($('#m-google-fotos').value);
  $('#m-google-fotos-info').textContent = `As fotos do Google aparecem nos sites ao vivo, com o crédito de quem publicou (a regra do Google não permite guardar as fotos). Cada foto mostrada custa US$ 0,007 (as primeiras 1.000 do mês são grátis): ${porDia
    ? `com ${porDia.toLocaleString('pt-BR')} por dia, no máximo cerca de US$ ${Math.max(0, (porDia * 30 - 1000) * 0.007).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} por mês.`
    : 'com 0, os sites saem sem as fotos do Google.'} Hoje: ${gf.hoje.fotos} fotos mostradas. Neste mês: ${gf.mes.fotos.toLocaleString('pt-BR')}. A conferência do sistema e os robôs não pedem fotos.`;
  const r = Number($('#m-rodadas').value) || 5;
  $('#m-qualidade-info').textContent = `${$('#m-metodologia').checked
    ? 'Ligada: cada site novo passa pelo ciclo (avaliação com evidências e correção em rodadas, com a confirmação), e o robô passa pelo ciclo os sites pendentes em Aprovar, até 5 por dia.'
    : 'Desligada: os sites novos seguem o processo de hoje (já com a conferência nova), e o ciclo roda só pelo botão Avaliar e corrigir, na ficha e na aba Aprovar.'} Até ${r} rodada${r > 1 ? 's' : ''} por site, cerca de US$ 0,50 cada (no máximo US$ 6 e 75 minutos por site).`;
  // Sites corrigidos ou refeitos por dia pelo robô (vale no máximo metade dos sites novos por dia)
  const escolhido = Number($('#m-refazer-dia').value) || 5;
  const sitesDia = Number($('#m-sites-dia').value) || 0;
  const valendo = Math.min(escolhido, Math.floor(sitesDia / 2));
  const envioDia = AS && AS.config ? AS.config.dailyLimit : 0;
  $('#m-refazer-info').textContent = `O robô corrige (avaliar e corrigir) ou refaz do zero (a segunda chance) até ${valendo} site${valendo === 1 ? '' : 's'} por dia, um por vez${valendo < escolhido ? ` (no máximo metade dos ${sitesDia} sites novos por dia)` : ''}. Aumentar faz a fila de Aprovar andar mais rápido; cada site refeito custa como um site novo.${envioDia && sitesDia < envioDia
    ? ` Atenção: "Sites novos por dia" (${sitesDia}) é menor que o máximo de mensagens por dia do envio (${envioDia}): o robô não consegue deixar sites prontos para todas as mensagens do dia.` : ''}`;
}
['#m-previa', '#m-modelo-site', '#m-sites-dia', '#m-metodologia', '#m-rodadas', '#m-google-fotos', '#m-refazer-dia'].forEach(sel => $(sel).addEventListener('change', renderSitesInfo));

function renderModeloInfo() {
  const m = CONFIG.ia.modelos.find(x => x.id === $('#m-modelo').value);
  $('#m-modelo-info').textContent = m ? `${m.resumo}. Custo: ${m.custo}.` : '';
}
$('#m-modelo').addEventListener('change', renderModeloInfo);

function renderGasto(g) {
  if (!g) return;
  $('#m-gasto').textContent = `Gasto da IA neste mês: US$ ${usd(g.custoMes)} de US$ ${usd(g.limiteMes)} (estimado) · ${g.chamadasMes} chamada${g.chamadasMes === 1 ? '' : 's'} no mês, ${g.chamadasDia} hoje (máximo ${g.limiteDia} por dia).`;
}

$('#m-padrao').addEventListener('click', () => {
  if (confirm('Trocar as instruções pelas instruções padrão da GBL?')) $('#m-instrucoes').value = CONFIG.ia.instrucoesPadrao;
});

// ─── Escrever um exemplo: acompanha a montagem do site e, no fim, mostra o site ─
let exTimer = null;
let exAte = 0;
const EX_APROVAR = '<button class="btn btn-ghost btn-sm" type="button" data-ex="aprovar">Ver em Aprovar</button>';

function exemploMontandoHtml(nome, p) {
  return `<div class="montando"><span class="spin" aria-hidden="true"></span>
      <div><strong>A IA está montando o site da ${esc(nome)}</strong>
        <div class="muted small">${esc(etapaTexto(p))} Leva alguns minutos: análise, projeto, conferência no navegador, nota, link validado e a mensagem. Nada é enviado.</div></div>
    </div>
    ${passosHtml(p)}
    <p class="muted small">Quando ficar pronto, o botão <strong>Abrir o site</strong> aparece aqui.</p>
    <p class="small">${EX_APROVAR}</p>`;
}

function exemploProntoHtml(l) {
  const p = l.previa || {};
  const m = l.mensagemIA || {};
  if (!p.existe || falhaNoAnterior(p) || p.situacao === 'com_erro' || !p.valida || p.desativadaEm) {
    const motivo = (p.falha && p.falha.motivo) || p.aviso || p.linkErro || m.erro || 'Veja o motivo em Aprovar e clique em Refazer site.';
    return `<p class="ap-erro small"><strong>O site da ${esc(l.name)} não ficou pronto.</strong> ${esc(motivo)}</p>
      <p class="small">${EX_APROVAR}</p>`;
  }
  const q = p.qualidade;
  const texto = m.texto
    ? `<p class="muted small">Mensagem que a IA escreveu (só sai depois que você aprovar):</p><div class="bubble">${esc(m.texto)}</div>`
    : m.escrevendo ? '<p class="muted small"><span class="spin spin-sm" aria-hidden="true"></span> A IA está escrevendo a mensagem...</p>'
      : m.erro ? `<p class="error small">A mensagem não foi escrita: ${esc(m.erro)}</p>` : '';
  return `<p class="small"><strong>Site da ${esc(l.name)} pronto.</strong> ${situacaoPill(p)}${q && q.media != null ? ` <span class="muted">· nota ${nota(q.media)}</span>` : ''}</p>
    ${p.status === 'revisao_manual' ? '<p class="muted small">O site não passou no padrão de qualidade (média 9,5 e nada abaixo de 9, com os testes). Em Aprovar você vê o motivo e pode refazer o site ou aprovar assim mesmo.</p>' : ''}
    <p class="small"><a class="btn btn-primary btn-sm" href="${esc(p.url)}" target="_blank" rel="noopener">Abrir o site</a> ${EX_APROVAR}</p>
    ${texto}
    <p class="muted small">Nada foi enviado: a empresa só recebe depois que você aprovar na aba Aprovar.</p>`;
}

function acompanharExemplo(id) {
  clearTimeout(exTimer);
  exTimer = setTimeout(async () => {
    const box = $('#m-exemplo');
    if (box.dataset.id !== id) return;
    let l = null;
    try { l = await api(`/api/leads/${encodeURIComponent(id)}`); } catch (e) { /* tenta de novo no próximo ciclo */ }
    if (box.dataset.id !== id) return;
    if (l && l.previa) {
      const p = l.previa;
      const escrevendo = Boolean(l.mensagemIA && l.mensagemIA.escrevendo);
      if (p.montando) box.innerHTML = exemploMontandoHtml(l.name, p);
      else {
        box.innerHTML = exemploProntoHtml(l);
        if (!escrevendo) { box.dataset.id = ''; return; } // terminou
      }
    }
    if (Date.now() < exAte) acompanharExemplo(id);
  }, 3000);
}

$('#m-exemplo').addEventListener('click', (e) => {
  if (!e.target.closest('[data-ex="aprovar"]')) return;
  abrirSub('aprovar');
  window.scrollTo({ top: 0 });
});

$('#btn-exemplo').addEventListener('click', async () => {
  const box = $('#m-exemplo');
  const b = $('#btn-exemplo');
  clearTimeout(exTimer);
  box.dataset.id = '';
  box.hidden = false;
  b.disabled = true;
  box.innerHTML = `<p class="muted small">${$('#m-previa').checked ? 'Começando (se a próxima da fila ainda não tem site, a IA monta o site dela primeiro)...' : 'A IA está escrevendo um exemplo (leva alguns segundos)...'}</p>`;
  try {
    const r = await api('/api/ia/exemplo', { method: 'POST', body: { instrucoes: $('#m-instrucoes').value, modelo: $('#m-modelo').value } });
    const who = r.empresa.ficticia ? `uma empresa fictícia (${esc(r.empresa.name)}), porque a fila está vazia` : `a próxima da fila: <strong>${esc(r.empresa.name)}</strong>`;
    if (r.montando) {
      box.innerHTML = exemploMontandoHtml(r.empresa.name, { etapa: r.etapa });
      if (r.empresa.id) {
        box.dataset.id = r.empresa.id;
        exAte = Date.now() + 15 * 60000;
        acompanharExemplo(r.empresa.id);
      }
      b.disabled = false;
      return;
    }
    box.innerHTML = `
      <p class="muted small">Exemplo com ${who}. Esta mensagem não é enviada nem guardada${r.previaUrl ? ' (o site é o mesmo que vai no envio)' : ''}.</p>
      <div class="bubble">${esc(r.mensagem)}</div>
      ${r.previaUrl ? `<p class="small"><a class="btn btn-primary btn-sm" href="${esc(r.previaUrl)}" target="_blank" rel="noopener">Abrir o site</a>${r.painelUrl ? ` <a class="btn btn-ghost btn-sm" href="${esc(r.painelUrl)}" target="_blank" rel="noopener">Abrir o painel</a>` : ''}${r.empresa.id ? ` ${EX_APROVAR}` : ''}</p>` : ''}
      <p class="muted small">Argumento: ${esc(r.argumento || '—')} · ${r.palavras} palavras · custo estimado US$ ${usd(r.custo)}${r.tentativas > 1 ? ' (a 1ª versão não passou na conferência e a IA reescreveu)' : ''}</p>
      ${r.dadosUsados && r.dadosUsados.length ? `<p class="muted small">Dados usados: ${esc(r.dadosUsados.join('; '))}</p>` : ''}`;
    renderGasto(r.gasto);
  } catch (err) { box.innerHTML = `<p class="error small">${esc(err.message)}</p>`; }
  b.disabled = false;
});

$('#btn-save-msgs').addEventListener('click', async () => {
  try {
    CONFIG.settings = await api('/api/settings', { method: 'PUT', body: {
      senderName: $('#m-sender').value, iaModelo: $('#m-modelo').value, iaLimiteMes: $('#m-limite').value, iaInstrucoes: $('#m-instrucoes').value,
      previaLigada: $('#m-previa').checked, aprovarAntes: $('#m-aprovar').checked,
      iaModeloSite: $('#m-modelo-site').value, sitesPorDia: $('#m-sites-dia').value, googleFotosPorDia: $('#m-google-fotos').value,
      metodologiaNova: $('#m-metodologia').checked, rodadasQualidade: $('#m-rodadas').value, refazerPorDia: $('#m-refazer-dia').value
    } });
    renderMessages();
    $('#m-save-msg').textContent = 'Salvo ✓';
    setTimeout(() => { $('#m-save-msg').textContent = ''; }, 2500);
    loadAutosend();
    if (!CONFIG.settings.aprovarAntes) $('#m-save-msg').textContent = 'Salvo ✓ Atenção: sem "Aprovar antes", o robô envia sozinho os sites "Aprovados" no padrão (média 9,5 ou mais e nada abaixo de 9).';
  } catch (err) { $('#m-save-msg').textContent = err.message; }
});

// ─── Aba Aprovar: um cartão por empresa (site, notas, estratégia e mensagem) ──
let AP = null;        // último painel da aba Aprovar
let apTimer = null;
let apAcompanha = null; // empresa que você mandou montar agora (o aviso muda quando o site fica pronto)
const ETAPAS_ORDEM = [['fotos', 'Fotos'], ['projeto', 'Projeto'], ['conferindo', 'Conferência'], ['revisando', 'Nota'], ['publicando', 'Publicação'], ['mensagem', 'Mensagem']];
// A metodologia nova: na montagem (com o ciclo no lugar da nota) e no Avaliar e corrigir de um site pronto
const ETAPAS_NOVA = [['fotos', 'Fotos'], ['projeto', 'Projeto'], ['conferindo', 'Conferência'], ['avaliando', 'Avaliação'], ['corrigindo', 'Correção'], ['confirmando', 'Confirmação'], ['publicando', 'Publicação'], ['mensagem', 'Mensagem']];
const ETAPAS_CICLO = [['fila_qualidade', 'Fila'], ['conferindo', 'Conferência'], ['avaliando', 'Avaliação'], ['corrigindo', 'Correção'], ['confirmando', 'Confirmação'], ['publicando', 'Publicação']];
const SO_DO_CICLO = ['fila_qualidade', 'avaliando', 'corrigindo', 'confirmando'];
function etapasDe(p) {
  if (emCicloDe(p)) return ETAPAS_CICLO;
  const id = p.etapa ? p.etapa.id : '';
  return SO_DO_CICLO.includes(id) || (CONFIG.settings && CONFIG.settings.metodologiaNova) ? ETAPAS_NOVA : ETAPAS_ORDEM;
}

function setAprovarBadge(a) {
  const b = $('#ap-badge');
  const conta = (x) => (Array.isArray(x) ? x.length : x) || 0;
  const n = a ? conta(a.aguardando) + conta(a.falhas) : 0;
  b.hidden = !n;
  b.textContent = n;
  b.title = `${n} empresa(s) esperam por você na aba Aprovar`;
}

function passosHtml(p) {
  const atual = p.etapa ? passoDaEtapa(p.etapa.id) : 'fila';
  const lista = etapasDe(p);
  const i = lista.findIndex(([id]) => id === atual);
  return `<ol class="passos" aria-label="Etapas da montagem">${lista.map(([id, nome], k) => `<li class="${k < i ? 'feito' : k === i ? 'agora' : ''}"${k === i ? ' aria-current="step"' : ''}>${esc(nome)}</li>`).join('')}</ol>`;
}

function cardMontando(n) {
  const p = n.previa || {};
  return `<article class="ap-card ap-montando" data-id="${esc(n.id)}">
    <div class="montando"><span class="spin" aria-hidden="true"></span>
      <div><strong>${esc(n.name)}</strong> <span class="tag seg-${esc(n.segment)}">${esc(segLabel(n.segment))}</span>
        <div class="muted small">${esc(etapaTexto(p))}</div></div>
    </div>
    ${passosHtml(p)}
    <p class="muted small">${emCicloDe(p)
    ? 'Avaliando e corrigindo: cada rodada leva de 5 a 8 minutos. Quando terminar, aparecem aqui a nota nova, as rodadas e o antes e depois.'
    : 'Quando terminar, aparecem aqui as capturas, a nota e o botão <strong>Abrir site</strong>.'}</p>
  </article>`;
}

/** Não deu para montar o site (erro da IA, do navegador ou o sistema reiniciou no meio). */
function cardFalha(n) {
  const f = (n.previa && n.previa.falha) || {};
  const local = [n.bairro, [n.city, n.uf].filter(Boolean).join(' - ')].filter(Boolean).join(', ');
  return `<article class="ap-card ap-falha" data-id="${esc(n.id)}">
    <header class="ap-head">
      <div class="ap-titulo">
        <h3>${esc(n.name)}</h3>
        <div class="ap-tags"><span class="tag seg-${esc(n.segment)}">${esc(segLabel(n.segment))}</span> <span class="pill sit-com_erro">Não ficou pronto</span></div>
        <p class="muted small">${esc(local)}${f.em ? ` · ${esc(when(f.em))}` : ''}</p>
      </div>
    </header>
    ${falhaSemSiteHtml(f)}
    <p class="muted small">Nada foi enviado para a empresa.</p>
    <div class="actions">
      <button class="btn btn-primary" type="button" data-ap="tentar">Tentar de novo</button>
      <button class="btn btn-ghost" type="button" data-ver="${esc(n.id)}">Ver ficha</button>
      <button class="btn btn-ghost danger" type="button" data-ap="pular">Pular empresa</button>
      <span class="muted small" data-ap-out aria-live="polite"></span>
    </div>
  </article>`;
}

/** O que o robô vai fazer com este site (envio automático só com site 100%). */
function roboHtml(n, p) {
  const r = p.robo;
  if (!r || n.aprovada) return '';
  if (r.separado) return `<p class="ap-robo separado small"><strong>Não chegou ao padrão: o robô não envia.</strong> ${esc(r.separado.motivo || '')}</p>`;
  if (r.segunda === 'espera') return '<p class="ap-robo small">O robô vai refazer este site do zero (segunda chance), com outra direção criativa e com o que esta tentativa ensinou. Fica o melhor dos dois para enviar.</p>';
  if (r.link) return '<p class="ap-robo small">O link não abriu na última conferência: o robô confere de novo sozinho, 1 vez por hora, sem refazer o site.</p>';
  if (r.parou) return '<p class="ap-robo small">A montagem parou no meio: o robô monta este site de novo, uma vez.</p>';
  if (r.noPadrao) return `<p class="ap-robo no-padrao small"><strong>No padrão.</strong> ${AP && !AP.aprovarAntes ? 'O robô envia sozinho.' : 'Sai quando você aprovar.'}${n.esperaFotosDoDia ? ' Espera as fotos do Google de amanhã (as de hoje estão no fim).' : ''}</p>`;
  return '';
}

function cardAprovar(n) {
  const p = n.previa || {};
  const q = p.qualidade;
  const bloqueio = bloqueioAprovar(p);
  const local = [n.bairro, [n.city, n.uf].filter(Boolean).join(' - ')].filter(Boolean).join(', ');
  const fila = n.naFila ? `${n.posicao}ª da fila` : 'fora da fila atual (o robô só envia as empresas da fila)';
  const notaCls = q && q.minima != null ? (q.minima >= 9 ? 'n-ok' : q.minima >= 7 ? 'n-medio' : 'n-baixo') : '';
  return `<article class="ap-card" data-id="${esc(n.id)}">
    <header class="ap-head">
      <div class="ap-titulo">
        <h3>${esc(n.name)}</h3>
        <div class="ap-tags"><span class="tag seg-${esc(n.segment)}">${esc(segLabel(n.segment))}</span> ${situacaoPill(p)}</div>
        <p class="muted small">${esc(local)} · ${n.rating ? `${stars(n.rating)}${n.ratingCount ? ` (${n.ratingCount})` : ''}` : 'sem nota no Google'} · ${esc(fila)}</p>
      </div>
      ${q && q.media != null ? `<div class="ap-nota ${notaCls}"><strong>${nota(q.media)}</strong><span>nota do site</span></div>` : ''}
    </header>
    ${roboHtml(n, p)}
    ${p.ligada && p.existe ? `<div class="ap-grid">
      <div class="ap-site">
        ${capturasHtml(p)}
        ${p.valida ? `<p class="previa-link small">${p.urlPainel ? '<span class="muted">Site:</span> ' : ''}<a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.url)}</a></p>` : ''}
        ${linkPainelHtml(p, 'previa-link small')}
        ${falhaHtml(p)}
        ${p.aviso ? `<p class="ap-aviso small">${esc(p.aviso)}</p>` : ''}
        ${parecidoHtml(p)}
        ${p.linkErro ? `<p class="ap-erro small">${esc(p.linkErro)}</p>` : ''}
        <div class="actions">${acoesSiteHtml(n, p, { attr: 'data-ap' })}</div>
        ${acoesQualidadeHtml(n, p)}
      </div>
      <div class="ap-info">${notasHtml(q)}${cicloResumoHtml(q)}${liberacaoHtml(p)}${estrategiaHtml(p)}${criativoHtml(p)}</div>
    </div>
    ${versoesBoxHtml(n, p)}${evidenciasHtml(p)}` : ''}
    <div class="ap-mensagem">
      ${n.message ? `<label class="block"><strong>Mensagem para a empresa</strong>
          <textarea data-ap-texto rows="${Math.min(20, Math.max(9, String(n.message).split('\n').length + 1))}" maxlength="2000">${esc(n.message)}</textarea></label>
        <p class="muted small">${n.editada ? 'Editada por você. ' : n.argumento ? `Argumento: ${esc(n.argumento)}. ` : ''}Pode editar aqui: o texto da caixa é o que vai${p.ligada ? (p.urlPainel ? ' (os 2 links, do site e do painel, precisam ficar cada um numa linha própria)' : ' (o link precisa ficar numa linha própria)') : ''}.</p>`
      : bloqueio ? '' // a mensagem só aparece com o site no ar (o aviso abaixo diz o que fazer)
        : `<p class="muted small">${n.escrevendo ? 'A IA está escrevendo a mensagem...' : n.mensagemErro ? `A mensagem não foi escrita: ${esc(n.mensagemErro)}` : 'A mensagem desta empresa ainda não foi escrita.'}</p>`}
      ${bloqueio ? `<p class="ap-erro small">${esc(bloqueio)}</p>` : ''}
      <div class="actions">
        ${n.message ? `<button class="btn btn-primary" type="button" data-ap="aprovar"${bloqueio ? ' disabled' : ''}>Aprovar para envio</button>`
          : bloqueio ? '' : `<button class="btn btn-primary" type="button" data-ap="escrever"${n.escrevendo ? ' disabled' : ''}>Escrever a mensagem</button>`}
        <button class="btn btn-ghost" type="button" data-ver="${esc(n.id)}">Ver ficha</button>
        <button class="btn btn-ghost danger" type="button" data-ap="pular">Pular empresa</button>
        <span class="muted small" data-ap-out aria-live="polite"></span>
      </div>
    </div>
    ${historicoHtml(p)}
  </article>`;
}

function cardAprovada(n) {
  const p = n.previa || {};
  const q = p.qualidade;
  return `<article class="ap-linha" data-id="${esc(n.id)}">
    <div>
      <strong>${esc(n.name)}</strong> ${q && q.media != null ? `<span class="muted small">site nota ${nota(q.media)}</span>` : ''}
      <div class="muted small">${n.naFila ? `${n.posicao}ª da fila` : 'fora da fila atual'}${p.aprovadaEm ? ` · aprovada em ${esc(when(p.aprovadaEm))}` : ''}${n.esperaFotosDoDia ? ' · espera as fotos do Google de amanhã (as de hoje estão no fim)' : ''}</div>
    </div>
    <span class="next-actions">
      ${p.valida && p.url && !p.desativadaEm ? `<a class="btn btn-ghost btn-sm" href="${esc(p.url)}" target="_blank" rel="noopener">Abrir site</a>` : ''}
      ${p.valida && p.urlPainel && !p.desativadaEm ? `<a class="btn btn-ghost btn-sm" href="${esc(p.urlPainel)}" target="_blank" rel="noopener">Abrir painel</a>` : ''}
      <button class="btn btn-ghost btn-sm" type="button" data-ver="${esc(n.id)}">Ver</button>
      <button class="btn btn-ghost btn-sm" type="button" data-ap="desaprovar">Desfazer aprovação</button>
      <span class="muted small" data-ap-out aria-live="polite"></span>
    </span>
  </article>`;
}

/** O que muda o cartão (aberturas do site e do painel e horário da etapa não contam: não refaz o cartão à toa). */
function assinatura(n) {
  const p = n.previa || {};
  return JSON.stringify({ ...n, previa: { ...p, aberturas: 0, primeiraAberturaEm: 0, ultimaAberturaEm: 0, aberturasPainel: 0, primeiraAberturaPainelEm: 0, ultimaAberturaPainelEm: 0,
    etapa: p.etapa ? [p.etapa.id, p.etapa.rodada] : 0 } });
}

/**
 * Atualiza a lista sem refazer os cartões que não mudaram: não perde a rolagem nem o que você
 * está digitando. Um cartão com a mensagem em edição (e o cursor nele) só é refeito por uma ação nele.
 */
function reconciliar(box, itens, html, forcar = '') {
  const antigos = new Map([...box.children].map(e => [e.dataset.id, e]));
  let anterior = null;
  for (const n of itens) {
    const sig = assinatura(n);
    let el = antigos.get(n.id);
    antigos.delete(n.id);
    const ta = el && el.querySelector('textarea[data-dirty]');
    const ocupado = ta && el.contains(document.activeElement);
    if (!el || (el.dataset.sig !== sig && (!ocupado || forcar === n.id))) {
      const tmp = document.createElement('div');
      tmp.innerHTML = html(n).trim();
      const novo = tmp.firstElementChild;
      novo.dataset.sig = sig;
      const ta2 = novo.querySelector('textarea[data-ap-texto]');
      if (ta && ta2) { ta2.value = ta.value; ta2.dataset.dirty = '1'; } // a sua edição continua
      if (el) {
        // Mantém abertos os detalhes que você abriu
        const abertos = new Set([...el.querySelectorAll('details[open] > summary')].map(x => x.textContent));
        novo.querySelectorAll('details > summary').forEach(x => { if (abertos.has(x.textContent)) x.parentElement.open = true; });
        el.replaceWith(novo);
      }
      el = novo;
    }
    const esperado = anterior ? anterior.nextElementSibling : box.firstElementChild;
    if (esperado !== el) box.insertBefore(el, esperado);
    anterior = el;
  }
  for (const el of antigos.values()) el.remove();
}

function renderAprovar(d, forcar = '') {
  AP = d;
  const falhas = d.falhas || [];
  const total = d.aguardando.length;
  if (apAcompanha && !d.montando.some(x => x.id === apAcompanha.id)) {
    const pronto = d.aguardando.find(x => x.id === apAcompanha.id);
    const falhou = falhas.find(x => x.id === apAcompanha.id);
    $('#ap-msg').textContent = apAcompanha.ciclo ? `Avaliação e correção da ${apAcompanha.name} terminou: confira a nota e as rodadas no cartão.`
      : pronto ? `Site da ${apAcompanha.name} pronto: confira abaixo.`
        : falhou ? `Não deu para montar o site da ${apAcompanha.name}: veja o motivo abaixo.` : '';
    apAcompanha = null;
  }
  setAprovarBadge(d);
  $('#ap-resumo').innerHTML = [
    d.aprovarAntes ? 'Com <strong>Aprovar antes</strong> ligado, o robô só envia as empresas que você aprovar aqui.' : '<strong>Aprovar antes</strong> está desligado: o robô envia sozinho só os sites "Aprovados" no padrão, com média 9,5 ou mais e nada abaixo de 9 (e os que você aprovar aqui).',
    d.ligada ? `Sites montados hoje: <strong>${d.sitesHoje} de ${d.sitesPorDia}</strong>. Com o robô ligado, ele deixa até ${d.aFrente} sites que vão sair prontos à frente${d.prontosAFrente != null ? ` (agora: ${d.prontosAFrente})` : ''}: os que não chegaram ao padrão não ocupam vaga.` : 'O link do site está desligado (em Mensagens e IA): aqui aparecem só as mensagens.',
    d.fotosNoFim ? 'As fotos do Google de hoje estão no fim: os sites com elas esperam o limite de amanhã (aumente "Fotos do Google por dia" em Mensagens e IA para não esperar).' : ''
  ].filter(Boolean).join(' ');
  // O freio de qualidade (a maioria dos sites novos não chega ao padrão: o robô parou de montar e corrigir)
  $('#ap-freio').hidden = !d.freio;
  $('#ap-freio-texto').textContent = d.freio ? d.freio.texto : '';
  // Odontologia: o padrão de qualidade que a revisão usa (ou por que ainda não há)
  const pd = d.padrao;
  const elP = $('#ap-padrao');
  if (elP) {
    elP.hidden = !pd;
    elP.className = pd && !pd.atual && !pd.capturando ? 'small ap-aviso' : 'muted small';
    const n = pd ? pd.esperando || 0 : 0;
    const sites = `${n} site${n === 1 ? '' : 's'} de odontologia`;
    elP.innerHTML = !pd ? '' : pd.atual
      ? `Padrão de qualidade da odontologia: <strong>${esc(pd.atual.nome)}</strong> (desde ${esc(dataCurta(pd.atual.marcadoEm))}). A revisão de cada site novo de odontologia compara o acabamento com ele.${n ? ` Com o robô ligado, ele refaz ${sites} do modelo anterior com o padrão novo, um por vez (o link continua o mesmo).` : ''}`
      : pd.capturando ? 'Guardando o padrão de qualidade da odontologia (leva cerca de 3 minutos)...'
        : `<strong>${n ? `Esperando o padrão de qualidade para refazer ${sites}.` : 'Ainda não há padrão de qualidade da odontologia.'}</strong> ${pd.motivo ? `${esc(pd.motivo)} ` : ''}Abra a ficha de um site de odontologia no ar e clique em <strong>Usar como padrão de qualidade</strong>.`;
  }
  // Motor novo: os sites feitos antes da direção criativa que o robô refaz (um por vez, até N por dia)
  const pm = d.motor;
  const elM = $('#ap-motor');
  if (elM) {
    const n = pm ? pm.esperando || 0 : 0;
    const n8 = pm ? pm.nota || 0 : 0; // os sites com 8 esperando a correção nova (a mesma cota do dia)
    elM.hidden = !n && !n8;
    const partes = [
      n ? `refaz <strong>${n} site${n === 1 ? '' : 's'}</strong> feito${n === 1 ? '' : 's'} antes do motor novo (direção criativa própria)` : '',
      n8 ? `${n ? 'e ' : ''}tem <strong>${n8} site${n8 === 1 ? '' : 's'} com nota 8</strong> esperando a correção nova (fica a versão nova só se for melhor)` : ''
    ].filter(Boolean);
    elM.innerHTML = !partes.length ? '' : `Com o robô ligado, ele ${partes.join(' ')}, um por vez e até ${pm.porDia} por dia (hoje: ${pm.hoje}). O link continua o mesmo, e o site anterior volta se algo der errado.`;
  }
  reconciliar($('#ap-falhas'), falhas, cardFalha, forcar);
  reconciliar($('#ap-montando'), d.montando, cardMontando, forcar);
  reconciliar($('#ap-lista'), d.aguardando, cardAprovar, forcar);
  const vazio = !d.montando.length && !total && !falhas.length;
  $('#ap-vazio').hidden = !vazio;
  $('#ap-vazio').textContent = vazio ? (d.aprovadas.length
    ? 'Nada novo esperando a sua aprovação. As aprovadas estão abaixo, esperando a vez no envio.'
    : `Nada esperando a sua aprovação. Clique em "Preparar a próxima" para a IA montar o site da próxima empresa da fila (ou ligue o robô: ele prepara até ${d.aFrente || 5} à frente).`) : '';
  $('#ap-aprovadas-box').hidden = !d.aprovadas.length;
  reconciliar($('#ap-aprovadas'), d.aprovadas, cardAprovada, forcar);
  // Não chegaram ao padrão (o robô não envia): a lista fica fechada até você abrir
  const sep = d.separados || [];
  $('#ap-separados-box').hidden = !sep.length;
  $('#ap-separados-n').textContent = sep.length;
  reconciliar($('#ap-separados'), sep, cardAprovar, forcar);
}

// ─── Qualidade dos sites: o resumo e o relatório para copiar ──────────────────
let qualidadeEm = 0;
async function loadQualidade(forcar = false) {
  if (!forcar && Date.now() - qualidadeEm < 60000) return null;
  qualidadeEm = Date.now();
  try {
    const r = await api('/api/qualidade/relatorio');
    const a = r.agora;
    const d = r.dias30;
    const pl = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
    $('#ap-qualidade-resumo').textContent = `Agora: ${pl(a.total, 'site', 'sites')} em Aprovar (${a.noPadrao} no padrão, ${pl(a.aprovadasPorVoce, 'aprovado', 'aprovados')} por você, ${a.noRobo} com o robô, ${pl(a.separados, 'separado', 'separados')}). `
      + `Últimos 30 dias: ${pl(d.porTipo.novo.tentativas, 'site novo', 'sites novos')} (${d.porTipo.novo.noPadrao} no padrão na 1ª), ${pl(d.porTipo.segunda.tentativas, 'segunda chance', 'segundas chances')} (${d.porTipo.segunda.noPadrao} no padrão), `
      + `gasto da IA US$ ${usd(d.gasto)}${d.custoPorSiteNoPadrao != null ? ` (US$ ${usd(d.custoPorSiteNoPadrao)} por site no padrão)` : ''}. O relatório mostra o que ainda segura as notas.`;
    return r;
  } catch (err) {
    qualidadeEm = 0;
    $('#ap-relatorio-msg').textContent = err.message;
    return null;
  }
}

document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-copiar-relatorio]');
  if (!b) return;
  b.disabled = true;
  const msg = $('#ap-relatorio-msg');
  msg.textContent = 'Montando o relatório...';
  const r = await loadQualidade(true);
  b.disabled = false;
  if (!r) return;
  const ta = $('#ap-relatorio-texto');
  ta.value = r.texto;
  try {
    await navigator.clipboard.writeText(r.texto);
    ta.hidden = true;
    msg.textContent = 'Copiado ✓ Cole numa mensagem e me mande.';
  } catch {
    // Sem acesso à área de transferência: o texto aparece selecionado, para copiar com Ctrl+C
    ta.hidden = false;
    ta.focus();
    ta.select();
    msg.textContent = 'Selecione o texto abaixo e copie (Ctrl+C).';
  }
  $('#ap-qualidade').scrollIntoView({ block: 'nearest' });
});

$('#btn-ap-continuar').addEventListener('click', async (e) => {
  const b = e.currentTarget;
  b.disabled = true;
  try {
    renderAprovar(await api('/api/qualidade/continuar', { method: 'POST' }));
    $('#ap-msg').textContent = 'O robô volta a montar e corrigir. A contagem do freio recomeça daqui.';
    loadAutosend();
  } catch (err) { $('#ap-msg').textContent = err.message; }
  b.disabled = false;
});

async function loadAprovar(forcar = '') {
  clearTimeout(apTimer);
  try {
    renderAprovar(await api('/api/aprovar'), forcar);
  } catch (err) { $('#ap-msg').textContent = err.message; }
  loadQualidade();
  if (activeTab() === 'whatsapp' && SUB === 'aprovar') {
    apTimer = setTimeout(loadAprovar, document.hidden ? 15000 : AP && AP.montando.length ? 2500 : 8000);
  }
}

$('#btn-ap-preparar').addEventListener('click', async (e) => {
  const b = e.currentTarget;
  b.disabled = true;
  $('#ap-msg').textContent = 'Começando...';
  try {
    const r = await api('/api/aprovar/preparar', { method: 'POST' });
    $('#ap-msg').textContent = r.ligada ? `Montando o site da ${r.empresa.name}: leva alguns minutos. Acompanhe aqui.` : `A IA está escrevendo a mensagem da ${r.empresa.name}.`;
    if (r.ligada) apAcompanha = r.empresa;
    renderAprovar(r);
  } catch (err) { $('#ap-msg').textContent = err.message; }
  b.disabled = false;
  loadAprovar();
});

document.querySelector('.subpanel[data-sub="aprovar"]').addEventListener('input', (e) => {
  if (e.target.matches('textarea[data-ap-texto]')) e.target.dataset.dirty = '1';
});

document.querySelector('.subpanel[data-sub="aprovar"]').addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-qualidade]');
  const card = b && b.closest('[data-id]');
  const n = card && AP && [...AP.aguardando, ...AP.aprovadas, ...(AP.separados || [])].find(x => x.id === card.dataset.id);
  if (!n) return;
  await acaoQualidade(b, n, b.dataset.qualidade, {
    out: (t) => { const o = card.querySelector('[data-ap-out]'); if (o) o.textContent = t; },
    depois: async () => {
      apAcompanha = { id: n.id, name: n.name, ciclo: true };
      $('#ap-msg').textContent = `${nomeAcaoQualidade(b.dataset.qualidade)}: ${n.name}. Acompanhe aqui (cada rodada leva de 5 a 8 minutos).`;
      await loadAprovar(n.id);
    }
  });
});

document.querySelector('.subpanel[data-sub="aprovar"]').addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-ap]');
  const card = b && b.closest('[data-id]');
  if (!card) return;
  const acao = b.dataset.ap;
  const id = card.dataset.id;
  const n = AP && [...AP.aguardando, ...AP.aprovadas, ...AP.montando, ...(AP.falhas || []), ...(AP.separados || [])].find(x => x.id === id);
  if (!n) return;
  const p = n.previa || {};
  const out = (t) => { const o = card.querySelector('[data-ap-out]'); if (o) o.textContent = t; };
  if (acao === 'copiar') {
    try { await navigator.clipboard.writeText(p.url); out('Link copiado ✓'); }
    catch (err) { out('Não deu para copiar: selecione o link e copie.'); }
    return;
  }
  if (acao === 'exportar') return exportarZip(id, b, out);
  const confirmar = {
    refazer: `Refazer o site da ${n.name}? A IA monta de novo (cerca de US$ 0,20 a 0,30) e o link continua o mesmo.`,
    desativar: 'Desativar o site? O link passa a mostrar "demonstração indisponível" e a empresa não é enviada até você reativar.',
    pular: `Pular a ${n.name}? Ela sai do envio automático (dá para voltar na ficha, em "Suas anotações").`,
    aprovar: confirmarAprovar(p)
  }[acao];
  if (confirmar && !confirm(confirmar)) return;
  const enc = encodeURIComponent(id);
  const rotas = {
    aprovar: `/api/leads/${enc}/aprovar`, desaprovar: `/api/leads/${enc}/desaprovar`, pular: `/api/leads/${enc}/pular`,
    refazer: `/api/leads/${enc}/previa`, tentar: `/api/leads/${enc}/previa`, validar: `/api/leads/${enc}/previa/validar`, desativar: `/api/leads/${enc}/previa/desativar`,
    reativar: `/api/leads/${enc}/previa/reativar`, escrever: `/api/leads/${enc}/mensagem`
  };
  if (!rotas[acao]) return;
  const botoes = [...card.querySelectorAll('button')].map(x => [x, x.disabled]);
  botoes.forEach(([x]) => { x.disabled = true; });
  out({ aprovar: 'Aprovando...', validar: 'Conferindo o link...', escrever: 'A IA está escrevendo (leva alguns segundos)...', refazer: 'Começando...', tentar: 'Começando...' }[acao] || '');
  try {
    const ta = card.querySelector('textarea[data-ap-texto]');
    await api(rotas[acao], { method: 'POST', body: acao === 'aprovar' && ta ? { mensagem: ta.value } : acao === 'escrever' ? { nova: false } : undefined });
    if (acao === 'refazer' || acao === 'tentar') apAcompanha = { id, name: n.name };
    $('#ap-msg').textContent = {
      aprovar: `${n.name}: aprovada ✓ Sai no envio automático, na vez dela.`, desaprovar: `${n.name}: aprovação desfeita.`,
      pular: `${n.name} saiu do envio automático.`, refazer: `Refazendo o site da ${n.name}...`,
      tentar: `Montando de novo o site da ${n.name}: leva alguns minutos. Acompanhe aqui.`, validar: `${n.name}: link funcionando ✓`,
      desativar: `Site da ${n.name} desativado.`, reativar: `Site da ${n.name} no ar de novo ✓`, escrever: `Mensagem da ${n.name} escrita ✓`
    }[acao];
    await loadAprovar(id);
    loadAutosend();
  } catch (err) {
    botoes.forEach(([x, antes]) => { x.disabled = antes; });
    if (err.data && err.data.ficha) await loadAprovar(id); // o link falhou: o cartão mostra o erro
    const atual = [...document.querySelectorAll('.subpanel[data-sub="aprovar"] [data-id]')].find(x => x.dataset.id === id) || card;
    const o = atual.querySelector('[data-ap-out]');
    if (o) o.textContent = err.message;
  }
});

// ─── Início ───────────────────────────────────────────────────────────────────
(async function init() {
  CONFIG = await api('/api/config');
  $('#f-segment').innerHTML += CONFIG.segments.map(s => `<option value="${s.id}">${esc(s.label)}</option>`).join('') +
    (CONFIG.segmentosAntigos || []).map(s => `<option value="${s.id}">${esc(s.label)} (antigo)</option>`).join('');
  $('#f-status').innerHTML += Object.entries(CONFIG.statuses).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
  $('#g-segments').innerHTML = CONFIG.segments.map(s =>
    `<label class="chip"><input type="checkbox" value="${s.id}" checked> ${esc(s.label)} <span class="muted small">(${s.terms.map(esc).join(', ')})</span></label>`).join('');
  $('#g-areas').value = CONFIG.settings.areas.join('\n');
  $('#g-uf').innerHTML = CONFIG.states.map(s => `<option value="${s.uf}" ${s.uf === 'SC' ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
  $('#google-off').hidden = CONFIG.googleConfigured;
  renderMessages();
  loadLeads();
})();
