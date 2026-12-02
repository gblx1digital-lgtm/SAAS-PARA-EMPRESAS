/* Site da prévia: menu do celular, fotos ampliadas, mapa no clique e formulário que abre o WhatsApp. */
(function () {
  'use strict';
  var corpo = document.body;
  var nicho = corpo.getAttribute('data-nicho') || '';
  var wa = corpo.getAttribute('data-wa') || '';
  var nome = corpo.getAttribute('data-nome') || '';

  // Menu do celular
  var btn = document.getElementById('menu-btn');
  var nav = document.getElementById('nav');
  if (btn && nav) {
    btn.addEventListener('click', function () {
      var aberto = nav.classList.toggle('aberto');
      btn.setAttribute('aria-expanded', aberto ? 'true' : 'false');
    });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) { nav.classList.remove('aberto'); btn.setAttribute('aria-expanded', 'false'); }
    });
  }

  // Fotos ampliadas
  var fotos = Array.prototype.slice.call(document.querySelectorAll('.foto'));
  var lb = document.getElementById('lightbox');
  var atual = 0;
  function mostrar(i) {
    if (!lb || !fotos.length) return;
    atual = (i + fotos.length) % fotos.length;
    document.getElementById('lb-img').src = fotos[atual].getAttribute('data-src');
    document.getElementById('lb-img').alt = fotos[atual].querySelector('img').alt;
    document.getElementById('lb-leg').textContent = fotos[atual].getAttribute('data-leg') || '';
  }
  if (lb && typeof lb.showModal === 'function') {
    fotos.forEach(function (f, i) { f.addEventListener('click', function () { mostrar(i); lb.showModal(); }); });
    document.getElementById('lb-ant').addEventListener('click', function () { mostrar(atual - 1); });
    document.getElementById('lb-prox').addEventListener('click', function () { mostrar(atual + 1); });
    document.getElementById('lb-fechar').addEventListener('click', function () { lb.close(); });
    lb.addEventListener('click', function (e) { if (e.target === lb) lb.close(); });
    document.addEventListener('keydown', function (e) {
      if (!lb.open) return;
      if (e.key === 'ArrowLeft') mostrar(atual - 1);
      if (e.key === 'ArrowRight') mostrar(atual + 1);
    });
  }

  // Mapa: só carrega quando a pessoa pede
  var mapa = document.getElementById('mapa');
  var carregar = document.getElementById('mapa-carregar');
  if (mapa && carregar) {
    carregar.addEventListener('click', function () {
      var f = document.createElement('iframe');
      f.src = mapa.getAttribute('data-src');
      f.title = 'Mapa de ' + nome;
      f.loading = 'lazy';
      f.referrerPolicy = 'no-referrer-when-downgrade';
      mapa.innerHTML = '';
      mapa.appendChild(f);
    });
  }

  // Formulário: monta a mensagem e abre o WhatsApp da empresa
  var form = document.getElementById('form-pedido');
  if (form && wa) {
    var entrega = form.querySelector('[name="entrega"]');
    var campoEnd = document.getElementById('campo-endereco');
    if (entrega && campoEnd) {
      var atualizar = function () { campoEnd.hidden = entrega.value !== 'Entrega'; };
      entrega.addEventListener('change', atualizar);
      atualizar();
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var ok = true;
      Array.prototype.forEach.call(form.querySelectorAll('[data-obrigatorio]'), function (c) {
        var vazio = !String(c.value || '').trim() && !c.closest('[hidden]');
        var erro = document.getElementById('e-' + c.name);
        if (erro) erro.hidden = !vazio;
        if (vazio) ok = false;
      });
      if (!ok) return;
      var v = function (n) { var c = form.querySelector('[name="' + n + '"]'); return c ? String(c.value || '').trim() : ''; };
      var linhas;
      if (nicho === 'odontologia') {
        linhas = ['Olá! Gostaria de agendar um horário.', 'Nome: ' + v('nome'), 'Motivo: ' + v('motivo')];
        if (v('dia')) linhas.push('Melhor dia: ' + v('dia'));
        if (v('periodo')) linhas.push('Período: ' + v('periodo'));
      } else {
        linhas = ['Olá! Quero fazer um pedido.', 'Nome: ' + v('nome'), 'Pedido: ' + v('pedido'), v('entrega') === 'Entrega' ? 'Entrega no endereço: ' + v('endereco') : 'Vou retirar no local.'];
      }
      if (v('obs')) linhas.push('Observação: ' + v('obs'));
      var url = 'https://wa.me/' + wa + '?text=' + encodeURIComponent(linhas.join('\n'));
      var okMsg = document.getElementById('form-ok');
      var link = document.getElementById('form-link');
      if (link) link.href = url;
      if (okMsg) okMsg.hidden = false;
      window.open(url, '_blank', 'noopener');
    });
  }
})();
