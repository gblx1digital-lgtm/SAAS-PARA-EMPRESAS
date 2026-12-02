# Prospecção de Sites

Site particular para encontrar empresas **sem site** no Google Maps, reunir tudo sobre elas e oferecer a criação de um site. Se você ligar, ele também manda a **primeira mensagem pelo WhatsApp sozinho**, com limites para proteger o número.

Nichos: **Odontologia** (dentista, clínica odontológica), **Pizzaria** e **Lanchonete** (lanchonete, hamburgueria).

## O que ele faz

- **Busca no Google Maps** pela API oficial, cidade por cidade (ou bairro por bairro), e guarda só quem **não tem site próprio**:
  - sem site nenhum;
  - só Instagram, Facebook, WhatsApp ou link na bio;
  - só perfil em plataforma (iFood, Anota AI, Goomer, Doctoralia...).
- **Ficha completa de cada empresa**, com tudo que o Google informa:
  - até **10 fotos** (com ampliação) e até **5 avaliações** com texto, ótimas como depoimentos;
  - telefone (marca se é celular), link do WhatsApp, Instagram (quando é o link cadastrado; se não, um atalho para procurar);
  - endereço completo, bairro, CEP, coordenadas, link do Google Maps;
  - nota, número de avaliações, categoria, faixa de preço e descrição;
  - horário de funcionamento;
  - serviços (delivery, retirada, comer no local, reservas...), formas de pagamento, estacionamento e acessibilidade.
- **Prioridade** de 0 a 100 para cada empresa: sem site, celular, nota alta, muitas avaliações e fotos sobem a nota.
- **Filtros** por nicho, estado, cidade, situação do site, nota (alta ou baixa), reclamações, status, "só celular" e "só com fotos".
- **Atalho "Sem site + nota baixa + reclamações"**: mostra quem não tem site, tem nota até 4,3 e avaliações reclamando (atendimento, demora, comida fria...). As reclamações ficam destacadas em vermelho na ficha e vão para a planilha.
- **Instagram encontrado por você**: na ficha, cole o @perfil ou o link (o código `?igsh=` é removido). Ele aparece no cartão, na busca e na planilha, e não é apagado quando você atualiza os dados do Google.
- **Status e anotações**: Nova, Mensagem enviada, Respondeu, Negociando, Virou cliente, Não quer contato, Número sem WhatsApp e Descartada.
- **Exportar planilha** (CSV, abre no Excel e no Google Planilhas) com todas as informações.
- **Fotos e dados para o site**: na ficha, **Baixar fotos e dados para o site (.zip)** baixa todas as fotos em 1600 px e a ficha em texto (endereço, CEP, coordenadas, horário, link do Maps, Place ID). **Copiar dados** copia só a ficha, para colar numa conversa.
- **Atualizar dados do Google** de uma empresa quando quiser (nota, fotos e avaliações novas), sem perder suas anotações.
- **WhatsApp automático** (opcional, conectado por QR Code): envia a primeira mensagem para as empresas sem site, uma por vez, com limites. **Cada mensagem é escrita pela IA só para aquela empresa**, com os dados reais dela. Quem responde aparece para você assumir a conversa. Veja abaixo.
- **Mensagem de prospecção na ficha**: a IA escreve a mensagem da empresa; você edita se quiser e abre o WhatsApp com ela pronta.
- **Prévia automática do site**: cada empresa chamada recebe, na primeira mensagem, o link de uma prévia do site dela, montada pelo sistema com os dados e as fotos do Google. Você vê quem abriu.
- O botão **WhatsApp** de cada empresa abre a conversa para você escrever do seu jeito (e tira a empresa do envio automático).

## Publicar no Railway (cerca de 10 minutos)

1. No Railway, abra o seu projeto e clique em **New → GitHub Repo → SAAS-PARA-EMPRESAS**. O Railway detecta o `Dockerfile`.
2. No serviço criado: **Volumes → Add Volume**, com Mount Path `/data`. As empresas, as fotos e a conexão do WhatsApp ficam guardadas ali.
3. Em **Variables**, adicione:

   | Variável | O que colocar |
   |---|---|
   | `ADMIN_PASSWORD` | Uma senha forte, com pelo menos 8 caracteres. É a senha para entrar no site. |
   | `GOOGLE_PLACES_API_KEY` | Sua chave do Google. Pode ser **a mesma chave do Clinova Prospecção**. |
   | `NODE_ENV` | `production` |

4. Em **Settings → Networking → Generate Domain**, gere um endereço.
5. Abra o endereço, entre com a senha, vá em **Buscar no Google** e comece.

## Chave do Google (Places API)

Se você já tem a chave do Clinova, use a mesma. Para criar uma nova:

1. Em <https://console.cloud.google.com/>, crie um projeto e **ative o faturamento** (o Google exige cartão, mas tem uma cota gratuita mensal).
2. Em **APIs e serviços → Biblioteca**, ative a **Places API (New)**.
3. Em **APIs e serviços → Credenciais → Criar credenciais → Chave de API**.
4. Na chave, em **Restrições de API**, escolha **Places API (New)**.
5. Recomendado: em **Faturamento → Orçamentos e alertas**, crie um alerta de gasto (ex.: R$ 50/mês).

### Custo

- Como o sistema pede **todos** os dados (fotos, avaliações, horário, serviços), cada consulta de busca entra na faixa mais completa da *Text Search* (Enterprise + Atmosphere). Cada consulta traz até 20 empresas.
- As fotos são cobradas à parte (*Place Photos*), **só quando você abre** a lista ou a ficha, e ficam guardadas por 30 dias para não pagar de novo.
- O sistema não repete uma busca feita nos últimos 30 dias e para no limite de consultas que você escolher em cada rodada.
- Confira os preços atuais e a cota gratuita na página de preços do Google Maps Platform.

## WhatsApp automático

> ⚠️ **Use um chip só para prospecção**, e não o WhatsApp que você usa com clientes. Mandar mensagem automática para quem não tem seu número salvo vai contra os termos de uso do WhatsApp. Os limites diminuem, mas não eliminam, o risco de o número ser bloqueado. Com um chip novo, fique em até 10 mensagens por hora e 30 por dia nas primeiras semanas.

### Como ligar

1. Aba **WhatsApp automático → Conectar WhatsApp**.
2. No celular do chip de prospecção: **⋮ Mais opções** (Android) ou **Configurações** (iPhone) → **Aparelhos conectados → Conectar um aparelho**, e leia o QR Code.
3. Coloque a **chave da IA** no Railway (veja [Mensagens escritas pela IA](#mensagens-escritas-pela-ia)). Em **Mensagens**, preencha **Seu nome** e clique em **Escrever um exemplo** para ver como a IA escreve.
4. Escolha **quantas mensagens enviar** (máximo por hora e por dia) e confira as **Regras do envio**: horário, dias da semana, nichos, estados e cidades.
5. Clique em **Ligar envio automático**.

A sessão fica salva no volume `/data`: depois de ler o QR uma vez, o site reconecta sozinho quando reinicia. Rode **uma cópia só** do serviço no Railway, senão as duas enviam.

### Quem recebe

- Só empresas com status **Nova**, com **celular** e, por padrão, **sem site próprio**, começando pela **prioridade mais alta**.
- Ficam de fora:
  - empresas com **anotações** suas (você já está cuidando delas);
  - as marcadas com **Não enviar mensagem automática** (na ficha, ou com **Tirar da fila**);
  - as que você abriu no WhatsApp pelo sistema;
  - as que já receberam mensagem deste número, **inclusive as que você mandou pelo celular**;
  - as fechadas no Google.

### Quantas mensagens

Em **Envio automático → Quantas mensagens enviar**, você escolhe:
- o **máximo por hora**, de 1 a 60 (padrão 10);
- o **máximo por dia**, de 1 a 500 (padrão 30).

As mensagens da hora saem **espalhadas**: com 10 por hora, sai cerca de 1 a cada 6 minutos, com intervalos que variam um pouco. A tela mostra esse ritmo e quantas mensagens cabem no seu horário de envio. Também avisa quando você passa do recomendado para chip novo.

Proteção fixa: no mínimo **1 minuto entre uma mensagem e outra**. O envio só acontece no horário e nos dias escolhidos (padrão: seg. a sex., 9h às 18h, horário de Brasília).

### Proteções

- Antes de enviar, confere se o número tem WhatsApp. Se não tiver, a empresa vira **Número sem WhatsApp**.
- Mostra "digitando..." por alguns segundos antes de cada mensagem.
- Cada empresa recebe uma mensagem escrita só para ela, e o sistema confere cada uma antes do envio (veja abaixo).
- **Quem responde sai da fila** e aparece em **Respostas recebidas** (e com um número verde na aba). Responda pelo celular do chip.
- **Quem recusa ou pede para parar** ("não tenho interesse", "já temos site", "pare", "me tire da lista"...) vira **Não quer contato** e nunca mais recebe.
- 3 erros seguidos pausam o envio sozinho. Desconectar o WhatsApp também pausa.
- Sem o seu nome preenchido ou sem a chave da IA, o envio não começa.

### Mensagens escritas pela IA

Não há mais modelo fixo por nicho. Para cada empresa, a IA (Claude, da Anthropic) lê os dados reais dela no Google e escreve uma mensagem só para ela, seguindo as **Instruções para a IA** (a metodologia "Prospecção inteligente e personalizada — GBL", editável em **Mensagens**).

**Ligar (uma vez só):**
1. Crie uma conta em <https://console.anthropic.com/> e adicione créditos em **Plans & Billing** (é pago por uso, direto para a Anthropic).
2. Em **API Keys**, crie uma chave.
3. No Railway, em **Variables**, crie `ANTHROPIC_API_KEY` com a chave. O Railway publica de novo sozinho.

**O que a IA recebe (a ficha da empresa):** nome, segmento, cidade e bairro, nota e número de avaliações, o que o Google mostra como site (nenhum, Instagram, iFood ou site próprio), descrição, horários, serviços, pagamento, quantidade de fotos e até 5 avaliações. **Não vão** o telefone, o nome de quem avaliou, as suas anotações nem a faixa de preço.

**O que o sistema confere em cada mensagem**, antes de enviar. Se algo falhar, a IA reescreve uma vez; se falhar de novo, a empresa sai da fila por 24 horas e o motivo aparece em **Últimos envios** e na ficha:
- começa com Bom dia, Boa tarde ou Boa noite (na hora do envio, a saudação acompanha o horário);
- tem o seu nome, a GBL e o nome da empresa;
- termina com uma pergunta e tem uma frase para a pessoa dizer que não quer mais mensagens;
- entre 30 e 130 palavras (o ideal é de 50 a 100), no máximo 2 emojis;
- sem preço, sem link, sem telefone, sem campos vazios, sem "vocês não têm site", sem "já preparei a prévia", sem garantia de resultado e sem "vocês estão perdendo clientes".

**Na tela:**
- **Mensagens:** seu nome, o **modelo da IA**, o **limite de gasto por mês**, as instruções (com **Voltar ao padrão**) e **Escrever um exemplo** (com a próxima da fila, sem enviar e sem guardar). Mostra também o gasto do mês.
- **Próximas da fila:** a mensagem que a próxima empresa vai receber, com **Escrever outra** e **Editar na ficha**. A IA escreve cerca de 1 minuto e meio antes do envio; olhar a tela não gasta nada.
- **Ficha da empresa → Mensagem de prospecção:** **Escrever mensagem**, editar e **Salvar edição** (a sua edição é enviada como está), **Escrever outra**, **Copiar** e **Abrir no WhatsApp com a mensagem**.

**Custo** (pago à Anthropic, por mensagem, valores aproximados):

| Modelo | Por mensagem | A cada 1.000 mensagens |
|---|---|---|
| Claude Opus 5.5 (padrão, a mais caprichada) | US$ 0,02 a 0,03 | US$ 20 a 30 |
| Claude Sonnet 5.5 | US$ 0,01 a 0,015 | US$ 10 a 15 |
| Claude Haiku 5.5 (a mais barata) | menos de US$ 0,001 | cerca de US$ 1 |

- Cada mensagem fica guardada na empresa: só é escrita de novo se você pedir outra ou se mudar algo que entra na escrita (instruções, modelo, seu nome ou os dados da empresa).
- **Limites:** o gasto do mês (padrão US$ 50, você muda em **Mensagens**) e 300 mensagens escritas por dia. Ao chegar no limite, o envio segura as próximas e a tela explica; a mensagem que já estava escrita ainda sai.
- Se a chave for recusada, acabarem os créditos ou a IA ficar fora do ar 3 vezes seguidas, o envio pausa sozinho e a tela diz o motivo.
- Se o modelo recusar escrever, outro modelo da Anthropic responde no lugar (fallback automático, exceto no Haiku).

Com a [prévia automática](#prévia-automática-do-site) ligada (padrão), a mensagem já leva o link da prévia de cada empresa. Desligada, a mensagem **oferece montar a demonstração**, sem dizer que ela já existe.

### Prévia automática do site

Um pouco antes de cada envio, o sistema monta uma **prévia do site da empresa** e a mensagem já sai com o link dela, numa linha própria, por exemplo `https://<endereço do sistema>/p/pizzaria-bella-massa-7k2q9x`. A IA escreve que montou uma prévia; o link certo é colocado pelo sistema.

**O site da prévia** é um site completo de uma página, no padrão dos sites feitos à mão (como o da Lepper), com as cores e o ícone do nicho e as fontes Fraunces e Plus Jakarta Sans:
- **Topo:** faixa "Prévia criada pela GBL" (com o botão **Gostou? Fale com [seu nome]**), menu fixo (menu de celular), logo com o nome da empresa.
- **Abertura:** foto da empresa ao fundo, título e frase escritos pela IA, nota no Google, botões **Pedir/Agendar pelo WhatsApp** e **Como chegar**, e uma faixa com os fatos (delivery, retirada, horário de hoje, cartão).
- **O que resolve a dor do nicho:**
  - pizzaria e lanchonete: **cardápio** por categorias, com o **pedido direto pelo WhatsApp, sem taxa de aplicativo**;
  - odontologia: **tratamentos**, com o **agendamento pelo WhatsApp**.
  - Itens citados nas avaliações aparecem como **"Favorito dos clientes"**; os outros são **"exemplo"**, com o aviso de que no site final entram os sabores, fotos e preços dele. A IA não inventa preço nem item como se fosse real.
- **Como pedir / Como agendar** (3 passos), **Sobre** com foto, **Por que escolher** (4 diferenciais tirados da ficha), **Fotos** (até 8, ampliam no clique, com o crédito de cada autor), **O que os clientes elogiam** (resumo, sem nomes) e **Perguntas frequentes** (só com fatos da ficha).
- **Faça o seu pedido / Agende sua avaliação:** formulário que monta a mensagem e abre o WhatsApp da empresa.
- **Localização:** endereço, tabela de horário (com o dia de hoje destacado), **Como chegar**, Instagram (se houver) e o mapa do Google, que só carrega quando a pessoa pede.
- **Chamada final, rodapé e botão flutuante do WhatsApp.**

Se a IA não conseguir escrever os textos, o site sai completo com textos padrão do nicho.

**A mensagem já entrega o site:** com a prévia pronta, a IA conta em 1 ou 2 frases que montou o site, o que ele tem e o ganho para aquela empresa, põe o link numa linha própria e pergunta o que acharam (não pergunta se pode montar). **Escrever um exemplo** faz igual: cria a prévia da próxima da fila (que fica guardada para o envio) e mostra a mensagem com o link e o botão **Abrir o site da prévia**.

**Na tela:**
- **Mensagens:** caixa **Mandar junto o link com a prévia do site da empresa** (ligada por padrão).
- **Ficha da empresa → Prévia do site:** **Criar prévia**, **Abrir prévia**, **Copiar link** e **Refazer** (refazer mantém o mesmo link).
- **Abriu a prévia:** quando a empresa abre o link, a ficha mostra quantas vezes e quando, e a lista ganha o selo **👀 Abriu a prévia**. Você abrindo (com login) não conta, nem o robô que monta o cartão do link no WhatsApp.
- **Últimos envios:** "Enviada (com prévia)".

**Validade:** 30 dias (o mesmo prazo em que o sistema guarda as fotos do Google). Depois, o link mostra "Esta prévia expirou", com o botão para falar com você; dá para refazer na ficha, com o mesmo link.

**Endereço dos links:** no Railway, o sistema usa sozinho o endereço público dele. Para usar um domínio seu (passa mais confiança), por exemplo `previa.seudominio.com.br`:
1. No Railway: **Settings → Networking → Custom Domain**, coloque `previa.seudominio.com.br`. Ele mostra um registro **CNAME**.
2. Onde você comprou o domínio (Registro.br, Hostinger...), no DNS, crie esse CNAME com o nome `previa`.
3. No Railway, em **Variables**, crie `PREVIA_URL` com `https://previa.seudominio.com.br`.

**Custo:** os textos do site são mais uma chamada à IA. Junto com a mensagem, fica cerca de US$ 0,06 a 0,08 por empresa com o Opus 5.5. Com 20 empresas por dia, uns US$ 40 a 50 por mês: suba o **limite de gasto por mês** (em Mensagens e IA) para uns US$ 80. As fotos contam na cota de fotos do Google Places, como as que você vê na lista.

> ⚠️ Mensagem com link para quem não tem o seu número aumenta a chance de denúncia e de bloqueio do chip. Mantenha poucas por dia (como 20), o chip só de prospecção e as proteções do envio. A prévia automática é uma página simples; o site completo, sob medida, continua sendo feito para quem se interessar (veja [Sites dos clientes](#sites-dos-clientes)).

## Dicas de busca

- Cada busca do Google traz no máximo 60 empresas. Em cidades grandes, acrescente bairros: `Centro, Joinville`, `América, Joinville`...
- Para buscar num estado inteiro, escolha o estado e o tamanho mínimo das cidades e clique em **Adicionar as cidades do estado**. Também dá para escrever só a sigla (`SC`) numa linha.
- "São Paulo" sozinho é a **cidade**. Para o estado, use `SP`.

## Fotos e avaliações no site do cliente

As fotos e avaliações vêm do Google Maps e pertencem a quem as publicou. Use-as para **conhecer a empresa e montar a prévia**. No site final, use fotos que o próprio cliente enviar (ou que ele autorize) e confirme com ele os depoimentos.

## Rodar no computador (opcional)

```bash
npm install
```

```bash
ADMIN_PASSWORD=sua-senha-aqui GOOGLE_PLACES_API_KEY=sua-chave npm start
```

Abra <http://localhost:3000>.

## Testes

```bash
npm test
```

O teste usa um Google, um WhatsApp e uma IA **simulados**: não precisa de internet, não gasta cota nem créditos e não envia mensagem de verdade. No teste do envio automático, o tempo corre 600 vezes mais rápido (1 hora = 6 segundos), para conferir os limites.

## Variáveis opcionais

| Variável | Para quê |
|---|---|
| `ANTHROPIC_API_KEY` | Chave da IA que escreve as mensagens (console.anthropic.com → API Keys). Sem ela, o envio automático não liga. |
| `PREVIA_URL` | Endereço público das prévias, com um domínio seu (ex.: `https://previa.seudominio.com.br`). Sem ela, no Railway, usa o endereço público dele. |
| `DATA_DIR` | Pasta dos dados (no Docker já é `/data`). |
| `SESSION_SECRET` | Segredo das sessões. Sem ele, o segredo é derivado da senha, e trocar a senha desconecta todo mundo. |

População por município: IBGE, Censo 2022 (dados do pacote `municipios-br`, licença CC0 — domínio público; veja `src/data/LICENSE-municipios-br.txt`).

## Sites dos clientes

Cada site fica em `sites/<cliente>/`, com o próprio README. Primeiro: [`sites/vamos-sorrir`](sites/vamos-sorrir/README.md).
