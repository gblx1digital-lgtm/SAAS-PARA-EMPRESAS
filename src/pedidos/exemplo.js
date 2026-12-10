/**
 * Dados da demonstração dos pedidos online (pizzarias), montados a partir da empresa e do projeto do site:
 * - cardápio: os mesmos itens do site, na mesma ordem e com a mesma etiqueta "exemplo" (o que a pizzaria citou no Google
 *   ou nas avaliações fica sem a etiqueta). Pizzas salgadas e doces ganham tamanhos e preços de exemplo (marcados); as
 *   bebidas e os outros itens, as opções de exemplo (lata e 2 litros...). Sem bebida no site, entra uma categoria de
 *   bebidas de exemplo (o carrinho fica completo). Os ingredientes saem da descrição do site;
 * - tamanhos, massas, bordas, adicionais, combo e cupons: de exemplo (o dono muda tudo no painel);
 * - como recebe: o que o Google diz (entrega, retirada, salão). Sem a informação, entrega e retirada;
 * - bairros da entrega: o da pizzaria e outros da mesma cidade que o sistema já conhece (de outras empresas buscadas
 *   no Google), com taxas de exemplo. Nenhum bairro inventado;
 * - pagamento: o que o Google diz (cartões, só dinheiro) e, de exemplo, Pix e dinheiro;
 * - funcionamento: o horário do Google (sem horário, um horário de exemplo, marcado);
 * - pedidos fictícios gerados por uma semente (empresa + dia): os mesmos no mesmo dia. Sem telefone de ninguém.
 *
 * Nada disso vai para a pizzaria: a demonstração guarda tudo no próprio aparelho (src/pedidos/demo-loja.js).
 */
const A = require('../agenda/motor');
const P = require('./motor');
const agendaExemplo = require('../agenda/exemplo');
const pj = require('../site/projeto');
const regras = require('../ia-regras');

const VERSAO = 1;
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const slugDe = (s) => semAcento(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'item';

// ─── Tamanhos e preços de exemplo ─────────────────────────────────────────────
const TAMANHOS = [
  { id: 'broto', nome: 'Broto', fatias: 4, sabores: 1, ativo: true },
  { id: 'media', nome: 'Média', fatias: 6, sabores: 2, ativo: true },
  { id: 'grande', nome: 'Grande', fatias: 8, sabores: 2, ativo: true },
  { id: 'familia', nome: 'Família', fatias: 12, sabores: 3, ativo: true }
];
// Preço de exemplo por faixa (tradicional, especial, premium, doce), em cada tamanho
const FAIXAS = {
  tradicional: { broto: 32.9, media: 44.9, grande: 54.9, familia: 69.9 },
  especial: { broto: 36.9, media: 49.9, grande: 61.9, familia: 77.9 },
  premium: { broto: 42.9, media: 57.9, grande: 72.9, familia: 89.9 },
  doce: { broto: 30.9, media: 41.9, grande: 51.9, familia: 64.9 }
};
const PREMIUM = /camar|file|fil[eé] mignon|salm|parma|burrata|bacalh|lagosta|trufa|presunto cru|costela|picanha|carne seca|brie|camembert/;
const ESPECIAL = /quatro queijos|4 queijos|gorgonzola|catupiry|cheddar|bacon|lombo|palmito|strogonoff|frango|atum|rucula|tomate seco|especial|da casa|portuguesa|pepperoni|abobrinha|berinjela|vegana|vegetariana|brocolis|alho/;
const ehDoce = (i) => i.icone === 'doce' || /doce|sobremesa/.test(semAcento(i.categoria)) || /chocolate|nutella|banana|romeu|goiabada|brigadeiro|prestigio|morango|doce de leite|confete|sorvete/.test(semAcento(i.nome));
const ehBebida = (i) => i.icone === 'bebida' || /bebida|drink|refri|suco|cerveja|agua|vinho|chopp/.test(semAcento(`${i.categoria} ${i.nome}`));
// Pizza: os ícones de pizza e doce, ou o nome e a categoria dizem pizza (as porções, os pratos e as bebidas não)
const ehPizza = (i) => !ehBebida(i) && (i.icone === 'pizza' || (i.icone === 'doce' && !/sobremesa/.test(semAcento(i.categoria))) || /pizza|sabor/.test(semAcento(i.categoria)));
function faixaDe(i) {
  if (ehDoce(i)) return 'doce';
  const t = semAcento(`${i.nome} ${i.descricao}`);
  if (PREMIUM.test(t)) return 'premium';
  if (ESPECIAL.test(t)) return 'especial';
  return 'tradicional';
}

/** Os ingredientes da descrição ("Calabresa fatiada, cebola e azeitonas, na massa fininha." → 3 ingredientes). */
const NAO_INGREDIENTE = /\b(massa|borda|forno|lenha|fermenta|assad|feita|feito|receita|tradicional|cremos[oa]|crocante|fininha|caseir|artesanal|sabor|da casa|bem recheada|recheio)\b/;
function ingredientesDe(descricao) {
  const partes = String(descricao || '').replace(/\.$/, '').split(/\s*,\s*|\s+e\s+|\s+com\s+/);
  return P.ingredientesDe(partes.map(s => s.trim()).filter(s => s && s.length <= 32 && !NAO_INGREDIENTE.test(semAcento(s)))
    .map(s => s.charAt(0).toLowerCase() + s.slice(1))).slice(0, 8);
}
/** O que dá para tirar: tudo menos o principal (o primeiro) e a base (molho e queijo da massa). */
function removiveisDe(ingredientes) {
  return ingredientes.slice(1).filter(x => !/^(molho|mu[sç]{1,2}arela|queijo)\b/.test(semAcento(x)));
}

// Bebidas e outros itens: as opções de exemplo pelo nome e pela descrição
function opcoesDe(i) {
  const t = semAcento(`${i.nome} ${i.descricao}`);
  if (/refri|coca|guarana|soda/.test(t)) return [{ id: 'lata', nome: 'Lata 350 ml', preco: 6.5 }, { id: '2l', nome: '2 litros', preco: 14.9 }];
  if (/suco/.test(t)) return [{ id: 'copo', nome: 'Copo 400 ml', preco: 9.9 }, { id: 'jarra', nome: 'Jarra 1 litro', preco: 19.9 }];
  if (/cerveja|chopp/.test(t)) return [{ id: 'lata', nome: 'Lata 350 ml', preco: 7.9 }, { id: 'garrafa', nome: 'Garrafa 600 ml', preco: 14.9 }];
  if (/agua/.test(t)) return [{ id: 'sem-gas', nome: 'Sem gás 500 ml', preco: 4.5 }, { id: 'com-gas', nome: 'Com gás 500 ml', preco: 5 }];
  if (/vinho/.test(t)) return [{ id: 'taca', nome: 'Taça', preco: 19.9 }, { id: 'garrafa', nome: 'Garrafa', preco: 79.9 }];
  if (ehBebida(i)) return [{ id: 'u', nome: '', preco: 8.9 }];
  if (/porc|batata|fritas|polenta|calabresa acebolada|isca/.test(t)) return [{ id: 'meia', nome: 'Meia porção', preco: 24.9 }, { id: 'inteira', nome: 'Porção inteira', preco: 39.9 }];
  if (/calzone|esfiha|esfirra|lasanha|massa|risoto|prato/.test(t)) return [{ id: 'u', nome: '', preco: 39.9 }];
  return [{ id: 'u', nome: '', preco: 19.9 }];
}

/** O cardápio da demonstração: as categorias e os produtos (na ordem do site), com o tipo de cada categoria. */
function cardapioDoSite(projeto) {
  const itens = (projeto && projeto.textos && projeto.textos.catalogo && projeto.textos.catalogo.itens) || [];
  const categorias = [];
  const produtos = [];
  const catDe = (nome, tipo) => {
    let c = categorias.find(x => semAcento(x.nome) === semAcento(nome));
    if (!c) { c = { id: `c${categorias.length + 1}`, nome, tipo }; categorias.push(c); }
    if (tipo === 'pizza') c.tipo = 'pizza';
    return c;
  };
  itens.forEach((i, k) => {
    const pizza = ehPizza(i);
    const cat = catDe(String(i.categoria || (pizza ? 'Pizzas' : 'Outros')).slice(0, 40), pizza ? 'pizza' : 'outro');
    const base = {
      id: `p${k + 1}`, categoria: cat.id, nome: String(i.nome).slice(0, 60), descricao: String(i.descricao || '').slice(0, 160),
      disponivel: true, exemplo: i.origem === 'exemplo', origem: i.origem || 'exemplo', destaque: false, icone: i.icone || (pizza ? 'pizza' : 'bebida')
    };
    if (pizza) {
      const ingredientes = ingredientesDe(i.descricao);
      produtos.push({ ...base, tipo: 'pizza', faixa: faixaDe(i), precos: { ...FAIXAS[faixaDe(i)] }, ingredientes, removiveis: removiveisDe(ingredientes) });
    } else {
      produtos.push({ ...base, tipo: 'outro', opcoes: opcoesDe(i) });
    }
  });
  // Uma categoria de pizza só com itens de outro tipo vira "outro" (e o contrário: a primeira pizza decide)
  for (const c of categorias) if (!produtos.some(p => p.categoria === c.id && p.tipo === 'pizza')) c.tipo = 'outro';
  // O destaque: a primeira pizza citada pela pizzaria (ou a primeira pizza)
  const destaque = produtos.find(p => p.tipo === 'pizza' && !p.exemplo) || produtos.find(p => p.tipo === 'pizza');
  if (destaque) destaque.destaque = true;
  // Sem bebida no site: as bebidas de exemplo (o pedido de pizza quase sempre leva uma)
  if (!produtos.some(p => p.tipo === 'outro' && ehBebida({ ...p, categoria: (categorias.find(c => c.id === p.categoria) || {}).nome }))) {
    const c = catDe('Bebidas', 'outro');
    produtos.push({ id: `p${produtos.length + 1}`, categoria: c.id, tipo: 'outro', nome: 'Refrigerante', descricao: 'Lata ou 2 litros.', disponivel: true, exemplo: true, origem: 'exemplo', destaque: false, icone: 'bebida', opcoes: opcoesDe({ nome: 'Refrigerante', descricao: '' }) });
    produtos.push({ id: `p${produtos.length + 1}`, categoria: c.id, tipo: 'outro', nome: 'Suco natural', descricao: 'Sabores do dia.', disponivel: true, exemplo: true, origem: 'exemplo', destaque: false, icone: 'bebida', opcoes: opcoesDe({ nome: 'Suco', descricao: '' }) });
  }
  // Pizzas primeiro (salgadas, depois doces), depois o resto, na ordem do site dentro de cada grupo
  const ordem = (c) => (c.tipo !== 'pizza' ? 2 : produtos.some(p => p.categoria === c.id && p.faixa === 'doce') && !produtos.some(p => p.categoria === c.id && p.faixa !== 'doce' && p.tipo === 'pizza') ? 1 : 0);
  categorias.sort((a, b) => ordem(a) - ordem(b) || categorias.indexOf(a) - categorias.indexOf(b));
  return { categorias, produtos };
}

const MASSAS = [{ id: 'tradicional', nome: 'Tradicional', preco: 0, ativo: true }, { id: 'fina', nome: 'Fina e crocante', preco: 0, ativo: true }, { id: 'integral', nome: 'Integral', preco: 6, ativo: true }];
const BORDAS = [
  { id: 'catupiry', nome: 'Catupiry', precos: { broto: 8, media: 10, grande: 12, familia: 15 }, ativo: true },
  { id: 'cheddar', nome: 'Cheddar', precos: { broto: 8, media: 10, grande: 12, familia: 15 }, ativo: true },
  { id: 'chocolate', nome: 'Chocolate', precos: { broto: 9, media: 11, grande: 13, familia: 16 }, ativo: true }
];
const ADICIONAIS = [
  { id: 'bacon', nome: 'Bacon', preco: 7, ativo: true }, { id: 'catupiry-extra', nome: 'Catupiry extra', preco: 6, ativo: true },
  { id: 'mussarela-extra', nome: 'Mussarela extra', preco: 6, ativo: true }, { id: 'azeitona', nome: 'Azeitonas', preco: 3, ativo: true },
  { id: 'cebola-caramelizada', nome: 'Cebola caramelizada', preco: 5, ativo: true }
];

// ─── Atendimento: entrega, retirada, salão, bairros e pagamento ──────────────
/** O que o Google diz sobre um serviço: true, false ou null (sem a informação). */
function servico(lead, nome) {
  const s = pj.servico(lead, nome);
  return s ? Boolean(s.value) : null;
}
/** As formas de receber: o que o Google diz; sem nenhuma informação, entrega e retirada (de exemplo). */
function atendimento(lead) {
  const ent = servico(lead, 'Delivery');
  const ret = servico(lead, 'Retirada no local');
  const loc = servico(lead, 'Comer no local');
  // Como o site (src/site/criativo/pizzaria.js: entrega e retirada): sem a informação, oferece; o salão, só quando o Google diz
  const r = { entrega: ent !== false, retirada: ret !== false, local: loc === true };
  if (!r.entrega && !r.retirada && !r.local) r.retirada = true;
  return { ...r, exemplo: ent === null && ret === null && loc === null };
}
/**
 * Os bairros da entrega: o da pizzaria (taxa menor) e até 5 outros da mesma cidade, dos que o sistema conhece (bairros
 * de outras empresas da cidade). Sem o bairro da pizzaria, o primeiro conhecido. Taxas de exemplo, crescentes.
 */
function bairrosDaEntrega(lead, conhecidos = []) {
  const vistos = new Set();
  const nomes = [];
  for (const b of [lead.bairro, ...conhecidos]) {
    const nome = String(b || '').trim();
    const chave = semAcento(nome);
    if (!nome || chave.length < 3 || vistos.has(chave)) continue;
    vistos.add(chave);
    nomes.push(nome);
    if (nomes.length >= 6) break;
  }
  if (!nomes.length) nomes.push('Centro');
  const taxas = [5, 7, 7, 8.5, 9, 10];
  return nomes.map((nome, i) => ({ id: `z${i + 1}`, nome, taxa: taxas[i], ativo: true }));
}
/** As formas de pagamento: o que o Google diz e, de exemplo, Pix e dinheiro (o dono confere no painel). */
function pagamentosDe(lead) {
  const pag = (lead.payment || []).filter(x => x.value).map(x => semAcento(x.label));
  const soDinheiro = pag.some(x => /so dinheiro|somente dinheiro/.test(x));
  const credito = pag.some(x => /credito/.test(x));
  const debito = pag.some(x => /debito/.test(x));
  const pix = pag.some(x => /pix/.test(x));
  if (soDinheiro) return { pagamentos: { pix: false, dinheiro: true, credito: false, debito: false, vale: false }, exemplo: [] };
  const exemplo = [];
  const r = { pix: true, dinheiro: true, credito, debito, vale: false };
  if (!pix) exemplo.push('pix');
  exemplo.push('dinheiro');
  if (!credito && !debito) { r.credito = true; r.debito = true; exemplo.push('credito', 'debito'); }
  return { pagamentos: r, exemplo };
}

// ─── Pedidos fictícios (semente) ─────────────────────────────────────────────
/** O instante (UTC) de uma data e hora locais da pizzaria. */
function instanteDe(fuso, data, min) {
  const [y, m, d] = String(data).split('-').map(Number);
  let t = Date.UTC(y, m - 1, d, Math.floor(min / 60), min % 60);
  for (let i = 0; i < 3; i++) {
    const l = A.agoraNoFuso(fuso, t);
    const dif = A.diasEntre(data, l.data) * 1440 + l.min - min;
    if (!dif) break;
    t -= dif * 60000;
  }
  return new Date(t);
}
const CLIENTES = ['Mariana Costa', 'Pedro Henrique', 'Juliana Alves', 'Rafael Santos', 'Camila Rocha', 'Lucas Oliveira', 'Fernanda Lima', 'Bruno Carvalho',
  'Beatriz Souza', 'Thiago Pereira', 'Larissa Martins', 'Gustavo Ribeiro', 'Patrícia Gomes', 'Felipe Araújo', 'Renata Dias', 'André Lopes', 'Carolina Reis',
  'Marcelo Pires', 'Aline Freitas', 'Eduardo Castro', 'Vanessa Moura', 'Daniel Moreira', 'Letícia Ramos', 'Vinícius Prado'];
const RUAS = ['Rua de exemplo', 'Avenida de exemplo', 'Travessa de exemplo'];
const OBS = ['Sem cebola, por favor.', 'Bem assada.', 'Cortar em pedaços menores.', 'Interfone com defeito: chamar no WhatsApp.'];
// Pedidos por dia de funcionamento (sexta e sábado mais cheios)
const POR_DIA = [9, 5, 6, 6, 8, 12, 14];

/** Uma pizza de exemplo (1 ou 2 sabores, às vezes com borda) e, às vezes, uma bebida. */
function itensDeExemplo(db, rnd) {
  const pizzas = db.produtos.filter(p => p.tipo === 'pizza' && p.disponivel !== false);
  const outros = db.produtos.filter(p => p.tipo === 'outro' && p.disponivel !== false);
  const itens = [];
  const qtdPizzas = rnd() < 0.25 ? 2 : 1;
  for (let n = 0; n < qtdPizzas && pizzas.length; n++) {
    const t = db.tamanhos[rnd() < 0.15 ? 0 : rnd() < 0.35 ? 1 : rnd() < 0.8 ? 2 : 3];
    const p1 = pizzas[Math.floor(rnd() * pizzas.length)];
    const sabores = [p1.id];
    if (t.sabores > 1 && rnd() < 0.45 && pizzas.length > 1) {
      const p2 = pizzas.filter(p => p !== p1)[Math.floor(rnd() * (pizzas.length - 1))];
      if (P.precoDoSabor(p2, t.id) !== null) sabores.push(p2.id);
    }
    if (sabores.some(id => P.precoDoSabor(P.produto(db, id), t.id) === null)) continue;
    itens.push({ tipo: 'pizza', tamanho: t.id, sabores, massa: rnd() < 0.2 ? 'fina' : null, borda: rnd() < 0.3 ? db.bordas[Math.floor(rnd() * 2)].id : null, adicionais: rnd() < 0.15 ? [db.adicionais[0].id] : [], sem: {}, obs: rnd() < 0.08 ? OBS[Math.floor(rnd() * 2)] : '', qtd: 1 });
  }
  if (outros.length && rnd() < 0.6) {
    const o = outros[Math.floor(rnd() * outros.length)];
    const op = o.opcoes[o.opcoes.length > 1 && rnd() < 0.6 ? 1 : 0];
    itens.push({ tipo: 'outro', produto: o.id, opcao: op.id, obs: '', qtd: rnd() < 0.2 ? 2 : 1 });
  }
  return itens;
}
/**
 * Os pedidos fictícios: os dos últimos 7 dias de funcionamento, já encerrados (entregues, retirados e alguns
 * cancelados), e 4 em andamento agora (aguardando, confirmado, em preparação e a caminho ou pronto), para o dono
 * testar os botões do painel a qualquer hora. Sem telefone e com o endereço "de exemplo".
 */
function pedidosDeExemplo(db, { agora, slug }) {
  const pedidos = [];
  const formas = P.recebimentos(db);
  const pagamentos = P.formasDePagamento(db);
  const bairros = (db.config.entrega.bairros || []);
  let numero = 101;
  const montar = (rnd, data, min, status, minutosAtras) => {
    const itens = itensDeExemplo(db, rnd);
    if (!itens.length) return null;
    const rec = formas[Math.floor(rnd() * formas.length)] || 'retirada';
    const b = bairros[Math.floor(rnd() * Math.min(3, bairros.length))];
    const cupom = rnd() < 0.08 && db.cupons[0] ? db.cupons[0].codigo : '';
    const t = P.totais(db, { itens, recebimento: rec, bairro: b && b.id, cupom });
    if (t.linhas.some(l => !l.ok)) return null;
    const forma = pagamentos[Math.floor(rnd() * pagamentos.length)] || 'pix';
    const nome = CLIENTES[Math.floor(rnd() * CLIENTES.length)];
    const quando = instanteDe(db.config.fuso, data, min).toISOString();
    const f = P.fluxo({ recebimento: rec });
    const ate = status === 'cancelado' ? 1 : f.indexOf(status) + 1;
    // Cada etapa alguns minutos depois da anterior (sem passar de agora, nos pedidos de agora)
    const passos = [0, 2, 6, rec === 'entrega' ? 24 : 20, rec === 'entrega' ? 42 : 34];
    const limite = minutosAtras !== undefined ? minutosAtras : Infinity;
    const em = (k) => new Date(Date.parse(quando) + Math.min(passos[k] || 0, limite) * 60000).toISOString();
    const historico = f.slice(0, Math.max(1, ate)).map((s, k) => ({ em: em(k), status: k === 0 ? 'recebido' : s, por: k === 0 ? 'cliente' : 'pizzaria' }));
    if (status === 'cancelado') historico.push({ em: em(1), status: 'cancelado', por: 'pizzaria', motivo: 'Cliente desistiu (exemplo).' });
    const pago = status === 'entregue' ? rnd() < 0.93 : forma === 'pix' && ['confirmado', 'preparo', 'saiu', 'pronto'].includes(status) ? rnd() < 0.6 : false;
    const p = {
      id: `ex-${data}-${numero}`, numero: numero++, codigo: P.novoCodigo({ pedidos }, rnd), criadoEm: quando, data, min,
      itens: t.linhas.map(l => ({ ...l.linha, titulo: l.titulo, detalhes: l.detalhes, unitario: l.unitario, total: l.total })),
      subtotal: t.subtotal, taxa: t.taxa, desconto: t.desconto, total: t.total,
      cupom: t.cupom && t.cupom.ok ? { codigo: t.cupom.codigo, descricao: t.cupom.descricao } : null,
      recebimento: rec, endereco: rec === 'entrega' && b ? { rua: RUAS[Math.floor(rnd() * RUAS.length)], numero: String(10 + Math.floor(rnd() * 900)), complemento: rnd() < 0.3 ? `Apto ${10 + Math.floor(rnd() * 90)}` : '', bairro: b.id, bairroNome: b.nome, referencia: '' } : null,
      cliente: { nome, whats: '' }, pagamento: { forma, trocoPara: forma === 'dinheiro' && rnd() < 0.5 ? Math.ceil(t.total / 50) * 50 : null }, pago,
      status, origem: 'exemplo', historico
    };
    if (status === 'cancelado') p.motivo = 'Cliente desistiu (exemplo).';
    return p;
  };
  // Os dias passados (do mais antigo para o mais novo), só nos dias em que a pizzaria abre
  for (let d = -7; d <= -1; d++) {
    const data = A.somarDias(agora.data, d);
    const faixas = P.faixasDoDia(db, data);
    if (!faixas.length) continue;
    const rnd = agendaExemplo.sorteio(agendaExemplo.hash(`pz:${slug}:${data}`));
    const n = POR_DIA[A.diaDaSemana(data)];
    const [ini, fim] = faixas[faixas.length - 1];
    for (let k = 0; k < n; k++) {
      const min = Math.min(fim - 10, ini + Math.floor(((k + rnd()) / n) * Math.max(30, fim - ini - 20)));
      const p = montar(rnd, data, min, rnd() < 0.07 ? 'cancelado' : 'entregue');
      if (p) pedidos.push(p);
    }
  }
  // Os de agora (o dono testa os botões): aguardando, confirmado, em preparação e o último passo antes de entregar
  const rnd = agendaExemplo.sorteio(agendaExemplo.hash(`pz:${slug}:${agora.data}:agora`));
  const agoraMin = agora.min;
  [['aguardando', 3], ['confirmado', 9], ['preparo', 16], ['ultimo', 27]].forEach(([s, atras]) => {
    const min = Math.max(0, agoraMin - atras);
    const p = montar(rnd, agora.data, min, s === 'ultimo' ? 'preparo' : s, atras);
    if (!p) return;
    if (s === 'ultimo') {
      const ultimo = p.recebimento === 'entrega' ? 'saiu' : 'pronto';
      p.status = ultimo;
      p.historico.push({ em: new Date(Date.parse(p.criadoEm) + Math.min(atras - 1, 22) * 60000).toISOString(), status: ultimo, por: 'pizzaria' });
    }
    pedidos.push(p);
  });
  return pedidos;
}

/**
 * Banco inicial da demonstração (o que o cardápio, a finalização, o acompanhamento e o painel carregam).
 * agora: Date (o dia e a hora são os da pizzaria, pelo fuso da UF). bairros: os outros bairros da cidade que o
 * sistema conhece (src/pedidos/paginas.js); sem eles, só o da pizzaria.
 */
function demonstracao(lead, { agora = new Date(), bairros = [] } = {}) {
  const pv = lead.previa || {};
  const fuso = A.fusoDaUF(lead.uf);
  const hoje = A.agoraNoFuso(fuso, agora);
  const { categorias, produtos } = cardapioDoSite(pv.projeto);
  const g = agendaExemplo.funcionamentoDoGoogle(lead.hours);
  // Sem horário no Google, o horário de exemplo de uma pizzaria (terça a domingo, à noite)
  const funcionamento = g.exemplo ? { 0: [[1080, 1410]], 1: [], 2: [[1080, 1410]], 3: [[1080, 1410]], 4: [[1080, 1410]], 5: [[1080, 1440]], 6: [[1080, 1440]] } : g.funcionamento;
  const at = atendimento(lead);
  const pg = pagamentosDe(lead);
  const pizzas = produtos.filter(p => p.tipo === 'pizza');
  const salgadas = categorias.filter(c => c.tipo === 'pizza' && produtos.some(p => p.categoria === c.id && p.faixa !== 'doce'));
  const refri = produtos.find(p => p.tipo === 'outro' && p.opcoes.some(o => o.id === '2l'));
  const combos = pizzas.length >= 2 && refri ? [{
    id: 'k1', nome: 'Combo da casa', descricao: `1 pizza grande de até 2 sabores${salgadas.length ? ' salgados' : ''} + ${refri.nome.toLowerCase()} 2 litros.`,
    preco: 62.9, tamanho: 'grande', sabores: 2, categorias: salgadas.map(c => c.id), inclui: [{ produto: refri.id, opcao: '2l', qtd: 1 }], disponivel: true, exemplo: true
  }] : [];
  const db = {
    versao: VERSAO, nicho: 'pizzaria', slug: pv.slug, geradoEm: hoje.data,
    empresa: {
      nome: regras.nomeCurto(lead.name), endereco: lead.address || [lead.bairro, lead.city, lead.uf].filter(Boolean).join(', '),
      bairro: lead.bairro || '', cidade: [lead.city, lead.uf].filter(Boolean).join(' - ')
    },
    exemplo: { precos: true, horario: g.exemplo, cardapio: produtos.some(p => p.exemplo), atendimento: at.exemplo, pagamentos: pg.exemplo, bairros: true, pedidos: true },
    config: {
      fuso, funcionamento, pausado: false, confirmacao: 'manual', cobranca: 'maior',
      entrega: { ativa: at.entrega, bairros: bairrosDaEntrega(lead, bairros), minimo: 30, gratisAcima: null },
      retirada: { ativa: at.retirada }, local: { ativa: at.local },
      pagamentos: pg.pagamentos, tempos: { entrega: null, retirada: null }
    },
    tamanhos: TAMANHOS.map(t => ({ ...t })),
    massas: MASSAS.map(m => ({ ...m })),
    bordas: BORDAS.map(b => ({ ...b, precos: { ...b.precos } })),
    adicionais: ADICIONAIS.map(a => ({ ...a })),
    categorias,
    produtos: produtos.map(({ faixa, ...p }) => p),
    combos,
    cupons: [
      { id: 'u1', codigo: 'BEMVINDO10', tipo: 'percentual', valor: 10, minimo: 50, ativo: true, exemplo: true },
      { id: 'u2', codigo: 'FRETEGRATIS', tipo: 'entrega', valor: 0, minimo: 80, ativo: at.entrega, exemplo: true }
    ],
    pedidos: [],
    seq: 101
  };
  db.pedidos = pedidosDeExemplo(db, { agora: hoje, slug: pv.slug || lead.id || '' });
  db.seq = P.proximoNumero(db);
  return db;
}

/**
 * A pizzaria tem os pedidos online na demonstração? (site do motor novo com a marca dos pedidos no DNA, cuja ação
 * principal é o pedido: a pizzaria só de salão, que a IA monta para a reserva de mesa, continua com a reserva)
 */
function temPedidos(lead) {
  const projeto = lead && lead.previa && lead.previa.projeto;
  return Boolean(projeto && projeto.criativo && Number(projeto.criativo.pedidos) >= 1 && pj.segmentoDe(lead).pedidos &&
    (!projeto.analise || !projeto.analise.acao || projeto.analise.acao === 'pedido'));
}

module.exports = { VERSAO, demonstracao, cardapioDoSite, ingredientesDe, removiveisDe, atendimento, bairrosDaEntrega, pagamentosDe, temPedidos, TAMANHOS, FAIXAS, slugDe };
