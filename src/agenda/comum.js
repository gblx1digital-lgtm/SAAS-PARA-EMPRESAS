/* Peças comuns da página de agendamento e do painel do dono (demonstração e versão oficial): dados da página, ícones,
   textos, janela (dialog), avisos para leitores de tela, cópia, máscara do WhatsApp e "adicionar à agenda"
   (.ics e Google Agenda). Sem estilo em linha: a política de segurança das prévias não permite. */
(function (raiz) {
  'use strict';
  var M = raiz.AgendaMotor;
  var bloco = document.getElementById('agenda-dados');
  var dados = {};
  try { dados = JSON.parse(bloco ? bloco.textContent : '{}') || {}; } catch (e) { dados = {}; }
  var ICONES = dados.icones || {};
  var reduzido = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function ico(nome, cls) {
    return '<svg class="' + (cls || 'ico') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      (ICONES[nome] || ICONES.check || '') + '</svg>';
  }
  function $(id) { return document.getElementById(id); }
  function todos(sel, base) { return Array.prototype.slice.call((base || document).querySelectorAll(sel)); }
  function maiuscula(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }
  function plural(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }

  /** "Agora" no fuso da barbearia. */
  function agora(db) { return M.agoraNoFuso((db && db.config && db.config.fuso) || 'America/Sao_Paulo'); }

  /** 'qui, 3 dez' */
  function dataMini(data) {
    var p = String(data).split('-');
    return M.DIAS_CURTOS[M.diaDaSemana(data)] + ', ' + Number(p[2]) + ' ' + M.MESES[Number(p[1]) - 1].slice(0, 3);
  }
  /** 'hoje', 'amanhã' ou 'quinta-feira, 3 de dezembro' */
  function dataAmigavel(data, hoje) {
    var d = M.diasEntre(hoje, data);
    if (d === 0) return 'hoje, ' + M.textoData(data).replace(/^[^,]+, /, '');
    if (d === 1) return 'amanhã, ' + M.textoData(data).replace(/^[^,]+, /, '');
    return M.textoData(data);
  }

  // ─── Pessoas, serviços e situação ─────────────────────────────────────────
  function iniciais(nome) {
    var p = String(nome || '').trim().split(/\s+/).filter(Boolean);
    if (!p.length) return '?';
    return (p[0].charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : '')).toUpperCase();
  }
  function avatar(p, cls) {
    if (!p) return '<span class="ag-av ag-av-todos' + (cls ? ' ' + cls : '') + '" aria-hidden="true">' + ico('pessoas') + '</span>';
    var cor = Math.max(1, Math.min(6, Number(p.cor) || 1));
    return '<span class="ag-av cor-' + cor + (cls ? ' ' + cls : '') + '" aria-hidden="true">' + esc(p.iniciais || iniciais(p.nome)) + '</span>';
  }
  function pill(status, texto) {
    return '<span class="ag-pill st-' + esc(status) + '">' + esc(texto || M.STATUS_TXT[status] || status) + '</span>';
  }
  var temPreco = function (s) { return s && s.preco !== null && s.preco !== undefined && s.preco !== '' && isFinite(s.preco) && Number(s.preco) >= 0; };
  /** Preço que o cliente vê. */
  function precoCliente(s) { return temPreco(s) ? M.moeda(Number(s.preco)) : 'Valor definido pela barbearia'; }
  function nomesServicos(db, ids) { return M.servicosDe(db, ids).map(function (s) { return s.nome; }).join(' + '); }
  /** "R$ 45,90", "45,9", "45" → 45.9 (vazio → null). */
  function lerValor(txt) {
    var s = String(txt == null ? '' : txt).replace(/[^\d,.]/g, '');
    if (!s) return null;
    if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    var v = Number(s);
    return isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : null;
  }

  // ─── Avisos ───────────────────────────────────────────────────────────────
  /** Texto para leitores de tela (região aria-live). */
  function anunciar(el, texto) {
    if (!el) return;
    el.textContent = '';
    setTimeout(function () { el.textContent = texto; }, 60);
  }
  var tempoAviso = null;
  /** Aviso flutuante que some sozinho (o painel usa). */
  function aviso(el, texto, tipo) {
    if (!el) return;
    el.innerHTML = ico(tipo === 'erro' ? 'alerta' : 'check') + '<span>' + esc(texto) + '</span>';
    el.className = el.className.replace(/\s*is-(erro|ok)/g, '') + ' is-' + (tipo === 'erro' ? 'erro' : 'ok');
    el.hidden = false;
    clearTimeout(tempoAviso);
    tempoAviso = setTimeout(function () { el.hidden = true; }, tipo === 'erro' ? 6000 : 3800);
  }

  // ─── Janela (dialog): Esc e o fundo fecham, o foco volta para quem abriu ──
  function janela(el) {
    var quem = null;
    var aoFechar = null;
    var classeBase = el.className || 'ag-dialogo';
    function abrir(html, op) {
      op = op || {};
      if (!el.open) quem = document.activeElement;
      el.className = classeBase + (op.cls ? ' ' + op.cls : '');
      el.innerHTML = '<div class="ag-dlg-caixa">' +
        '<button class="ag-dlg-fechar" type="button" data-fechar aria-label="Fechar">' + ico('fechar') + '</button>' + html + '</div>';
      aoFechar = op.aoFechar || null;
      if (!el.open) {
        if (typeof el.showModal === 'function') el.showModal(); else el.setAttribute('open', '');
      }
      var alvo = el.querySelector('[autofocus]') || el.querySelector('.ag-dlg-tit');
      if (alvo) {
        if (!alvo.hasAttribute('tabindex') && !/^(INPUT|SELECT|TEXTAREA|BUTTON|A)$/.test(alvo.tagName)) alvo.setAttribute('tabindex', '-1');
        try { alvo.focus({ preventScroll: true }); } catch (e) { alvo.focus(); }
      }
      return el;
    }
    // Fecha na hora (sem esperar o evento "close", que chega depois): assim dá para abrir outra janela logo em seguida
    function fechar() {
      if (!el.open) return;
      if (typeof el.close === 'function') el.close(); else el.removeAttribute('open');
      terminou();
    }
    function terminou() {
      if (el.open) return; // o evento "close" atrasado de uma janela que já foi trocada por outra: não apaga a nova
      var fn = aoFechar;
      aoFechar = null;
      el.innerHTML = '';
      if (fn) fn();
      if (quem && quem.focus && document.body.contains(quem)) { try { quem.focus({ preventScroll: true }); } catch (e) { quem.focus(); } }
      quem = null;
    }
    el.addEventListener('close', terminou);
    el.addEventListener('click', function (e) {
      if (e.target === el || e.target.closest('[data-fechar]')) fechar();
    });
    return { abrir: abrir, fechar: fechar, el: el, aberta: function () { return !!el.open; } };
  }

  // ─── Copiar ───────────────────────────────────────────────────────────────
  function copiarVelho(texto) {
    var t = document.createElement('textarea');
    t.value = texto;
    t.setAttribute('readonly', '');
    t.className = 'sr';
    document.body.appendChild(t);
    t.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    t.remove();
    return ok;
  }
  function copiar(texto) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(texto).then(function () { return true; }, function () { return copiarVelho(texto); });
    }
    return Promise.resolve(copiarVelho(texto));
  }

  // ─── WhatsApp: máscara enquanto digita (apagar não briga com a máscara) ──
  function formatarDigitando(v) {
    var d = String(v || '').replace(/\D/g, '');
    if (d.length > 11 && d.slice(0, 2) === '55') d = d.slice(2);
    d = d.slice(0, 11);
    if (!d) return '';
    if (d.length <= 2) return '(' + d;
    if (d.length <= 6) return '(' + d.slice(0, 2) + ') ' + d.slice(2);
    if (d.length <= 10) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6);
    return '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7);
  }
  function mascaraWhats(input) {
    if (!input) return;
    input.addEventListener('input', function (e) {
      if (e.inputType && e.inputType.indexOf('delete') === 0) return;
      if (input.selectionStart !== input.value.length) return;
      input.value = formatarDigitando(input.value);
    });
    input.addEventListener('blur', function () { if (input.value) input.value = formatarDigitando(input.value); });
  }

  // ─── Agenda do celular (.ics) e Google Agenda ─────────────────────────────
  /** Instante (UTC) de uma data e hora locais da barbearia. */
  function instante(fuso, data, min) {
    var p = String(data).split('-');
    var t = Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2]), Math.floor(min / 60), min % 60);
    for (var i = 0; i < 3; i++) {
      var l = M.agoraNoFuso(fuso, t);
      var dif = M.diasEntre(data, l.data) * 1440 + l.min - min;
      if (!dif) break;
      t -= dif * 60000;
    }
    return new Date(t);
  }
  var dataIcs = function (d) { return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); };
  var escIcs = function (s) { return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); };
  /** Quebra as linhas em 75 bytes (regra do formato .ics). */
  function dobrar(linha) {
    var partes = [], atual = '', bytes = 0, limite = 75;
    for (var i = 0; i < linha.length; i++) {
      var c = linha.charAt(i), cod = linha.charCodeAt(i);
      if (cod >= 0xD800 && cod <= 0xDBFF && i + 1 < linha.length) { c += linha.charAt(++i); }
      var b = cod < 0x80 ? 1 : cod < 0x800 ? 2 : c.length > 1 ? 4 : 3;
      if (bytes + b > limite) { partes.push(atual); atual = ' '; bytes = 1; limite = 75; }
      atual += c;
      bytes += b;
    }
    partes.push(atual);
    return partes.join('\r\n');
  }
  /** Evento da agenda: { uid, titulo, inicio: Date, fim: Date, local, descricao }. */
  function ics(o) {
    var l = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//GBL//Agendamento' + (dados.oficial ? '' : ' (demonstracao)') + '//PT-BR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
      'UID:' + o.uid, 'DTSTAMP:' + dataIcs(new Date()), 'DTSTART:' + dataIcs(o.inicio), 'DTEND:' + dataIcs(o.fim),
      'SUMMARY:' + escIcs(o.titulo), 'LOCATION:' + escIcs(o.local), 'DESCRIPTION:' + escIcs(o.descricao),
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + escIcs(o.titulo), 'TRIGGER:-PT1H', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'];
    return l.map(dobrar).join('\r\n') + '\r\n';
  }
  function linkGoogle(o) {
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(o.titulo) +
      '&dates=' + dataIcs(o.inicio) + '/' + dataIcs(o.fim) + '&details=' + encodeURIComponent(o.descricao) + '&location=' + encodeURIComponent(o.local);
  }
  /** Evento de um agendamento (na demonstração, o título diz que é demonstração). */
  function eventoDe(db, ag) {
    var od = db.nicho === 'odontologia';
    var nome = (db.empresa && db.empresa.nome) || (od ? 'Consultório' : 'Barbearia');
    var p = M.profissional(db, ag.profissional);
    var oficial = !!dados.oficial;
    var titulo = nomesServicos(db, ag.servicos) + ' · ' + nome + (oficial ? '' : ' (demonstração)');
    var desc = od
      ? [oficial ? 'Consulta em ' + nome + '.' : 'Agendamento de demonstração (não reservado no consultório).', 'Código: ' + M.codigoTexto(ag.codigo),
        'Profissional: ' + (p ? p.nome : 'a definir'), 'Atendimento: ' + nomesServicos(db, ag.servicos)].join('\n')
      : [oficial ? 'Agendamento na ' + nome + '.' : 'Agendamento de demonstração (não reservado na barbearia).', 'Código: ' + M.codigoTexto(ag.codigo),
        'Profissional: ' + (p ? p.nome : 'a definir'), 'Serviços: ' + nomesServicos(db, ag.servicos)].join('\n');
    var fuso = db.config.fuso;
    return { uid: ag.id + (oficial ? '@gbl-agenda-' + db.slug : '@gbl-demonstracao'), titulo: titulo, inicio: instante(fuso, ag.data, ag.ini), fim: instante(fuso, ag.data, ag.fim), local: [nome, db.empresa && db.empresa.endereco].filter(Boolean).join(', '), descricao: desc };
  }
  function baixar(nome, conteudo, tipo) {
    var url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
    var a = document.createElement('a');
    a.href = url;
    a.download = nome;
    a.className = 'sr';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 2000);
  }

  // ─── Rolagem e foco ───────────────────────────────────────────────────────
  function focar(el) {
    if (!el) return;
    if (!el.hasAttribute('tabindex') && !/^(INPUT|SELECT|TEXTAREA|BUTTON|A)$/.test(el.tagName)) el.setAttribute('tabindex', '-1');
    try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
  }
  function rolarAte(el, margem) {
    if (!el) return;
    var y = el.getBoundingClientRect().top + (window.pageYOffset || 0) - (margem || 12);
    if (Math.abs((window.pageYOffset || 0) - y) < 4) return;
    try { window.scrollTo({ top: Math.max(0, y), behavior: reduzido ? 'auto' : 'smooth' }); } catch (e) { window.scrollTo(0, Math.max(0, y)); }
  }

  /** Guarda pequena no aparelho (preferências e o passo do agendamento); sem armazenamento, só na memória. */
  function guardado(chave, sessao) {
    var mem = null;
    var area = function () { try { return sessao ? window.sessionStorage : window.localStorage; } catch (e) { return null; } };
    return {
      ler: function (padrao) {
        try { var a = area(); var s = a && a.getItem(chave); return s ? JSON.parse(s) : (mem !== null ? mem : padrao); } catch (e) { return mem !== null ? mem : padrao; }
      },
      gravar: function (v) { mem = v; try { var a = area(); if (a) a.setItem(chave, JSON.stringify(v)); } catch (e) { /* sem espaço ou bloqueado */ } },
      apagar: function () { mem = null; try { var a = area(); if (a) a.removeItem(chave); } catch (e) { /* idem */ } }
    };
  }

  raiz.AgendaUI = {
    M: M, dados: dados, reduzido: reduzido, esc: esc, ico: ico, $: $, todos: todos, maiuscula: maiuscula, plural: plural,
    agora: agora, dataMini: dataMini, dataAmigavel: dataAmigavel, iniciais: iniciais, avatar: avatar, pill: pill,
    temPreco: temPreco, precoCliente: precoCliente, nomesServicos: nomesServicos, lerValor: lerValor,
    anunciar: anunciar, aviso: aviso, janela: janela, copiar: copiar, formatarDigitando: formatarDigitando, mascaraWhats: mascaraWhats,
    instante: instante, ics: ics, linkGoogle: linkGoogle, eventoDe: eventoDe, baixar: baixar, focar: focar, rolarAte: rolarAte, guardado: guardado
  };
})(typeof self !== 'undefined' ? self : this);
