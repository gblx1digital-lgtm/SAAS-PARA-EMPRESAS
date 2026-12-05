/* Sites da odontologia: o que só eles têm no navegador (o resto vem de site.js, que carrega antes).
   - Janelas "Saiba mais" dos tratamentos (botões com data-janela): fecham no X, no fundo escuro ou com Esc,
     e o foco volta ao botão que abriu.
   - Selo "Aberto agora · até 18h" / "Fechado agora · abre às 14h", pelo horário do site, no fuso da empresa
     (o arquivo pode ser estático, então a conta é feita aqui). Em feriado, não aparece.
   - Retorno ao tocar em "Agendar": o botão fica marcado enquanto a página do agendamento abre (e volta ao normal
     se a pessoa voltar pelo navegador).
   Sem este arquivo, os botões "Saiba mais" e o selo ficam escondidos e todo o resto continua funcionando. */
(function () {
  'use strict';
  var todos = function (sel, raiz) { return Array.prototype.slice.call((raiz || document).querySelectorAll(sel)); };
  document.documentElement.classList.add('od-js');

  // ── Janelas "Saiba mais" ──
  todos('[data-janela]').forEach(function (b) {
    var j = document.getElementById(b.getAttribute('data-janela'));
    if (!j || typeof j.showModal !== 'function') { b.hidden = true; return; }
    var voltar = true;
    var apertou = null;
    b.addEventListener('click', function () { voltar = true; j.showModal(); });
    j.addEventListener('pointerdown', function (e) { apertou = e.target; });
    j.addEventListener('click', function (e) {
      if ((e.target === j && apertou === j) || e.target.closest('[data-fechar]')) { j.close(); return; }
      var a = e.target.closest('a[href^="#"]');
      if (!a) return;
      // Link para uma seção da página (site sem agendamento online): fecha a janela e vai até ela
      e.preventDefault();
      voltar = false;
      j.close();
      var alvo = document.getElementById(a.getAttribute('href').slice(1));
      if (alvo) alvo.scrollIntoView({ block: 'start' });
    });
    j.addEventListener('close', function () { if (voltar && b.focus) b.focus({ preventScroll: true }); });
  });

  // ── "Aberto agora" / "Fechado agora · abre às 14h" ──
  var DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  var NUM_DIA = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  function agoraEm(fuso) {
    var p = {};
    new Intl.DateTimeFormat('en-US', { timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    return { data: p.year + '-' + p.month + '-' + p.day, dia: NUM_DIA[p.weekday], min: (Number(p.hour) % 24) * 60 + Number(p.minute) };
  }
  function somarDias(data, n) { var d = new Date(data + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function hm(m) { if (m >= 1440) return 'meia-noite'; var h = Math.floor(m / 60); var r = m % 60; return h + 'h' + (r ? ('0' + r).slice(-2) : ''); }
  function as(m) { return (m < 120 ? 'à ' : 'às ') + hm(m); }
  todos('[data-funcionamento]').forEach(function (el) {
    var txt = el.querySelector('span');
    try {
      var faixas = JSON.parse(el.getAttribute('data-funcionamento'));
      var feriados = (el.getAttribute('data-feriados') || '').split(',');
      var agora = agoraEm(el.getAttribute('data-fuso') || 'America/Sao_Paulo');
      if (!txt || isNaN(agora.dia) || feriados.indexOf(agora.data) >= 0) return;
      var hoje = faixas[agora.dia] || [];
      var frase = '';
      for (var i = 0; i < hoje.length && !frase; i++) {
        if (agora.min >= hoje[i][0] && agora.min < hoje[i][1]) frase = 'Aberto agora · até ' + hm(hoje[i][1]);
      }
      if (frase) el.classList.add('agora');
      for (var d = 0; d <= 7 && !frase; d++) {
        var data = somarDias(agora.data, d);
        if (d > 0 && feriados.indexOf(data) >= 0) continue;
        var dia = (agora.dia + d) % 7;
        var prox = (faixas[dia] || []).filter(function (f) { return d > 0 || f[0] > agora.min; })[0];
        if (prox) frase = 'Fechado agora · abre ' + (d === 0 ? '' : d === 1 ? 'amanhã ' : DIAS[dia] + ' ') + as(prox[0]);
      }
      if (!frase) return;
      txt.textContent = frase;
      el.hidden = false;
    } catch (e) { /* navegador sem fuso no Intl: o selo continua escondido */ }
  });
})();

// ── Retorno ao tocar em "Agendar" (bloco à parte e protegido: sem janela ou num navegador antigo, nada muda) ──
(function () {
  'use strict';
  try {
    if (typeof window === 'undefined' || typeof document.addEventListener !== 'function') return;
    var ALVO = 'a.btn, .od-mini-horas a, .agende-horas a, .od-ch-lista a';
    document.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target && e.target.closest ? e.target.closest(ALVO) : null;
      if (!a || a.target === '_blank' || !/agendar/.test(a.getAttribute('href') || '')) return;
      a.classList.add('od-indo');
      a.setAttribute('aria-busy', 'true');
    });
    // A página voltou da memória do navegador (botão Voltar): o botão volta ao normal
    window.addEventListener('pageshow', function () {
      Array.prototype.forEach.call(document.querySelectorAll('.od-indo'), function (a) {
        a.classList.remove('od-indo');
        a.removeAttribute('aria-busy');
      });
    });
  } catch (e) { /* sem o retorno visual, o link funciona do mesmo jeito */ }
})();
