/**
 * Onde a versão oficial busca e grava os dados: no servidor da barbearia ou do consultório (/s/<código>/api). É o único arquivo das
 * telas com acesso à rede (a demonstração usa demo-loja.js, que nunca sai do aparelho).
 *
 * A mesma interface da loja da demonstração: carregar() devolve os dados já conhecidos e executar(acao, dados)
 * manda a ação para o servidor e responde com uma promessa { ok, erros, ..., db } só depois que ele gravou.
 *
 * - Cliente (página de agendamento): recebe só a grade de ocupação (sem nomes, telefones nem códigos) e, à parte,
 *   os próprios agendamentos, pelas chaves guardadas neste aparelho (gbl-oficial-meus:<código>) ou na aba
 *   (consultados com código e WhatsApp). Cada pedido de agendamento leva uma chave de repetição: clique duplo ou
 *   internet que caiu no meio devolvem o mesmo agendamento, sem marcar duas vezes.
 * - Dono (painel, com a sessão do login): recebe e muda tudo.
 * - A cada 30 s, com a página aberta na tela, confere se algo mudou (outro cliente, o painel, outro aparelho).
 */
(function (raiz) {
  'use strict';
  var INTERVALO = 30000;
  var ESPERA = 20000;
  function copia(o) { return JSON.parse(JSON.stringify(o)); }
  /** localStorage ou sessionStorage (sem eles, só na memória da página). */
  function guardado(sessao, chave) {
    var mem = null;
    function area() { try { return sessao ? window.sessionStorage : window.localStorage; } catch (e) { return null; } }
    return {
      ler: function (padrao) {
        try { var a = area(); var v = a ? a.getItem(chave) : null; if (v) return JSON.parse(v); } catch (e) { /* bloqueado ou inválido */ }
        return mem !== null ? mem : padrao;
      },
      gravar: function (v) { mem = v; try { var a = area(); if (a) a.setItem(chave, JSON.stringify(v)); } catch (e) { /* sem espaço ou bloqueado */ } }
    };
  }
  function aleatorio() {
    var c = window.crypto || window.msCrypto;
    var b = new Uint8Array(18);
    if (c && c.getRandomValues) c.getRandomValues(b);
    else for (var i = 0; i < b.length; i++) b[i] = Math.floor(Math.random() * 256);
    return Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
  }
  /** Pedido ao servidor: devolve o JSON da resposta com o status (falha de rede: a promessa é rejeitada). */
  function pedir(metodo, url, corpo) {
    var op = { method: metodo, credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } };
    if (corpo !== undefined) { op.headers['Content-Type'] = 'application/json'; op.body = JSON.stringify(corpo); }
    var controle = typeof AbortController === 'function' ? new AbortController() : null;
    var relogio = null;
    if (controle) { op.signal = controle.signal; relogio = setTimeout(function () { controle.abort(); }, ESPERA); }
    return fetch(url, op).then(function (res) {
      if (relogio) clearTimeout(relogio);
      return res.json().then(function (j) {
        j = j && typeof j === 'object' ? j : {};
        j.status = res.status;
        return j;
      }, function () { return { ok: false, status: res.status, erros: [] }; });
    }, function (e) { if (relogio) clearTimeout(relogio); throw e; });
  }

  function criar(base, opcoes) {
    var dono = !!(opcoes && opcoes.dono);
    var pg = (raiz.AgendaUI && raiz.AgendaUI.dados) || {};
    var api = pg.api || '';
    var slug = base.slug;
    var OD = base.nicho === 'odontologia';
    var casa = OD ? 'o consultório' : 'a barbearia';
    var atual = copia(base);          // cliente: a grade pública; dono: tudo
    var rev = Number(pg.rev != null ? pg.rev : base.rev) || 0;
    var conta = pg.conta || null;     // dono: agenda aberta, pendências, situação
    var proprios = {};                // cliente: os agendamentos deste aparelho (completos)
    var extras = { servicos: {}, profissionais: {} };
    var meus = guardado(false, 'gbl-oficial-meus:' + slug);        // a tela grava: [{ id, codigo, chave }]
    var daAba = guardado(true, 'gbl-oficial-chaves:' + slug);      // consultados nesta aba: { id: chave }
    var repeticoes = guardado(true, 'gbl-oficial-rep:' + slug);    // { assinatura do pedido: chave de repetição }
    var ouvintes = [];
    var relogio = null;

    function chaveDe(id) {
      var s = daAba.ler({}) || {};
      if (s[id]) return s[id];
      var l = meus.ler([]) || [];
      for (var i = 0; i < l.length; i++) if (l[i] && l[i].id === id && l[i].chave) return l[i].chave;
      return '';
    }
    function lembrarChave(id, chave) {
      if (!id || !chave) return;
      var s = daAba.ler({}) || {};
      s[id] = chave;
      daAba.gravar(s);
    }
    function conhecidos() {
      var vistos = {};
      var l = [];
      (meus.ler([]) || []).forEach(function (x) { if (x && x.id && x.chave && !vistos[x.id]) { vistos[x.id] = 1; l.push({ id: x.id, chave: x.chave }); } });
      var s = daAba.ler({}) || {};
      Object.keys(s).forEach(function (id) { if (!vistos[id]) { vistos[id] = 1; l.push({ id: id, chave: s[id] }); } });
      return l.slice(0, 30);
    }
    /** item: { agendamento, servicosExtras, profissionalExtra } (o que o servidor devolve de um agendamento do cliente). */
    function guardarProprio(item) {
      if (!item || !item.agendamento) return;
      proprios[item.agendamento.id] = item.agendamento;
      (item.servicosExtras || []).forEach(function (s) { extras.servicos[s.id] = s; });
      if (item.profissionalExtra) extras.profissionais[item.profissionalExtra.id] = item.profissionalExtra;
    }
    /** Os dados da tela: a grade pública com os agendamentos deste aparelho no lugar das ocupações deles. */
    function montar() {
      var d = copia(atual);
      if (dono) return d;
      var refs = {};
      Object.keys(proprios).forEach(function (id) { if (proprios[id].ref) refs[proprios[id].ref] = 1; });
      d.agendamentos = (d.agendamentos || []).filter(function (a) { return !refs[a.id] && !proprios[a.id]; })
        .concat(Object.keys(proprios).map(function (id) { return copia(proprios[id]); }));
      var temS = {};
      (d.servicos || []).forEach(function (s) { temS[s.id] = 1; });
      Object.keys(extras.servicos).forEach(function (id) { if (!temS[id]) d.servicos.push(copia(extras.servicos[id])); });
      var temP = {};
      (d.profissionais || []).forEach(function (p) { temP[p.id] = 1; });
      Object.keys(extras.profissionais).forEach(function (id) { if (!temP[id]) d.profissionais.push(copia(extras.profissionais[id])); });
      return d;
    }
    function avisar() {
      ouvintes.forEach(function (fn) { try { fn(montar()); } catch (e) { /* uma tela com erro não para as outras */ } });
    }
    var semRede = function (texto) {
      return { ok: false, rede: true, erros: [texto || 'Sem conexão com ' + casa + ' agora. Confira a internet e tente de novo.'], db: montar() };
    };
    function respostaRuim(r, padrao) {
      if (r.status === 429) return (r.erros && r.erros[0]) || 'Muitos pedidos seguidos. Aguarde alguns minutos e tente de novo.';
      return (r.erros && r.erros.length ? r.erros.join(' ') : '') || padrao;
    }

    // ─── Cliente ──────────────────────────────────────────────────────────────
    function atualizarMeus() {
      var itens = conhecidos();
      if (!itens.length) return Promise.resolve(false);
      return pedir('POST', api + '/meus', { itens: itens }).then(function (r) {
        if (!r.ok) return false;
        (r.itens || []).forEach(guardarProprio);
        return true;
      }, function () { return false; });
    }
    function assinatura(p) {
      var c = p.cliente || {};
      return JSON.stringify([p.servicos, p.profissional, p.data, p.ini, c.nome, c.whats, c.obs]);
    }
    function agendar(pedido) {
      var ass = assinatura(pedido);
      var reps = repeticoes.ler({}) || {};
      var chave = reps[ass] || aleatorio();
      var so = {};
      so[ass] = chave;
      repeticoes.gravar(so); // a mesma tentativa repetida usa a mesma chave
      return pedir('POST', api + '/agendamentos', { pedido: pedido, repeticao: chave }).then(function (r) {
        if (r.publico) { atual = r.publico; rev = r.rev; }
        if (!r.ok) {
          return { ok: false, erros: [respostaRuim(r, 'Não foi possível confirmar. Tente de novo.')], campos: r.campos || {}, conflito: !!r.conflito, fechada: !!r.fechada, rede: r.status >= 500, db: montar() };
        }
        guardarProprio(r);
        lembrarChave(r.agendamento.id, r.chave);
        repeticoes.gravar({});
        return { ok: true, agendamento: copia(r.agendamento), chave: r.chave, repetido: !!r.repetido, db: montar() };
      }, function () {
        return semRede('Não conseguimos confirmar com ' + casa + ' (sem conexão). Confira a internet e toque em confirmar de novo: o agendamento não é feito duas vezes.');
      });
    }
    function alterar(acao, dados) {
      var id = dados.id;
      var chave = chaveDe(id);
      if (!chave) return Promise.resolve({ ok: false, erros: ['Consulte o agendamento com o código e o WhatsApp antes.'], db: montar() });
      var corpo = acao === 'cancelar' ? { chave: chave, motivo: dados.motivo || '' } : { chave: chave, data: dados.data, ini: dados.ini, profissional: dados.profissional };
      return pedir('POST', api + '/agendamentos/' + encodeURIComponent(id) + '/' + acao, corpo).then(function (r) {
        if (r.publico) { atual = r.publico; rev = r.rev; }
        if (!r.ok) return { ok: false, erros: [respostaRuim(r, acao === 'cancelar' ? 'Não foi possível cancelar. Tente de novo.' : 'Não foi possível remarcar. Tente de novo.')], conflito: !!r.conflito, rede: r.status >= 500, db: montar() };
        guardarProprio(r);
        return { ok: true, agendamento: copia(r.agendamento), db: montar() };
      }, function () { return semRede(); });
    }

    // ─── Dono ─────────────────────────────────────────────────────────────────
    function sessaoCaiu() {
      setTimeout(function () { window.location.reload(); }, 1800);
      return { ok: false, sessao: false, erros: ['Sua sessão terminou: entre de novo no painel.'], db: montar() };
    }
    function acaoDoDono(acao, dados) {
      return pedir('POST', api + '/painel/acoes', { acao: acao, dados: dados }).then(function (r) {
        if (r.status === 401) return sessaoCaiu();
        if (r.db) { atual = r.db; rev = r.rev; }
        if (r.conta) conta = r.conta;
        var x = {};
        Object.keys(r).forEach(function (k) { if (k !== 'db' && k !== 'status') x[k] = r[k]; });
        if (!x.ok) x.erros = [respostaRuim(r, 'Não foi possível salvar. Tente de novo.')];
        else if (!x.erros) x.erros = [];
        x.db = montar();
        return x;
      }, function () { return semRede('Não foi possível salvar: sem conexão. Confira a internet e tente de novo.'); });
    }

    // ─── Atualização periódica ────────────────────────────────────────────────
    var sincronizando = false;
    function sincronizar() {
      if (sincronizando || (document.visibilityState && document.visibilityState !== 'visible')) return Promise.resolve();
      sincronizando = true;
      var fim = function () { sincronizando = false; };
      if (dono) {
        return pedir('GET', api + '/painel?rev=' + encodeURIComponent(rev)).then(function (r) {
          fim();
          if (r.status === 401) { window.location.reload(); return; }
          if (r.conta) conta = r.conta;
          if (r.ok && r.mudou && r.db) { atual = r.db; rev = r.rev; avisar(); }
        }, fim);
      }
      return pedir('GET', api + '/agenda?rev=' + encodeURIComponent(rev)).then(function (r) {
        if (!(r.ok && r.mudou && r.publico)) { fim(); return; }
        atual = r.publico;
        rev = r.rev;
        return atualizarMeus().then(function () { fim(); avisar(); });
      }, fim);
    }
    function ligarRelogio() {
      if (relogio) return;
      relogio = setInterval(sincronizar, INTERVALO);
      document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') sincronizar(); });
      window.addEventListener('online', sincronizar);
    }

    return {
      chave: 'gbl-oficial:' + slug,
      oficial: true,
      carregar: montar,
      salvar: function () { /* tudo passa por executar() */ },
      restaurar: montar,
      persistente: function () { return true; },
      /** Antes de mostrar a tela: busca os agendamentos deste aparelho (cliente). */
      pronto: function () { return dono ? Promise.resolve() : atualizarMeus(); },
      executar: function (acao, dados) {
        dados = dados && typeof dados === 'object' ? dados : {};
        if (dono) return acaoDoDono(acao, dados);
        if (acao === 'agendar') return agendar(dados);
        if (acao === 'cancelar' || acao === 'remarcar') return alterar(acao, dados);
        return Promise.resolve({ ok: false, erros: [OD ? 'Só o consultório pode fazer isso.' : 'Só a barbearia pode fazer isso.'], db: montar() });
      },
      /** Consulta pelo código e pelo WhatsApp (os dois precisam bater; o servidor dá a mesma resposta para qualquer erro). */
      consultar: function (codigo, whats) {
        return pedir('POST', api + '/consultar', { codigo: codigo, whats: whats }).then(function (r) {
          if (!r.ok) return { ok: false, erros: [respostaRuim(r, 'Não encontramos um agendamento com esse código e esse WhatsApp. Confira os dois.')], db: montar() };
          guardarProprio(r);
          lembrarChave(r.agendamento.id, r.chave);
          return { ok: true, agendamento: copia(r.agendamento), db: montar() };
        }, function () { return { ok: false, rede: true, erros: ['Sem conexão com ' + casa + ' agora. Confira a internet e tente de novo.'], db: montar() }; });
      },
      /** Dono: agenda aberta para clientes, pendências e situação da conta. */
      conta: function () { return conta; },
      /** Dono: troca a senha (precisa da atual). */
      trocarSenha: function (atualSenha, nova) {
        return pedir('POST', api + '/painel/senha', { atual: atualSenha, nova: nova }).then(function (r) {
          if (r.status === 401) return sessaoCaiu();
          return r.ok ? { ok: true, erros: [] } : { ok: false, erros: [respostaRuim(r, 'Não foi possível trocar a senha. Tente de novo.')] };
        }, function () { return { ok: false, erros: ['Sem conexão. Confira a internet e tente de novo.'] }; });
      },
      /** Avisa quando os dados mudaram no servidor (outro cliente, o painel, outro aparelho). */
      aoMudar: function (fn) { ouvintes.push(fn); ligarRelogio(); },
      sincronizar: sincronizar
    };
  }
  raiz.AgendaLoja = { criar: criar };
})(typeof self !== 'undefined' ? self : this);
