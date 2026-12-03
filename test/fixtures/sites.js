/**
 * Empresas FICTÍCIAS e projetos escritos como a IA escreveria (para os testes e para a IA falsa).
 * Nada aqui é uma empresa real: nomes, endereços, telefones e avaliações são inventados para teste.
 */
const dias = (abre, fecha, folga = []) => ['segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado', 'domingo']
  .map(d => `${d}: ${folga.includes(d) ? 'Fechado' : `${abre} – ${fecha}`}`);
const sim = (...nomes) => nomes.map(label => ({ label, value: true }));

const PIZZARIA = {
  id: 'teste-pizzaria', name: 'Pizzaria Dom Bastião', segment: 'pizzaria', category: 'Pizzaria',
  phone: '(11) 99876-5432', mobile: true, address: 'Rua das Flores, 120 - Vila Mariana, São Paulo - SP, 04101-000',
  bairro: 'Vila Mariana', city: 'São Paulo', uf: 'SP', rating: 4.7, ratingCount: 312,
  hours: dias('18:00', '23:30', ['segunda-feira']),
  services: [...sim('Delivery', 'Retirada no local', 'Comer no local'), { label: 'Reservas', value: false }],
  payment: sim('Cartão de crédito', 'Cartão de débito', 'Pix'),
  mapsUrl: 'https://maps.google.com/?cid=1000000000000000001', website: '', photos: [],
  reviews: [
    { rating: 5, when: 'há 2 semanas', text: 'Pizza de calabresa perfeita, massa fininha e borda crocante. Chegou quentinha.' },
    { rating: 5, when: 'há 1 mês', text: 'A de quatro queijos é muito boa. Atendimento pelo WhatsApp rápido.' },
    { rating: 4, when: 'há 1 mês', text: 'Ambiente simples e acolhedor, com o forno a lenha à vista. A margherita é ótima.' },
    { rating: 5, when: 'há 2 meses', text: 'Peço toda sexta. A portuguesa vem bem recheada e a massa é leve.' },
    { rating: 5, when: 'há 3 meses', text: 'A pizza doce de banana com canela é maravilhosa!' }
  ]
};

const PROJETO_PIZZARIA = {
  analise: {
    segmento: 'pizzaria de bairro com forno a lenha, delivery e salão',
    publico: 'Famílias e moradores da Vila Mariana que pedem pizza à noite, principalmente no fim de semana.',
    dor: 'Não achar o cardápio com facilidade e precisar de aplicativo, com taxa, para fazer o pedido.',
    acao: 'pedido',
    posicionamento: 'A pizzaria do bairro com massa fininha no forno a lenha e pedido direto pelo WhatsApp.',
    oportunidades: ['Sem site: o cliente só encontra o perfil do Google, sem cardápio.', 'Os elogios das avaliações (massa e borda) não aparecem em lugar nenhum.'],
    argumento: 'Um site com o cardápio e o pedido direto pelo WhatsApp, sem taxa de aplicativo, que mostra a massa fininha que os clientes elogiam.'
  },
  direcao: {
    estilo: 'Pizzaria artesanal acolhedora, tons de terracota e creme, tipografia simpática.',
    fontes: 'artesanal', paleta: 'forno', corMarca: '', cantos: 'retos', abertura: 'tipografica', topo: 'solido', capa: 0, foco: 'centro', fotos: []
  },
  secoes: [
    { tipo: 'provas', variante: 'faixa' }, { tipo: 'catalogo', variante: 'cardapio' }, { tipo: 'avaliacoes', variante: 'destaque' },
    { tipo: 'passos', variante: 'numeros' }, { tipo: 'beneficios', variante: 'faixa' }, { tipo: 'sobre', variante: 'citacao' },
    { tipo: 'perguntas', variante: 'acordeao' }, { tipo: 'formulario', variante: 'cartao' }, { tipo: 'localizacao', variante: 'cartao' },
    { tipo: 'final', variante: 'cor' }
  ],
  textos: {
    abertura: { rotulo: 'Forno a lenha · Vila Mariana', titulo: 'Massa fininha e *borda crocante*, saindo do forno a lenha', subtitulo: 'Delivery e retirada de terça a domingo, a partir das 18h. Monte o pedido aqui e mande direto pelo WhatsApp.', cta: 'Montar meu pedido' },
    catalogo: {
      rotulo: 'Cardápio', titulo: 'Os sabores da casa', texto: 'Escolha os sabores e mande o pedido pronto pelo WhatsApp, sem taxa de aplicativo.',
      categorias: ['Salgadas', 'Doces', 'Bebidas'],
      itens: [
        { nome: 'Calabresa', descricao: 'Calabresa fatiada, cebola e azeitonas, na massa fininha.', categoria: 'Salgadas', icone: 'pizza', origem: 'elogiado' },
        { nome: 'Quatro queijos', descricao: 'Mussarela, provolone, parmesão e gorgonzola.', categoria: 'Salgadas', icone: 'pizza', origem: 'elogiado' },
        { nome: 'Margherita', descricao: 'Molho de tomate, mussarela, tomate e manjericão.', categoria: 'Salgadas', icone: 'pizza', origem: 'elogiado' },
        { nome: 'Portuguesa', descricao: 'Presunto, ovos, cebola, ervilha e mussarela, bem recheada.', categoria: 'Salgadas', icone: 'pizza', origem: 'elogiado' },
        { nome: 'Frango com catupiry', descricao: 'Frango desfiado e temperado com catupiry.', categoria: 'Salgadas', icone: 'pizza', origem: 'exemplo' },
        { nome: 'Banana com canela', descricao: 'Banana, açúcar e canela, com borda crocante.', categoria: 'Doces', icone: 'doce', origem: 'elogiado' },
        { nome: 'Chocolate', descricao: 'Chocolate ao leite cremoso.', categoria: 'Doces', icone: 'doce', origem: 'exemplo' },
        { nome: 'Refrigerantes', descricao: 'Lata e 2 litros.', categoria: 'Bebidas', icone: 'bebida', origem: 'exemplo' },
        { nome: 'Sucos', descricao: 'Sabores do dia.', categoria: 'Bebidas', icone: 'bebida', origem: 'exemplo' }
      ]
    },
    beneficios: {
      rotulo: 'Por que pedir aqui', titulo: 'Do forno a lenha direto para a sua mesa',
      itens: [
        { icone: 'fogo', titulo: 'Forno a lenha', texto: 'A pizza assa no forno a lenha, que fica à vista no salão.' },
        { icone: 'moto', titulo: 'Delivery e retirada', texto: 'Receba em casa ou passe para retirar, de terça a domingo.' },
        { icone: 'estrela', titulo: 'Nota 4,7 no Google', texto: 'Avaliada por 312 clientes no Google.' },
        { icone: 'cartao', titulo: 'Cartão e Pix', texto: 'Aceita cartão de crédito, cartão de débito e Pix.' }
      ]
    },
    passos: {
      rotulo: 'Como pedir', titulo: 'Seu pedido em 3 passos',
      itens: [
        { titulo: 'Escolha os sabores', texto: 'Veja o cardápio e anote os sabores que você quer.' },
        { titulo: 'Mande pelo WhatsApp', texto: 'Preencha o pedido aqui no site: a mensagem vai pronta.' },
        { titulo: 'Receba ou retire', texto: 'A pizzaria confirma e você recebe em casa ou retira no balcão.' }
      ]
    },
    sobre: {
      rotulo: 'A casa', titulo: 'Pizzaria de bairro, com salão e forno à vista',
      texto: 'A Dom Bastião fica na Vila Mariana e atende de terça a domingo, das 18h às 23h30. Dá para pedir delivery, retirar no balcão ou comer no salão, ao lado do forno a lenha.',
      destaque: 'Pizza boa é a que chega quentinha, com a borda ainda crocante.'
    },
    galeria: { rotulo: '', titulo: '' },
    avaliacoes: {
      rotulo: 'Avaliações', titulo: 'O que os clientes mais elogiam',
      elogios: ['Massa fininha e borda crocante, que chega quentinha', 'Sabores bem recheados, como a portuguesa', 'Atendimento rápido pelo WhatsApp']
    },
    perguntas: {
      rotulo: 'Dúvidas', titulo: 'Perguntas frequentes',
      itens: [
        { pergunta: 'Vocês fazem entrega?', resposta: 'Sim. Faça o pedido aqui no site ou pelo WhatsApp e informe o endereço de entrega.' },
        { pergunta: 'Qual é o horário?', resposta: 'De terça a domingo, das 18h às 23h30. Às segundas a pizzaria fica fechada.' },
        { pergunta: 'Quais formas de pagamento vocês aceitam?', resposta: 'Cartão de crédito, cartão de débito e Pix.' },
        { pergunta: 'Dá para comer no local?', resposta: 'Sim, a pizzaria tem salão. Para combinar mesa para um grupo, chame no WhatsApp.' }
      ]
    },
    formulario: { rotulo: 'Pedido', titulo: 'Monte o seu pedido', texto: 'Escreva os sabores e escolha entrega ou retirada. A mensagem vai pronta para o WhatsApp.', botao: 'Enviar pedido pelo WhatsApp' },
    localizacao: { rotulo: 'Endereço e horário', titulo: 'Na Vila Mariana, de terça a domingo' },
    final: { titulo: 'Bateu a vontade de pizza?', texto: 'Monte o pedido em poucos toques e mande pelo WhatsApp.', botao: 'Montar meu pedido' },
    seo: { titulo: 'Pizzaria Dom Bastião: forno a lenha na Vila Mariana', descricao: 'Pizza de massa fininha no forno a lenha, na Vila Mariana. Veja o cardápio e peça pelo WhatsApp, com delivery ou retirada.' }
  }
};

const HAMBURGUERIA = {
  id: 'teste-hamburgueria', name: 'Brasa Smash Burger', segment: 'lanchonete', category: 'Hamburgueria',
  phone: '(41) 99123-4567', mobile: true, address: 'Rua XV de Novembro, 800 - Centro, Curitiba - PR, 80020-310',
  bairro: 'Centro', city: 'Curitiba', uf: 'PR', rating: 4.8, ratingCount: 1240,
  hours: dias('18:00', '23:59', ['segunda-feira']),
  services: [...sim('Delivery', 'Retirada no local'), { label: 'Comer no local', value: false }],
  payment: sim('Cartão de crédito', 'Cartão de débito', 'Pix'),
  accessibility: sim('Entrada acessível para cadeirantes'),
  mapsUrl: 'https://maps.google.com/?cid=1000000000000000002', website: 'https://www.instagram.com/brasasmash.teste/', photos: [],
  reviews: [
    { rating: 5, when: 'há 1 semana', text: 'O smash duplo com cheddar é absurdo de bom. Pão macio e carne bem selada.' },
    { rating: 5, when: 'há 3 semanas', text: 'Batata rústica crocante e o molho da casa é viciante.' },
    { rating: 5, when: 'há 1 mês', text: 'Entrega rápida, o lanche chegou quente e bem embalado.' },
    { rating: 4, when: 'há 2 meses', text: 'Bom demais, só achei o bacon um pouco salgado. Voltarei.' }
  ]
};

const PROJETO_HAMBURGUERIA = {
  analise: {
    segmento: 'hamburgueria de smash burger com delivery no Centro',
    publico: 'Jovens e adultos de Curitiba que pedem lanche à noite, por delivery ou retirada.',
    dor: 'Ficar preso ao aplicativo de entrega, com taxa, ou não achar o cardápio atualizado.',
    acao: 'pedido',
    posicionamento: 'Smash burger com carne bem selada e pedido direto pelo WhatsApp, sem taxa de aplicativo.',
    oportunidades: ['O perfil do Google tem 1.240 avaliações, mas não tem cardápio.', 'Sem um caminho direto para pedir sem aplicativo.'],
    argumento: 'Um site com o cardápio e o pedido direto pelo WhatsApp, que aproveita a nota 4,8 e tira o cliente da taxa do aplicativo.'
  },
  direcao: {
    estilo: 'Urbano e noturno, preto com amarelo mostarda e títulos condensados em maiúsculas.',
    fontes: 'urbano', paleta: 'mostarda', corMarca: '', cantos: 'retos', abertura: 'tipografica', topo: 'solido', capa: 0, foco: 'centro', fotos: []
  },
  secoes: [
    { tipo: 'provas', variante: 'numeros' }, { tipo: 'catalogo', variante: 'cartoes' }, { tipo: 'avaliacoes', variante: 'cartoes' },
    { tipo: 'beneficios', variante: 'icones' }, { tipo: 'passos', variante: 'linha' }, { tipo: 'sobre', variante: 'citacao' },
    { tipo: 'formulario', variante: 'lado' }, { tipo: 'perguntas', variante: 'acordeao' }, { tipo: 'localizacao', variante: 'mapa' },
    { tipo: 'final', variante: 'cor' }
  ],
  textos: {
    abertura: { rotulo: 'Smash burger · Centro', titulo: 'Smash na chapa, *cheddar escorrendo*', subtitulo: 'De terça a domingo, a partir das 18h. Peça pelo WhatsApp para entrega ou retirada, sem taxa de aplicativo.', cta: 'Pedir meu burger' },
    catalogo: {
      rotulo: 'Cardápio', titulo: 'Escolha o seu smash', texto: 'Os destaques citados nas avaliações estão marcados. Monte o pedido e mande pelo WhatsApp.',
      categorias: ['Burgers', 'Acompanhamentos', 'Bebidas'],
      itens: [
        { nome: 'Smash duplo com cheddar', descricao: 'Duas carnes seladas na chapa, cheddar e pão macio.', categoria: 'Burgers', icone: 'hamburguer', origem: 'elogiado' },
        { nome: 'Smash bacon', descricao: 'Carne selada, queijo e bacon crocante.', categoria: 'Burgers', icone: 'hamburguer', origem: 'exemplo' },
        { nome: 'Smash salada', descricao: 'Carne, queijo, alface, tomate e molho da casa.', categoria: 'Burgers', icone: 'hamburguer', origem: 'exemplo' },
        { nome: 'Batata rústica', descricao: 'Porção crocante, com o molho da casa.', categoria: 'Acompanhamentos', icone: 'fogo', origem: 'elogiado' },
        { nome: 'Onion rings', descricao: 'Anéis de cebola empanados.', categoria: 'Acompanhamentos', icone: 'fogo', origem: 'exemplo' },
        { nome: 'Refrigerantes', descricao: 'Lata e 600 ml.', categoria: 'Bebidas', icone: 'bebida', origem: 'exemplo' },
        { nome: 'Milk-shake', descricao: 'Chocolate, morango ou baunilha.', categoria: 'Bebidas', icone: 'sorvete', origem: 'exemplo' }
      ]
    },
    beneficios: {
      rotulo: 'Por que pedir aqui', titulo: 'Feito na chapa, pedido sem taxa',
      itens: [
        { icone: 'fogo', titulo: 'Carne selada na chapa', texto: 'A técnica smash deixa a carne crocante por fora, como os clientes elogiam.' },
        { icone: 'moto', titulo: 'Delivery e retirada', texto: 'Receba em casa ou retire no Centro, de terça a domingo.' },
        { icone: 'estrela', titulo: 'Nota 4,8 no Google', texto: 'Avaliada por 1.240 clientes no Google.' },
        { icone: 'acessivel', titulo: 'Entrada acessível', texto: 'Entrada acessível para cadeirantes na retirada.' }
      ]
    },
    passos: {
      rotulo: 'Como pedir', titulo: 'Do cardápio à sua porta',
      itens: [
        { titulo: 'Escolha o burger', texto: 'Veja o cardápio e escolha o lanche e o acompanhamento.' },
        { titulo: 'Mande pelo WhatsApp', texto: 'Preencha o pedido aqui no site: a mensagem vai pronta.' },
        { titulo: 'Receba quentinho', texto: 'A casa confirma o pedido e você recebe em casa ou retira.' }
      ]
    },
    sobre: {
      rotulo: 'A casa', titulo: 'Smash burger no Centro de Curitiba',
      texto: 'A Brasa Smash Burger fica na Rua XV de Novembro e funciona de terça a domingo, a partir das 18h, com delivery e retirada no balcão.',
      destaque: 'A carne vai para a chapa bem quente e sai com a crosta que dá nome à casa.'
    },
    galeria: { rotulo: '', titulo: '' },
    avaliacoes: {
      rotulo: 'Avaliações', titulo: 'Quem pede, volta',
      elogios: ['Carne bem selada e pão macio', 'Batata rústica crocante e molho da casa', 'Entrega rápida, com o lanche ainda quente']
    },
    perguntas: {
      rotulo: 'Dúvidas', titulo: 'Antes de pedir',
      itens: [
        { pergunta: 'Vocês entregam no meu bairro?', resposta: 'Fazemos delivery. Para confirmar o seu bairro e o tempo de entrega, chame no WhatsApp.' },
        { pergunta: 'Dá para comer no local?', resposta: 'Não. Trabalhamos com delivery e retirada no balcão.' },
        { pergunta: 'Qual é o horário?', resposta: 'De terça a domingo, das 18h às 23h59. Às segundas a casa fica fechada.' },
        { pergunta: 'Quais formas de pagamento vocês aceitam?', resposta: 'Cartão de crédito, cartão de débito e Pix.' }
      ]
    },
    formulario: { rotulo: 'Pedido', titulo: 'Faça o seu pedido', texto: 'Escreva o que você quer e escolha entrega ou retirada. A mensagem vai pronta.', botao: 'Enviar pedido' },
    localizacao: { rotulo: 'Retirada', titulo: 'Rua XV de Novembro, 800' },
    final: { titulo: 'Fome de smash?', texto: 'Peça em poucos toques pelo WhatsApp.', botao: 'Pedir meu burger' },
    seo: { titulo: 'Brasa Smash Burger: smash burger no Centro de Curitiba', descricao: 'Smash burger com delivery e retirada no Centro de Curitiba. Veja o cardápio e peça pelo WhatsApp, sem taxa de aplicativo.' }
  }
};

const CLINICA = {
  id: 'teste-clinica', name: 'Clínica Sorriso Leve', segment: 'odontologia', category: 'Dentista',
  phone: '(31) 3333-4444', mobile: false, address: 'Avenida do Contorno, 5000 - Funcionários, Belo Horizonte - MG, 30110-000',
  bairro: 'Funcionários', city: 'Belo Horizonte', uf: 'MG', rating: 4.9, ratingCount: 86,
  hours: dias('08:00', '18:00', ['sábado', 'domingo']),
  services: [], payment: sim('Cartão de crédito', 'Cartão de débito'), parking: sim('Estacionamento pago no local'),
  mapsUrl: 'https://maps.google.com/?cid=1000000000000000003', website: '',
  // Fotos sintéticas (os testes geram imagens lisas); autores fictícios
  photos: [1, 2, 3, 4, 5].map(i => ({ name: `places/teste-clinica/photos/${i}`, width: 1600, height: i % 2 ? 1200 : 2000, authors: [{ name: i <= 3 ? 'Clínica Sorriso Leve' : 'Cliente Teste' }] })),
  reviews: [
    { rating: 5, when: 'há 1 mês', text: 'Fiz clareamento e adorei o resultado. A doutora explica tudo com calma.' },
    { rating: 5, when: 'há 2 meses', text: 'Consultório muito limpo e organizado, atendimento pontual.' },
    { rating: 4, when: 'há 4 meses', text: 'Ótima limpeza, sem dor nenhuma.' }
  ]
};

const PROJETO_CLINICA = {
  analise: {
    segmento: 'clínica odontológica no bairro Funcionários',
    publico: 'Adultos que trabalham na região e procuram dentista com hora marcada durante a semana.',
    dor: 'Insegurança na primeira consulta e não saber quais tratamentos a clínica faz.',
    acao: 'agendamento',
    posicionamento: 'Clínica organizada e pontual, com explicação clara de cada tratamento.',
    oportunidades: ['Sem site: os tratamentos não aparecem em lugar nenhum.', 'Sem um jeito simples de pedir horário fora do telefone.'],
    argumento: 'Um site que apresenta os tratamentos e deixa o paciente pedir o horário em poucos toques.'
  },
  direcao: {
    estilo: 'Clínica clara e serena, azul-petróleo e branco, com tipografia limpa.',
    fontes: 'clinico', paleta: 'oceano', corMarca: '', cantos: 'suaves', abertura: 'imersiva', topo: 'transparente', capa: 1, foco: 'centro',
    fotos: [
      { n: 1, uso: 'galeria', alt: 'Recepção da clínica com sofá claro e balcão' },
      { n: 2, uso: 'sobre', alt: 'Consultório com cadeira odontológica e janela ampla' },
      { n: 3, uso: 'galeria', alt: 'Sala de espera iluminada' },
      { n: 4, uso: 'galeria', alt: 'Corredor de acesso aos consultórios' },
      { n: 5, uso: 'nao_usar', alt: 'Foto escura da fachada à noite' }
    ]
  },
  secoes: [
    { tipo: 'provas', variante: 'faixa' }, { tipo: 'catalogo', variante: 'grade' }, { tipo: 'sobre', variante: 'lado' },
    { tipo: 'galeria', variante: 'mosaico' }, { tipo: 'avaliacoes', variante: 'destaque' }, { tipo: 'beneficios', variante: 'numerada' },
    { tipo: 'passos', variante: 'linha' }, { tipo: 'perguntas', variante: 'acordeao' }, { tipo: 'formulario', variante: 'cartao' },
    { tipo: 'localizacao', variante: 'mapa' }, { tipo: 'final', variante: 'foto' }
  ],
  textos: {
    abertura: { rotulo: 'Odontologia · Funcionários', titulo: 'Tratamento explicado com calma, *do primeiro dia*', subtitulo: 'Clínica no bairro Funcionários, com atendimento de segunda a sexta. Peça o seu horário pelo site.', cta: 'Agendar avaliação' },
    catalogo: {
      rotulo: 'Tratamentos', titulo: 'O que a clínica faz', texto: 'Tudo começa com uma avaliação, para entender o que você precisa.',
      categorias: ['Tratamentos'],
      itens: [
        { nome: 'Avaliação', descricao: 'Primeira consulta para entender o que você precisa.', categoria: 'Tratamentos', icone: 'dente', origem: 'exemplo' },
        { nome: 'Limpeza', descricao: 'Remoção de tártaro e prevenção, sem pressa.', categoria: 'Tratamentos', icone: 'brilho', origem: 'elogiado' },
        { nome: 'Clareamento', descricao: 'Dentes mais claros, com acompanhamento.', categoria: 'Tratamentos', icone: 'sorriso', origem: 'elogiado' },
        { nome: 'Restauração', descricao: 'Recupera a forma e a função do dente.', categoria: 'Tratamentos', icone: 'dente', origem: 'exemplo' },
        { nome: 'Tratamento de canal', descricao: 'Para aliviar a dor e salvar o dente.', categoria: 'Tratamentos', icone: 'escudo', origem: 'exemplo' },
        { nome: 'Aparelho ortodôntico', descricao: 'Alinhamento dos dentes e da mordida.', categoria: 'Tratamentos', icone: 'aparelho', origem: 'exemplo' }
      ]
    },
    beneficios: {
      rotulo: 'Por que a Sorriso Leve', titulo: 'Consulta sem surpresa',
      itens: [
        { icone: 'conversa', titulo: 'Tudo explicado', texto: 'Os pacientes elogiam a explicação calma de cada etapa.' },
        { icone: 'relogio', titulo: 'Atendimento pontual', texto: 'De segunda a sexta, das 8h às 18h, com hora marcada.' },
        { icone: 'estrela', titulo: 'Nota 4,9 no Google', texto: 'Avaliada por 86 pacientes no Google.' },
        { icone: 'carro', titulo: 'Estacionamento', texto: 'Estacionamento pago no local.' }
      ]
    },
    passos: {
      rotulo: 'Agendamento', titulo: 'Como marcar a sua consulta',
      itens: [
        { titulo: 'Escolha o motivo', texto: 'Avaliação, limpeza ou outro tratamento.' },
        { titulo: 'Envie o pedido', texto: 'A mensagem vai pronta, com o melhor dia e período.' },
        { titulo: 'Confirme o horário', texto: 'A clínica responde e confirma a sua consulta.' }
      ]
    },
    sobre: {
      rotulo: 'A clínica', titulo: 'Um consultório organizado, no Funcionários',
      texto: 'A Sorriso Leve fica na Avenida do Contorno, no bairro Funcionários, e atende de segunda a sexta, das 8h às 18h. Os pacientes elogiam a limpeza do consultório e a pontualidade.',
      destaque: 'Cada etapa explicada antes de começar.'
    },
    galeria: { rotulo: 'A clínica', titulo: 'Por dentro da Sorriso Leve' },
    avaliacoes: { rotulo: 'Avaliações', titulo: 'O que os pacientes elogiam', elogios: ['Explicação calma de cada etapa', 'Consultório limpo e atendimento pontual', 'Limpeza tranquila, sem dor'] },
    perguntas: {
      rotulo: 'Dúvidas', titulo: 'Perguntas frequentes',
      itens: [
        { pergunta: 'Como faço para agendar?', resposta: 'Pelo formulário do site: escolha o motivo e o melhor período, e a clínica confirma o horário.' },
        { pergunta: 'Qual é o horário de atendimento?', resposta: 'De segunda a sexta, das 8h às 18h.' },
        { pergunta: 'Tem estacionamento?', resposta: 'Sim, há estacionamento pago no local.' }
      ]
    },
    formulario: { rotulo: 'Agendamento', titulo: 'Agende a sua avaliação', texto: 'Escolha o motivo e o melhor horário. A mensagem vai pronta.', botao: 'Pedir horário' },
    localizacao: { rotulo: 'Onde estamos', titulo: 'Avenida do Contorno, no Funcionários' },
    final: { titulo: 'Que tal marcar ainda esta semana?', texto: 'Escolha o dia e o período e mande o pedido.', botao: 'Agendar avaliação' },
    seo: { titulo: 'Clínica Sorriso Leve: dentista no Funcionários, BH', descricao: 'Clínica odontológica no bairro Funcionários, em Belo Horizonte. Veja os tratamentos e peça o seu horário.' }
  }
};

const BARBEARIA = {
  id: 'teste-barbearia', name: 'Barbearia Seu Zeca', segment: 'barbearia', category: 'Barbearia',
  phone: '(43) 99876-5432', mobile: true, address: 'Avenida Higienópolis, 1200 - Centro, Londrina - PR, 86020-080',
  bairro: 'Centro', city: 'Londrina', uf: 'PR', rating: 4.9, ratingCount: 380,
  hours: dias('09:00', '19:00', ['domingo', 'segunda-feira']),
  services: [],
  payment: sim('Cartão de crédito', 'Cartão de débito', 'Pix'),
  accessibility: sim('Entrada acessível para cadeirantes'),
  mapsUrl: 'https://maps.google.com/?cid=1000000000000000004', website: 'https://www.instagram.com/seuzeca.teste/', photos: [],
  reviews: [
    { rating: 5, when: 'há 1 semana', text: 'O degradê ficou perfeito e o atendimento é muito tranquilo. Já marquei o próximo.' },
    { rating: 5, when: 'há 3 semanas', text: 'Barba feita na navalha com toalha quente, saí outro. Ambiente bom e café enquanto espera.' },
    { rating: 5, when: 'há 1 mês', text: 'Pontual: cheguei no horário marcado e fui atendido na hora.' },
    { rating: 4, when: 'há 2 meses', text: 'Corte muito bom, só achei difícil estacionar na rua.' }
  ]
};

const PROJETO_BARBEARIA = {
  analise: {
    segmento: 'barbearia de bairro com hora marcada no Centro',
    publico: 'Homens de Londrina que querem cortar o cabelo e fazer a barba com hora marcada, sem fila.',
    dor: 'Não saber se tem horário livre e perder tempo esperando a vez.',
    acao: 'agendamento',
    posicionamento: 'Barbearia pontual, com o degradê e a barba na navalha elogiados nas avaliações.',
    oportunidades: ['O perfil do Google tem 380 avaliações, mas não mostra os serviços.', 'Sem um jeito de ver os horários livres e agendar sem esperar resposta.'],
    argumento: 'Um site com os serviços e agendamento online, que aproveita a nota 4,9 e a pontualidade elogiada.'
  },
  direcao: {
    estilo: 'Clássico e noturno: preto, âmbar e creme, com títulos condensados em maiúsculas.',
    fontes: 'urbano', paleta: 'noite', corMarca: '', cantos: 'retos', abertura: 'tipografica', topo: 'solido', capa: 0, foco: 'centro', fotos: []
  },
  secoes: [
    { tipo: 'provas', variante: 'faixa' }, { tipo: 'catalogo', variante: 'grade' }, { tipo: 'avaliacoes', variante: 'destaque' },
    { tipo: 'beneficios', variante: 'numerada' }, { tipo: 'passos', variante: 'numeros' }, { tipo: 'sobre', variante: 'citacao' },
    { tipo: 'formulario', variante: 'cartao' }, { tipo: 'perguntas', variante: 'acordeao' }, { tipo: 'localizacao', variante: 'cartao' },
    { tipo: 'final', variante: 'cor' }
  ],
  textos: {
    abertura: { rotulo: 'Barbearia · Centro', titulo: 'Corte e barba *na hora marcada*', subtitulo: 'De terça a sábado, das 9h às 19h. Escolha o serviço e agende o seu horário em poucos toques.', cta: 'Agendar horário' },
    catalogo: {
      rotulo: 'Serviços', titulo: 'Escolha o seu serviço', texto: 'Os serviços elogiados nas avaliações estão marcados. Escolha o serviço e agende o seu horário.',
      categorias: ['Cabelo', 'Barba', 'Combos'],
      itens: [
        { nome: 'Degradê', descricao: 'Laterais em degradê, do mais curto ao mais comprido.', categoria: 'Cabelo', icone: 'pente', origem: 'elogiado' },
        { nome: 'Corte na tesoura', descricao: 'Corte de cabelo feito na tesoura.', categoria: 'Cabelo', icone: 'tesoura', origem: 'exemplo' },
        { nome: 'Pezinho', descricao: 'Acabamento do contorno entre um corte e outro.', categoria: 'Cabelo', icone: 'navalha', origem: 'exemplo' },
        { nome: 'Barba na navalha', descricao: 'Barba feita na navalha, com toalha quente.', categoria: 'Barba', icone: 'navalha', origem: 'elogiado' },
        { nome: 'Barba e bigode', descricao: 'Acerto da barba e do bigode.', categoria: 'Barba', icone: 'bigode', origem: 'exemplo' },
        { nome: 'Corte e barba', descricao: 'Cabelo e barba no mesmo horário.', categoria: 'Combos', icone: 'tesoura', origem: 'exemplo' }
      ]
    },
    beneficios: {
      rotulo: 'Por que vir aqui', titulo: 'Hora marcada, sem fila',
      itens: [
        { icone: 'relogio', titulo: 'Atendimento no horário', texto: 'Os clientes contam que são atendidos na hora marcada.' },
        { icone: 'navalha', titulo: 'Barba na navalha', texto: 'Com toalha quente, como elogiam nas avaliações.' },
        { icone: 'estrela', titulo: 'Nota 4,9 no Google', texto: 'Avaliada por 380 clientes no Google.' },
        { icone: 'cafe', titulo: 'Café enquanto espera', texto: 'Um café para quem chega um pouco antes do horário.' }
      ]
    },
    passos: {
      rotulo: 'Como agendar', titulo: 'Do celular para a cadeira',
      itens: [
        { titulo: 'Escolha o serviço', texto: 'Veja os serviços e escolha o corte, a barba ou o combo.' },
        { titulo: 'Escolha o horário', texto: 'Escolha o dia e o horário que ficam melhor para você.' },
        { titulo: 'Venha no horário', texto: 'É só chegar no horário marcado.' }
      ]
    },
    sobre: {
      rotulo: 'A barbearia', titulo: 'Barbearia no Centro de Londrina',
      texto: 'A Barbearia Seu Zeca fica na Avenida Higienópolis e atende de terça a sábado, das 9h às 19h, com hora marcada.',
      destaque: 'Corte e barba com calma, no horário combinado.'
    },
    galeria: { rotulo: '', titulo: '' },
    avaliacoes: {
      rotulo: 'Avaliações', titulo: 'Quem senta na cadeira, volta',
      elogios: ['Degradê perfeito e atendimento tranquilo', 'Barba na navalha com toalha quente', 'Atendido na hora marcada']
    },
    perguntas: {
      rotulo: 'Dúvidas', titulo: 'Antes de agendar',
      itens: [
        { pergunta: 'Preciso agendar?', resposta: 'É o jeito mais fácil de ser atendido sem esperar: toque em "Agendar horário" e escolha o serviço, o dia e o horário.' },
        { pergunta: 'Qual é o horário?', resposta: 'De terça a sábado, das 9h às 19h. Aos domingos e segundas a barbearia fica fechada.' },
        { pergunta: 'Quais formas de pagamento vocês aceitam?', resposta: 'Cartão de crédito, cartão de débito e Pix.' }
      ]
    },
    formulario: { rotulo: 'Agendamento', titulo: 'Peça o seu horário', texto: 'Escolha o serviço e o melhor dia. A mensagem vai pronta para o WhatsApp.', botao: 'Pedir horário' },
    localizacao: { rotulo: 'Onde estamos', titulo: 'Avenida Higienópolis, 1200' },
    final: { titulo: 'Hora de dar um trato no visual?', texto: 'Escolha o dia e o horário que ficam melhor para você.', botao: 'Agendar horário' },
    seo: { titulo: 'Barbearia Seu Zeca: corte e barba no Centro de Londrina', descricao: 'Barbearia com hora marcada no Centro de Londrina. Veja os serviços e agende o seu horário.' }
  }
};

module.exports = { PIZZARIA, PROJETO_PIZZARIA, HAMBURGUERIA, PROJETO_HAMBURGUERIA, CLINICA, PROJETO_CLINICA, BARBEARIA, PROJETO_BARBEARIA };
