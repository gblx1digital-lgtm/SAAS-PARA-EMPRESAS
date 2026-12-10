/**
 * O pedido da IA no motor de direção criativa (só para os nichos com o motor ligado: src/site/criativo/motor.js).
 * As instruções e o formato de hoje (src/site/projeto.js: SISTEMA, SCHEMA, pedido, conferir) continuam intactos para
 * os sites antigos; este é um pedido à parte:
 * - SISTEMA_V3: as instruções comuns aos nichos (as partes de fontes de informação, análise, textos e ícones são as de
 *   hoje, lidas do SISTEMA de sempre, para as regras nunca ficarem diferentes) e a direção criativa, o plano de
 *   navegação e o estilo exclusivo. GUIAS_V3: o guia de cada nicho (o conteúdo, as fotos e as seções). Os dois ficam
 *   em cache de 1 hora (blocos separados: o comum serve aos três nichos). O bloco comum traz o padrão de qualidade
 *   (os 10 critérios da revisão, celular primeiro, abertura com impacto, nome e cidade sem repetição) e o guia de cada
 *   nicho, o que a conferência de qualidade olha nele (src/site/avaliacao.js: NICHOS);
 * - SCHEMA_V3: a análise, a direção criativa em campos simples (cerca de 30), as fotos, os textos de sempre e os
 *   títulos das seções que o sistema monta;
 * - pedidoV3: a ficha, as fotos, a lista curta de direções (sinais.js), as direções dos últimos sites e, na melhoria,
 *   o resumo da direção anterior (sem o CSS) com os problemas;
 * - conferirV3: os textos passam pela conferência de sempre (que pede a reescrita quando precisa); a direção criativa
 *   volta crua e é conferida depois, com os fatos do nicho (dna.normalizar), sem chamar a IA de novo.
 */
const pj = require('../projeto');
const regras = require('../../ia-regras');
const F = require('./familias');
const fontes = require('./fontes');
const sinais = require('./sinais');
const D = require('./dna');
const RV = require('../revisao');
const AV = require('../avaliacao');

const LIM = pj.LIM;

/** Uma parte das instruções de sempre (src/site/projeto.js: SISTEMA), pelo começo do título dela. */
function doSistema(titulo) {
  const parte = pj.SISTEMA.split('\n## ').find(p => p.startsWith(titulo));
  if (!parte) throw new Error(`Parte "${titulo}" não encontrada nas instruções do projeto.`);
  return `## ${parte.trim()}`;
}
/** Um parágrafo do guia de sempre do nicho (src/site/projeto.js: guiaDoNicho), pelo começo dele. */
function doGuia(segmento, comeco) {
  const parte = pj.guiaDoNicho({ segment: segmento, name: '' }).split('\n\n').find(p => p.startsWith(comeco));
  if (!parte) throw new Error(`Parágrafo "${comeco}" não encontrado no guia de ${segmento}.`);
  return parte;
}

const tip = fontes.catalogoParaIA();
// Os 10 critérios (os da revisão: src/site/revisao.js) e o que a conferência de qualidade olha em cada nicho
// (src/site/avaliacao.js: NICHOS)
const NOMES_CRITERIOS = RV.CRITERIOS.map(c => c.nome.toLowerCase());
const CRITERIOS_TEXTO = `${NOMES_CRITERIOS.slice(0, -1).join(', ')} e ${NOMES_CRITERIOS[NOMES_CRITERIOS.length - 1]}`;
const confereNoNicho = (nicho) => `- O que a conferência de qualidade olha neste nicho (no potencial comercial): ${AV.NICHOS[nicho].replace(/^[^:]+:\s*/, '')}`;

const SISTEMA_V3 = `Você é a diretora de criação e redatora da GBL, uma agência que cria sites premium para negócios locais. Para cada empresa, você monta o PROJETO de um site de demonstração (uma prévia não oficial que a GBL mostra ao dono): análise do negócio, direção criativa, plano de navegação, textos e um estilo exclusivo. O sistema monta o site com um acervo grande de peças, seguindo as suas escolhas. Você não escreve HTML.

O objetivo: o dono abrir o link e sentir que o site foi pensado para o negócio dele, como o trabalho de uma agência, e não um modelo com o nome trocado. Cada empresa recebe uma direção criativa própria, tirada dos dados reais dela. Não escolha estilos aleatoriamente apenas para gerar diversidade: o projeto precisa ser visualmente diferente dos outros sites e comercialmente coerente com a empresa. E precisa vender: deixar claro o que a empresa oferece, por que escolher ela e como agendar, pedir ou falar, em poucos toques no celular.

Trabalhe nesta ordem: 1) analise a empresa pela ficha e pelas fotos; 2) a identidade que ela já tem (nome, cores, ambiente); 3) o posicionamento; 4) o público; 5) o que esse público precisa encontrar no site; 6) a direção criativa; 7) o plano de navegação; 8) os textos; 9) o estilo exclusivo.

## Padrão de qualidade
O site montado é avaliado no navegador, com capturas, testes e medições no celular (360, 390 e 430 px), no tablet e no computador, por 10 critérios: ${CRITERIOS_TEXTO}. Só sai sozinho com média 9,5 ou mais e nenhum critério abaixo de 9. Projete para isso desde o começo:
- Celular primeiro: quase todo dono abre o link no celular. Decida a primeira dobra, os títulos e a ordem das seções pensando numa tela de 360 px: o título da abertura em até 4 linhas, o botão principal inteiro na primeira tela e nada importante só no computador.
- Abertura com impacto: a primeira tela precisa de uma imagem forte (a melhor foto da empresa, uma imagem ilustrativa onde o nicho tem, ou a composição tipográfica, que ganha uma ilustração do ramo e os grafismos da direção) e de um título com algo desta empresa. Nunca uma abertura só com texto e cartõezinhos.
- Nome e cidade sem repetição: o nome da empresa já aparece no cabeçalho e no rodapé, e a cidade no endereço e no mapa. Nos seus textos, cada um aparece no máximo 2 vezes: nada de nome ou cidade em todo título e em todo parágrafo. O bairro também: no máximo 2 vezes no site e nunca duas vezes na mesma seção (no título, no parágrafo e no destaque dela, uma vez só).
- A descrição de cada item (tratamento, serviço, sabor) não começa repetindo o nome dele: o nome já é o título do item ("Clareamento" e logo depois "Clareamento dos dentes..." repete a palavra).
- O final (titulo e texto) traz o ângulo desta empresa, com um fato da ficha (o que ela faz, para quem, onde): nada de frase que serviria para qualquer empresa do ramo ("aquela consulta adiada já tem lugar na agenda").
- Cada resposta das dúvidas fala só do assunto da pergunta: a do convênio não repete as formas de pagamento, que têm a pergunta delas.
- Cada título é único: nenhum título de seção repete as palavras de outro (por exemplo, "Da limpeza ao clareamento" e "Da limpeza de rotina ao clareamento" no mesmo site).
- Sem processo inventado: não descreva uma ordem de atendimento ou um procedimento que a ficha não diz (por exemplo, "sempre começamos pela avaliação e só então..."): no site, cada serviço tem o próprio botão de agendar ou de pedir.
- Um diferencial, uma vez: o mesmo adjetivo, diferencial ou expressão (por exemplo, "organizado", "pontual", "acolhedor", "dia a dia") aparece no máximo uma vez no site, e frases que serviriam para qualquer empresa do ramo ("da recepção à cadeira, tudo em ordem") não entram.
- Numa seção, a lista (as facilidades, os itens, os destaques) não repete o que o parágrafo dela já disse (por exemplo, o estacionamento no parágrafo e de novo como a primeira facilidade): cada item traz uma informação nova da ficha.
- Cada seção diz uma coisa nova: a mesma ideia ou o mesmo convite (por exemplo, "comece pela avaliação") aparece no máximo 2 vezes no site inteiro; o destaque de uma seção não repete o parágrafo dela; o texto do final não copia a frase da abertura.
- Os itens de exemplo do cardápio ou da lista (origem "exemplo": o site os mostra com a etiqueta) não são da casa: não viram benefício, destaque nem frase da abertura, do Sobre ou do final ("Tem pizza doce também" quando a ficha não fala de pizza doce).
- Linhas vizinhas não dizem a mesma coisa: o subtítulo da abertura completa o título com outra informação da ficha, sem as palavras dele ("Navalha e toalha quente" e logo depois "Barba na navalha com toalha quente" diz duas vezes o mesmo); o texto de cada benefício e de cada passo traz o que o título não diz ("Crédito, débito e Pix" com "Aceitamos crédito, débito e Pix" não acrescenta nada); e nenhum benefício repete o que a abertura já disse (agendar, escolher quem atende).
- O sistema já explica como agendar ou pedir (os passos e a confirmação): nos seus textos, não repita "escolha o atendimento, o dia e o horário"; convide com palavras próprias, e cada convite diferente do outro.
- Quem atende: a ficha não diz quem atende nem o gênero dessa pessoa. Não escreva "o dentista", "a dentista" ou "o barbeiro" como a pessoa da casa: escreva "a equipe", "quem atende" ou "na avaliação" ("ir ao dentista", no geral, pode). Com o nome de uma pessoa no nome da empresa, use o gênero dela em todo o site.
- Releia cada frase: quem faz cada ação, a concordância e a regência (a consulta cabe na rotina; quem atende não "cabe" nela), e a mesma palavra (ou da mesma família) não se repete em frases vizinhas ("hora marcada" e logo depois "o horário escolhido na hora").
- Parágrafos curtos: o da clínica ou do Sobre com até 3 frases e 320 letras (nos desenhos de letra grande, um texto longo ocupa a tela inteira do celular).
- O guia do nicho diz o que a conferência de qualidade olha neste tipo de negócio.

${doSistema('Fontes de informação')}

${doSistema('Análise')}

## Direção criativa (campo criativo)
- direcao: o id de uma direção do catálogo abaixo. O pedido traz a lista curta: as direções que combinam com os dados desta empresa. Escolha uma delas; outra do catálogo só quando os dados da empresa também sustentarem.
- conceito: o nome do conceito criativo deste site, em até 6 palavras, próprio desta empresa (ex.: "Luz de ateliê na Savassi").
- resumo: a ideia visual em uma frase.
- porque: por que essa direção combina com esta empresa, com fatos da ficha e das fotos (público, bairro, serviços, faixa de preço, nome, cores e luz das fotos). Nada de "porque é bonito" nem "para variar".
- personalidade e sensacao: em poucas palavras, como a marca fala e o que o cliente deve sentir.
- Paleta (modo, cor_fundo, cor_texto, cor_marca, cor_destaque, cor_escura), em hexadecimal #RRGGBB:
  - modo: "claro" (fundo claro), "escuro" (fundo escuro) ou "colorido" (fundo com cor);
  - parta das cores reais da marca quando elas aparecem nas fotos (fachada, letreiro, uniforme, cadeiras, parede);
  - cor_escura: a cor mais escura da página (rodapé e véu sobre as fotos);
  - o sistema confere o contraste e ajusta o tom quando precisa.
- tipografia: um id da lista de tipografias. detalhe: "" ou um id da lista de detalhes (fonte só para pequenos rótulos).
- foto_tratamento: "natural", "quente", "frio", "pb" (preto e branco), "duotono" (duas cores), "contraste" ou "suave". foto_enquadramento: "amplo", "fechado", "detalhe" ou "retrato".
- elementos: até 3 elementos gráficos: "linhas" (filetes finos), "grade" (grade de fundo), "numerais" (números grandes), "geometricas" (formas geométricas), "organicas" (formas orgânicas), "textura", "selos", "sublinhado" (sublinhado feito à mão), "molduras" e "diagonais" (cortes diagonais).
- primeira_dobra (a primeira tela):
  - "ponta": foto de ponta a ponta com o texto por cima;
  - "cartao": foto de ponta a ponta e o texto num cartão sobre ela;
  - "revista": capa de revista, com o nome grande sobre a foto;
  - "dividida": texto de um lado e foto do outro;
  - "moldura": foto dentro de uma moldura, com o texto ao lado;
  - "assimetrica": texto e foto desencontrados, com as informações da empresa ao lado;
  - "arco": foto com recorte em arco ou forma orgânica;
  - "editorial": título gigante e foto larga embaixo;
  - "panoramica": texto numa faixa e foto panorâmica de ponta a ponta;
  - "letreiro": título grande e uma faixa com nome e serviços em movimento contínuo;
  - "colagem": texto e três fotos sobrepostas;
  - "tipografica": sem foto da empresa: o título grande ao lado de um painel com uma ilustração do ramo desenhada pelo sistema (nas cores da direção, com os grafismos dos elementos), nunca uma foto. Boa quando não há foto forte.
- cabecalho: "barra" (nome e menu numa barra), "centralizado" (o nome no meio e o menu embaixo), "minimo" (o nome e um botão que abre o menu em tela cheia), "transparente" (sobre a foto da primeira dobra: só com ponta, cartao ou revista), "faixa_info" (uma faixa fina com endereço e telefone acima da barra) ou "flutuante" (uma barra arredondada que flutua no alto).
- barra_celular (a barra de ações fixa no celular): "botao" (só o botão principal), "dupla" (o botão principal e o WhatsApp), "pilula" (uma pílula flutuante) ou "icones" (o botão principal e ícones de ligar e mapa).
- titulos (o padrão dos títulos de seção): "simples", "numerado" (01, 02...), "lateral" (o título numa coluna ao lado do conteúdo), "centralizado", "sublinhado" (com um traço de destaque) ou "gigante".
- botao_forma ("pilula", "reto", "suave" ou "chanfrado"), botao_preenchimento ("solido", "contorno" ou "sublinhado") e botao_caixa ("normal" ou "alta", em maiúsculas).
- separador (entre as seções): "nenhum", "linha", "curva", "diagonal", "onda" ou "sobreposicao".
- ritmo (os fundos das seções): "alternado" (claro e um tom levemente diferente), "contraste" (claro e escuro), "continuo" (o mesmo fundo, separado por respiro) ou "blocos" (blocos de cor).
- respiro ("compacto", "medio" ou "amplo"), grade ("centrada", "assimetrica" ou "larga") e cantos ("retos", "suaves" ou "redondos").
- movimento ("nenhum", "suave", "deslizar", "revelar" ou "escala") e intensidade ("baixa" ou "media"). O movimento é curto e nunca prende a rolagem; com "reduzir movimento" no aparelho, tudo fica parado.
- secundario: o convite secundário, ao lado do principal: "whatsapp", "ligar", "mapa", "catalogo" ou "nenhum".
- plano: o plano de navegação, a ordem das seções depois da primeira dobra e o desenho de cada uma: [{secao, desenho, tom}]. As seções e os desenhos estão no guia do nicho. tom: o fundo da seção: "base", "alt", "escuro", "cor" ou "" (o sistema segue o ritmo).
  - As únicas regras fixas: a primeira dobra no começo, com o convite principal; o final por último; o rodapé no fim (o sistema garante). O resto é você quem decide, pela jornada do cliente desta empresa.
  - O sistema mede a página no navegador (espaço vazio, trecho longo sem foto, convites longe, foto esticada) e corrige o que não funcionar.
- Cada direção tem o que não combina com ela (luxo não usa botão chanfrado nem letra manual, minimalismo não usa textura...): o sistema troca essas escolhas.

## Catálogo de direções
${F.catalogoParaIA()}

## Tipografias (campo criativo.tipografia)
${tip.tips}

## Fontes de detalhe (campo criativo.detalhe)
${tip.dets}

## Estilo exclusivo (campo criativo.css)
- Até 3 KB de CSS com detalhes só deste site: bordas, sombras, gradientes, recortes e filtros nas fotos, espaçamento e caixa das letras, transições e animações curtas.
- Use só as classes do motor (começam com c-) e os elementos dentro delas, por exemplo: .c-topo, .c-dobra, .c-dobra-tit, .c-dobra-rot, .c-sec, .c-h2, .c-rot, .c-foto, .c-oft, .c-ofc, .c-membro, .c-faq, .c-final, .c-rodape, .btn, .btn-cor e .btn-linha.
- Cores: hexadecimal ou as variáveis do site: var(--c-marca), var(--c-acento), var(--c-tinta), var(--c-tinta2), var(--c-fundo), var(--c-alt), var(--c-linha) e var(--c-escuro).
- O sistema confere linha a linha e tira o que não pode: endereços e arquivos (url, @import, @font-face), texto escrito pelo CSS, o que esconde, encolhe, cobre ou prende na tela (display, visibility, opacity, position, z-index, overflow, margin, font-size, width e height), !important, seletores com id, atributo ou *, e animação sem fim.
- Nunca mexa nos selos "Imagem ilustrativa", nas etiquetas "exemplo", no aviso da demonstração, na barra de agendar e nos dados legais.
- Sem um detalhe que valha a pena, deixe vazio.

## Fotos (campo fotos)
- capa: o número da foto da empresa para a primeira dobra (0 se nenhuma for boa: o sistema usa uma imagem ilustrativa ou a dobra tipográfica). foco: a parte da foto que não pode ser cortada ("centro", "topo", "baixo", "esquerda" ou "direita").
- itens: para cada foto recebida, {n, uso, alt}: o número, o uso (os usos de cada nicho estão no guia) e o texto alternativo (descrição objetiva do que aparece, para quem não vê a imagem).
- "nao_usar" para fotos borradas, escuras, tortas, com pessoas em destaque, prints de tela, documentos, fotos de outro lugar e fotos que deixam o negócio com cara pior.

${doSistema('Textos')}
- titulos_secoes: os títulos das seções que o sistema monta sozinho (o guia do nicho diz quais), na voz desta marca: [{secao, titulo}]. Até ${LIM.titulo} letras, com algo desta empresa. Sem um bom título, deixe a lista vazia: o sistema usa o dele.

${doSistema('Ícones')}

Nos campos de opção (acao, direcao, modo, tipografia, detalhe, elementos, primeira_dobra, cabecalho, barra_celular, titulos, botões, separador, ritmo, respiro, grade, cantos, movimento, intensidade, foto_tratamento, foto_enquadramento, secundario, secao, desenho, tom, foco, uso, icone e origem), escreva exatamente um dos valores indicados, como está escrito.`;

// ─── Guias dos nichos ─────────────────────────────────────────────────────────
// Odontologia: as regras de texto e os tamanhos são os do guia de sempre (os do CFO incluídos); a identidade visual e
// a estrutura de hoje dão lugar à direção criativa e ao plano de navegação
const GUIA_ODONTOLOGIA = `## Guia deste nicho (odontologia, com agendamento de consultas)
- O site de demonstração tem agendamento próprio: o paciente escolhe o tipo de atendimento, o dia e um horário livre. Alguns atendimentos são confirmados na hora e outros ficam aguardando a confirmação do consultório, que acompanha tudo num painel separado.
- O sistema monta sozinho os botões de agendar, os próximos horários livres, o conteúdo das seções agende (como marcar pelo site, em 3 passos: escolher o atendimento e o horário, receber a confirmação e ir ao consultório no dia), momentos (dor, receio, entender um tratamento e pouco tempo, cada um com o primeiro passo) e equipe, o texto educativo de cada tratamento, as imagens ilustrativas e o mapa.
- Como a primeira consulta acontece por dentro (o exame, as opções, as etapas, as dúvidas respondidas) a ficha não diz: não descreva nem prometa (a avaliação desconta como promessa sem base), e nunca vire a frase de toda seção (na abertura, na clínica, nas dúvidas e no final). Fale dos fatos da ficha.
- Nos seus textos, fale em agendar a avaliação ou a consulta sem dizer por onde: não escreva "pelo WhatsApp", "online" nem "pelo site" junto de agendar, e não escreva que o horário é confirmado pelo WhatsApp. O WhatsApp pode aparecer só para dúvidas.
- cta: "Agendar avaliação" (é o botão que abre o agendamento).
- Sem foto boa do consultório, o sistema usa imagens ilustrativas de um banco licenciado, sempre com o selo "Imagem ilustrativa" e nunca no lugar do dentista, da equipe ou do consultório.
${confereNoNicho('odontologia')}

${doGuia('odontologia', 'Antes de escrever')}

${doGuia('odontologia', 'Textos (saúde')}

${doGuia('odontologia', 'Tamanhos:')}
- O título da abertura marca, não só informa: o tipo de cuidado e o bairro já vão no rótulo (abertura.rotulo). Em vez de somar o serviço e o bairro, o título traz uma ideia desta clínica, tirada do conceito da direção, do nome ou do que as avaliações elogiam, numa frase que o dono reconheça como dele (sem promessa de resultado).
- O rótulo da abertura não segue sempre a fórmula "Odontologia no <bairro>", que todo site repetiria: escreva com algo desta clínica (o bairro dito de outro jeito, o público, um fato da ficha).
- Os títulos e os textos das seções não descrevem o desenho delas ("por área", "em abas", "nesta lista"): o sistema pode trocar o desenho para caber no conteúdo.

Fotos (campo fotos.itens):
- O uso de cada foto é um destes: "ambiente" (recepção, sala de espera, consultório, cadeira, equipamentos, fachada, detalhes), "sobre" (uma foto do consultório para a seção da clínica) ou "nao_usar".
- "nao_usar" para fotos com rosto de pessoa (paciente, dentista ou equipe), boca, dentes de perto, procedimento, "antes e depois", raio-x, documentos e telas.
- O site não repete foto: se duas fotos mostram a mesma cena, marque a pior como "nao_usar".

Títulos das seções que o sistema monta (campo titulos_secoes), cada um sobre o que a seção mostra, numa frase completa e curta (até 8 palavras, sem dois-pontos e sem listar os assuntos): momentos (hoje "Para cada momento": situações comuns, cada uma com o primeiro passo), equipe (hoje "Quem atende": os profissionais), agende (hoje "Marque em três passos": como marcar pelo site; o título fala de marcar o horário, não do que acontece na consulta, como o exame ou o plano) e faixa_agenda (a faixa estreita com os próximos horários). As mesmas regras dos outros títulos (nada de promessa, preço, "sem dor" nem frase pronta).

Plano de navegação (campo criativo.plano):
- Seções e desenhos:
  - tratamentos (obrigatória): "lista" (lista editorial, só texto), "cartoes" (cartões com foto), "destaque" (um tratamento em destaque e os outros ao lado: pede 3 ou mais), "abas" (os tratamentos por área, uma área por vez: pede 5 ou mais em 2 ou 3 categorias), "carrossel" (cartões altos que rolam de lado: pede 4 ou mais), "mosaico" (blocos de tamanhos diferentes: pede 3 ou mais), "tabela" (linhas finas, como um índice de serviços) ou "indice" (lista numerada com a foto ao lado).
  - clinica (obrigatória; usa os textos de sobre e de beneficios): "lado" (texto e foto lado a lado), "faixa" (foto de ponta a ponta com o texto num cartão: pede uma boa foto deitada do consultório), "manifesto" (o texto em letra grande e os diferenciais numerados), "colagem" (fotos sobrepostas), "valores" (os diferenciais em destaque) ou "tipografico" (só texto, em letra grande).
  - momentos ("Para cada momento"): "numerado", "linha_tempo", "cartoes" ou "faixa".
  - equipe (só quando há profissionais): "placas", "retratos", "lista" ou "horizontais".
  - estrutura (fotos do ambiente: só com 3 ou mais fotos boas): "mosaico", "carrossel", "tira" ou "grade".
  - agende (obrigatória): "destaque", "cartao", "dividido" (com os próximos horários ao lado) ou "tipografico".
  - faixa_agenda (faixa estreita no meio da página, com os próximos horários e o botão): "convite".
  - duvidas: "acordeao", "colunas", "indice" (pede 3 perguntas ou mais) ou "cartoes".
  - localizacao (obrigatória): "cartao" (mapa com um cartão), "ponta" (mapa de ponta a ponta), "dividido" (com os horários ao lado) ou "compacta".
  - final (obrigatória, sempre a última): "foto", "dividido", "cartao", "tipografico" (sem foto) ou "faixa_cor" (faixa de cor, sem foto).
  - rodape: "escuro", "claro", "gigante" (com o nome em letra gigante) ou "colunas".
- Primeira dobra: "ponta", "cartao" e "revista" pedem uma foto deitada forte; "colagem" pede 3 fotos boas. Sem foto boa do consultório, o sistema abre com uma imagem ilustrativa na composição pedida, ou escolha "tipografica".
- Monte a ordem pela jornada deste paciente: o que ele precisa ver primeiro para confiar e agendar. A ordem da lista acima não é a ordem do site: parta da jornada da direção escolhida (no catálogo de direções) e ajuste aos dados desta clínica. Em geral, os tratamentos ficam entre as 3 primeiras seções, as dúvidas depois dos tratamentos e a localização perto do fim. faixa_agenda ajuda quando o agende fica longe do começo.
- As dúvidas (perguntas) não repetem os assuntos de "Para cada momento", que o sistema já escreve: dor, receio de ir ao dentista, entender um tratamento, rotina corrida e a primeira consulta da criança. Pergunte sobre outras coisas que a ficha sugere (pagamento, convênio, estacionamento, quanto tempo leva, um tratamento citado nas avaliações). E não ponha as duas seções uma logo depois da outra.
- O sistema confere: troca o desenho que não cabe no conteúdo e completa as seções que você não citar.
- Os textos continuam nos mesmos campos: catalogo (tratamentos), sobre e beneficios (clinica), galeria (estrutura), perguntas (duvidas), localizacao e final. passos e formulario não aparecem neste site: deixe os textos deles vazios.`;

// Barbearia: as regras de texto e os tamanhos são os do guia de sempre; a identidade visual de hoje dá lugar à direção
// criativa e ao plano de navegação. Sem banco de imagens: só as fotos do Google, cada uma uma vez só
const GUIA_BARBEARIA = `## ${doGuia('barbearia', 'Guia deste nicho').replace(/:\n/, '\n')}
- O site usa só as fotos da barbearia (não há imagens ilustrativas neste nicho), cada uma uma vez só: a capa na primeira dobra e as outras no Sobre, na galeria e no final. Sem foto boa, a primeira dobra é a "tipografica".
${confereNoNicho('barbearia')}

${doGuia('barbearia', 'Tamanhos')}

Fotos (campo fotos.itens):
- O uso de cada foto é um destes: "corte" (resultado de corte ou barba, visto de lado ou de costas), "ambiente" (o salão, as cadeiras, a fachada, os detalhes da casa), "sobre" (uma foto para a seção Sobre: o ambiente ou a equipe trabalhando, de longe) ou "nao_usar".
- Rosto em destaque (cliente ou funcionário de frente, em primeiro plano) continua "nao_usar".
- O site não repete foto: se duas fotos mostram a mesma cena, marque a pior como "nao_usar".

Títulos das seções que o sistema monta (campo titulos_secoes): equipe (hoje "Escolha quem vai te atender"), agende (hoje "Agende em poucos toques") e faixa_agenda (a faixa estreita com os próximos horários; hoje "Escolha um horário livre"). As mesmas regras dos outros títulos.

Plano de navegação (campo criativo.plano):
- Seções e desenhos:
  - servicos (obrigatória; usa os textos de catalogo): "lista" (lista editorial), "cartoes" (cartões), "destaque" (um serviço em destaque e os outros ao lado: pede 3 ou mais), "abas" (os serviços por categoria, uma por vez: pede 5 ou mais em 2 a 6 categorias), "carrossel" (cartões altos que rolam de lado: pede 4 ou mais), "mosaico" (blocos de tamanhos diferentes: pede 3 ou mais), "tabela" (linhas finas, como uma tabela de preços) ou "indice" (lista numerada).
  - sobre (obrigatória; usa os textos de sobre e de beneficios): "lado" (texto e foto lado a lado), "faixa" (foto de ponta a ponta com o texto num cartão: pede uma boa foto deitada), "manifesto" (o texto em letra grande e os diferenciais numerados), "colagem" (fotos sobrepostas), "valores" (os diferenciais em destaque) ou "tipografico" (só texto, em letra grande).
  - equipe (os profissionais, cada um com o seu botão de agendar; sem foto de pessoa): "placas", "retratos", "lista" ou "horizontais".
  - galeria (as fotos da barbearia: só com 3 ou mais fotos boas além da capa): "mosaico", "carrossel", "tira" ou "grade".
  - agende (obrigatória; os passos do agendamento e os próximos horários livres): "destaque", "cartao", "dividido" (com os próximos horários ao lado) ou "tipografico".
  - faixa_agenda (faixa estreita no meio da página, com os próximos horários e o botão): "convite".
  - duvidas: "acordeao", "colunas", "indice" (pede 3 perguntas ou mais) ou "cartoes".
  - localizacao (obrigatória): "cartao" (mapa com um cartão), "ponta" (mapa de ponta a ponta), "dividido" (com os horários ao lado) ou "compacta".
  - final (obrigatória, sempre a última): "foto" e "cartao" (pedem uma foto deitada que sobrou), "dividido" (pede uma foto que sobrou), "tipografico" (sem foto) ou "faixa_cor" (faixa de cor, sem foto).
  - rodape: "escuro", "claro", "gigante" (com o nome em letra gigante) ou "colunas".
- Primeira dobra: "ponta", "cartao", "revista", "panoramica" e "editorial" pedem uma capa deitada forte; "colagem" pede a capa e mais 2 fotos boas. Sem foto boa, escolha "tipografica".
- Monte a ordem pela jornada deste cliente: o que ele precisa ver para escolher esta barbearia e agendar. A ordem da lista acima não é a ordem do site: parta da jornada da direção escolhida (no catálogo de direções) e ajuste aos dados desta barbearia. Em geral, os serviços ficam entre as 2 primeiras seções, as dúvidas depois dos serviços e a localização perto do fim. faixa_agenda ajuda quando o agende fica longe do começo.
- Ritmo: alterne as seções com foto (sobre com foto, galeria, final com foto e o mapa da localização) com as sem foto; com fotos para isso, não deixe mais de 2 seções sem foto seguidas. A galeria e as dúvidas não têm botão de agendar: com as duas seguidas, ponha uma seção que convida (agende, faixa_agenda, equipe ou final) logo antes ou logo depois.
- O sistema confere: troca o desenho que não cabe no conteúdo e completa as seções que você não citar.
- Os textos continuam nos mesmos campos: catalogo (servicos), sobre e beneficios (sobre), galeria, perguntas (duvidas), localizacao e final. passos e formulario não aparecem neste site: deixe os textos deles vazios.`;

// Pizzaria: o site de sempre não tem guia próprio (só as regras comuns de texto); este é o primeiro. Sem banco de
// imagens: só as fotos do Google, cada uma uma vez só. Os sites novos têm os pedidos online (src/pedidos: o cardápio com
// o carrinho, a finalização, o acompanhamento e o painel da pizzaria); o WhatsApp fica para dúvidas
const GUIA_PIZZARIA = `## Guia deste nicho (pizzaria, com pedido online)
- O site tem pedido online próprio, numa página de cardápio: o cliente busca e escolhe os sabores, monta a pizza (tamanho, meio a meio, massa, borda, adicionais e os ingredientes que quer tirar), vê o carrinho com o total, escolhe entrega, retirada ou salão (só o que a ficha diz) e a forma de pagamento, finaliza e acompanha cada etapa pelo código do pedido. A pizzaria recebe os pedidos num painel separado, onde confirma, avança as etapas e atualiza o cardápio, os preços, as taxas e os horários. Na demonstração, os preços são de exemplo (marcados) e nada é enviado nem cobrado. O sistema monta sozinho a página do cardápio, o carrinho, a finalização, o acompanhamento, o painel, os botões que levam a eles, os passos do pedido, a faixa com entrega, retirada e o "Aberto agora" e o mapa.
- Nos seus textos, fale em pedir pelo site ou pelo cardápio. Não escreva que o pedido é feito, enviado ou confirmado pelo WhatsApp: o WhatsApp fica só para dúvidas. Fale de entrega ou delivery só quando a ficha diz que a pizzaria entrega; sem delivery na ficha, fale de retirada ou do salão. Não prometa tempo de entrega, taxa, frete grátis, área de entrega, preço, promoção, combo nem desconto.
- Não invente o que a ficha e as fotos não mostram: forno a lenha, massa de fermentação natural, ingrediente importado, receita de família, ano de fundação ou prêmio só entram quando aparecem nelas.
- cta: "Fazer meu pedido", "Ver o cardápio e pedir" ou parecido (é o botão que abre o cardápio com o carrinho). Na pizzaria só de salão, com reservas na ficha (acao "reserva"): "Reservar mesa".
- Na pizzaria da reserva (acao "reserva"), o site não tem o pedido online: tem o formulário da reserva de mesa, que monta a mensagem para o WhatsApp da pizzaria. Ali, passos e formulario falam da reserva (escolher o dia, o horário e quantas pessoas, mandar a mensagem pronta e aguardar a confirmação da pizzaria), sem cardápio online, carrinho, entrega nem pagamento.
- O site usa só as fotos da pizzaria (não há imagens ilustrativas neste nicho), cada uma uma vez só: a capa na primeira dobra e as outras no Sobre, na galeria e no final. Nenhuma foto ilustra um sabor do cardápio. Sem foto boa, a primeira dobra é a "tipografica".
${confereNoNicho('pizzaria')}

Tamanhos e conteúdo:
- abertura.titulo: curto e específico, de 2 a 6 palavras, com algo desta pizzaria que a ficha ou as fotos mostram.
- abertura.subtitulo: até 130 letras.
- catalogo.itens: de 6 a 10 itens com nomes curtos (ex.: "Margherita", "Calabresa", "Quatro queijos", "Chocolate") e descrição de uma frase com os ingredientes comuns do sabor; categorias curtas, como "Salgadas", "Doces" e "Bebidas". Sem preço, sem tamanho (broto, média, grande) e sem número de fatias: o cardápio do site não mostra preço.
- Os sabores que a ficha cita aparecem em no máximo 2 seções (por exemplo, a abertura e o cardápio); nas outras, fale de outra coisa desta pizzaria (o forno, a massa, o salão, um fato da ficha).
- O pagamento (cartão, Pix) e as formas de receber (entrega, retirada, salão) o sistema já mostra na localização, na faixa do pedido e no pedido online: não os repita nos seus textos, nas listas e nas dúvidas.
- passos: os 3 passos do pedido por este site (escolher no cardápio, montar a pizza do seu jeito e finalizar com entrega, retirada ou salão), sem prazo de entrega. passos.rotulo e passos.titulo dão nome à seção (ex.: "Como pedir").
- formulario: rotulo, titulo e texto da seção do pedido online (o título aparece na seção; ex.: "Monte o seu pedido em poucos toques") e o texto do botão (ex.: "Fazer meu pedido"). Sem falar em WhatsApp.

Fotos (campo fotos.itens):
- O uso de cada foto é um destes: "galeria" (as pizzas, o forno, o salão, a fachada, os detalhes da casa), "sobre" (uma foto para a seção Sobre: o salão, o forno ou a equipe trabalhando, de longe) ou "nao_usar".
- "nao_usar" para fotos com rosto em destaque (cliente ou funcionário de frente, em primeiro plano), cardápio ou preço fotografado, nota fiscal, embalagem ou tela de aplicativo de entrega e fotos de outro lugar.
- O site não repete foto: se duas fotos mostram a mesma cena, marque a pior como "nao_usar".

Títulos das seções que o sistema monta (campo titulos_secoes): faixa_pedido (a faixa estreita com entrega, retirada e o botão do pedido; hoje "Monte o seu pedido em poucos toques"). As mesmas regras dos outros títulos (nada de preço, promoção ou tempo de entrega).

Plano de navegação (campo criativo.plano):
- Seções e desenhos:
  - cardapio (obrigatória; usa os textos de catalogo): "lista" (lista editorial), "cartoes" (cartões), "destaque" (um sabor em destaque e os outros ao lado: pede 3 ou mais), "abas" (os itens por categoria, uma por vez: pede 5 ou mais em 2 a 6 categorias), "carrossel" (cartões altos que rolam de lado: pede 4 ou mais), "mosaico" (blocos de tamanhos diferentes: pede 3 ou mais), "tabela" (linhas finas, como um cardápio impresso) ou "indice" (lista numerada em letra grande).
  - sobre (obrigatória; usa os textos de sobre e de beneficios): "lado" (texto e foto lado a lado), "faixa" (foto de ponta a ponta com o texto num cartão: pede uma boa foto deitada), "manifesto" (o texto em letra grande e os diferenciais numerados), "colagem" (fotos sobrepostas), "valores" (os diferenciais em destaque) ou "tipografico" (só texto, em letra grande).
  - como (como pedir; usa os textos de passos): "numerado", "linha_tempo", "cartoes" ou "faixa". Só na pizzaria da reserva: com o pedido online, a seção pedido já mostra os passos e as etapas, e o sistema tira o "como pedir" (o passo a passo apareceria duas vezes).
  - galeria (as fotos da pizzaria: só com 3 ou mais fotos boas além da capa): "mosaico", "carrossel", "tira" ou "grade".
  - pedido (obrigatória; o pedido online: os passos, as etapas que o cliente acompanha e o botão do cardápio, com o título de formulario): "destaque" (o texto e as etapas lado a lado), "cartao" (tudo num cartão), "dividido" (o texto de um lado; os passos e as etapas do outro) ou "tipografico" (o título grande e os passos embaixo).
  - faixa_pedido (faixa estreita no meio da página, com entrega, retirada, o "Aberto agora" e o botão): "convite".
  - duvidas: "acordeao", "colunas", "indice" (pede 3 perguntas ou mais) ou "cartoes".
  - localizacao (obrigatória): "cartao" (mapa com um cartão), "ponta" (mapa de ponta a ponta), "dividido" (com os horários ao lado) ou "compacta".
  - final (obrigatória, sempre a última): "foto" e "cartao" (pedem uma foto deitada que sobrou), "dividido" (pede uma foto que sobrou), "tipografico" (sem foto) ou "faixa_cor" (faixa de cor, sem foto).
  - rodape: "escuro", "claro", "gigante" (com o nome em letra gigante) ou "colunas".
- Primeira dobra: "ponta", "cartao", "revista", "panoramica" e "editorial" pedem uma capa deitada forte; "colagem" pede a capa e mais 2 fotos boas. Sem foto boa, escolha "tipografica".
- Monte a ordem pela jornada de quem está com fome: ver o cardápio, saber se a pizzaria entrega e pedir. A ordem da lista acima não é a ordem do site: parta da jornada da direção escolhida (no catálogo de direções) e ajuste aos dados desta pizzaria. Em geral, o cardápio fica entre as 2 primeiras seções, o pedido logo depois do cardápio ou do como pedir (nunca no fim da página), as dúvidas depois do cardápio e a localização perto do fim. faixa_pedido ajuda quando o pedido fica longe do começo.
- Ritmo: alterne as seções com foto (sobre com foto, galeria, final com foto e o mapa da localização) com as sem foto; com fotos para isso, não deixe mais de 2 seções sem foto seguidas. A galeria, as dúvidas e o como pedir em cartões não têm botão de pedir: com duas delas seguidas, ponha uma seção que convida (pedido, faixa_pedido, cardapio, sobre ou final) logo antes ou logo depois.
- O sistema confere: troca o desenho que não cabe no conteúdo e completa as seções que você não citar.
- Os textos continuam nos mesmos campos: catalogo (cardapio), sobre e beneficios (sobre), passos (como), formulario (pedido), galeria, perguntas (duvidas), localizacao e final.`;

const GUIAS_V3 = { odontologia: GUIA_ODONTOLOGIA, barbearia: GUIA_BARBEARIA, pizzaria: GUIA_PIZZARIA };
// As seções em que a IA pode dar o título (as outras o sistema monta com os textos de sempre)
const TITULOS_LIVRES = { odontologia: ['momentos', 'equipe', 'agende', 'faixa_agenda'], barbearia: ['equipe', 'agende', 'faixa_agenda'], pizzaria: ['faixa_pedido'] };

// ─── Fotos reais (a marca fotos: 2 no DNA: src/site/criativo/fotos.js) ───────
// Os sites novos usam só fotos da própria empresa: as instruções perdem o banco de imagens e ganham as regras das
// fotos reais. Os sites de antes seguem com as instruções de sempre (o mesmo cache). Cada troca precisa achar o seu
// trecho: se as instruções mudarem, o módulo falha ao carregar (os testes pegam), em vez de deixar o banco no pedido.
function trocar(texto, trocas, onde) {
  return trocas.reduce((t, [de, para]) => {
    if (!t.includes(de)) throw new Error(`Fotos reais: o trecho "${de.slice(0, 70)}" não está nas instruções (${onde}).`);
    return t.split(de).join(para);
  }, texto);
}
const REGRAS_FOTOS2 = `## Fotos reais da empresa
- O site usa só fotos da própria empresa, cada uma uma vez só: as autorizadas pela empresa (você vê cada uma, e o pedido diz o que se vê nela) e as do Google (você não vê: só o tamanho, a orientação e quem publicou). Nada de imagem ilustrativa, foto de banco, foto gerada, desenho (de dente, tesoura, pizza ou outro) ou foto de pessoa que não é da empresa.
- Onde faltar foto, nada fica no lugar dela: nem ilustração, nem ícone grande, nem quadro reservado. A seção é desenhada só com tipografia, cor, filetes e espaço; ícones só pequenos, em botões e contatos. Não é preciso uma foto para cada serviço ou produto: com 3 fotos boas, use as 3 onde elas mais valem (a melhor na primeira dobra), e o resto da página vive da tipografia.
- Os tratamentos, os serviços e os itens do cardápio não têm foto: na seção deles, escolha um desenho feito para texto ("lista", "tabela", "indice", "abas" ou "destaque"). "cartoes", "mosaico" e "carrossel" pedem uma foto em cada item e, sem ela, viram caixas de texto iguais lado a lado (o sistema troca).
- O sistema põe cada foto no lugar dela pela função que a empresa deu (o pedido diz qual): a capa na primeira dobra, a equipe no Sobre, a fachada na localização e o logotipo só nas cores, nunca como foto.
- Texto por cima de foto só numa foto autorizada com um lado calmo: a primeira dobra "ponta", "cartao", "revista" ou "assimetrica", a seção com a foto de ponta a ponta e o texto num cartão ("faixa") e o final "foto" ou "cartao". Nunca sobre uma foto do Google: com a capa do Google, escolha uma primeira dobra com a foto ao lado do texto ("dividida", "moldura", "arco", "editorial", "panoramica", "letreiro" ou "colagem"). O sistema troca o desenho que não cabe.
- Localização: no lugar do mapa desenhado, a foto da fachada autorizada; sem ela, o endereço em destaque e o botão que abre o mapa do Google.
- O texto de uma seção com foto fala só do que se vê nas fotos autorizadas dela e dos fatos da ficha. Não invente serviços, características, equipamentos, prêmios ou benefícios a partir de uma foto, e não diga quem são as pessoas das fotos.
- Os títulos e os textos não falam do Google nem do Google Maps (por exemplo, "O consultório no Google Maps"): cada foto do Google já traz o crédito dela. Na galeria, o título fala do lugar ou do que a empresa faz.
- Com as cores do logotipo no pedido, a paleta parte delas: cor_marca é a cor mais forte do logotipo (o sistema confere o contraste e ajusta o tom quando precisa).`;
const SISTEMA_V3_FOTOS2 = `${trocar(SISTEMA_V3, [
  ['(a melhor foto da empresa, uma imagem ilustrativa onde o nicho tem, ou a composição tipográfica, que ganha uma ilustração do ramo e os grafismos da direção) e de um título com algo desta empresa. Nunca uma abertura só com texto e cartõezinhos.',
    '(a melhor foto da empresa ou, sem foto boa, a composição só tipográfica: o título grande, as informações da empresa e os grafismos da direção, sem nada desenhado no lugar da foto) e de um título com algo desta empresa. Sem foto, a força vem da tipografia, do contraste e das informações.'],
  ['Nunca mexa nos selos "Imagem ilustrativa", nas etiquetas "exemplo",', 'Nunca mexa nos créditos das fotos do Google, nas etiquetas "exemplo",'],
  ['(0 se nenhuma for boa: o sistema usa uma imagem ilustrativa ou a dobra tipográfica)', '(o pedido diz qual foto o sistema escolheu; 0 para a dobra tipográfica)'],
  ['- "tipografica": sem foto da empresa: o título grande ao lado de um painel com uma ilustração do ramo desenhada pelo sistema (nas cores da direção, com os grafismos dos elementos), nunca uma foto. Boa quando não há foto forte.',
    '- "tipografica": sem foto da empresa: só tipografia, com o título grande, as informações da empresa ao lado e os grafismos da direção ao fundo; nada desenhado no lugar da foto. Boa quando não há foto forte.']
], 'bloco comum')}\n\n${REGRAS_FOTOS2}`;
const GUIAS_V3_FOTOS2 = {
  odontologia: trocar(GUIA_ODONTOLOGIA, [
    ['o texto educativo de cada tratamento, as imagens ilustrativas e o mapa.', 'o texto educativo de cada tratamento e a localização.'],
    // Com as peças 3, os próximos horários aparecem só na abertura: a faixa convida a agendar, sem a lista
    ['faixa_agenda (a faixa estreita com os próximos horários)', 'faixa_agenda (a faixa estreita que convida a agendar pelo site; ela não mostra horários, então o título não fala em horários livres)'],
    ['- Sem foto boa do consultório, o sistema usa imagens ilustrativas de um banco licenciado, sempre com o selo "Imagem ilustrativa" e nunca no lugar do dentista, da equipe ou do consultório.',
      '- O site usa só as fotos do próprio consultório: nenhuma imagem ilustrativa nem foto de banco. Sem foto, a seção fica só com tipografia e cor: nada desenhado no lugar da foto (os momentos e os tratamentos ficam com o texto, numerados quando são passos).'],
    ['o selo "Imagem ilustrativa" em toda imagem do banco', 'só fotos da própria clínica, sem imagem de banco'],
    ['Sem foto boa do consultório, o sistema abre com uma imagem ilustrativa na composição pedida, ou escolha "tipografica".', 'Sem foto boa do consultório, escolha "tipografica".']
  ], 'guia da odontologia'),
  barbearia: GUIA_BARBEARIA,
  pizzaria: GUIA_PIZZARIA
};

/** O guia do nicho (com as fotos reais, o sem banco de imagens). */
function guiaV3(nicho, { fotos2 = false } = {}) {
  return (fotos2 ? GUIAS_V3_FOTOS2 : GUIAS_V3)[nicho];
}

/** As instruções do nicho: o bloco comum e o guia (cada um com o seu cache). fotos2: as dos sites com as fotos reais. */
function sistemaV3(nicho, { fotos2 = false } = {}) {
  if (!GUIAS_V3[nicho]) throw new Error(`O motor novo não tem guia para o nicho ${nicho}.`);
  return fotos2 ? [SISTEMA_V3_FOTOS2, GUIAS_V3_FOTOS2[nicho]] : [SISTEMA_V3, GUIAS_V3[nicho]];
}

// ─── Schema (structured outputs) ─────────────────────────────────────────────
// Como o de sempre: só a estrutura, sem listas de opções e sem limites (a API compila o schema numa gramática com
// limite de tamanho). As opções estão nas instruções e a conferência troca o que sair delas.
const obj = (props) => ({ type: 'object', properties: props, required: Object.keys(props), additionalProperties: false });
const str = { type: 'string' };
const int = { type: 'integer' };
const lista = (items) => ({ type: 'array', items });
const SCHEMA_V3 = obj({
  analise: pj.SCHEMA.properties.analise,
  criativo: obj({
    direcao: str, conceito: str, resumo: str, porque: str, personalidade: str, sensacao: str,
    modo: str, cor_fundo: str, cor_texto: str, cor_marca: str, cor_destaque: str, cor_escura: str,
    tipografia: str, detalhe: str, elementos: lista(str),
    primeira_dobra: str, cabecalho: str, barra_celular: str, titulos: str,
    botao_forma: str, botao_preenchimento: str, botao_caixa: str,
    separador: str, ritmo: str, respiro: str, grade: str, cantos: str,
    movimento: str, intensidade: str, foto_tratamento: str, foto_enquadramento: str,
    secundario: str,
    plano: lista(obj({ secao: str, desenho: str, tom: str })),
    css: str
  }),
  fotos: obj({ capa: int, foco: str, itens: lista(obj({ n: int, uso: str, alt: str })) }),
  textos: pj.SCHEMA.properties.textos,
  titulos_secoes: lista(obj({ secao: str, titulo: str }))
});

// ─── Pedido de cada empresa ───────────────────────────────────────────────────
/**
 * O texto do pedido (as fotos vão antes, como imagens numeradas). curta: a lista curta (sinais.listaCurta); recentes:
 * os DNAs dos últimos sites (do mais novo ao mais velho). Na melhoria: anterior ({ criativo, textos } do projeto
 * anterior), problemas, revisao (o resumo da revisão) e parecido (o aviso da comparação com os sites anteriores).
 * Na reescrita dos textos: resposta (a resposta anterior, crua) e problemas.
 */
function pedidoV3(lead, { fotos = [], curta = null, recentes = [], anterior = null, resposta = null, problemas = [], revisao = '', parecido = '', semImagens = false, textoFotos = '', licoes = null } = {}) {
  const partes = [`<ficha>\n${regras.ficha(lead)}\n</ficha>`];
  const nome = regras.nomeCurto(lead && lead.name);
  if (pj.semPontoFinal(nome) !== nome) partes.push(`O nome da empresa termina com ponto ("${nome}"). Nos textos, escreva "${pj.semPontoFinal(nome)}", sem esse ponto, para não ficar um ponto no meio da frase.`);
  // textoFotos (as fotos reais: src/site/criativo/fotos.js textoParaIA): as autorizadas, com as imagens e o que se vê
  // nelas, e as do Google só pelos dados. semImagens: as fotos do Google, sem as imagens (só os dados); sem as opções,
  // o pedido de sempre (as imagens vão junto)
  partes.push(textoFotos || (fotos.length
    ? (semImagens
      ? pj.textoFotosDoGoogle(fotos, lead, { capa: 'fotos.capa', itens: 'fotos.itens', abertura: 'a primeira dobra "tipografica"' })
      : `Fotos recebidas (na ordem das imagens): ${fotos.map((f, i) => `Foto ${i + 1}${f.daEmpresa ? ' (publicada pela empresa)' : ' (publicada por cliente)'}`).join('; ')}. Use estes números em fotos.capa e em fotos.itens[].n.`)
    : 'Nenhuma foto da empresa: fotos.capa 0 e fotos.itens vazia. O sistema usa imagens ilustrativas onde couber; a primeira dobra "tipografica" também é uma boa escolha.'));
  const lf = curta && curta.fotos;
  // A leitura só existe com as fotos medidas (as do Google não são analisadas: a luz fica null)
  if (lf && lf.total && lf.luz !== null && lf.luz !== undefined) {
    const luz = lf.luz < 0.22 ? 'escuras' : lf.luz > 0.6 ? 'claras' : 'de luz média';
    partes.push(`Leitura das fotos boas (${lf.total}): ${luz}, tons ${lf.clima}${lf.cores.length ? `; cores médias ${lf.cores.join(', ')}` : ''}.`);
  }
  if (curta && curta.lista.length) {
    partes.push(`Lista curta (as direções que combinam com os dados desta empresa, da que mais combina para a que menos combina). Escolha uma e justifique com fatos em criativo.porque:\n${sinais.paraIA(curta)}`);
  }
  if (recentes.length) {
    partes.push(`Direções dos últimos sites da GBL. O seu precisa ficar visualmente diferente de todos (outra primeira dobra, outra paleta, outra tipografia e outros desenhos e outra ordem nas seções principais), sem deixar de combinar com esta empresa:\n${recentes.slice(0, 6).map(r => `- ${D.resumoCurto(r)}`).join('\n')}`);
  }
  // A segunda chance (src/previa.js licoesDe): a 1ª tentativa deste site não chegou ao padrão; o projeto novo sai do zero,
  // com outra direção, sem repetir o que deu errado
  if (licoes && (licoes.criativo || (licoes.problemas || []).length)) {
    partes.push(`Este site já teve uma 1ª tentativa, que não chegou ao padrão de qualidade. Faça um projeto novo, do zero, com outra direção criativa (outra direção da lista curta, outra primeira dobra e outra composição) e sem repetir o que deu errado.${licoes.criativo ? `\n<direcao_da_1a_tentativa>\n${D.resumo(licoes.criativo)}\n</direcao_da_1a_tentativa>` : ''}${(licoes.problemas || []).length ? `\nO que ficou abaixo do padrão na 1ª tentativa:\n${licoes.problemas.map(p => `- ${p}`).join('\n')}` : ''}\nOs fatos da ficha continuam os mesmos: não invente nada para compensar.`);
  }
  if (resposta) {
    partes.push(`A sua resposta anterior tem problemas nos textos:\n<resposta_anterior>\n${JSON.stringify(resposta)}\n</resposta_anterior>\nProblemas encontrados:\n${problemas.map(p => `- ${p}`).join('\n')}\nRefaça a resposta corrigindo esses pontos. A direção criativa pode continuar a mesma.`);
  } else if (anterior) {
    partes.push(`O projeto anterior precisa melhorar.\n<direcao_anterior>\n${D.resumo(anterior.criativo)}\n</direcao_anterior>\n<textos_anteriores>\n${JSON.stringify(anterior.textos)}\n</textos_anteriores>\nProblemas encontrados:\n${problemas.map(p => `- ${p}`).join('\n')}${revisao ? `\n<revisao>\n${revisao}\n</revisao>` : ''}${parecido ? `\n${parecido}` : ''}\nRefaça o projeto corrigindo esses pontos. Mantenha só o que está certo nos fatos e no funcionamento: a direção visual, o plano e os textos podem mudar.`);
  } else {
    partes.push('Monte o projeto do site desta empresa.');
  }
  return partes.join('\n\n');
}

// ─── Conferência ──────────────────────────────────────────────────────────────
/**
 * Os títulos das seções que o sistema monta (na voz da marca): só os das seções livres do nicho, com tamanho e sem
 * quebrar as regras de sempre (avaliações, horário, chavões e, na odontologia, as do CFO e as frases prontas). O que não
 * passa fica com o título do sistema (sem reescrita). Devolve { titulos: { secao: titulo }, trocas }.
 */
function titulosDasSecoes(bruto, lead, nicho) {
  const livres = TITULOS_LIVRES[nicho] || [];
  const titulos = {};
  const trocas = [];
  for (const x of Array.isArray(bruto) ? bruto.slice(0, 8) : []) {
    const secao = String((x && x.secao) || '').trim();
    const titulo = String((x && x.titulo) || '').replace(/[*<>{}[\]]/g, '').replace(/\s+/g, ' ').trim();
    if (!livres.includes(secao) || !titulo || titulos[secao]) continue;
    let motivo = '';
    if (titulo.length > LIM.titulo) motivo = 'longo';
    // Frase completa e curta (a quarta clínica da terceira rodada: "Dente incomodando, receio ou agenda apertada:
    // começar na Buriti" soava incompleto e ocupava 4 linhas)
    else if (/:/.test(titulo) || titulo.split(' ').length > 9) motivo = 'dois-pontos ou palavras demais';
    // O agendamento mostra como marcar, não a consulta por dentro ("Sua primeira consulta, do exame ao plano" não
    // combinava com os passos de escolher o horário e receber a confirmação)
    else if (nicho === 'odontologia' && secao === 'agende' && /\b(exame|examin\w*|plano|diagn[óo]stic\w*|tratamentos?)\b/i.test(titulo)) motivo = 'fala da consulta, não de marcar';
    else if (pj.regraQuebrada(titulo)) motivo = 'fala de avaliação ou de horário';
    else if (/https?:|www\.|\d{4,}|r\$/i.test(titulo) || regras.contaEmojis(titulo) > 0) motivo = 'link, número ou emoji';
    else if (nicho === 'odontologia' && (pj.regrasOdontoQuebradas(titulo).length || pj.chavoesOdonto(titulo).length)) motivo = 'regra do CFO ou frase pronta';
    if (motivo) { trocas.push(`título de ${secao}: "${titulo.slice(0, 50)}" saiu (${motivo}); ficou o do sistema`); continue; }
    titulos[secao] = titulo;
  }
  return { titulos, trocas };
}

// ─── Repetições entre linhas vizinhas (avisos) ────────────────────────────────
// A avaliação de verdade desconta o texto que diz duas vezes a mesma coisa em linhas seguidas (a quinta rodada, textos
// 8: o título e o subtítulo da abertura, o parágrafo e o destaque do Sobre, o título e o texto de um benefício). São
// avisos: pedem uma reescrita, mas o site não deixa de sair por causa deles (src/ia.js).
const PALAVRAS_VAZIAS = new Set(('a o as os e de da do das dos em no na nos nas num numa um uma uns umas com para pra por pelo pela pelos pelas que '
  + 'se seu sua seus suas ao aos ou mais muito muita sem como ja so sao esta voce voces te lhe nosso nossa nossos nossas este esta '
  + 'isso aqui bem tudo todo toda todos todas cada quem qual onde quando').split(' '));
const palavrasDe = (s) => String(s || '').replace(/\*/g, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const deConteudo = (w) => w.length > 2 && !PALAVRAS_VAZIAS.has(w);
// A mesma palavra ou da mesma família (as 5 primeiras letras: "afiada" e "afiado", "hora" e "horário")
const mesmaFamilia = (a, b) => { const ra = a.slice(0, 5), rb = b.slice(0, 5); return ra === rb || (ra.length >= 4 && rb.startsWith(ra)) || (rb.length >= 4 && ra.startsWith(rb)); };
/** As palavras do título: quantas (n), quantas o texto tem (achadas) e quantas palavras novas o texto traz (novas). */
function sobreposicao(titulo, texto) {
  const t = [...new Set(palavrasDe(titulo).filter(deConteudo))];
  const x = palavrasDe(texto).filter(deConteudo);
  return { n: t.length, achadas: t.filter(w => x.some(y => mesmaFamilia(w, y))).length, novas: new Set(x.filter(y => !t.some(w => mesmaFamilia(w, y)))).size };
}
/** O primeiro trecho de n palavras seguidas (2 delas de conteúdo) que está nos dois textos, ou ''. */
function trechoEmComum(a, b, n = 4) {
  const pa = palavrasDe(a);
  const pb = ` ${palavrasDe(b).join(' ')} `;
  for (let i = 0; i + n <= pa.length; i++) {
    const g = pa.slice(i, i + n);
    if (g.filter(deConteudo).length >= 2 && pb.includes(` ${g.join(' ')} `)) return g.join(' ');
  }
  return '';
}
/** Os avisos de repetição dos textos (o subtítulo e o título, o destaque e o parágrafo, o item e o título dele). */
function repeticoesNosTextos(textos, { bairro = '' } = {}) {
  const t = textos || {};
  const avisos = [];
  const ab = t.abertura || {};
  const s = sobreposicao(ab.titulo, ab.subtitulo);
  if (s.n >= 2 && s.achadas >= 2 && s.achadas / s.n >= 0.75) {
    avisos.push(`O subtítulo da abertura repete as palavras do título ("${String(ab.titulo).replace(/\*/g, '')}"): escreva um subtítulo que complete o título com outra informação da ficha (o que a casa oferece, para quem, onde), sem as palavras dele.`);
  }
  const so = t.sobre || {};
  const trecho = so.destaque && so.texto ? trechoEmComum(so.destaque, so.texto) : '';
  if (trecho) avisos.push(`O destaque da seção sobre repete o parágrafo dela ("${trecho}"): o destaque traz uma informação da ficha que o parágrafo não diz.`);
  for (const [k, nome] of [['beneficios', 'benefício'], ['passos', 'passo']]) {
    for (const it of ((t[k] || {}).itens || [])) {
      const x = sobreposicao(it && it.titulo, it && it.texto);
      if (x.n >= 2 && x.achadas / x.n >= 0.75 && x.novas < 3) avisos.push(`O texto do ${nome} "${String(it.titulo).slice(0, 40)}" só repete o título dele: escreva o que o título não diz (como funciona, para quem, onde), com um fato da ficha.`);
    }
  }
  // O final que repete um trecho da abertura (a quinta rodada: "'monte a sua pizza' se repete igual na abertura e no
  // fechamento")
  const fi = t.final || {};
  const doFinal = trechoEmComum(`${ab.titulo || ''}. ${ab.subtitulo || ''}`, `${fi.titulo || ''}. ${fi.texto || ''}`);
  if (doFinal) avisos.push(`O final repete um trecho da abertura ("${doFinal}"): feche com outra frase, com o ângulo desta empresa.`);
  avisos.push(...exemplosComoFato(t));
  if (bairro) avisos.push(...bairroRepetido(t, bairro));
  return avisos;
}
/**
 * O bairro duas vezes na mesma seção (a quinta rodada, textos: "'SAÚDE BUCAL EM PINHEIROS' seguido de 'outros cuidados
 * em Pinheiros'" e "'consultório em Pinheiros' e 'ao Aroeira, em Pinheiros' no mesmo bloco"). A regra do pedido: no
 * máximo 2 vezes no site e nunca duas vezes na mesma seção.
 */
function bairroRepetido(t, bairro) {
  const b = palavrasDe(bairro).join(' ');
  if (b.length < 3) return [];
  const vezes = (...xs) => (` ${palavrasDe(xs.filter(Boolean).join(' . ')).join(' ')} `.split(` ${b} `).length - 1);
  const ab = t.abertura || {};
  const so = t.sobre || {};
  const fi = t.final || {};
  const secoes = [['na abertura', vezes(ab.rotulo, ab.titulo, ab.subtitulo)], ['no Sobre', vezes(so.rotulo, so.titulo, so.texto, so.destaque)], ['no final', vezes(fi.titulo, fi.texto)]];
  const avisos = secoes.filter(([, n]) => n >= 2).map(([onde]) => `O bairro ("${bairro}") aparece duas vezes ${onde}: deixe uma vez só e use o espaço para outra informação da ficha.`);
  return avisos;
}
// O que todo negócio do ramo faz e os nomes de categoria de sempre (o corte, a barba e o combo da barbearia; a pizza
// salgada, o lanche e a bebida; a consulta, a limpeza e os tratamentos do dentista; os serviços e o cardápio): o item ou
// a categoria de exemplo só com essas palavras não é fato inventado ("tratamento" num texto não fala dos exemplos)
const NUCLEO_DO_RAMO = new Set(['corte', 'cortes', 'barba', 'barbas', 'cabelo', 'cabelos', 'combo', 'combos', 'pizza', 'pizzas', 'salgada', 'salgadas',
  'tradicional', 'tradicionais', 'bebida', 'bebidas', 'consulta', 'consultas', 'limpeza', 'avaliacao', 'tratamento', 'tratamentos',
  'servico', 'servicos', 'cardapio', 'lanche', 'lanches', 'burger', 'burgers', 'hamburguer', 'hamburgueres', 'acompanhamento', 'acompanhamentos',
  'procedimento', 'procedimentos', 'especialidade', 'especialidades']);
/**
 * Os itens de exemplo (origem "exemplo", com a etiqueta no site) contados como fato da casa na abertura, no Sobre, nos
 * benefícios ou no final: o nome do item ou a categoria que só tem exemplos (a quinta rodada: "'Tem pizza doce também'
 * afirma um serviço que não está na ficha"; os doces do cardápio eram de exemplo).
 */
function exemplosComoFato(textos) {
  const itens = ((textos.catalogo || {}).itens || []).filter(i => i && i.nome);
  const reais = itens.filter(i => i.origem !== 'exemplo');
  const exemplos = itens.filter(i => i.origem === 'exemplo');
  if (!exemplos.length) return [];
  const norm = (s) => ` ${palavrasDe(s).join(' ')} `;
  const nosReais = norm(reais.map(i => i.nome).join(' . '));
  const termos = [];
  for (const i of exemplos) {
    const p = palavrasDe(i.nome);
    const n = p.join(' ');
    if (n.length > 3 && !nosReais.includes(` ${n} `) && !p.filter(deConteudo).every(w => NUCLEO_DO_RAMO.has(w))) termos.push([n, i.nome]);
  }
  const categorias = [...new Set(exemplos.map(i => i.categoria).filter(Boolean))].filter(cat => !reais.some(i => i.categoria === cat));
  for (const cat of categorias) {
    const p = palavrasDe(cat);
    const n = p.join(' ').replace(/s$/, '');
    if (n.length > 3 && !p.filter(deConteudo).every(w => NUCLEO_DO_RAMO.has(w))) termos.push([n, cat]);
  }
  const ab = textos.abertura || {};
  const so = textos.sobre || {};
  const fi = textos.final || {};
  const lugares = [['a abertura', `${ab.titulo || ''} . ${ab.subtitulo || ''}`], ['o Sobre', `${so.titulo || ''} . ${so.texto || ''} . ${so.destaque || ''}`],
    ...(((textos.beneficios || {}).itens || []).map(b => [`o benefício "${String((b && b.titulo) || '').slice(0, 40)}"`, `${(b && b.titulo) || ''} . ${(b && b.texto) || ''}`])),
    ['o final', `${fi.titulo || ''} . ${fi.texto || ''}`]];
  const avisos = [];
  for (const [onde, texto] of lugares) {
    const x = norm(texto);
    const achado = termos.find(([n]) => new RegExp(` ${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s? `).test(x));
    if (achado) avisos.push(`${onde.charAt(0).toUpperCase()}${onde.slice(1)} fala de "${achado[1]}", que está no cardápio só como exemplo (a ficha não cita): fale só do que a ficha diz desta empresa.`);
  }
  return avisos;
}

/**
 * Os textos com o formulário de reserva: o site do motor novo não mostra o formulário (a IA deixa vazio), mas a
 * conferência de sempre o exige fora da odontologia. Só os campos vazios recebem os textos do projeto padrão.
 */
function comFormulario(textos, lead, totalFotos) {
  if (!textos || typeof textos !== 'object') return textos;
  const f = textos.formulario && typeof textos.formulario === 'object' ? textos.formulario : {};
  const padrao = pj.projetoPadrao(lead, { totalFotos }).textos.formulario;
  const cheio = (v) => typeof v === 'string' && v.trim();
  return { ...textos, formulario: Object.fromEntries(Object.keys(padrao).map(k => [k, cheio(f[k]) ? f[k] : padrao[k]])) };
}

/**
 * Confere a resposta: os textos, as fotos e a análise pela conferência de sempre (src/site/projeto.js: conferir, com
 * a direção de hoje preenchida depois pelo DNA) e os títulos das seções. Devolve { projeto, bruto (a direção criativa
 * crua, conferida depois com os fatos do nicho), problemas (os que pedem a reescrita dos textos), avisos (as
 * repetições: pedem a reescrita, mas não barram o site), trocas }.
 */
function conferirV3(json, lead = {}, { totalFotos = 0 } = {}) {
  const j = json || {};
  const k = j.criativo && typeof j.criativo === 'object' ? j.criativo : {};
  const ft = j.fotos && typeof j.fotos === 'object' ? j.fotos : {};
  const nicho = pj.segmentoDe(lead).site || lead.segment || '';
  const c = pj.conferir({
    analise: j.analise,
    // A direção de hoje sai do DNA (dna.paraDirecao); aqui só as fotos (capa, foco e o uso de cada uma)
    direcao: { estilo: '', fontes: '', paleta: '', corMarca: '', cantos: k.cantos === 'retos' ? 'retos' : 'suaves', abertura: 'dividida', topo: 'solido', capa: ft.capa, foco: ft.foco, fotos: ft.itens },
    secoes: [],
    textos: nicho === 'odontologia' ? j.textos : comFormulario(j.textos, lead, totalFotos)
  }, lead, { totalFotos });
  const t = titulosDasSecoes(j.titulos_secoes, lead, nicho);
  c.projeto.textos.titulos = t.titulos;
  // Os problemas falam dos campos deste pedido (as fotos ficam em fotos.itens)
  const problemas = c.problemas.map(p => p.replace(/direcao\.fotos/g, 'fotos.itens'));
  return { projeto: c.projeto, bruto: k, problemas, avisos: repeticoesNosTextos(c.projeto.textos, { bairro: lead.bairro || '' }), trocas: t.trocas };
}

module.exports = { SISTEMA_V3, GUIAS_V3, SISTEMA_V3_FOTOS2, GUIAS_V3_FOTOS2, REGRAS_FOTOS2, TITULOS_LIVRES, SCHEMA_V3, sistemaV3, guiaV3, pedidoV3, conferirV3, titulosDasSecoes, repeticoesNosTextos, exemplosComoFato, bairroRepetido };
