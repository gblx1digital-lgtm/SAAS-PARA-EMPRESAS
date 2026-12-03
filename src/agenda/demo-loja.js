/**
 * Onde a demonstração guarda os dados: só no próprio aparelho (localStorage), separados por empresa
 * ("gbl-agenda:<código do site>"). Nenhuma requisição leva nome, WhatsApp ou agendamento para o servidor.
 * A página de agendamento e o painel do dono usam a mesma chave: o que um faz, o outro vê (até em outra aba).
 * Sem localStorage (modo privado bloqueado), tudo funciona na memória da página.
 *
 * A mesma interface da loja da versão oficial (oficial-loja.js): carregar() devolve os dados já conhecidos,
 * executar(acao, dados) aplica a regra do motor (AgendaMotor.executar) e responde com uma promessa
 * { ok, erros, ..., db }. Aqui tudo acontece no aparelho, na hora; lá, só depois que o servidor grava.
 */
(function (raiz) {
  'use strict';
  function copia(o) { return JSON.parse(JSON.stringify(o)); }
  /** opcoes.dono: o painel (pode mudar cadastro e funcionamento); sem ele, a página de agendamento do cliente. */
  function criar(base, opcoes) {
    var dono = !!(opcoes && opcoes.dono);
    var chave = 'gbl-agenda:' + base.slug;
    var persistente = true;
    var memoria = null;
    function ler() {
      try {
        var s = window.localStorage.getItem(chave);
        return s ? JSON.parse(s) : null;
      } catch (e) { persistente = false; return null; }
    }
    function gravar(db) {
      db.salvoEm = Date.now();
      memoria = db;
      try { window.localStorage.setItem(chave, JSON.stringify(db)); persistente = true; } catch (e) { persistente = false; }
    }
    function novo() { var db = copia(base); db.alterado = false; gravar(db); return db; }
    /**
     * Os dados atuais: o que está guardado neste aparelho (se for desta versão e, sem mudanças do dono,
     * do mesmo dia) ou o exemplo novo do dia.
     */
    function carregar() {
      var salvo = ler() || memoria;
      var valido = salvo && salvo.versao === base.versao && salvo.slug === base.slug && Array.isArray(salvo.agendamentos) &&
        Array.isArray(salvo.servicos) && Array.isArray(salvo.profissionais) && salvo.config;
      if (valido && (salvo.alterado || salvo.geradoEm === base.geradoEm)) return salvo;
      return novo();
    }
    /** Grava uma mudança (fica marcada: o exemplo do dia seguinte não apaga o que foi feito). */
    function salvar(db) { db.alterado = true; gravar(db); }
    return {
      chave: chave,
      oficial: false,
      carregar: carregar,
      salvar: salvar,
      restaurar: novo,
      persistente: function () { return persistente; },
      /**
       * Aplica uma ação do motor sobre os dados mais recentes deste aparelho (outra aba pode ter mudado algo)
       * e grava. A resposta traz db: os dados depois da ação (ou os de antes, se não deu certo).
       */
      executar: function (acao, dados) {
        var M = raiz.AgendaMotor;
        var db = carregar();
        var r;
        try {
          r = M.executar(db, acao, dados, { agora: M.agoraNoFuso((db.config && db.config.fuso) || 'America/Sao_Paulo'), porDono: dono, origem: dono ? 'painel' : 'site' });
        } catch (e) { r = { ok: false, erros: ['Não foi possível salvar. Recarregue a página e tente de novo.'] }; }
        if (r.ok) salvar(db);
        r.db = r.ok ? db : carregar();
        return Promise.resolve(r);
      },
      /** Consulta pelo código e pelo WhatsApp (os dois precisam bater). */
      consultar: function (codigo, whats) {
        var db = carregar();
        var ag = raiz.AgendaMotor.buscar(db, codigo, whats);
        return Promise.resolve(ag ? { ok: true, agendamento: ag, db: db } : { ok: false, erros: ['Não encontramos um agendamento com esse código e esse WhatsApp. Confira os dois.'], db: db });
      },
      /** Avisa quando outra aba (o painel ou o agendamento) mudou os dados. */
      aoMudar: function (fn) {
        window.addEventListener('storage', function (e) { if (e.key === chave) fn(carregar()); });
      }
    };
  }
  raiz.AgendaLoja = { criar: criar };
})(typeof self !== 'undefined' ? self : this);
