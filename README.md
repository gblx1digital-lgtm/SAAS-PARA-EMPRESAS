# Prospecção de Sites

Site particular para encontrar empresas **sem site** no Google Maps, reunir tudo sobre elas e oferecer a criação de um site. Se você ligar, ele também manda a **primeira mensagem pelo WhatsApp sozinho**, com limites para proteger o número.

Nichos: **Odontologia** (dentista, clínica odontológica), **Pizzaria** e **Barbearia** (barbearia).

**Lanchonete saiu da busca.** Ao iniciar, o sistema apaga as lanchonetes que nunca tiveram contato. Uma lanchonete conta como contatada se:
- recebeu mensagem;
- teve o WhatsApp aberto pelo sistema;
- conversou com o número;
- respondeu;
- tem anotação;
- ou teve o site aberto.

Antes de apagar, o sistema grava uma cópia em `backup/` (na pasta de dados). As contatadas ficam, com o histórico. Na aba **Empresas**, o filtro de nicho mostra "Lanchonete (antigo)" para achá-las.

## O que ele faz

- **Busca no Google Maps** pela API oficial, cidade por cidade (ou bairro por bairro), e guarda só quem **não tem site próprio**:
  - sem site nenhum;
  - só Instagram, Facebook, WhatsApp ou link na bio;
  - só perfil em plataforma (iFood, Anota AI, Goomer, Doctoralia...).
- **Ficha completa de cada empresa**, com tudo que o Google informa:
  - quantas **fotos** a empresa tem no Google (até 10): o botão **Ver fotos do Google (ao vivo)** mostra as fotos na hora, com o crédito, sem guardar nada (veja [Fotos do Google ao vivo](#fotos-do-google-ao-vivo));
  - até **5 avaliações** com texto (para conhecer a empresa e conversar com o dono; o site não mostra avaliações);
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
- **Dados para o site**: na ficha, **Baixar dados (.zip)** baixa a ficha em texto e em JSON (endereço, CEP, coordenadas, horário, link do Maps, Place ID). As fotos do Google não vão no arquivo: a regra do Google não permite baixar e guardar as fotos. **Copiar dados** copia só a ficha, para colar numa conversa.
- **Atualizar dados do Google** de uma empresa quando quiser (nota, número de fotos e avaliações novas), sem perder suas anotações.
- **WhatsApp automático** (opcional, conectado por QR Code): envia a primeira mensagem para as empresas sem site, uma por vez, com limites. **Cada mensagem é escrita pela IA só para aquela empresa**, com os dados reais dela. Quem responde aparece para você assumir a conversa. Veja abaixo.
- **Mensagem de prospecção na ficha**: a IA escreve a mensagem da empresa; você edita se quiser e abre o WhatsApp com ela pronta.
- **Site de demonstração feito pela IA para cada empresa**: a IA monta um site completo, com a cara da empresa. O sistema confere o site no navegador (celular, tablet e computador) e a IA dá nota de 0 a 10 em 10 critérios e escreve a mensagem com o link. Você aprova cada empresa antes do envio, vê quem abriu e exporta o site quando a empresa fechar.
- **Barbearias e consultórios de odontologia** ganham agendamento online no próprio site e um painel separado para o dono (veja [Barbearias](#barbearias-agendamento-online-e-painel-do-dono) e [Odontologia](#odontologia-site-agendamento-de-consultas-e-painel-do-consultório)).
- **Pizzarias** ganham pedido online no próprio site: cardápio com carrinho, pizza meio a meio, borda e adicionais, finalização com entrega ou retirada, acompanhamento pelo código e um painel de pedidos separado (veja [Pizzarias](#pizzarias-pedidos-online-e-painel-de-pedidos)).
- O botão **WhatsApp** de cada empresa abre a conversa para você escrever do seu jeito (e tira a empresa do envio automático).

## Publicar no Railway (cerca de 10 minutos)

1. No Railway, abra o seu projeto e clique em **New → GitHub Repo → SAAS-PARA-EMPRESAS**. O Railway detecta o `Dockerfile`.
2. No serviço criado: **Volumes → Add Volume**, com Mount Path `/data`. As empresas, os sites, as fotos enviadas pelos clientes e a conexão do WhatsApp ficam guardados ali (as fotos do Google não: elas aparecem ao vivo).
3. Em **Variables**, adicione:

   | Variável | O que colocar |
   |---|---|
   | `ADMIN_PASSWORD` | Uma senha forte, com pelo menos 8 caracteres. É a senha para entrar no site. |
   | `GOOGLE_PLACES_API_KEY` | Sua chave do Google. Pode ser **a mesma chave do Clinova Prospecção**. |
   | `ANTHROPIC_API_KEY` | Chave da IA que monta os sites e escreve as mensagens (veja [Mensagens escritas pela IA](#mensagens-escritas-pela-ia)). Sem ela, o envio automático não liga. |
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
- As fotos são cobradas à parte (*Place Photos*), **a cada foto mostrada** nos sites ou em **Ver fotos do Google**, dentro do limite de fotos por dia (veja [Fotos do Google ao vivo](#fotos-do-google-ao-vivo)). A lista de fotos de cada empresa é uma consulta sem custo.
- O sistema não repete uma busca feita nos últimos 30 dias e para no limite de consultas que você escolher em cada rodada.
- Confira os preços atuais e a cota gratuita na página de preços do Google Maps Platform.

## WhatsApp automático

> ⚠️ **Use um chip só para prospecção**, e não o WhatsApp que você usa com clientes. Mandar mensagem automática para quem não tem seu número salvo vai contra os termos de uso do WhatsApp. Os limites diminuem, mas não eliminam, o risco de o número ser bloqueado. Com um chip novo, fique em até 10 mensagens por hora e 30 por dia nas primeiras semanas.

### Como ligar

1. Aba **WhatsApp automático → Conectar WhatsApp**.
2. No celular do chip de prospecção: **⋮ Mais opções** (Android) ou **Configurações** (iPhone) → **Aparelhos conectados → Conectar um aparelho**, e leia o QR Code.
3. Coloque a **chave da IA** no Railway (veja [Mensagens escritas pela IA](#mensagens-escritas-pela-ia)). Em **Mensagens**, preencha **Seu nome** e clique em **Escrever um exemplo**. A IA monta o site da próxima empresa da fila e escreve a mensagem, e tudo aparece na aba **Aprovar**, sem enviar.
4. Escolha **quantas mensagens enviar** (máximo por hora e por dia) e confira as **Regras do envio**: horário, dias da semana, nichos, estados e cidades.
5. Clique em **Ligar envio automático**.

A sessão fica salva no volume `/data`: depois de ler o QR uma vez, o site reconecta sozinho quando reinicia. Rode **uma cópia só** do serviço no Railway, senão as duas enviam.

### Se o QR Code não conectar

- O código muda mais ou menos a cada 20 segundos e a tela troca sozinha. Se o celular disser que ele não vale mais, leia o que está na tela agora.
- Depois de ler, o painel mostra **"QR Code lido. Terminando de conectar..."** por alguns segundos. Espere: nessa hora o botão **Gerar outro QR** some, para não apagar a conexão que está abrindo.
- Se aparecer **"Não foi possível falar com o WhatsApp"**, o motivo vem escrito na mensagem. Tente de novo em alguns minutos. Nos **Logs** do Railway, as linhas que começam com `[WhatsApp]` mostram cada tentativa e o motivo.
- Se o celular disser que **não é possível conectar novos aparelhos agora**, o bloqueio é do WhatsApp nesse número, o que é comum em chip recém-ativado. Use o número normalmente por um ou dois dias e tente de novo.

### Antes do primeiro envio real

Conectar o WhatsApp não envia nada: o robô começa desligado e, com **Aprovar antes** ligado (padrão), só sai o que você aprovar. No painel, a lista **Pronto para enviar** (no quadro **Envio automático**) mostra ✓ ou ✕ em cada item e o que fazer.

1. **Railway → Volumes:** o volume com Mount Path `/data`. Sem ele, o envio não liga: a lista de quem já recebeu sumiria a cada publicação.
2. **Railway → Variables:**
   - precisam existir `ADMIN_PASSWORD`, `GOOGLE_PLACES_API_KEY`, `ANTHROPIC_API_KEY` e `NODE_ENV=production`;
   - não podem existir as variáveis de teste (`WHATSAPP_FAKE`, `AUTOSEND_FAST`, `QA_FALSO`, `ANTHROPIC_BASE_URL`, `PLACES_BASE_URL`).
3. **Railway → Settings → Networking:** um domínio gerado (ou `PREVIA_URL`), para o link dos sites. Uma cópia só do serviço.
4. **Chip só para prospecção:** leia o QR com ele, não com o WhatsApp que você usa com clientes.
5. **Teste sem enviar:** em **Mensagens**, preencha **Seu nome** e clique em **Escrever um exemplo**. Na aba **Aprovar**, confira se o site chega a **Publicada**, com nota, e se a mensagem está boa.
6. **Comece devagar:** deixe **Aprovar antes** ligado, use 10 por hora e 30 por dia nas primeiras semanas e aprove poucas empresas no começo.
7. Com a lista toda ✓, clique em **Ligar envio automático**.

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
- **Pausar vale na hora.** A última conferência é feita logo antes de a mensagem sair, depois do "digitando...". Se você pausou, se a empresa respondeu ou se ela saiu da fila ou da aprovação nesse meio-tempo, a mensagem não sai e aparece como **Não enviada** nos últimos envios. A empresa volta para a fila, a menos que tenha respondido.
- 3 erros seguidos pausam o envio sozinho.
- **Desconectar o WhatsApp desliga o envio**, tanto pelo painel quanto pelo celular (**Aparelhos conectados**). Ler o QR de novo, até com outro chip, não religa sozinho: ligue quando quiser.
- Sem o seu nome preenchido ou sem a chave da IA, o envio não começa.
- No Railway, **sem o volume `/data`, o envio não liga**, porque a lista de quem já recebeu sumiria a cada publicação.
- Cada publicação reinicia o servidor, mas o intervalo desde a última mensagem continua valendo.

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
- **Mensagens:** seu nome, o **modelo da IA**, o **limite de gasto por mês**, as instruções (com **Voltar ao padrão**) e **Escrever um exemplo**, com a próxima da fila e sem enviar. Com os sites ligados, ele monta o site dela e leva para **Aprovar**. A tela mostra também o gasto do mês.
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

Com os [sites montados pela IA](#sites-montados-pela-ia) ligados (padrão), a mensagem já leva o link do site de cada empresa. Desligados, a mensagem **oferece montar a demonstração**, sem dizer que ela já existe.

### Sites montados pela IA

Para cada empresa da fila, a IA monta um **site de demonstração completo, com a cara dela**, confere o site num navegador de verdade, dá nota e escreve a mensagem com o link. Por padrão, **nada é enviado sem você aprovar** na aba **Aprovar**.

**Como cada site é feito** (uma empresa por vez, em segundo plano; a tela mostra a etapa):
1. **Fotos:** o sistema baixa até 8 fotos dela no Google (uma vez só) e prepara os tamanhos para celular e computador.
2. **Projeto:** a IA dos sites olha a ficha e as fotos e define:
   - a **estratégia**: público, dor principal, ação principal (pedido, agendamento, orçamento, reserva) e oportunidades;
   - a **direção criativa** daquela empresa: o conceito, a paleta (com a cor da marca, quando aparece nas fotos), as fontes, a primeira dobra, o cabeçalho, a ordem e o desenho de cada seção e um estilo exclusivo (veja [Direção criativa de cada site](#direção-criativa-de-cada-site));
   - os **textos**.

   A IA não escreve a página: o sistema monta o site com um acervo de peças testadas e confere cada escolha. Para empresas parecidas não ficarem iguais, a IA recebe as direções dos últimos sites, e o site pronto é comparado com os anteriores.
3. **Conferência do projeto:** o sistema arruma o que dá sozinho (sem fotos boas, abertura sem foto; galeria só com 3 fotos boas ou mais; tira a frase que fala de avaliação ou repete o horário) e devolve para a IA reescrever o que sair das regras: preço, telefone, link, emoji, chavão ("Bem-vindo", "qualidade e excelência"...) e texto que ficou faltando depois da limpeza. Se a API recusar o formato do pedido (o "molde" do JSON), o sistema repete sem ele, pedindo o JSON pelo texto, e a conferência é a mesma.
4. **Conferência no navegador:** o Chromium abre o site no celular (360, 390 e 430 px), no tablet (768 px) e no computador (1440 px), tira as capturas e mede (veja [Evidências da conferência](#evidências-da-conferência)):
   - rolagem lateral, texto cortado, contraste, imagens quebradas e erros;
   - tamanho dos botões no celular;
   - se o menu (e os links dele), os botões principais, o filtro, as fotos, as perguntas, o carrossel, as abas, o mapa e o formulário funcionam, no celular de 390 px e no computador;
   - a fluidez e o desempenho num celular lento (processador 4 vezes mais lento e rede 4G);
   - as animações, inclusive com movimento reduzido;
   - os textos da página montada e o que aparece no computador e some no celular;
   - na barbearia e na odontologia: um agendamento completo, até a confirmação, e o painel, no celular e no computador (veja [Barbearias](#barbearias-agendamento-online-e-painel-do-dono) e [Odontologia](#odontologia-site-agendamento-de-consultas-e-painel-do-consultório)).
5. **Nota:** a IA vê as capturas e as medições e dá nota de 0 a 10 em 10 critérios: impacto visual, personalização, identidade, celular, textos, fluidez, animações, funcionalidades, desempenho e potencial comercial.
   - Onde o navegador mediu um problema, vale a nota menor, com o motivo medido.
   - Se algum critério ficar abaixo de 9, a IA refaz o projeto sabendo o que corrigir e o site é conferido de novo. São 2 rodadas, e fica a melhor.
   - **3ª rodada:** quando a melhor das 2 ficou com menor nota 8, sem erro técnico e dentro do limite de gasto, a IA refaz mais uma vez, a partir dela. Com 7 ou menos, param as 2.
   - Com a **Metodologia nova em todos os sites** ligada (Mensagens e IA), o ciclo de qualidade fica no lugar destas rodadas: avaliação com evidências e correção pontual (veja [Qualidade dos sites](#qualidade-dos-sites)).
6. **Publicação:** o site vai para `/p/<código>` e o sistema abre o link público (página, estilo, script e foto de capa) para validar.
7. **Mensagem:** a IA escreve a mensagem já com o link, contando o que o site realmente tem.
8. **Aprovar:** a empresa aparece na aba **Aprovar**. Cada passo fica no histórico da empresa.

**Situação do site** (a nota da rodada):
- **Publicada:** nota 9 ou mais em todos os critérios e nenhum erro.
- **Abaixo do padrão:** algum critério abaixo de 9, ou sem nota. Dá para aprovar assim mesmo (o sistema pede confirmação) ou refazer.
- **Com erro:** erro técnico ou link que não abriu. Não pode ser aprovado nem enviado; clique em **Refazer site**.

**Padrão de qualidade e status:** para sair sozinho, o site precisa de **média 9,5 ou mais** nos 10 critérios e **nenhum critério abaixo de 9**. Os critérios e o rigor das notas são os mesmos; só muda o que é preciso para o envio automático. Cada site tem um status, no cartão da aba **Aprovar** e na ficha:

| Status | Quando |
|---|---|
| **Aguardando criação** | Na fila para montar. |
| **Em desenvolvimento** | A IA está fazendo o projeto, ou o site está sendo montado. |
| **Em avaliação** | Na conferência no navegador ou na nota. |
| **Em correção automática** | A IA está refazendo o que ficou abaixo do padrão, ou o sistema está ajustando a estrutura. |
| **Aprovado** | Passou em todas as condições abaixo: pode sair sozinho. |
| **Aguardando revisão manual** | Falhou em alguma condição (o cartão mostra o motivo de cada uma): só sai com a sua aprovação. |
| **Reprovado** | Erro técnico ou link que não abriu: não pode ser aprovado nem enviado. Clique em **Refazer site**. |

As 9 condições do **Aprovado** (cada uma que falha aparece com o motivo):
1. média 9,5 ou mais, sem arredondar (9,45 não vale);
2. nenhum critério abaixo de 9;
3. os testes de uso essenciais aprovados (menu, botões principais, agendamento, painel, pedido e formulário). Um teste secundário que falha (botão flutuante, filtro, fotos ampliadas, perguntas, mapa, carrossel ou abas) não bloqueia sozinho, mas deixa **funcionalidades** com no máximo 9; dois, com no máximo 8;
4. o site verificado no celular (360, 390 e 430 px), no tablet e no computador;
5. o link público validado;
6. nenhum erro crítico;
7. nenhuma informação comercial inventada: frases com números ou afirmações que não estão na ficha (anos de experiência, quantidade de clientes, prêmios, especialidades...) seguram o site até você conferir;
8. a demonstração identificada: o aviso de demonstração no site, no agendamento e no painel, e o selo "Imagem ilustrativa" em cada foto do banco de imagens;
9. não ficou parecido demais com um site anterior.

O que a conferência não verificou conta como falha. Por isso, os sites feitos antes deste padrão (sem as evidências novas) ficam em **Aguardando revisão manual**, mesmo com nota 9 em tudo, e os que você já aprovou continuam aprovados.

**Quando não dá para montar:** se a IA recusar o pedido, faltar crédito ou o sistema reiniciar no meio (por exemplo, numa atualização do Railway), a empresa aparece no topo da aba **Aprovar** com "Não ficou pronto", a etapa em que parou, o motivo e o botão **Tentar de novo**. Nada é enviado.
- O mesmo aviso aparece na ficha da empresa e na caixa de **Escrever um exemplo**.
- Uma tentativa que falhou não conta nos sites do dia.
- **Preparar a próxima** e o robô passam para a empresa seguinte. O robô tenta de novo sozinho, uma vez, no momento certo (veja [Envio automático só com site 100%](#envio-automático-só-com-site-100)).

**Modo demonstração:** o site é uma **demonstração não oficial**.
- No topo há uma faixa discreta "GBL · Demonstração não oficial", com o botão **Gostou? Fale com [seu nome]**.
- Os botões de WhatsApp e de ligar e os formulários abrem uma janela mostrando como o pedido chegaria no WhatsApp da empresa, com o aviso "Demonstração: nada foi enviado".
  - Nenhum dado sai do navegador.
  - O WhatsApp e o telefone da empresa nem estão na página.
- **Como chegar**, o Instagram e o seu contato funcionam de verdade.
- O site não aparece no Google (`noindex` e `noarchive`).
- **Sem nada inventado:**
  - itens do cardápio ou dos serviços que não vieram da ficha aparecem como **"exemplo"**;
  - nada de preço, certificação ou resultado.
- **Nada de avaliações:** o site não mostra nota, estrelas, quantidade de avaliações, elogios nem depoimentos. A IA lê as avaliações só para conhecer a empresa e escreve o que aprendeu como fato dela (ex.: "atendemos crianças desde bebê"). As prévias feitas antes desta regra também saem limpas, porque a página é montada na hora.
- **Horário num lugar só:** o horário de funcionamento aparece uma vez, na tabela do cartão de localização (fora dele, nem nos benefícios, nem no Sobre, nem nas perguntas, nem no rodapé). Na abertura, pode aparecer só a linha "Hoje: …".
- **Fotos:**
  - nos sites novos dos 3 nichos do motor novo, só fotos da própria empresa: primeiro as autorizadas por ela, depois as do Google ao vivo, e nenhuma foto de banco (veja [Fotos reais nos sites](#fotos-reais-nos-sites));
  - sem foto boa, a abertura é só tipográfica: nada desenhado no lugar da foto (veja [A regra absoluta: só fotos reais](#a-regra-absoluta-só-fotos-reais-nada-desenhado-no-lugar-de-foto)). Os sites feitos antes da regra podiam ter um painel com uma ilustração do ramo e, na odontologia, uma imagem ilustrativa marcada (veja **Imagens ilustrativas**);
  - nunca é usada foto de outra empresa; foto de banco de imagens, só nos sites de odontologia feitos antes das fotos reais, sempre com o selo "Imagem ilustrativa";
  - na odontologia, do Google entram só as fotos publicadas pela própria clínica, e foto de paciente ou de resultado de tratamento nunca é aprovada entre as autorizadas.

**Aba Aprovar** (em WhatsApp automático, com contador):
- **Preparar a próxima:** monta o site da próxima empresa da fila (pula os separados). Com o robô ligado, ele mesmo mantém os sites que vão sair prontos à frente (veja [Envio automático só com site 100%](#envio-automático-só-com-site-100)).
- **Cada cartão mostra:**
  - as capturas do celular e do computador;
  - as notas, com o motivo;
  - a estratégia;
  - o link;
  - a mensagem, que você pode editar, desde que mantenha o link.
- **Botões:**
  - **Aprovar para envio**;
  - **Abrir site**, **Copiar link**, **Refazer site**, **Validar link**, **Desativar** e **Exportar (.zip)**;
  - **Ver ficha** e **Pular empresa**.
- As aprovadas ficam embaixo, com **Desfazer aprovação**. Se você refizer o site ou editar a mensagem, precisa aprovar de novo.

**Com o robô ligado:** ele só envia as aprovadas, na ordem da fila, no horário e nos limites de sempre. Logo antes de enviar, confere de novo se o link abre. Se você desligar **Aprovar cada empresa antes do envio**, o robô envia sozinho, mas só os sites **Aprovado** (média 9,5 ou mais, nenhum critério abaixo de 9 e as outras condições). Os outros esperam você na aba **Aprovar**.

**Ficha da empresa → Site da empresa:**
- status, situação, nota, capturas, notas por critério e estratégia;
- **liberação:** as 9 condições do padrão, com o motivo de cada uma que falhou;
- **histórico:** criado, conferido, nota, melhorado, publicado, link validado, liberação, aprovado, enviado, primeira abertura, desativado e exportado;
- os mesmos botões do cartão, mais aprovar e desfazer a aprovação.

**Desativar:** o link passa a mostrar que a demonstração foi desativada (código 410) e a empresa não recebe a mensagem. **Reativar** volta ao normal.

**Exportar (.zip):** para quando a empresa fechar. O arquivo traz:
- a **versão oficial** do site: sem a faixa da GBL, com o WhatsApp e o telefone de verdade e liberada para o Google;
- o estilo, o script e as fontes, e as fotos autorizadas pela empresa que a página usa, com o registro da autorização de cada uma no `LEIA-ME` (veja [Fotos reais nos sites](#fotos-reais-nos-sites)). As fotos do Google não vão: a regra do Google não permite copiar as fotos para outro site, e o site oficial se ajusta sem elas. Num site novo sem nenhuma foto autorizada, o botão pergunta antes se pode publicar sem fotos;
- um `LEIA-ME`, que explica como:
  - subir o site na Hostinger (`public_html`);
  - colocar as fotos oficiais da empresa;
  - trocar os itens "exemplo" pelo cardápio e pelos preços reais;
  - na odontologia, colocar o CRO do responsável técnico.

**Abriu o site:** quando a empresa abre o link, a ficha mostra quantas vezes e quando, e a lista ganha o selo **👀 Abriu a prévia**. Não contam:
- você abrindo, com login;
- a conferência do navegador;
- o robô que monta o cartão do link no WhatsApp.

**Validade:** 30 dias. Depois, o link mostra que expirou, com o botão para falar com você. Dá para refazer na ficha, com o mesmo link.

**Configurações** (em **Mensagens e IA**):

| Configuração | Padrão |
|---|---|
| **Mandar junto o link do site da empresa** | Ligado |
| **IA dos sites** | Opus 5.5 |
| **Sites novos por dia** | 20 (máximo 200) |
| **Aprovar cada empresa antes do envio** | Ligado |
| **Fotos do Google por dia** | 300 (máximo 5.000; 0 desliga as fotos do Google) |

**Custo** (pago à Anthropic, aproximado):

| IA dos sites | Por empresa (projeto, revisão com as capturas e mensagem) |
|---|---|
| Opus 5.5 | US$ 0,20 a 0,30 |
| Sonnet 5.5 | US$ 0,10 a 0,15 |

- A direção criativa soma cerca de US$ 0,10 a 0,15 por site no Opus 5.5 (a resposta da IA é maior e a revisão recebe as primeiras dobras de 2 sites anteriores). A comparação com os sites anteriores não usa IA.
- A metodologia nova (avaliação com evidências e correção em rodadas) custa mais por site: veja o custo em [Qualidade dos sites](#qualidade-dos-sites).
- A 3ª rodada (só nos sites que ficariam com 8) soma cerca de US$ 0,10 a 0,20 em cada um. Refazer um site que ficou com 8 custa como um site novo (cerca de US$ 0,30 a 0,45), até 5 por dia.
- Com 20 empresas por dia em dias úteis, o Opus 5.5 fica em uns US$ 130 a 200 por mês. Ajuste o **limite de gasto por mês** (em Mensagens e IA) ao que você quer gastar.
- As fotos do Google aparecem ao vivo em cada visita e contam no limite de fotos do Google por dia (veja [Fotos do Google ao vivo](#fotos-do-google-ao-vivo)). A IA não vê essas fotos.

**Servidor:**
- O `Dockerfile` instala o Chromium. A imagem fica uns 300 MB maior, e cada site usa uns 300 MB a mais de memória durante a conferência.
- A conferência completa leva de 2 a 3 minutos por rodada (5 larguras, testes de uso, capturas de cada seção e a medição no celular lento), um site por vez.
- Sem o Chromium, o site sai sem conferência e sem nota: fica **Abaixo do padrão** (status **Aguardando revisão manual**), e o modo automático não o envia.

**Limitações:**
- O Google não traz cardápio, preços nem logo. Por isso há os itens "exemplo" e o logo em texto, e a cor da marca é escolhida pelo segmento e pelo estilo (a IA não vê as fotos do Google).
- As fotos do Google valem só para a demonstração. No site definitivo, use as fotos oficiais da empresa.
- A nota é uma avaliação da IA somada às medições do navegador. Não é garantia de resultado.

**Prévias antigas:** os links já enviados continuam abrindo, com o visual novo e o modo demonstração, sem gastar IA. Na ficha elas aparecem como "Site do modelo antigo"; para ter nota e capturas, clique em **Refazer site**.

**Endereço dos links:** no Railway, o sistema usa sozinho o endereço público dele. Para usar um domínio seu (passa mais confiança), por exemplo `previa.seudominio.com.br`:
1. No Railway: **Settings → Networking → Custom Domain**, coloque `previa.seudominio.com.br`. Ele mostra um registro **CNAME**.
2. Onde você comprou o domínio (Registro.br, Hostinger...), no DNS, crie esse CNAME com o nome `previa`.
3. No Railway, em **Variables**, crie `PREVIA_URL` com `https://previa.seudominio.com.br`.

> ⚠️ Mensagem com link para quem não tem o seu número aumenta a chance de denúncia e de bloqueio do chip. Mantenha poucas por dia (como 20), o chip só de prospecção e as proteções do envio. O site de demonstração não substitui o site definitivo, feito com o material da empresa para quem se interessar (veja [Sites dos clientes](#sites-dos-clientes)).

### Evidências da conferência

A conferência no navegador junta as evidências que a nota e a liberação usam. Tudo roda no modo demonstração: nenhuma consulta, pedido ou mensagem de verdade.

**Larguras:** celular de 360, 390 e 430 px, tablet de 768 px e computador de 1440 px. As medições de estrutura (espaço vazio, trecho sem foto, botão na primeira tela, foto esticada, título com palavra partida) rodam nos 3 celulares e no computador; um problema do celular de 390 ou 430 px só conta se não apareceu no de 360.

**Capturas** (novas a cada rodada):
- a primeira tela nas 5 larguras e a página inteira em 390 e 1440 px;
- cada seção, em 390 e 1440 px;
- o agendamento (serviço, horário e confirmação) e o painel (início e agenda), em 390 e 1440 px;
- os estados depois do clique: menu aberto, formulário com erro e preenchido, janela da demonstração, pergunta aberta, foto ampliada, carrossel e abas.

**Testes de uso** (em 390 e 1440 px; os que o site não tem contam como "não se aplica"):
- **essenciais:** menu e os links dele (chegam na seção), botão principal, barra do celular, janela da demonstração, formulário (o pedido, na pizzaria sem os pedidos online), agendamento, painel, o pedido online e o painel de pedidos (na pizzaria) e o site com o movimento reduzido. Um essencial que falha é erro técnico: o site fica **Reprovado** até ser refeito;
- **secundários:** botão flutuante, filtro do catálogo, fotos ampliadas, perguntas, mapa, carrossel e abas. Um que falha deixa **funcionalidades** com no máximo 9; dois, com no máximo 8.

**Fluidez e desempenho** (celular de 390 px com o processador 4 vezes mais lento e rede 4G):

| Medida | Excelente (desempenho 10) | Bom (9) | Aceitável (8) |
|---|---|---|---|
| Maior elemento na tela (LCP) | até 2 s | até 2,5 s | até 4 s |
| Mudança de layout (CLS) | até 0,05 | até 0,1 | até 0,25 |
| Bloqueio do processador (TBT) | até 150 ms | até 300 ms | até 600 ms |
| Peso inicial | até 1,2 MB | até 1,6 MB | até 2,5 MB |

- Fotos bem maiores que o tamanho em que aparecem e a foto da abertura carregando sob demanda também baixam o desempenho.
- **Fluidez:** quadros atrasados e pausas na rolagem, mudança de layout ao rolar e o clique no menu deixando a seção no alto da tela.
- **Animações:** quanto tempo cada bloco leva para aparecer depois de entrar na tela (nenhum pode ficar invisível), animações lentas ou sem fim e, com o movimento reduzido ligado, nenhuma animação rodando.
- A rolagem é medida sem forçar a velocidade e respeitando o movimento reduzido.

**Textos da página montada:** quantas vezes aparecem o nome e a cidade, frases repetidas, expressões genéricas ("atendimento de qualidade"...), títulos com mais de 4 linhas no celular e as afirmações que não estão na ficha (anos de experiência, número de clientes, prêmios, credenciais, porcentagens, preços, promessas de resultado e avaliações). Estas últimas seguram o site em **Aguardando revisão manual**.

**Escondido no celular:** botões, horários e títulos que aparecem no computador e somem no celular deixam **celular** com no máximo 8.

**Demonstração identificada:** o aviso de demonstração no site, no agendamento e no painel, e o selo "Imagem ilustrativa" em cada foto do banco de imagens.

### Qualidade dos sites

A metodologia nova avalia o site montado com evidências e corrige só o que ficou ruim, em rodadas, até o padrão (média 9,5 ou mais e nenhum critério abaixo de 9) ou até o limite. São três papéis, todos com a mesma IA dos sites (nenhum serviço novo):

| Papel | O que faz | O que recebe |
|---|---|---|
| **Criador** | Monta o site: a estratégia, a direção criativa e os textos. | A ficha, as fotos e as instruções com o padrão de qualidade. |
| **Avaliador** | Dá as 10 notas, cada uma com a justificativa e as evidências. | Só o site montado: as capturas com rótulo, os testes, as medições, os textos da página e a ficha (para conferir os fatos). Não recebe a justificativa do criador. |
| **Corretor** | Muda só o que ficou abaixo de 9 e preserva o resto. | O projeto atual, os problemas com as evidências e as capturas desses pontos, os pontos fortes e o que já foi tentado. |

**Criador:** as instruções pedem o padrão desde o começo:
- **celular primeiro:** o título da abertura em até 4 linhas, o botão principal inteiro na primeira tela e nada importante só no computador;
- **abertura com impacto:** a melhor foto da empresa, uma imagem ilustrativa onde o nicho tem, ou a abertura tipográfica com ilustração. Nunca só texto e cartõezinhos;
- **nome e cidade sem repetição:** no máximo 2 vezes nos textos (o cabeçalho, o rodapé, o endereço e o mapa já mostram);
- o que a conferência olha em cada nicho (abaixo).

**Abertura tipográfica com ilustração:** sem foto boa, a primeira dobra é tipográfica.
- Nos sites novos (a regra das fotos reais), a abertura sem foto é só tipografia: o título grande, as informações e os grafismos da direção, sem desenho. Os sites feitos antes da regra tinham um painel com uma ilustração do ramo (a pizza, a tesoura, o dente), que saiu deles na mudança.
- O painel usa as cores do site e o grafismo da direção ao fundo. Não é foto e não lembra o estabelecimento nem uma pessoa.
- No celular e no tablet, o painel fica deitado acima do título; no computador, fica ao lado dele.
- No notebook, o título e o respiro acompanham a altura da tela, para o botão principal caber na primeira tela.
- A mesma empresa tem sempre o mesmo desenho; o ângulo muda de uma empresa para outra.
- Os sites feitos antes ficam como estavam. Um site corrigido pela metodologia nova ganha a abertura nova, como os sites novos.

**Peças revistas:** a conferência nova rodou nos 28 sites de teste (12 clínicas, 8 barbearias e 8 pizzarias), e o que se repetia foi corrigido nas peças. Vale só para os sites novos e os corrigidos pela metodologia nova (a marca no DNA); os sites feitos antes ficam como estavam.
- **Galerias (odontologia):** a faixa de 3 fotos ocupa a linha toda, o mosaico não deixa buraco e cada foto vem no tamanho da moldura dela (antes, esticava no computador).
- **Equipe em lista:** no computador, nome, descrição e botão lado a lado, na largura toda (antes, um terço da largura).
- **"Sobre" com valores:** a foto vira uma faixa larga embaixo do texto e dos valores (antes, esticava a coluna do texto e deixava um vão ao lado dos valores).
- **Linha do tempo:** no computador, os passos lado a lado (são até 4), ligados por uma linha na altura das marcas, com o botão no centro. De cima para baixo, com um passo de cada lado, ela deixava as laterais vazias num trecho alto.
- **Panorâmica:** no celular de 360 px, o cartão dos próximos horários fica dentro da tela.
- **Mosaico dos tratamentos:** no computador, a altura de cada linha vem dos textos, não da proporção da foto (antes, uma foto em pé deixava a linha com mais de 1.300 px e esticava a foto ao lado), e cada foto vem no tamanho da posição dela; no celular e no tablet, a foto em pé não passa de 440 px de altura.
- **"Sobre" em colagem:** a foto vem no tamanho da moldura em pé, que recorta a foto deitada pela altura (antes, esticava no computador).
- **Convite dividido** (o pedido da pizzaria, o agendamento): no computador, o texto e o botão acompanham a rolagem ao lado do formulário (antes, a coluna da esquerda ficava vazia embaixo deles).
- **Cardápio em tabela** (itens sem botões): no computador, em duas colunas (antes, ocupava só a metade esquerda da largura).
- **Cabeçalho "lateral" numa coluna** (as dúvidas em acordeão, o processo numerado): no computador, o rótulo fica em cima do título (antes, ao lado dele, numa coluna fixa que deixava o título com menos de 100 px e partia as palavras: "Perguntas" virava uma letra por linha em 1024 px).
- **Fontes:** a página pré-carrega também a fonte do texto, não só a do título. Antes, os selos e os botões da primeira dobra apareciam primeiro na fonte reserva, mais larga, e a linha dos selos quebrava; quando a fonte chegava, a abertura pulava (na panorâmica, a foto grande descia e subia 33 px: CLS 0,17 no computador, que limitava o desempenho a 7). Com a fonte pré-carregada, o CLS fica 0.

**Medições acertadas na calibração** (para um site bom não perder nota à toa; o rigor é o mesmo):
- a animação sem fim conta só a parte que aparece (a faixa do letreiro é mais larga que a tela, mas só um pedaço aparece);
- as formas de dentro de um desenho ficam recortadas por ele: conta o desenho inteiro, não cada forma;
- o cartão dos horários é reconhecido pelo título: os horários mudam com o relógio entre a medição do celular e a do computador;
- o selo "Aberto agora" não conta como frase repetida: ele é calculado pelo horário da ficha e aparece de propósito na abertura e perto do pedido;
- o que gruda na tela ao rolar (como a foto ao lado do índice de tratamentos) ocupa a lateral no trecho todo em que acompanha a rolagem;
- as linhas divisórias (embaixo de cada pergunta, de cada item de uma lista, de cada linha de uma tabela) contam na largura ocupada, como o texto. Antes, só o texto curto de cada pergunta contava, e a mesma seção de dúvidas passava ou não conforme a posição dela na página. Uma coluna estreita continua apontada, com ou sem as linhas;
- as capturas de seção escondem a barra fixa do celular inteira (o botão dela aparecia sozinho no meio das seções).

**Avaliador:**
- **Evidências:**
  - cada nota cita a captura, a seção ou o texto. Nota 9 ou 10 sem evidência não conta: fica 8, com o motivo;
  - abaixo de 9, diz o problema e onde.
- **Critérios medidos:** desempenho e funcionalidades vêm das medições e dos testes, não da opinião da IA (com a marca "medido"). Celular, fluidez e animações ficam limitados pelo que o navegador mediu.
- **O que mais ele aponta:** os pontos fortes (a correção preserva), os textos a reescrever, um por um, e o que parece inventado.
- **Da 2ª rodada em diante:** recebe as notas anteriores, o que mudou e o antes e depois, e diz em cada critério se melhorou ou piorou.
- **Confirmação:** quando uma versão chega ao padrão, uma segunda avaliação, sem o histórico, precisa confirmar. Só com as duas o site fica **Aprovado**.
- Roda com esforço alto.

**O que a conferência olha em cada nicho** (no potencial comercial). O padrão é de qualidade, não de aparência: cada empresa continua com um site exclusivo.
- **Odontologia:** confiança (o CRO quando a ficha tem, nenhuma promessa de resultado, o selo "Imagem ilustrativa"), tratamentos claros e o agendamento à vista e funcionando.
- **Barbearia:** agendamento rápido (serviço, profissional e horário), a equipe, o estilo do lugar e o painel do dono.
- **Pizzaria:** cardápio claro e sem preço inventado no site (no cardápio do pedido online, os preços de exemplo marcados), o pedido online funcionando de ponta a ponta nas capturas (a pizza montada, o carrinho, a finalização, a confirmação com o código e o painel de pedidos) e os horários e a entrega iguais aos da ficha. Nas pizzarias feitas antes dos pedidos online, o pedido pelo WhatsApp com o formulário.

**Corretor:** devolve um plano por critério (causa → ação) e operações pontuais, nunca um projeto novo.

| Operação | O que muda |
|---|---|
| **Abertura** | O desenho da primeira dobra, a foto, o título, o subtítulo e o botão. |
| **Seção** | O desenho, o tom, a posição, a foto ou os textos de uma seção. |
| **Estilo** | As fontes, os botões, os cantos, o espaçamento, o ritmo, as cores (com o contraste conferido) e o tratamento das fotos. |
| **Celular** | O tamanho do título, a altura e o recorte da foto da abertura e o espaçamento, só no celular. |
| **Movimento** | O estilo e a intensidade das animações. |
| **Textos** | Só os campos apontados, com as regras de sempre: nada inventado, sem avaliações, sem preços. |
| **CSS exclusivo** | Passa pelo mesmo conferidor de hoje. |

- O sistema aplica e confere cada operação. A que sai das regras é recusada, e o motivo volta para o corretor.
- O resto do site fica idêntico, e isso é conferido.
- O site corrigido ganha as peças de hoje: a foto no topo da primeira tela do celular, a abertura tipográfica com ilustração e as peças revistas na calibração.

**Ciclo (Avaliar e corrigir):**
1. conferir no navegador e avaliar;
2. plano de correção e correção;
3. montar de novo, capturas novas, comparar o antes e o depois e reavaliar;
4. aprovar, ou nova rodada.

- **Rodadas:** o número de **Rodadas de correção por site** (Mensagens e IA; de 1 a 8, começa em 5).
  - Sempre dentro do limite de gasto do mês.
  - Teto de US$ 6 e de 75 minutos por site.
- **Nota empacada:** a rodada que não melhora sobe o nível da estratégia:
  1. ajuste pontual;
  2. reformular a seção ou a área responsável;
  3. recompor a abertura e a composição.

  Uma operação que não deu resultado não se repete. Com duas rodadas seguidas sem melhora no nível 3, o ciclo para, e o site fica em **Aguardando revisão manual**, com o motivo.
- **A melhor versão sempre fica:**
  - cada rodada vira uma versão guardada: o projeto, as notas, as capturas, os testes, as operações e o custo, em `previas/<código>/versoes.json`;
  - uma rodada que derruba um critério que estava em 9 ou mais, ou que quebra um teste, é descartada. A próxima parte da melhor versão, e o corretor fica sabendo o que piorou.
- **Correção da estrutura:** espaço vazio, trecho sem foto e afins são corrigidos em toda rodada, não só na primeira.
- **No fim:** a melhor versão é publicada no mesmo link e validada. Se o site mudou, a aprovação que você tinha dado sai. O status fica:
  - **Aprovado**;
  - **Aguardando revisão manual**, com os motivos (a informação que parece inventada também cai aqui, para você conferir);
  - **Reprovado**, com erro técnico.
- **Histórico:** ficam as capturas completas da versão inicial, da melhor e da última. Das outras versões, ficam as primeiras telas e os dados.

**Painel** (no cartão da aba **Aprovar** e na ficha):
- **Notas:**
  - o status e a nota inicial, a última e a melhor;
  - a nota de cada critério em cada versão, com a marca "medido";
  - a justificativa e as evidências de cada nota e os pontos fortes.
- **Rodadas:** quantas foram (N de 5), com as correções aceitas e recusadas (com o motivo) em cada uma.
- **Antes e depois:** lado a lado, no celular e no computador, com as seções.
- **Evidências dos testes:** cada teste, se passou ou falhou, com os valores.
- **Por que não sai sozinho:** os motivos do bloqueio.

**Botões** (cada um corrige e reavalia, mantendo a melhor versão; não valem para sites já enviados):

| Botão | O que faz |
|---|---|
| **Avaliar e corrigir** | O ciclo completo. |
| **Melhorar impacto visual** | Corrige a abertura, as proporções e a hierarquia. |
| **Corrigir versão mobile** | Só as operações do celular (e os textos longos demais nele). |
| **Melhorar personalização** | Muda a composição em relação aos sites parecidos (o corretor vê as capturas deles). |
| **Aprimorar textos** | Só os textos apontados. |
| **Corrigir fluidez** | O movimento, o ritmo e o que as medições da rolagem acharam. |
| **Refazer só a primeira dobra** | Recompõe só a abertura. |
| **Reavaliar projeto** | Só avalia, sem corrigir. |

**Liberação:**
- O padrão 9,5 vale para todos os sites. Nenhum abaixo do padrão sai sozinho.
- Com a metodologia nova ligada, só sai sozinho o site com a avaliação nova confirmada (a segunda avaliação). A nota antiga "Aprovado" não basta.
- **Teste:** em **Aprovar**, abra a Victorina e clique em **Avaliar e corrigir**. Para olhar o resultado antes do envio, deixe **Aprovar cada empresa antes do envio** ligado durante o teste.
- **Depois de aprovar o resultado:** ligue **Metodologia nova em todos os sites** (Mensagens e IA).
  - Os sites novos passam pelo ciclo na montagem.
  - O robô aplica o ciclo nos sites que esperam em **Aprovar** (não aprovados, não enviados e sem mensagem editada), no lugar do refazer dos sites com 8. Ele usa a cota dos **Sites corrigidos ou refeitos por dia pelo robô** (Mensagens e IA; de 1 a 50, começa em 5), no máximo metade dos sites do dia.
- Desligada, os sites novos seguem o processo de antes (já com a conferência nova), e o ciclo roda só pelos botões.
- **Conferência corrigida (dezembro de 2026):** a conferência apontava 2 problemas que não existiam, e a nota caía para 7:
  - o crédito das fotos do Google "saindo da tela" no celular (e contado como frase repetida);
  - nos sites com as fotos reais, o endereço sem a foto da fachada com as laterais vazias.
  - Os sites avaliados com ela (abaixo do padrão, não enviados e sem a sua aprovação) ganham uma marca ao iniciar. O cartão avisa, e o robô avalia cada um de novo, uma vez, antes dos outros "refazer" e na mesma cota do dia. A avaliação antiga não é reaproveitada. Para não esperar, clique em **Avaliar e corrigir** no site.

**Custo e tempo** (Opus 5.5, aproximado):

| Etapa | Custo |
|---|---|
| Criação | cerca de US$ 0,30, como antes |
| Avaliação (cerca de 20 capturas) | US$ 0,25 a 0,35 |
| Correção | US$ 0,15 a 0,25 |
| Cada rodada (correção e avaliação) | cerca de US$ 0,50 |

- **Por site:**
  - de US$ 1,50 a 2 no caso comum (2 ou 3 rodadas);
  - até cerca de US$ 3,50 com 5 rodadas e a confirmação (o teto é US$ 6);
  - o processo de antes fica perto de US$ 0,50.
- **Por mês:** com o limite padrão de US$ 50, cabem de 15 a 30 sites. O limite muda em Mensagens e IA.
- **Tempo:** cada rodada leva de 5 a 8 minutos (navegador e IA), e um site com 5 rodadas leva até uns 40 minutos. O robô faz um site por vez.

### Envio automático só com site 100%

Com o robô ligado, tudo acontece sozinho, e só sai site **Aprovado**: média 9,5 ou mais, nenhum critério abaixo de 9, os testes de uso, as 5 telas conferidas, o link validado e nenhum erro (as 9 condições da liberação). Nenhuma regra fica mais fraca e nenhuma nota é aumentada. O link continua sendo aberto de novo antes de cada envio.

**Reserva à frente:** o robô deixa prontos à frente só os sites que vão sair.
- **Tamanho:**
  - com **Aprovar cada empresa antes do envio** ligado: 5 sites no padrão, esperando a sua aprovação;
  - no automático: o máximo por dia do envio, de 5 a 30. De noite, o robô deixa pronto o envio do dia seguinte (é gasto antecipado, não gasto a mais).
- Um site abaixo do padrão não ocupa vaga, e o robô não trava.
- **Com a metodologia nova ligada,** só sai sozinho o site com a avaliação nova confirmada. A nota antiga "Aprovado" não basta, nem quando o ciclo do robô deu erro ou a cota do dia acabou.
- **A sua aprovação vale para a nota que você viu.** Se o site é avaliado de novo sem mudar a página (a reavaliação, o ciclo que só avalia) e fica abaixo do padrão, a aprovação de antes deixa de valer: ele não sai, e a ficha avisa ("A sua aprovação não vale mais"). Aprovado de novo, vendo a nota ("Aprovar mesmo assim?"), ele sai. No padrão, a aprovação continua valendo. Assim o robô nunca manda um site com nota abaixo de 9 que você não viu.

**Segunda chance** (com a metodologia nova):
- **O que faz:** o site do motor novo que não chegou ao padrão é montado do zero, uma vez, com outra direção criativa, e passa pelo ciclo completo.
- **A IA aprende com a 1ª tentativa:** recebe a direção anterior (que sai da lista curta), os critérios abaixo de 9 com o problema e onde, e o que falhou na liberação.
- **Fica o melhor dos dois para enviar:** primeiro pelo status ("Aprovado", depois "Aguardando revisão manual", depois "Reprovado"), depois pelo que falta para o padrão, depois pela média.
- **Quando:** na cota dos sites corrigidos ou refeitos por dia, sem limite do dia e sem outra montagem em andamento.
- **Ficam de fora,** como nos outros "refazer":
  - o site enviado, aprovado por você ou com a mensagem editada por você;
  - a empresa fora do envio automático, o padrão de qualidade e o site desativado ou vencido;
  - o site que já teve a segunda chance.
- **Reinício no meio:** a cópia volta e a chance não é gasta. Depois de 2 interrupções seguidas, conta como tentada.

**Não chegaram ao padrão (separados):**
- Quando o robô não tem mais o que tentar (a segunda chance já rodou, ou a metodologia nova está desligada), o site vai para a lista **Não chegaram ao padrão (o robô não envia)**, na aba **Aprovar**, com o motivo e os botões de sempre.
- O separado não ocupa vaga e nunca sai sozinho. Quando vence, a empresa não ganha site novo do robô (sem refazer todo mês).
- A marca sai com o seu clique: **Refazer site**, **Avaliar e corrigir** ou **Aprovar**.

**O que o robô tenta de novo sozinho:**
- **Link que falhou** (com o resto aprovado): confere de novo 1 vez por hora, sem IA e sem refazer o site, até ele vencer. Deu certo: o status volta e a mensagem é escrita.
- **Montagem que falhou** (uma nova tentativa):
  - créditos, chave ou pedido recusado (o robô pausa): depois que você liga o robô de novo;
  - limite do dia ou do mês: quando o limite libera;
  - outros erros: depois de 1 hora.
- **Montagem interrompida por uma atualização:** até 2 tentativas seguidas.
- **Site "Reprovado" sem nota porque a montagem parou no meio:** é montado de novo, uma vez.

**Fotos do Google:** quando o limite do dia está no fim (restam menos que 40 fotos ou 15% do limite), o site com fotos do Google espera; os outros continuam saindo. O aviso sugere aumentar **Fotos do Google por dia** (Mensagens e IA).

**Sites corrigidos ou refeitos por dia pelo robô** (Mensagens e IA):
- De 1 a 50 (começa em 5), no máximo metade dos **Sites por dia**.
- Aumentar faz a fila de **Aprovar** andar mais rápido; cada site refeito custa como um site novo.
- A tela avisa quando **Sites por dia** é menor que o máximo por dia do envio.

**Freio de qualidade** (protege o gasto):
- **Registro:** cada tentativa do robô fica registrada (`qualidade-log`, 90 dias):
  - o tipo (site novo, ciclo ou segunda chance) e o status;
  - as notas abaixo de 9, com o problema;
  - por que o ciclo parou.
- **Quando freia:** dos últimos 10 sites novos, menos de 3 chegaram ao padrão. As segundas chances não contam.
- **O que para:** o robô para de montar e corrigir. O envio dos aprovados, a mensagem e a conferência do link continuam.
- **Aviso:** aparece no alto da aba **Aprovar**. Mande o relatório, ou clique em **Continuar** (a contagem recomeça daí).

**Relatório da qualidade** (aba **Aprovar**, bloco **Qualidade dos sites**, botão **Copiar relatório**; rota `GET /api/qualidade/relatorio`):
- **agora:** os sites em Aprovar: no padrão, aprovados por você, com o robô e separados;
- **últimos 30 dias:** as tentativas, os que chegaram ao padrão na 1ª e na 2ª, os separados e o gasto da IA, com o custo por site no padrão;
- **por critério:** quantas vezes ficou abaixo de 9, com até 3 exemplos do motivo, e as notas 9 ou 10 sem evidência;
- **as causas mais comuns:** as condições da liberação que falharam, as notas limitadas pelas medições do navegador e por que o ciclo parou.

Funciona logo depois de publicar: o "agora" usa as avaliações que já existem.

**Como ligar:**
1. Em **Mensagens e IA**, deixe a **Metodologia nova** ligada. Para andar mais rápido, aumente **Sites corrigidos ou refeitos por dia pelo robô**.
2. **Primeiro, só preparar:** ligue o robô com **Aprovar cada empresa antes do envio** ligado.
   - O robô corrige, refaz e separa sozinho; nada sai sem você.
   - Os que você já tinha aprovado antes saem.
3. Copie o relatório da qualidade e mande para quem cuida do sistema: com ele, as causas repetidas são corrigidas nas peças e nas instruções, sem baixar o padrão.
4. **Quando aparecerem sites "Aprovado":** desligue **Aprovar antes**. O robô passa a enviar sozinho só esses.

**Limites que continuam:**
- **Um site por vez:** de 30 a 75 minutos cada, de 20 a 30 tentativas por dia.
- **Custo:** cada tentativa (site novo ou segunda chance) custa como um site novo (veja o custo acima). Continuam valendo o limite de gasto do mês, o limite de sites por dia e o freio.
- **Sem ciclo infinito:** uma segunda chance por site, um separado não é refeito, e as novas tentativas e os reinícios têm limite.

### Direção criativa de cada site

Nos 3 nichos (odontologia, barbearia e pizzaria), cada site novo sai com uma **direção criativa própria**, como numa agência: o sistema analisa a empresa, a IA define a direção, o sistema monta, confere e compara com os sites anteriores antes de o site chegar em **Aprovar**. O nicho só define o conteúdo (tratamentos, serviços ou cardápio); o visual sai da empresa.

**Como funciona:**
1. **Lista curta, sem sorteio:** o sistema compara os dados da empresa com 14 direções (de luxo a institucional, passando por artesanal, urbana, editorial e outras) e fica com 3 ou 4 que combinam com ela. Entram a categoria, os serviços, o público, os horários, o bairro, o nome e as cores e a luz das fotos. As direções dos sites recentes perdem pontos. A mesma empresa dá sempre a mesma lista.
2. **Direção criativa (IA):** a IA escolhe uma direção da lista e explica por que combina, com fatos da empresa. Ela define:
   - o conceito, a paleta (o sistema confere o contraste e ajusta) e as fontes;
   - a primeira dobra (12 composições), o cabeçalho (6), a barra do celular (4) e os títulos das seções (6);
   - os botões, o ritmo e o espaçamento das seções e as animações;
   - o plano da página: a ordem e o desenho de cada seção;
   - os textos.
3. **Estilo exclusivo:** a IA escreve detalhes de estilo só daquele site, como bordas, sombras e filtros de foto (até cerca de 3 KB). O sistema confere linha a linha e tira o que não pode:
   - endereço ou imagem de fora;
   - texto escrito pelo estilo;
   - elemento preso na tela e animação sem fim;
   - qualquer coisa que esconda ou cubra os selos, os avisos, os dados legais ou os botões.
4. **Montagem:** o sistema monta com um acervo de peças testadas. Cada uma tem desenho próprio no celular:
   - cardápio, serviços ou tratamentos: 8 desenhos;
   - Sobre: 6;
   - convite e final: 5 cada;
   - equipe, "como funciona", dúvidas, localização, galeria e rodapé: 4 cada.
5. **Conferência no navegador:** as medições de sempre e as do padrão premium (espaço vazio, laterais vazias, trecho longo sem foto, convites longe, primeira dobra sem botão, foto esticada). O que dá para corrigir sem IA é corrigido sozinho, por exemplo trocar o desenho de uma seção, pôr uma seção com foto no meio do trecho ou trocar o desenho da primeira dobra quando o botão não aparece na primeira tela.
   - **Sem correção possível:** quando não há outra estrutura com o conteúdo da empresa (ou a ajustada não mede melhor), o trecho sem foto, os convites longe e a primeira dobra sem botão deixam de travar a nota em 8: a revisão decide pelas capturas, e o histórico explica. Espaço vazio, laterais vazias e foto esticada continuam limitando a nota.
6. **Comparação com os sites anteriores:** o sistema compara a "assinatura" do site com a dos últimos 20 sites e dos últimos 10 do mesmo nicho. A assinatura junta o desenho das duas primeiras telas, a sequência da página, a direção, a imagem da primeira dobra e os títulos.
   - **Parecido demais:** o sistema troca sozinho o que mais pesa, dentro da direção. Primeiro, o lado da foto e o arranjo do celular (veja [A composição da primeira dobra](#a-composição-da-primeira-dobra-lado-da-foto-e-arranjo-do-celular)); se isso não deixar a primeira tela diferente de todos os sites recentes, troca a primeira dobra.
   - Se não bastar, a IA refaz sabendo com qual site ficou parecido e em quê.
7. **Revisão:** a mesma nota de 0 a 10 nos 10 critérios, com a mesma régua (9 em todos). A IA também recebe o resumo da direção e as primeiras dobras dos 2 sites anteriores mais parecidos.
   - **Personalização:** a IA compara a composição: a primeira dobra e a ordem e o desenho das seções. Cores, fotos e textos diferentes não bastam se a composição for a mesma. As peças que todo site da GBL tem não descontam: o cabeçalho, os botões, o rodapé, o cartão de localização, a faixa de demonstração e a barra de agendar ou de pedir.
   - **Medições:** onde o navegador limitou a nota, o limite já vale sozinho; a IA não desconta de novo pelo mesmo problema. Os avisos sem limite só contam se aparecerem nas capturas.
8. **Correção:** a lista do que a IA corrige leva primeiro o que a revisão pediu (em todos os nichos) e depois as medições. Com personalização abaixo de 9, a IA recebe a direção dos 2 sites anteriores mais parecidos e muda a composição em relação a eles. Quem fica com 8 depois de 2 rodadas ganha a 3ª.

**Primeira tela no celular:** nos sites novos e nos refeitos, a abertura mostra a foto na primeira tela do celular e do tablet, com o título e o botão principal ainda nela.
- No tablet, a foto vem antes do texto, num recorte mais baixo. No celular, o arranjo varia de site para site (veja abaixo).
- Os sites feitos antes desta mudança continuam como estavam; só mudam se forem refeitos (**Refazer site**).
- A abertura tipográfica não tem foto.
- Na colagem, o cartão dos próximos horários fica de fora no celular, para não tomar a primeira tela.

#### A composição da primeira dobra (lado da foto e arranjo do celular)

**Por quê:** com as fotos do Google, que não aceitam texto por cima, quatro das oito primeiras dobras possíveis punham o texto à esquerda e a foto à direita no computador. No celular, todas abriam com a foto no alto e o texto embaixo. A régua de semelhança compara justamente o desenho da primeira tela no computador e no celular, metade cada. Por isso, duas clínicas com a mesma primeira dobra passavam do limite (75%) mesmo com cores, fontes e direções diferentes. Era o caso dos sites marcados com "81% parecido".

**O que mudou** (nos sites montados com as fotos reais a partir desta mudança):
- **Lado da foto no computador:** na dividida, na moldura, no arco, no letreiro e na colagem, a foto pode ficar à direita ou à esquerda, e o texto vai para o outro lado.
- **Arranjo do celular** (até 599 px), na dividida, na moldura, no arco, na editorial, na panorâmica e no letreiro. A foto e o botão principal continuam na primeira tela nos três:
  - **faixa:** a foto no alto e o texto embaixo, como era;
  - **meio:** o rótulo e o título, a foto, e depois o texto e os botões;
  - **lado:** a foto em pé ao lado do rótulo e do título, do mesmo lado da foto no computador, e o resto embaixo. O título fica do tamanho em que a maior palavra cabe na coluna, sem partir palavra. Com uma palavra de mais de 11 letras no título, o sistema não escolhe o lado; se o título mudar depois, a página mostra o meio.
- **A escolha:** a primeira dobra continua sendo a que a IA escolheu. O sistema escolhe o lado e o arranjo que menos repetem a primeira tela dos sites recentes (os do mesmo nicho pesam mais), sem sorteio.
- **Na correção do site parecido demais:** primeiro troca o lado e o arranjo. Se nenhuma combinação deixar a primeira tela diferente de todos os sites recentes, troca a primeira dobra pela que menos repete, de preferência da mesma direção. Uma abertura com foto nunca vira tipográfica nessa troca.
- **Na ficha da empresa**, a primeira dobra aparece com o lado da foto e o arranjo do celular.

**Medido com a mesma régua do sistema:** numa simulação com 12 clínicas montadas em sequência, todas com fotos do Google e as primeiras dobras que a IA mais pede, 5 terminavam parecidas demais antes da mudança, mesmo depois da correção automática. Com a mudança, nenhuma terminou parecida demais, e só 2 precisaram da correção. A simulação não usa a IA: as escolhas dela foram simuladas.

**Sites já montados:**
- Os que o robô ainda pode mandar e que não chegaram ao padrão ganham o lado e o arranjo uma vez, quando o sistema reinicia depois desta mudança. Isso vale para os sites com as fotos reais, não enviados, sem a sua aprovação, sem mensagem editada por você e no ar, como os parados em **Aprovar** com "parecido demais". Do mais velho ao mais novo, cada um fica com a composição que menos repete a dos outros.
- Esses sites também voltam para o robô, que confere de novo a comparação e a nota antes de qualquer envio, na cota do dia de "refazer". Até lá, não saem sozinhos, e a ficha explica o motivo.
- Os enviados, os aprovados por você, os que já chegaram ao padrão e os do motor de antes ficam exatamente como estavam (as travas de regressão continuam idênticas).

#### O que a avaliação de verdade apontou (e já foi corrigido)

Numa clínica fictícia montada pelo caminho do robô, com o avaliador de verdade, a nota foi 8,6 (menor 7). Os motivos viraram correções nos sites novos com as fotos reais (a marca `pecas: 3`) e nos que voltam para o robô pela mudança da composição:
- **A numeração das seções em sequência** (01, 02, 03...): a numeração pela posição pulava (03, 06, 08) quando havia uma faixa de convite ou um final no meio, e parecia erro (fluidez 7).
- **Os próximos horários uma vez só**, na abertura: a lista aparecia também na faixa de convite e no final (fluidez).
- **A abertura sem o "Aberto agora / Fechado agora"**: o horário de funcionamento fica só no cartão de localização, como a própria avaliação pede (comercial).
- **A abertura editorial no computador:** os botões embaixo do texto, junto do título, e o quadro dos horários do lado (os botões ficavam soltos à direita, com um vazio ao lado: impacto 8).
- **No celular:** os títulos longos das seções um pouco menores (um ocupava 5 linhas) e os botões da localização na largura toda (pareciam desalinhados).
- **Tratamentos, serviços e cardápio sem "três cartões iguais"** (apontado também na avaliação de um site no ar):
  - Com as fotos reais, esses itens não têm foto. Os desenhos feitos para uma foto em cada item (cartões, mosaico e carrossel) viravam caixas de texto iguais lado a lado; no carrossel, eram exatamente três cartões iguais na tela.
  - Agora a seção usa um desenho feito para texto: lista, tabela, índice, abas ou destaque.
  - A IA que cria o site já recebe essa regra. Se pedir um desses três, o sistema troca pelo que a direção prefere e os sites recentes usaram menos.
  - Nos sites que voltam para o robô, a página usa o desenho para texto mais próximo do pedido.
  - O tratamento em destaque sem foto ficou numa faixa larga no computador, com os outros em duas colunas embaixo: antes, ele ficava numa coluna curta ao lado da lista comprida, com um vão embaixo.
  - Os sites feitos antes ficam como estavam.
- **Os textos:** a IA que cria o site recebeu a regra de não repetir a mesma ideia ou o mesmo convite mais de 2 vezes, de o destaque não repetir o parágrafo e de o final não copiar a frase da abertura.
- **A conferência:** o navegador dela agora roda em português (a data do painel aparecia no formato americano nas capturas) e a captura da escolha do horário espera a barra de baixo terminar de entrar (no meio da animação, ela aparecia meio transparente por cima do calendário).
- **A avaliação:** os pacientes, clientes, agendamentos e pedidos fictícios marcados no painel e no agendamento da demonstração não descontam, como as etiquetas "exemplo" (o painel mostra como funciona; os dados reais chegam na versão oficial).
- **O painel de agendamento:** a **Agenda** abre no mesmo dia do **Início**.
  - Depois do horário de atendimento, o Início mostra o próximo dia de atendimento e avisa isso, mas a Agenda abria no dia de hoje. Os números das duas telas pareciam não bater (comercial).
  - O botão **Hoje** continua voltando para hoje.
  - O painel é o mesmo em todos os sites, então essa mudança vale também para os feitos antes. É a única mudança neles, e a trava de regressão do arquivo do painel foi regravada.

**Na segunda rodada** (primeira clínica: 8,8, menor 8), os motivos de antes não voltaram. Os novos viraram estas correções, também só nos sites novos e nos que voltam para o robô:
- **Animações:** os blocos aparecem mais rápido ao rolar. No celular lento, levavam 0,59 s em média (o mais lento, 0,82 s); agora levam 0,30 s (o mais lento, 0,42 s). O movimento continua no ritmo da direção.
- **Textos fixos revistos:**
  - O convite "Escolha o atendimento, o dia e um horário livre" aparecia em quatro lugares; agora cada lugar diz uma coisa.
  - A confirmação do agendamento não repete mais "confirmar".
  - As frases que falavam "o dentista" como quem atende ficaram sem gênero ("na avaliação", "quem vai atender"): numa clínica com uma dentista, o gênero trocava entre os blocos.
  - A faixa de agendamento ganhou outro rótulo e outra frase: era quase igual à seção do agendamento.
- **Numeração:** a seção da clínica e a do agendamento também têm o número, e a sequência não pula.
- **Respiro:** espaço entre o título e o parágrafo da clínica e entre o texto e os botões do agendamento (encostavam).
- **Fundos:** duas seções seguidas nunca ficam no mesmo fundo claro.
- **Equipe de 2 pessoas:** no computador, ocupa a largura toda (sobrava um terço vazio).
- **O parágrafo longo da clínica:** no celular, em letra de texto (ocupava 11 linhas em letra grande).
- **Celular e tablet:**
  - No arranjo "meio" do celular, o texto e os botões vêm antes da foto: a foto entre o título e o botão cortava a leitura.
  - No tablet, a foto da abertura ficou mais baixa: o título começava abaixo da metade da tela.
- **A IA que cria o site:** recebeu as regras de não falar "o dentista" ou "a dentista" como a pessoa que atende, de reler cada frase, de convidar com palavras próprias e de manter curto o parágrafo da clínica.

A segunda clínica (8,8, menor 8) trouxe mais estas, também só nos sites novos e nos que voltam para o robô:
- **O nome com o artigo certo:** a janela do WhatsApp dizia "a Consultório" e "da Consultório", e "o cliente" numa clínica. Agora o artigo sai da primeira palavra do nome ("do Consultório", "da Clínica", "do Studio"; sem saber, "de Sorriso Leve"), e a janela fala em "o paciente" na odontologia.
  - O título da janela vem da página. O script comum dos sites (`site.js`) passou a aceitar esse título; sem ele, faz o de sempre. Por isso as travas do `site.js` e do .zip de 4 sites de antes foram regravadas: as páginas continuam iguais.
- **"Para cada momento" e as dúvidas** nunca ficam seguidas (falavam dos mesmos assuntos, uma depois da outra), e a IA não repete nas dúvidas os assuntos dos momentos.
- **A abertura editorial no computador:** o quadro dos horários fica logo abaixo do título, ao lado do texto, e a foto aparece na primeira tela (começa em 629 px; antes, em 752).
- **No celular, a foto no alto só quando precisa:** o arranjo com a foto no topo empurrava o título para o meio da tela. A escolha passa a preferir o texto antes da foto ou a foto ao lado do título, e usa a foto no alto só quando os outros arranjos repetiriam mais os sites recentes.
- **A localização sem a foto da fachada:** o cartão do endereço deixou de esticar até virar um retângulo vazio; os horários vão embaixo dele.
- **A equipe de 2 nas placas** também ocupa a largura toda no computador.
- **O texto do final**, quando o da IA falava em WhatsApp, não repete mais "Escolha o dia" do título.
- **O script de avaliação:** cada clínica fictícia tem o telefone com o DDD da cidade dela (aparecia o 31 de Belo Horizonte numa clínica de São Paulo).

A terceira clínica (8,6, menor 8) trouxe mais estas:
- **A lista e o índice de tratamentos sem foto, no computador:** deixavam metade da tela vazia por várias telas. A lista passa para duas colunas, e o índice mostra o nome grande de um lado e o texto e os botões do outro.
- **A seção do agendamento sem a lista de horários:** os horários ficam só na abertura. Eram três blocos de agendamento parecidos, e os horários desta seção ficavam sem cara de botão no fundo claro.
- **A faixa de agendamento não promete horários:** quando o título da IA fala em horários livres, a faixa usa um título dela.
- **A abertura panorâmica no computador:** o título sobe para o alto, ao lado do texto. Antes, ele flutuava no pé da coluna, num vazio. A foto aparece mais na primeira tela.
- **No celular, o arranjo preferido é o meio** (o texto e os botões antes da foto na largura toda). Ao lado do título, a foto ficava uma fatia estreita. O lado e a foto no alto continuam sendo usados quando os sites recentes já usaram o meio.
- **A equipe de exemplo:** as duas descrições não começam mais igual.
- **A IA que cria o site:** o rótulo da abertura sem a fórmula "Odontologia no bairro" de sempre, e os títulos das seções sem descrever o desenho ("por área" numa lista sem áreas).

A quarta clínica (8,6, menor 8) trouxe mais estas:
- **A marca igual no site, no agendamento e no painel:** antes, a marca era um quadrado no site, um círculo vazado no agendamento e um ícone de dente no painel.
  - Nos sites novos, o monograma aparece cheio, na cor da marca e com o canto da direção, nas três páginas.
  - As cores dos profissionais no painel saem da paleta; antes, havia um verde fixo fora dela.
  - Vale na odontologia, na barbearia e nas páginas dos pedidos da pizzaria (cardápio, finalizar, acompanhar e painel). As páginas de agendamento, do painel e dos pedidos dos sites de antes continuam iguais.
- **As aberturas das seções em dois ritmos:** todas abriam com o mesmo molde (o número grande, o traço, o rótulo e o título ao lado). Agora, nas seções de fundo alternado, o número fica pequeno e o rótulo vai em cima do título.
- **A galeria em faixa no celular:** a foto seguinte aparece pela metade, em vez de uma fatia estreita na borda.

**Antes da terceira rodada**, a bateria completa de testes achou um defeito grave, já corrigido:
- **O agendamento das barbearias novas derrubava o sistema:** a página de agendamento de uma barbearia com a marca nova chamava uma função com o nome errado. O erro derrubava o servidor inteiro, e a prospecção junto.
  - A página monta de novo, com o monograma do site.
  - Se algo der errado ao montar a página de agendamento, ela responde com erro, como a página do site: o sistema continua de pé.
- **O artigo do nome nas páginas da barbearia e da pizzaria** (como no site):
  - o aviso do agendamento dizia "na <nome>" mesmo para "Studio..." e agora diz "no Studio...";
  - a mensagem de exemplo do painel de pedidos dizia "Aqui é da Forno da Nonna" e agora diz "Aqui é do Forno da Nonna". Sem o nome, dizia "Aqui é da a pizzaria";
  - na versão oficial da barbearia, a página de entrar no painel e a de privacidade ("horários do Studio...", "Agendamento online do Studio...").

Também antes da terceira rodada, na abertura dos sites novos (clínicas e barbearias):
- **As etiquetas sem repetir a abertura:** o sobretítulo já dizia o bairro ("Odontologia na Savassi, BH") e a etiqueta logo abaixo repetia "Savassi, Belo Horizonte"; a etiqueta "Agendamento online" repetia o quadro dos próximos horários. Cada etiqueta sai quando repete o que a abertura já diz; o CRO fica. Era uma das "mesmas peças, na mesma ordem" que a avaliação via em todo site.
- **O gesto da direção também na abertura com foto:** os fios e os traços da direção apareciam só nas seções. Nos sites com linhas, o texto da abertura começa com o mesmo fio das aberturas das seções, e o rótulo ganha um traço; nas diagonais, o traço inclinado dos rótulos.
- **O tom da abertura com foto:** o lado do texto era sempre o fundo claro, e a avaliação via "um arranjo padrão" e "a mesma composição do site anterior em espelho". Agora cada site novo escolhe o tom do texto da abertura: o claro de sempre, a cor da marca ou o escuro da paleta.
  - A escolha fica com o tom menos usado nos sites recentes (os de cor um pouco na frente do claro), então dois sites seguidos não abrem no mesmo fundo.
  - As direções sóbrias não usam a cor chapada; a paleta escura, que já abre no escuro, alterna o escuro com a cor.
  - O rótulo, o título, o destaque, o texto, as etiquetas e o quadro dos horários seguem as cores do tom, mesmo quando o estilo da IA pediu outra cor (ela escreve pensando no fundo claro). Na cor da marca, o quadro dos horários fica no claro da página, como sobre a foto: no tom dele, o título do quadro ficava abaixo do contraste mínimo.
  - O teste no navegador mede o contraste de cada peça da abertura nos tons de cor e escuro, com um estilo da IA que pinta o rótulo na cor da marca.
  - Vale também na correção de um site parecido demais (o tom troca junto com a composição, diferente do site parecido) e nos sites parados em **Aprovar** que ganham a composição nova. A ficha da empresa mostra o tom em **Primeira dobra**.
- **As etiquetas olham também o título:** "Limpeza e clareamento em Pinheiros" não ganha mais a etiqueta "Pinheiros, São Paulo" logo abaixo.
- **A moldura no computador** com menos respiro no alto: a foto passava da primeira tela.

**Na terceira rodada**, a primeira clínica chegou a **9,2, com menor nota 9**: nenhum critério abaixo de 9 (antes, 8,8 com menor 8). Para a média 9,5, três critérios precisam de 10 ("excepcional, nada a melhorar"). As evidências dos critérios em 9 viraram estas correções:
- **A numeração das seções no celular, pequena e com o fio, em todas:** os numerais grandes de 01 a 08 em todas as seções pareciam marcadores repetidos (fluidez). No computador, os dois ritmos continuam.
- **A IA que cria o site:** o bairro no máximo 2 vezes no site e nunca duas vezes na mesma seção ("Savassi" aparecia no título, no parágrafo e no destaque da mesma seção), e cada título de seção único ("Da limpeza ao clareamento" e "Da limpeza de rotina ao clareamento" no mesmo site).
- **As etiquetas olham também o texto da abertura, e a pizzaria segue a mesma regra:** com "Delivery ou salão na Vila Mariana" no texto e "Forno a lenha · Vila Mariana" no sobretítulo, a etiqueta "Vila Mariana, São Paulo" repetia o bairro pela terceira vez. O atendimento (delivery, retirada) continua nas etiquetas.
- **A IA não fala do Google nos títulos e nos textos:** a galeria de uma clínica se chamava "O consultório no Google Maps" (cada foto do Google já traz o crédito).
- **O ciclo de qualidade sabe o que falta para 10:** com tudo em 9, o corretor só recebia "suba a média para 9,5", sem saber o quê (as evidências das notas 9 são o que está bom). Agora o avaliador diz, em cada critério com 9, o que falta para 10, e o corretor segue isso sem mexer nos pontos fortes. Vale também para o robô, nos sites de verdade.

A segunda clínica da terceira rodada (8,8, menor 8) trouxe estas:
- **No celular, a foto ao lado do título saiu da escolha:** foi a terceira avaliação a ver "a foto estreita ao lado de um título espremido". Ficam a foto no alto e o texto antes da foto (o preferido). Os sites que já têm o arranjo continuam com ele.
- **A abertura editorial no computador:** com o quadro dos horários, o título fica na primeira coluna e o quadro no alto da segunda, ao lado dele. Antes, havia um vazio à direita do título, acima do quadro, e a foto começava quase fora da primeira tela (agora começa uns 50 px mais alto).
- **Os cabeçalhos das seções num ritmo só:** o número pequeno com o fio em todas as seções e larguras. Os dois ritmos (um por fundo), feitos na segunda rodada, pareciam alternar "sem critério". A linha do tempo e as dúvidas em colunas deixaram de centralizar o cabeçalho (só a direção de títulos centralizados centraliza todos), e a galeria larga ficou na largura das outras seções.
- **A faixa de convite longe do fim:** perto do final, a página terminava com três convites seguidos (a faixa, a localização com o botão e o final). Com menos de 3 seções até o final, a faixa vai para o meio da página, sem encostar no convite; numa página curta, colada no convite, ela sai (o convite continua).
- **Os acentos no lugar:** todo texto da página sai na forma composta. Um acento separado da letra, que às vezes vem da IA ou da ficha do Google, ficava fora do lugar em algumas fontes (o avaliador viu "o circunflexo de 'convênio'" deslocado). Os sites de antes não mudam (as travas continuam iguais).
- **A IA que cria o site:** nada de processo ou ordem de atendimento que a ficha não diz ("sempre começamos pela avaliação e só então...", com um botão de agendar a limpeza logo ao lado) e o mesmo diferencial no máximo uma vez ("organizado" aparecia três vezes), sem a mesma palavra em frases vizinhas ("hora marcada" e logo depois "o horário escolhido na hora").

A terceira clínica da terceira rodada (8,8, menor 8) trouxe estas (a foto ao lado do título e os numerais grandes que ela também apontou já tinham saído):
- **A data do painel no formato brasileiro nas capturas:** a conferência já abria o navegador com `--lang=pt-BR`, mas no Linux o formato dos campos de data vem do idioma do processo (`LANG`). O navegador da conferência agora sobe também com o idioma do processo em português: o campo mostrava 12/10/2026 para 10 de dezembro (para quem abre no Brasil, o site sempre mostrou certo).
- **O arco no tablet em duas colunas**, como no computador: o arco em pé ao lado do texto. Empilhado, ele era "um arco pequeno acima do texto, com um grande círculo decorativo vazio". Até 959 px, sem o círculo decorativo.
- **"Primeira consulta da criança" só quando a ficha confirma o atendimento infantil** (o Google marca "Bom para crianças", um tratamento infantil da ficha ou o nome e a categoria falam de criança). Antes, a identidade visual "familiar" bastava, e a avaliação viu um atendimento que a ficha não confirma.
- **"Para cada momento" longe dos tratamentos e das dúvidas:** duas listas só de texto seguidas deixavam o começo da página repetitivo. Os cartões dos momentos ficaram sem número (são situações, não passos).
- **O menu do celular com respiro abaixo do cabeçalho:** a lista começava sem contar a faixa da demonstração em cima do cabeçalho, e o primeiro item ficava colado no logo.
- **O script de avaliação:** cada empresa fictícia tem as próprias avaliações de clientes. Com as mesmas em todas, a IA tirava o mesmo conceito para todas, e a avaliação via um site repetir o anterior.

**Na quarta rodada** (a versão com o tom da abertura e o que falta para 10), a primeira clínica ficou com 9,2 e menor 9, e o avaliador disse o que faltava para 10 em cada critério. Viraram estas correções:
- **Comercial:** o quadro dos próximos horários da abertura mostra os horários da avaliação (30 minutos), e quem clica num deles chega ao agendamento com ela escolhida. A conferência, porém, percorria o agendamento com outro atendimento (mais longo), e a captura mostrava ocupados os horários que o quadro oferecia. Agora a conferência agenda o mesmo atendimento do quadro, como quem clica nele.
- **Animações:** os blocos aparecem em média em 136 ms depois de entrar na tela no celular lento (eram 299 ms; o avaliador pedia menos de 200). A revelação começa um pouco antes de o bloco entrar na tela, e a transição ficou mais curta nos sites novos. O script comum dos sites mudou (os sites de antes também revelam um pouco antes, com o mesmo desenho), e as travas do `site.js` e dos .zip de 4 sites de antes foram regravadas.
- **Identidade:** os botões secundários no tom claro da própria marca, e não mais num cinza frio.
- **Celular:** o rótulo da abertura cabe numa linha em 360 px.
- **Impacto, no tablet:** o quadro dos horários fica deitado na largura toda, com os horários à direita (em pé, ele deixava a metade direita da abertura vazia).
- **Personalização:** os tratamentos, serviços e sabores de verdade (da ficha) ficam em destaque, na cor da marca, diante dos de exemplo, e na odontologia vêm antes deles.
- **Fluidez:** com a seção do agendamento na página, a faixa de convite fica na outra metade da página, longe dela (eram dois blocos de convite parecidos na segunda metade). Sem lugar assim, a faixa sai: a seção do agendamento e o final já convidam.
- **Textos (a IA que cria o site):** a lista de uma seção não repete o que o parágrafo dela já disse (o estacionamento no parágrafo e de novo como facilidade), e a mesma expressão ("dia a dia") aparece uma vez só.

**A última clínica da terceira rodada** ficou com 8,7 e menor 8. Ela foi avaliada antes das correções acima. O menu do celular já estava corrigido; o resto virou estas correções (só nos sites novos, com as peças 3):
- **Impacto e celular (a abertura em colagem):** no celular, as três fotos ficavam no alto e empurravam o título para o meio da tela, e os créditos das duas fotos menores apareciam cortados ("Google Maps · Fot..."). Agora vêm antes o rótulo, o título, o texto e os botões, e a colagem vem depois, quadrada, com as fotos menores do tamanho certo para o crédito inteiro, em duas linhas. No tablet, o texto e a colagem ficam lado a lado, como no computador. No computador, a colagem fica no alto da coluna dela, e as três fotos e o quadro dos horários cabem na primeira tela.
- **Fluidez (o agendamento):** no desenho em destaque sem os próximos horários (que nos sites novos ficam só na abertura), todo o conteúdo ficava na metade esquerda. Agora os passos ficam num quadro ao lado do texto e dos botões.
- **Fluidez (a localização):** sem a foto da fachada, o cartão do mapa ocupava dois terços ou a largura toda, numa caixa alta, só com o endereço e o botão "Ver mapa". Agora ele é uma faixa baixa, com o bairro e a cidade de um lado e o botão do outro. O endereço inteiro já está ao lado: eram três vezes o mesmo endereço na seção. No desenho em cartão, os horários vão para baixo do mapa, como no dividido.
- **Fluidez ("Para cada momento"):** os quatro cartões levavam para destinos já oferecidos. Agora nenhum link sobe para uma seção que já passou, e o agendamento aparece uma vez só: com o botão da seção, nenhum cartão leva a ele. O agendamento da urgência ou da consulta infantil, quando a clínica tem esse atendimento, fica.
- **Textos:** a IA repetia em cinco seções a mesma frase sobre a primeira consulta ("examina, mostra as opções e responde às dúvidas"), que o cartão do receio já explica. Agora ela sabe disso e escreve isso uma vez só. O título do agendamento falava do exame e do plano, mas a seção mostra os passos para marcar. Agora o título do sistema é "Marque em três passos", e a conferência tira os títulos da IA que falam da consulta por dentro. A conferência também tira os títulos de seção com dois-pontos ou longos demais ("Dente incomodando, receio ou agenda apertada: começar na Buriti").

**A barbearia da quarta rodada** ficou com 9,1 e menor 8. Viraram estas correções:
- **Textos:** o avaliador viu "Ficticia", sem acento, no agendamento e no rodapé. O texto da página está certo: o nome e o endereço vêm da ficha, com os acentos dela. Mas em letra pequena o acento do "í" some na captura comprimida. O avaliador agora sabe disso e só desconta o acento que falta também nos textos.
- **Comercial:** os agendamentos que a conferência faz nos testes ("Teste da Conferência") apareciam na agenda das capturas do painel. Agora o painel é aberto numa janela limpa, só com os dados fictícios da demonstração, e os testes usam um nome comum.
- **Identidade:** nas seções na cor da marca, o botão secundário tinha um fundo claro por baixo do texto (de 3,3 a 3,8:1 sobre o terracota). Agora ele fica só com o contorno, e os cartões dessas seções também ficam sem o fundo mais claro: o texto tem o contraste do texto da seção, que a paleta garante (só nos sites novos).
- **Celular:** no painel, a faixa das abas se apaga num degradê na borda direita, mostrando que ela rola de lado ("Profissionais" aparecia cortado como "Pr...").
- **Fluidez:** a equipe em cartões deitados com 3 pessoas fica em três colunas no computador (eram 2 + 1, com a vaga vazia ao lado da terceira).
- **Animações:** a revelação mais rápida da quarta rodada já atende (136 ms).
- **Impacto (a abertura editorial no computador):** a foto começava em 617 px e só aparecia uma faixa no pé da primeira tela. Com o quadro ao lado do título, o título ficou um pouco menor (também o longo) e com menos espaço antes da foto: ela começa em 496 px e ocupa quase metade da primeira tela em 1440 × 900.

**A pizzaria da quarta rodada** ficou com 8,7 e menor 8. A colagem do celular (as fotos miúdas, com os créditos cortados e o título no meio da tela) e o menu do celular já estão corrigidos acima. O resto virou estas correções (só nos sites novos, menos a conferência):
- **Textos:** depois dos dois-pontos, a frase continua em minúscula ("Retirada no local: peça antes e retire"). A IA cita os sabores em no máximo 2 seções e não repete o pagamento nem as formas de receber, que o sistema já mostra.
- **Fluidez:** com o pedido online, a seção do pedido já mostra os passos e as etapas, e o "como pedir" sai (o passo a passo aparecia duas vezes). A faixa do pedido fica longe da seção do pedido (a regra da quarta rodada) e sem o "aberto agora": o horário só aparece no cartão de localização.
- **Celular e animações (as abas do cardápio):** a troca de aba é curta, só na opacidade, e os itens do painel não passam pela revelação da rolagem (apareciam borrados e desbotados). A conferência toca nas abas com a faixa delas logo abaixo do cabeçalho fixo, como quem usa (o título da aba ficava embaixo do cabeçalho na captura).
- **Comercial:** as capturas do painel de pedidos esperam o aviso da etapa sair da tela (ele cobria o primeiro pedido).
- **A colagem no computador:** o texto e as fotos alinhados pelo alto (com o texto curto, ele ficava solto no meio da abertura).

**A última clínica da quarta rodada** ficou com 8,8 e menor 8. O arco no tablet, o agendamento e o mapa com vazio, a coluna de texto igual à do site anterior e a revelação lenta já estão corrigidos acima. O resto virou estas correções (só nos sites novos):
- **Textos:** o nome mudava de gênero ("Primeira vez no Aroeira?" e "Na Aroeira, a consulta começa"). Quando a página mistura os dois, o nome sem o tipo fica com o artigo do tipo ("no Aroeira", de "o Consultório"). O cartão do receio dizia que o paciente "entende cada etapa antes de qualquer procedimento", o que a ficha não diz; agora diz o que o site deixa fazer: contar o que preocupa ao agendar. A IA não descreve nem promete como a consulta acontece, e a descrição de um item não começa repetindo o nome dele ("Clareamento — Clareamento dos dentes").
- **Fluidez:** números grandes só onde há ordem (os passos): os diferenciais e a equipe em placas ficam sem o número (quase toda seção repetia a lista com números grandes).
- **Impacto, no celular:** o arco depois dos botões fica na largura do texto e quadrado, um arco de verdade com a foto (era uma cúpula baixa e pequena, solta embaixo dos botões).
- **Identidade:** os botões do agendamento e do painel com a forma dos do site (eram cápsulas no agendamento e retos no site).
- **Celular:** "Como chegar" numa linha e o Google Maps e o Waze lado a lado embaixo; o resumo da barra do agendamento em até duas linhas ("Primeiro profissi...").
- **Comercial:** nas dúvidas, o "Agendar avaliação" ao lado do "Chamar no WhatsApp".
- **Identidade (a pizzaria, para 10):** os créditos das fotos do Google na fonte do texto do site, com o selo, o tamanho e o fundo de sempre (pareciam de outro sistema).

**Na quinta rodada**, a primeira clínica subiu para 9,3 (menor 9), com as animações em 10. O avaliador disse o que faltava para 10 nos outros critérios, e cada ponto virou uma correção (só nos sites novos):
- **Impacto:** a peça dos serviços da casa ficou discreta, numa linha de links embaixo dos botões ("Agende direto: Limpeza → Clareamento →"), no tom da abertura. O quadro competia com o botão principal.
- **Identidade:** a faixa final sem o círculo fino e o ponto soltos.
- **Celular:** as fileiras que rolam de lado (os filtros e as abas dos tratamentos e do cardápio) se apagam num degradê na borda direita, mostrando que continuam.
- **Textos:** a seção do agendamento sem o texto que repetia o passo da confirmação. A IA escreve cada resposta das dúvidas só sobre o assunto dela (a do convênio repetia as formas de pagamento).
- **Fluidez:** a faixa de convite do meio com outro fundo que o da faixa final de cor (pareciam o mesmo bloco repetido).
- **Comercial:** em "Para cada momento", cada cartão tem o link dele ("Ver horários", "Ver dúvidas comuns", "Ver os tratamentos" e "Agendar"), e a seção fica sem o botão a mais. A página de agendamento fica sem o horário de funcionamento no rodapé: ele aparece só no cartão de localização do site.
- **Personalização:** a IA escreve o final com o ângulo desta empresa, com um fato da ficha, e nunca uma frase que serviria para qualquer uma ("aquela consulta adiada já tem lugar na agenda").
- **Personalização (a peça da abertura):** o quadro "Próximos horários" ao lado do texto da abertura repetia o do site anterior. O avaliador pediu uma peça própria, com os serviços da casa e o agendar de cada um, e a última clínica da terceira rodada já tinha apontado a mesma coluna de texto em sites seguidos. Agora, nos sites novos de odontologia e barbearia, essa peça alterna entre os próximos horários e os serviços da casa: "Agende direto", com 2 ou 3 serviços de verdade da ficha (nunca os de exemplo), cada um com o link que abre o agendamento já com ele escolhido. Vale a menos usada nos sites recentes, como o tom. Sem 2 serviços de verdade que se agendam, ficam os horários. A ficha da empresa mostra a peça em **Direção criativa**.

**Para ver as notas da IA antes de publicar uma mudança no motor:** `node scripts/avaliar-com-ia.js --sim` monta clínicas fictícias, uma depois da outra, pelo mesmo caminho do robô, com a direção da IA, a conferência, a comparação e o ciclo de qualidade com o avaliador e o corretor. Depois mostra a nota de cada uma, os critérios abaixo de 9 com o motivo e o custo.
- Gasta créditos da IA, com limite próprio: `--limite 20` (US$), `--n 4` clínicas e `--rodadas 3`. Com `--nicho barbearia`, `--nicho pizzaria` ou `--nicho misto` (uma clínica, uma barbearia e uma pizzaria, em sequência), avalia também os outros nichos. Nos critérios com 9, mostra o que falta para 10. A chave vem da variável `CHAVE_IA_GBL` (ou `ANTHROPIC_API_KEY`). Numa sessão do Claude Code na nuvem, use `CHAVE_IA_GBL` nas variáveis do ambiente: a `ANTHROPIC_API_KEY` é a do próprio Claude Code e não chega às sessões.
- Tudo fica numa pasta temporária: nada encosta nos dados do sistema, nenhuma mensagem é enviada e o Google não é chamado.

**Na ficha da empresa**, em **Direção criativa**: o conceito, por que combina, a paleta, as fontes, a primeira dobra, a ordem das seções e **Mais parecido com: X (N%)**.

**Parecido demais mesmo assim:** o site aparece em **Aprovar** com o aviso e **nunca sai sozinho** pelo envio automático, só com a sua aprovação.

**Quando a resposta da IA não serve** (pedido recusado, resposta fora do formato ou cortada): o site sai com a primeira direção da lista curta e os textos padrão, sem gastar outra chamada. Sem crédito, sem chave ou no limite de gasto, nada é montado, como antes.

**Continua valendo:**
- nada inventado: serviços, tratamentos, preços, credenciais, resultados ou depoimentos;
- nada de avaliação;
- nenhuma foto de outra empresa;
- na odontologia, as imagens do banco sempre com o selo "Imagem ilustrativa".

**Em cada nicho:**
- **Odontologia:** o agendamento ao longo da página com os próximos horários (só na demonstração), os tratamentos com **Conhecer**, a equipe com o CRO e a versão oficial.
- **Barbearia:** o agendamento, o painel do dono, a equipe e a mensagem com os 2 links.
- **Pizzaria:**
  - o cardápio: sabores da ficha ou marcados como "exemplo", sem preço no site, cada um com o **Pedir**;
  - o pedido online (veja [Pizzarias](#pizzarias-pedidos-online-e-painel-de-pedidos)): os convites levam ao cardápio com o carrinho, e a seção do pedido mostra os passos e as etapas que o cliente acompanha. Se a ficha diz que a pizzaria não entrega, o site e a finalização não falam em entrega (nem em retirada, quando ela também não faz);
  - os horários e a localização;
  - sem fotos boas, a primeira dobra é tipográfica (não há banco de imagens de pizzaria).

**Sites já feitos:** continuam iguais, com o mesmo link e a mesma página. Com o robô ligado, ele refaz com a direção criativa os sites feitos antes que estão em **Aprovar**:
- só os não aprovados, não enviados e sem mensagem editada por você;
- um por vez, **no máximo 5 por dia** (e no máximo metade do limite de sites do dia);
- com cópia de segurança, que volta se der errado;
- o link continua o mesmo.

A aba **Aprovar** mostra quantos esperam. Cada site refeito custa um site inteiro.

**Sites que ficaram com 8:** com o robô ligado, ele também refaz, uma vez cada, os sites do motor novo que ficaram com menor nota 8 na revisão de antes desta correção:
- só os que estão em **Aprovar**, não aprovados, não enviados e sem mensagem editada por você;
- na mesma cota do dia (os dois "refazer" somam no máximo 5 por dia), depois dos sites feitos antes do motor novo;
- fica a versão nova só se for melhor: 9 em tudo, menor nota maior ou a mesma menor nota com média maior. Senão, o site anterior volta (com a mensagem e as fotos), e o histórico explica;
- com **Aprovar antes** ligado, nada sai sem você aprovar.

A aba **Aprovar** mostra "N sites com nota 8 esperando a correção nova".

## Barbearias: agendamento online e painel do dono

Nos sites de **barbearia**, o botão principal **Agendar horário** abre a página de agendamento do próprio site, e não o WhatsApp. O mesmo vale para os botões do menu, do final, da barra fixa do celular e o **Agendar** de cada serviço. O WhatsApp fica para dúvidas.

Muda o seguinte no site:
- a seção do formulário vira **Agende online**, com os próximos horários livres: tocar num horário já abre o agendamento nele;
- os serviços mostram ícone, duração e valor (na demonstração, "de exemplo" e "a definir") e o botão **Agendar**, que já abre o agendamento com o serviço escolhido;
- entra a **Equipe**, com os profissionais de exemplo (marcados) e "Agendar com…";
- a galeria não repete fotos (nem a do topo e a do "Sobre") e separa **Cortes** e **Ambiente** quando dá;
- o painel do dono **não aparece no site**: ele é o segundo link da mensagem.

As barbearias que já têm site ganham o visual novo sozinhas, sem gastar IA, porque a página é montada na hora. Para ganhar também o título curto e a identidade escolhida pela IA, clique em **Refazer site**.

**Mensagem com 2 links.** A IA escreve a mensagem da barbearia no formato do modelo da GBL, com os dois links, cada um na sua linha. O do site vem primeiro, para a prévia do WhatsApp mostrar o site.
- 💈 **Site e agendamento:** o endereço do site.
- 📅 **Painel de gerenciamento:** o endereço do site com `/painel` no fim.

Na aba **Aprovar** aparecem os dois links e os botões **Abrir site** e **Abrir painel**.
- **Editar:** os dois links precisam continuar na mensagem, cada um numa linha.
- **Aberturas:** a ficha mostra quantas vezes a empresa abriu o site e, à parte, o painel. Você abrindo, com login, não conta.
- **Mensagens antigas:** as barbearias que já tinham mensagem de 1 link voltam para Aprovar com a mensagem nova, de 2 links. A antiga não sai mais.

**Os 2 links da mensagem são a demonstração.** Servem para o dono da barbearia experimentar; a versão de verdade é a **versão oficial** (mais abaixo), ligada quando a barbearia fecha com a GBL.
- **Nada é reservado nem enviado:** o que a pessoa faz no agendamento e no painel fica só no navegador dela, separado por empresa. Nenhum dado digitado sai do aparelho, e nada é gravado no servidor.
- **Exemplos marcados:** os profissionais e os agendamentos de exemplo são fictícios e vêm marcados como tal, sem fotos de pessoas.
- **Preços:** o cliente não vê preço inventado; o agendamento mostra "Valor definido pela barbearia". O faturamento do painel usa valores fictícios, marcados. Se o dono digitar um preço no painel, ele aparece no agendamento.
- **Separada da oficial:** a demonstração e a versão oficial usam endereços, arquivos e chaves do navegador diferentes. Uma nunca mexe nos dados da outra.

**Páginas** (o endereço do site e mais):

| Página | O que tem |
|---|---|
| `/agendar` | **Agendamento em 7 etapas:** serviço, profissional, data, horário, dados, revisão e confirmação com código.<br>**Depois de agendar:** consultar, remarcar, cancelar e adicionar à agenda (arquivo .ics ou Google Agenda). |
| `/painel` | **Início:** os números do dia e da semana.<br>**Agenda:** por dia, semana e mês, com filtros. Dá para criar, remarcar, cancelar, bloquear horário, concluir e marcar falta.<br>**Cadastros:** clientes, profissionais (horários, almoço, folgas e férias), serviços (duração, preço e combos) e funcionamento (horários, intervalo entre atendimentos, antecedência, limite de dias, política de cancelamento, feriados e datas especiais).<br>**Botões:** "Ver como cliente" e "Restaurar exemplo". |

**Horários livres:** um motor só (`src/agenda/motor.js`) calcula os horários do agendamento e do painel.
- **Respeita:**
  - o horário da barbearia e o de cada profissional;
  - almoço, folgas, férias e bloqueios;
  - feriados, inclusive a Sexta-feira Santa;
  - antecedência mínima, limite de dias e intervalo entre atendimentos.
- **Nunca encaixa** dois atendimentos ao mesmo tempo com o mesmo profissional, e confere tudo de novo na hora de confirmar.
- **Fuso:** vem do estado da barbearia.

**Visual:** cada barbearia ganha uma identidade própria, escolhida pela IA, e preto com dourado não é o padrão.
- **Identidades:** luxo (escuro sofisticado), contemporânea (clara), clássica, urbana e minimalista. Cada uma muda letras, cores, botões, a lista de serviços, a galeria e as animações.
- **Topo:** foto em tela cheia, recortada, editorial, em mosaico ou, sem foto boa, o monograma da barbearia. O título é curto (até 36 letras).
- **Paletas:** além das gerais, 2 só para barbearia: couro com creme e verde inglês com latão.
- **Movimento:** animações suaves; com "reduzir movimento" ligado no aparelho, tudo fica parado.

### Versão oficial (quando a barbearia fecha)

Agendamento de verdade, gravado no servidor, e painel com senha para o dono. Usa o mesmo Railway e os mesmos arquivos de hoje, sem serviço novo.

**Ativar.** Na ficha da barbearia, quadro **Versão oficial**, clique em **Ativar versão oficial**.
- **Precisa de:** site novo da barbearia, endereço público do sistema (`PREVIA_URL` ou o domínio do Railway) e o **volume do Railway**. Sem o volume, o botão fica desligado: os agendamentos sumiriam a cada publicação.
- **Aparece uma vez só:** a senha inicial do dono (12 caracteres, com botão copiar) e os 2 links:
  - agendamento: `https://<endereço>/s/<código>/agendar`
  - painel do dono: `https://<endereço>/s/<código>/painel`
- **Senha perdida:** **Gerar nova senha** no mesmo quadro. A senha antiga para de valer e todos os aparelhos saem do painel.

**O que o dono faz** (o painel mostra a lista "Para abrir a agenda"):
1. Entra no painel com a senha e troca por uma dele, em **Senha** (10 caracteres ou mais).
2. Em **Serviços**, confere cada serviço: eles vêm do site **desligados e "a revisar"**. Ao salvar com a duração e o preço certos, o serviço liga. Sem preço, o cliente vê "Valor definido pela barbearia".
3. Em **Profissionais**, cadastra quem atende (pelo menos um) e, se quiser, o horário, as folgas e as férias de cada um.
4. Em **Funcionamento**, confere e salva o horário da barbearia e as regras: antecedência, até quantos dias, prazo para cancelar e se o cliente pode cancelar ou remarcar pelo site.
5. Clica em **Abrir agenda para clientes**. Antes disso, quem abre o agendamento vê "em preparação"; só o dono, logado, consegue testar.

**O agendamento oficial** tem as mesmas 7 etapas da demonstração, sem os avisos de exemplo.
- **Confirmação de verdade:** só aparece depois que o servidor confere o horário e grava o agendamento.
- **Sem horário duplicado:** se duas pessoas pedem o mesmo horário ao mesmo tempo, só uma consegue. A outra volta para Horário com "acabou de ser ocupado".
- **Internet que cai:** a tela não confirma e oferece **Tentar de novo**, que devolve o mesmo agendamento, sem marcar duas vezes.
- **Limites:** o mesmo WhatsApp não fica em dois horários ao mesmo tempo e tem no máximo 4 agendamentos futuros.
- **Depois de agendar:** com o código e o WhatsApp, o cliente consulta, remarca e cancela em **Meus agendamentos**, de qualquer aparelho, dentro das regras da barbearia.
- **Sem mensagem automática:** o sistema não envia WhatsApp nem e-mail ao cliente. Quando o dono cancela ou marca pelo painel, o próprio painel lembra que é ele quem avisa o cliente, se precisar.
- **Privacidade:** a página pública não mostra nome, telefone nem código de ninguém. Há uma página de privacidade (`/s/<código>/privacidade`), e o dono pode excluir os dados de um cliente pelo painel (o histórico fica sem nome).

**O painel oficial** tem tudo o que o da demonstração tem, com os dados reais e sem nada fictício. Ele se atualiza sozinho a cada 30 segundos e avisa quando chega um agendamento novo pelo site.

**O que a GBL faz** no quadro **Versão oficial**:
- **Agenda:** abrir ou fechar para clientes, suspender ou reativar a conta, gerar nova senha.
- **Site:** informar o endereço do site do cliente, para onde o link `/s/<código>` leva.
- **Painel:** a GBL, logada no sistema, também entra no painel do dono, com a faixa "Acesso da GBL". Cada entrada da GBL fica no histórico da conta.
- **Apagar:** empresa com versão oficial não pode ser apagada.
- **Exportar .zip:** com a versão oficial, os botões **Agendar** do site levam ao agendamento de verdade, e os serviços, a equipe e os preços vêm do painel do dono. Sem ela, o .zip continua com o formulário do WhatsApp.

**Onde ficam os dados:** no volume, em `DATA_DIR/barbearias/<código>/`.
- `conta.json`: situação da conta, agenda aberta ou fechada, senha (guardada cifrada, com scrypt), endereço do site e histórico.
- `agenda.json`: serviços, profissionais, horários e agendamentos.
- **Cópias de segurança:**
  - `agenda.anterior.json`: a versão de antes da última mudança;
  - `copias/agenda-AAAA-MM-DD.json`: uma por dia, guardadas por 14 dias.
- **Gravação segura:** cada mudança é gravada inteira ou não é gravada. Se a gravação falhar, nada é confirmado ao cliente nem ao dono.
- **Arquivo danificado:** o agendamento e o painel saem do ar (nada é apagado) e o quadro mostra **Restaurar a cópia de segurança**. Volta a versão de antes da última mudança ou, sem ela, a cópia do dia. Se a cópia estiver incompleta, a agenda fica fechada para clientes até o dono conferir.

**Segurança:**
- **Sessão:** o dono fica conectado por 30 dias no aparelho. Trocar a senha desconecta os outros aparelhos.
- **Pedidos:** os que mudam alguma coisa só são aceitos se vierem do próprio site. Login, agendamento e consulta têm limite de tentativas por endereço de internet.
- **Registros (logs):** não guardam nome nem telefone de cliente.

## Odontologia: site, agendamento de consultas e painel do consultório

Nos sites de **odontologia**, o botão principal **Agendar avaliação** abre o agendamento de consultas do próprio site, e não o WhatsApp. O mesmo vale para o menu, a barra fixa do celular e o **Agendar** de cada tratamento. O WhatsApp fica para dúvidas.

**Visual:** cada consultório ganha uma das **7 identidades**, escolhida pela IA pelo perfil dele: estética sofisticada, moderna, familiar e acolhedora, especializada, multidisciplinar, alto padrão e infantil.
- **Cada identidade tem direção de arte própria:** letras, cores, desenho das seções, transições entre elas e a vitrine de tratamentos. Mesmo dentro da identidade, cada clínica tem a sua composição do topo (arco, forma orgânica, dividida, editorial, mosaico ou tela cheia), o lado da foto, a ordem das seções e as fotos. Paleta e cor da marca continuam vindo da IA.
- **Topo sempre com foto:** a melhor foto da própria clínica, quando a IA aprova uma. Sem ela, uma **imagem ilustrativa** do banco do sistema (veja abaixo). Sobre a foto fica um cartão com os próximos horários livres, marcado "exemplo" (cada horário abre o agendamento já nele), e o botão **Agendar avaliação** em destaque. No celular, a foto vem primeiro e o botão aparece sem rolar a tela.
- **Tratamentos em vitrine:** foto, ícone e categorias clicáveis (com 5 tratamentos ou mais, em 2 grupos ou mais). Cada cartão tem **Conhecer** (o que é, quando procurar e como começa, sempre pela avaliação) e **Agendar**, que abre o agendamento com o tratamento já escolhido. O texto educativo vem de uma biblioteca revisada, não da IA. Só os tratamentos citados no perfil do Google ou nas avaliações aparecem como do consultório; os outros levam a etiqueta "exemplo".
- **Clínica:** fotos reais (do Google, na demonstração) ao lado dos fatos verdadeiros: bairro, agendamento online e, quando informados, acessibilidade e estacionamento. A galeria **Estrutura** só aparece com 3 fotos reais ou mais.
- **"Para cada momento":** situações comuns (dor, receio de dentista, dúvidas, rotina corrida e, em infantil e familiar, a primeira consulta da criança) e como começar. É orientação, nunca promessa.
- **Profissional, sem círculo de iniciais:** sem foto, um bloco com o nome em letra grande e um ornamento; com retrato autorizado (só no site oficial), o retrato. Nunca uma foto de banco no lugar do dentista, nem frase atribuída, anos de experiência, títulos ou "especialista".
- **Textos:** títulos próprios de cada clínica (com o bairro, a cidade ou o nome do dentista), em tom acolhedor. Título com frase pronta, como "transforme seu sorriso" ou "atendimento humanizado", volta para a IA refazer.
- **Localização:** um mapa ilustrado no lugar do retângulo vazio. O mapa do Google só carrega quando a pessoa toca em **Ver mapa**.
- **Sem avaliações, notas ou depoimentos.** A conferência do projeto recusa promessas ("sem dor", "garantido", "o melhor"), "antes e depois", preço, "grátis" e textos que exploram a insegurança do paciente.
- **Movimento:** o título do topo entra palavra por palavra, as fotos se revelam ao rolar, há um parallax leve no computador e os botões e cartões reagem ao toque. Com "reduzir movimento" ligado no aparelho, tudo fica parado e visível.
- **Computador:** o conteúdo ocupa até 1280 px de largura (1400 px nas telas grandes), com textos maiores.

### Padrão premium: estrutura própria, conferência e padrão de qualidade

**Cada clínica com a sua estrutura.** A IA monta a estrutura de cada site pela análise da clínica (público, tratamentos, posicionamento, fotos e se é uma dentista ou uma clínica). Ela escolhe a ordem das seções e o desenho de cada uma num catálogo:
- **abertura:** dividida, arco, orgânica, editorial, mosaico ou tela cheia;
- **tratamentos:** lista, cartões, destaque, **abas** (as áreas, como Prevenção e Estética, com uma foto no painel) ou **carrossel** (cartões altos com foto; no celular, o próximo aparece pela metade);
- **clínica:** foto ao lado, **faixa** (foto de ponta a ponta com o texto num cartão) ou **manifesto** (o texto em letra grande e os diferenciais numerados);
- **"Para cada momento":** cartões ou **lista**;
- **final:** foto, **dividido** (com os próximos horários) ou **cartão**;
- **faixa de agendamento** no meio da página, quando os botões de agendar ficariam longe.

O sistema confere cada escolha:
- o conteúdo precisa comportar o desenho (abas pedem 5 tratamentos ou mais em 2 áreas; o carrossel, 4 ou mais);
- o padrão mínimo: foto a cada duas seções, fundos alternados e nunca duas seções de cartões seguidas;
- a estrutura não pode repetir a dos últimos 8 sites de odontologia.

O histórico do site mostra o que a IA pediu, o que ficou e o motivo de cada troca. Sem JavaScript, abas e carrossel mostram tudo em sequência; com "reduzir movimento", tudo fica parado.

**Conferência automática antes de Aprovar.** Além das capturas e da nota, o navegador mede:
- espaço vazio, inclusive nas laterais;
- trecho longo sem foto;
- a distância entre os botões de agendar e o botão na primeira dobra;
- foto esticada;
- título com uma palavra partida (quebrada em duas linhas ou passando da coluna): limita a nota do celular ou da fluidez a 8 até ser corrigido;
- texto pequeno e acessibilidade.

O que é de estrutura o sistema corrige sozinho e confere de novo, sem gastar IA ("Estrutura ajustada pelas medições", no histórico). Depois, a revisão da IA vê a página inteira legível, no computador e no celular.

**Padrão de qualidade (Ortoclin).** A revisão de cada site novo de odontologia compara o acabamento com um site de referência. Compara o acabamento, não o layout: a estrutura de cada clínica continua própria.
- **Na primeira vez, sozinho:** o sistema marca o site de odontologia mais recente com "Ortoclin" no nome. O site precisa estar no ar: ele é conferido de novo no navegador, e uma cópia das capturas e das medições fica guardada, mesmo depois que o site vencer.
- **Para trocar:** na ficha de outro site de odontologia, **Usar como padrão de qualidade**. Na ficha do padrão, **Tirar padrão**. A aba **Aprovar** mostra o padrão atual, ou avisa quando ainda não há (e por quê).
- **Abaixo do padrão** em qualquer critério, a nota fica abaixo de 9: o site aparece em Aprovar com o aviso e nunca sai sozinho pelo envio automático.
- **Limites das medições:** se ajustam ao padrão, nunca mais exigentes que ele.
- **Custo:** as capturas do padrão ficam em cache por 1 hora. Normalmente, US$ 0,03 a 0,05 a mais por site.

**Sites de odontologia do modelo anterior.** Com o padrão guardado e o robô ligado, ele refaz com o padrão novo, um por vez e dentro do limite de sites por dia, os sites de odontologia do modelo anterior que aparecem em **Aprovar**: não aprovados, não enviados e sem mensagem editada por você.
- O link continua o mesmo, e a mensagem é reescrita com ele (como no **Refazer site**).
- **Antes, ele guarda uma cópia.** O site anterior volta, e o histórico explica, quando a montagem falha, quando a IA não monta o projeto, quando o site novo sai com erro ou quando o sistema reinicia no meio. Nesses casos, ele não tenta de novo.
- Sem crédito, sem chave ou no limite do dia, o site anterior fica e o robô tenta de novo depois.
- **Não mudam:** os aprovados, os enviados e o padrão. Para refazer um deles, clique em **Refazer site**.
- Enquanto não houver padrão, a aba Aprovar mostra quantos esperam. Com o envio automático sem aprovação, esses sites esperam ser refeitos antes de sair.

### Imagens ilustrativas (banco do sistema)

Sem foto boa da clínica, o site usa o **banco de imagens ilustrativas** que já vem no sistema: 37 fotos do Pexels (uso comercial liberado, sem custo), escolhidas e conferidas uma a uma, em `src/site/ilustrativas/odontologia/`. Nenhuma visita ao site chama o Pexels.

**Nos sites novos, com as fotos reais** (veja [Fotos reais nos sites](#fotos-reais-nos-sites)), o banco não entra: sem foto boa da clínica, os momentos e os tratamentos ficam só com tipografia. O robô refaz as demonstrações ainda não enviadas que usam o banco. As regras abaixo valem para os sites feitos antes:
- **Sempre com o selo "Imagem ilustrativa"** no canto da foto. O rodapé avisa: "Imagens ilustrativas: banco Pexels. Elas não mostram o consultório, a equipe nem resultados de tratamento."
- **Onde nunca aparecem:** no lugar do dentista ou da equipe, na galeria **Estrutura** e como resultado de tratamento. Os cartões de estética (clareamento, lentes, facetas) só mostram objetos, como a escala de cor. Quando a empresa tem o nome de um dentista, nenhuma ilustrativa mostra um profissional, para ninguém achar que é ele.
- **Ficaram de fora na escolha:** antes e depois, boca aberta de perto, procedimento, marca e texto na foto.
- **Cada clínica tem as suas:** a mesma prévia mostra sempre as mesmas fotos, e clínicas da mesma identidade recebem fotos diferentes.
- **No .zip** vão só as fotos que a página usa (`assets/ilustrativas/`), e o LEIA-ME traz a licença e o crédito de cada uma.
- **Para trocar ou acrescentar fotos** (quem mantém o sistema): `scripts/ilustrativas-odontologia.js`, com a lista `scripts/ilustrativas-odontologia.lista.json`. O `test/ilustrativas.js` confere o catálogo e as regras.

**Mensagem com 2 links**, no mesmo formato da barbearia:
- 🦷 **Site e agendamento:** o endereço do site.
- 📅 **Painel de gerenciamento:** o endereço do site com `/painel` no fim.

As mensagens antigas de odontologia voltam para **Aprovar** com a mensagem nova.

**Agendamento de consultas** (`/agendar`): 6 etapas, ou 5 quando só um dentista atende.
1. **Atendimento:** cada um mostra a duração e o selo **Confirmação na hora** ou **O consultório confirma**.
2. **Profissional:** só aparece quando mais de um faz o atendimento.
3. **Data e horário** na mesma tela.
4. **Seus dados:** só nome e WhatsApp. Sem campo de observação e sem nenhuma informação de saúde.
5. **Revisão**, com "Alterar" em cada item.
6. **Confirmação:**
   - na hora: **"Seu agendamento foi confirmado!"**, com o código e o arquivo para a agenda do celular;
   - pelo consultório: **"Solicitação recebida. Aguardando confirmação do consultório."**, com o código para acompanhar. O pedido já segura o horário.

Em **Meus agendamentos**, o paciente vê "Aguardando confirmação", "Confirmado" ou que o consultório não pôde confirmar.

**Painel do consultório** (`/painel`, separado do site):
- **Início:** os números do dia e as **Solicitações**, para confirmar ou recusar.
- **Agenda:** dia, semana e mês; bloquear horários, remarcar e cancelar.
- **Cadastros:** pacientes, profissionais (com o CRO de cada um), atendimentos (duração e tipo de confirmação de cada um) e funcionamento.
- **Sem preços nem faturamento.**
- **Aviso ao paciente:** depois de confirmar ou recusar, **Avisar pelo WhatsApp** abre a mensagem pronta, e quem envia é o consultório. O sistema não manda mensagem sozinho.

**Os 2 links da mensagem são a demonstração:** atendimentos, profissionais e pacientes de exemplo, todos marcados. Nada é reservado nem enviado: o que a pessoa faz fica só no aparelho dela, e o aviso pelo WhatsApp é simulado.

### Versão oficial (quando o consultório fecha)

Funciona como a das barbearias: o mesmo quadro **Versão oficial** na ficha, a senha do dono, a sessão, a gravação segura, as cópias de segurança e os limites. O que muda:
- **Para ativar:** o nome do **responsável técnico** e o **CRO** (ex.: `SP 12345`; o sistema grava `CRO-SP 12345`). Especialidades registradas, formação e um texto aprovado pelo consultório são opcionais. O servidor confere os textos com as mesmas regras do site: sem promessa, "especialista" só no campo das especialidades e sem link.
- **Começa sem nada inventado:** os atendimentos do site entram desligados e "a revisar", sem profissionais. O horário do Google só entra quando existe.
- **O que o consultório faz** no painel:
  1. em **Atendimentos**, confere a duração e o **tipo de confirmação** de cada um;
  2. em **Profissionais**, cadastra quem atende, com o CRO de cada um, se quiser;
  3. em **Funcionamento**, confere o horário;
  4. clica em **Abrir agenda para pacientes**.
- **Pedidos:** o atendimento que o consultório confirma grava como "Aguardando confirmação", já segurando o horário. Confirmar e recusar ficam no **Início** do painel. O motivo da recusa fica só no histórico do consultório; o paciente vê apenas que o consultório não pôde confirmar.
- **A tela de confirmação segue o pedido:** se o consultório recusa ou cancela depois, o paciente que volta a ela vê "O consultório não pôde confirmar este horário" ou "Este agendamento foi cancelado", com **Escolher outro horário** (e sem os botões de agenda do celular).
- **Sem horário duplicado:** como na barbearia, 20 pedidos ao mesmo tempo para o mesmo horário confirmam só 1, nos dois tipos de confirmação. O pedido que aguarda conta no limite de 4 agendamentos futuros por WhatsApp.
- **CRO no site:** o responsável técnico e o CRO aparecem no rodapé, na página de privacidade, na seção do profissional e na equipe.
- **Exportar .zip:** só sai com o CRO preenchido. Os botões **Agendar** levam ao agendamento de verdade, e só os atendimentos ativos aparecem.
- **Onde ficam os dados:** `DATA_DIR/consultorios/<código>/`, com os mesmos arquivos das barbearias. A pasta das barbearias não muda, e a sessão de um consultório não abre outro.

### Fotos autorizadas pelo consultório (site oficial)

Quando o consultório fecha e manda fotos, envie pela ficha, no quadro **Versão oficial**, bloco **Fotos autorizadas pelo consultório**:
1. **Tipo:** **foto do consultório** (recepção, sala de atendimento, equipamentos, fachada ou ambiente; até 9) ou **retrato** do responsável técnico ou de um profissional da agenda (um por pessoa; o novo substitui o antigo).
2. **Descrição da foto**, se quiser (é o que o leitor de tela lê).
3. **Arquivo:** JPEG ou PNG, até 12 MB, com pelo menos 600 px no lado menor. A prévia aparece antes do envio. Foto do iPhone em HEIC não é aceita: peça em JPEG (Ajustes › Câmera › Formatos › "Mais compatível").
4. **Marque a autorização:** "O consultório autorizou o uso desta foto no site oficial, e as pessoas que aparecem nela também autorizaram." Sem ela, o envio é recusado. A data fica registrada na ficha e no histórico.
5. Clique em **Enviar foto** e **exporte o .zip de novo**.

- **Onde aparecem (só no site oficial, nunca na demonstração), sem o selo de ilustrativa:**
  - no topo, o retrato do dentista do nome ou uma foto do consultório na horizontal;
  - fotos do consultório na seção da clínica, na galeria **Estrutura** e na faixa final;
  - o retrato do responsável técnico no bloco dele;
  - os retratos dos profissionais na equipe, que só aparece com a agenda aberta para pacientes. Quem ainda não tem retrato ganha um painel com as iniciais.
- **Retrato fora do site:** se o profissional sai da agenda ou o responsável técnico muda de nome, a ficha mostra "Fora do site" e o retrato não entra no .zip.
- **Proteção:** o servidor regrava a foto em 3 tamanhos, com a rotação corrigida e sem os dados da câmera (EXIF e localização GPS). Os arquivos ficam em `DATA_DIR/consultorios/<código>/fotos/` (pasta 700, arquivos 600). As miniaturas da ficha só abrem com login, e nada da foto vai para os registros (logs).
- **O .zip** leva só as fotos usadas, e o LEIA-ME registra quantas são, a data da autorização e como remover.
- **Remover:** o botão **Remover** de cada foto apaga os arquivos e registra no histórico. Exporte o .zip de novo para o site ficar sem ela.
- **Recusas:** sem a autorização; arquivo que não é JPEG nem PNG de verdade (inclusive HEIC); acima de 12 MB; menor que 600 px ou acima de 25 megapixels; PNG com transparência; e a 10ª foto do consultório.

## Pizzarias: pedidos online e painel de pedidos

Nos sites novos de **pizzaria** (a marca dos pedidos no DNA), o botão principal **Fazer meu pedido** abre o cardápio do pedido online, e não o WhatsApp. O mesmo vale para os convites ao longo da página, a barra do celular e o **Pedir** de cada sabor do cardápio do site. O WhatsApp fica para dúvidas.

Muda o seguinte no site:
- a seção do pedido vira **Pedido online**: os passos (escolher no cardápio, montar do seu jeito, entrega ou retirada) e, ao lado, as etapas que o cliente acompanha pelo código (marcadas como exemplo);
- os textos que mandavam pedir pelo WhatsApp (da IA ou do projeto padrão) viram os do pedido online; os de dúvidas no WhatsApp ficam;
- o site não mostra preço (os preços de exemplo ficam no cardápio do pedido, marcados);
- o painel de pedidos **não aparece no site**: ele é o segundo link da mensagem.

**Páginas** (o endereço do site e mais):

| Página | O que tem |
|---|---|
| `/cardapio` | **Cardápio:** busca, categorias (combos, pizzas salgadas e doces, bebidas...), "a partir de" em cada item, "Aberto agora" ou quando abre, as formas de receber, a taxa e o pedido mínimo.<br>**Montar a pizza:** tamanho (fatias e quantos sabores), meio a meio (até 2 ou 3 sabores, com a regra de cobrança à vista), massa, borda recheada, adicionais, ingredientes que dá para tirar, observação e quantidade, com o preço na hora.<br>**Carrinho:** ao lado no computador; no celular, a barra fixa embaixo abre o carrinho. Quantidade, editar, remover, cupom, subtotal e total. Fica guardado no aparelho por 3 dias. |
| `/finalizar` | **4 etapas:** como receber (entrega com o endereço e o bairro atendido, retirada ou comer no local, só o que a ficha diz), seus dados (nome e WhatsApp), pagamento (na entrega, na retirada ou no local; troco para o dinheiro) e revisão, com "Alterar" em cada item. |
| `/acompanhar` | **O pedido feito:** número, código para acompanhar, as etapas (recebido, confirmado, em preparação, saiu para entrega ou pronto, entregue), os itens e as contas. A tela muda sozinha quando a pizzaria avança no painel. Dá para cancelar enquanto a pizzaria não confirmou.<br>**Meus pedidos:** os deste aparelho e a consulta pelo código e pelo WhatsApp. |
| `/painel` | **Início:** os números do dia, os novos pedidos (confirmar ou recusar) e os em andamento.<br>**Pedidos:** em aberto (novos, em preparação, prontos e a caminho), concluídos e cancelados; a próxima etapa, detalhes, pagamento recebido, cancelar com motivo e a mensagem pronta para avisar o cliente.<br>**Cadastros:** cardápio (produtos, preços por tamanho, ingredientes, disponível ou não, categorias), tamanhos e opções (massas, bordas, adicionais e a cobrança pelo sabor mais caro ou pela média), combos e cupons, entrega e pagamento (bairros e taxas, pedido mínimo, entrega grátis, formas de pagamento, confirmação manual ou automática e o tempo médio, que só aparece se preenchido) e horários, com **Pausar pedidos**.<br>**Vendas:** 7 ou 30 dias, com o previsto, o confirmado e o recebido separados, o ticket médio e os mais pedidos. |

**As regras do preço** ficam num motor só (`src/pedidos/motor.js`), o mesmo da tela e do envio:
- a pizza de mais de um sabor custa o do sabor mais caro (o padrão) ou a média dos sabores, como a pizzaria escolher no painel;
- a borda tem preço por tamanho; a massa e os adicionais somam; o combo tem preço fechado e só a borda e os adicionais somam;
- o sabor que não é feito no tamanho, o indisponível, sabores demais e o ingrediente que não sai são recusados;
- a taxa vem do bairro (só os atendidos), com a entrega grátis acima de um valor e o pedido mínimo da entrega;
- o cupom confere o mínimo dele, e o de entrega grátis só vale na entrega;
- **no envio, tudo é calculado de novo**: o total que a tela mostrou não vale;
- nenhum pagamento é aprovado pelo site: o pagamento fica "a receber" até a pizzaria marcar que recebeu.

**Os 2 links da mensagem são a demonstração.** Servem para o dono da pizzaria experimentar:
- **Nada é enviado nem cobrado:** o pedido, o carrinho e o painel ficam só no navegador de quem abre, separados por pizzaria. Nenhum dado digitado sai do aparelho.
- **Exemplos marcados:** os preços, os tamanhos, as bordas, os adicionais, o combo, os cupons, as taxas e os pedidos do painel são fictícios e vêm marcados. Os sabores citados pela pizzaria aparecem sem a etiqueta "exemplo".
- **Da ficha:** entrega, retirada e salão (o que o Google diz), o horário (sem horário no Google, um de exemplo, marcado) e o pagamento (cartões e só dinheiro; Pix e dinheiro entram de exemplo). Os bairros da entrega são o da pizzaria e outros da mesma cidade que o sistema conhece (de outras empresas buscadas no Google): nenhum bairro inventado.
- **A qualquer hora:** a demonstração deixa testar o pedido com a pizzaria fechada (a versão oficial não deixa).
- **Fotos dos sabores:** só uma foto autorizada pela pizzaria, quando a análise da IA viu o sabor com clareza (o nome do sabor nos itens vistos com confiança alta). Sem isso, o sabor fica com o ícone: nunca a foto de outro sabor, e nunca uma foto do Google (a IA não vê as fotos do Google).

**Mensagem com 2 links**, no mesmo formato da barbearia:
- 🍕 **Site e pedidos online:** o endereço do site.
- 📋 **Painel de pedidos:** o endereço do site com `/painel` no fim.
- A conferência recusa a mensagem que diz que o cliente pede pelo WhatsApp.

**Na conferência e na avaliação:** o navegador faz um pedido completo como um cliente (a pizza meio a meio com borda, uma bebida, o carrinho, a finalização e o acompanhamento com o código) e abre o painel (o pedido chega, é confirmado e avança, e as abas abrem), no celular e no computador. São testes essenciais: um que falha é erro técnico. As capturas do cardápio, da pizza montada, do carrinho, da revisão, do pedido feito e do painel vão para a avaliação.

**As pizzarias feitas antes:** continuam com o formulário do WhatsApp (a página é a mesma). Uma vez, ao iniciar, as do motor novo que ainda não foram enviadas, sem a sua aprovação e sem mensagem editada por você ganham os pedidos online e voltam para o robô de qualidade: ele avalia cada uma de novo, com o pedido testado no navegador, na cota do dia. Até lá, o site não sai sozinho, e a mensagem de 1 link dá lugar à de 2 links. A correção da metodologia nova também põe os pedidos online nas pizzarias que ela corrige.

**A pizzaria só de salão** (quando a análise da IA escolhe a reserva de mesa como a ação principal) continua com a reserva pelo formulário do WhatsApp: sem o cardápio do pedido, sem o painel de pedidos e com a mensagem de 1 link. A mudança das pizzarias feitas antes também não mexe nela.

**Site oficial (.zip):** por enquanto, a pizzaria exportada continua com o pedido pelo formulário do WhatsApp. A versão oficial dos pedidos (gravados no servidor, com o painel com senha) ainda não existe; o motor dos pedidos já roda no servidor e confere tudo de novo no envio, pronto para ela.

## Dicas de busca

- Cada busca do Google traz no máximo 60 empresas. Em cidades grandes, acrescente bairros: `Centro, Joinville`, `América, Joinville`...
- Para buscar num estado inteiro, escolha o estado e o tamanho mínimo das cidades e clique em **Adicionar as cidades do estado**. Também dá para escrever só a sigla (`SC`) numa linha.
- "São Paulo" sozinho é a **cidade**. Para o estado, use `SP`.

## Fotos e avaliações no site do cliente

As fotos e avaliações vêm do Google Maps e pertencem a quem as publicou. Use-as para **conhecer a empresa e montar a prévia**. O site não mostra avaliações. No site final, use fotos que o próprio cliente enviar (ou que ele autorize): veja [Fotos da empresa (autorizadas)](#fotos-da-empresa-autorizadas) e, no site oficial do consultório, **Fotos autorizadas pelo consultório**.

## Fotos do Google ao vivo

As regras do Google Maps Platform só permitem guardar o **Place ID** de cada empresa. As fotos, os nomes das fotos e os créditos não podem ficar guardados, e nada pode ser feito a partir delas (nem pela IA). Por isso:

- **Nos sites de demonstração**, as fotos do Google aparecem **ao vivo**: a cada visita, o sistema pede a lista de fotos ao Google (consulta sem custo) e o navegador de quem abre vai direto à foto no Google. Nada fica guardado no servidor, e a chave do Google nunca sai dele.
- **Cada foto leva o crédito**: "Google Maps", quem publicou (com o link do perfil) e o link para denunciar a foto. O crédito fica num selo por cima da foto, num canto livre da parte que aparece (longe de textos, botões e outras fotos), sem mudar o desenho da página. Em foto estreita, o selo quebra em duas linhas; em foto pequena, mostra "Google Maps" e um botão **+** que abre o crédito inteiro, com os links (Esc ou um toque fora fecha). Na foto ampliada, ele aparece na legenda.
- **A IA não vê as fotos do Google.** O lugar de cada foto no site vem só do tamanho e da orientação dela. O texto alternativo é neutro ("Foto 2 de <empresa>").
- **Fora do site:** as fotos do Google não vão no .zip do site, nos dados da empresa nem na miniatura do link no WhatsApp (a mensagem leva uma prévia do link feita pelo sistema, com o título e a descrição da página; a miniatura, só com a foto de abertura autorizada pela empresa).
- **Se a foto sumir do Google** (ou o Google estiver fora do ar), o site sai sem ela, sem imagem quebrada.
- **A conferência do sistema** (as capturas que vão para a IA avaliar) recebe blocos cinza no lugar das fotos do Google, sem pedir nada ao Google. Robôs (buscadores e leitores de link) não recebem as fotos.
- **Na ficha**, o botão **Ver fotos do Google (ao vivo)** mostra as fotos na hora, com o crédito.

**Limite e custo:** cada foto mostrada é cobrada pelo Google (*Place Photos*: cerca de US$ 7 por 1.000 fotos; as primeiras 1.000 do mês são grátis). O limite **Fotos do Google por dia** (em **Mensagens e IA**, padrão 300) segura o gasto em no máximo cerca de US$ 56 por mês. Quando o limite do dia acaba, os sites saem sem as fotos do Google até o dia seguinte (o desenho se ajusta, sem imagem quebrada). A conferência e os robôs não contam.

**Prévias já enviadas:** o link e o desenho continuam os mesmos. Mudam três coisas: as fotos chegam ao vivo, com o crédito; os textos alternativos que a IA tinha escrito olhando as fotos saem; e as capturas antigas da conferência saem da ficha (elas mostravam fotos do Google). Essa limpeza acontece uma vez só, ao iniciar depois da atualização.

**Recomendado:** no Google Cloud, em **Faturamento → Orçamentos e alertas**, um alerta de gasto na conta da chave.

## Fotos da empresa (autorizadas)

Fotos reais que a própria empresa autorizou, em todos os nichos: enviadas por você, pelo dono (por um link) ou importadas do Perfil da Empresa no Google, com a permissão do dono. Cada foto passa por uma análise técnica e pela IA e fica com um status. Os sites novos usam as fotos aprovadas, e o robô refaz os sites que ganham fotos novas (veja [Fotos reais nos sites](#fotos-reais-nos-sites)). As fotos do Google, que qualquer pessoa publica, não entram aqui (veja [Fotos do Google ao vivo](#fotos-do-google-ao-vivo)).

O bloco **Fotos autorizadas pelo consultório**, da odontologia, continua como está: ele vale para o site oficial do consultório (fotos e retratos).

### Na ficha da empresa

No bloco **Fotos da empresa (autorizadas)**:
1. Escolha as fotos: JPEG, PNG ou WebP, até 20 MB cada e até 40 por empresa.
2. Marque **"A empresa autorizou o uso destas fotos no site dela (demonstração e site oficial)."** Sem ela, o envio é recusado.
3. Se aparecem pessoas e elas autorizaram, marque também **"As pessoas que aparecem nas fotos autorizaram o uso da imagem delas no site."**
4. Clique em **Enviar fotos**. A análise leva alguns segundos por foto, e a lista se atualiza sozinha.

Cada foto mostra o status com o motivo, de onde veio, o que a IA viu, a nota de qualidade e os problemas. Você pode:
- mudar a **categoria**, a **função na página** e o **texto alternativo** (em branco, valem os da análise) e clicar em **Salvar**;
- **Aprovar**, **Recusar**, **Analisar de novo** ou **Remover** (apaga os arquivos).

Ao aprovar uma foto com pessoas que dá para reconhecer, o painel pergunta se elas autorizaram o uso da imagem; com crianças, se os responsáveis autorizaram. A resposta fica registrada na foto. Foto imprópria e, na odontologia, foto de paciente ou de resultado de tratamento não podem ser aprovadas.

**Status:**
- **Aprovada:** pronta para o site.
- **Revisar:** a análise pede o seu olhar. Os casos: pessoas reconhecíveis sem a autorização marcada, criança ou adolescente, qualidade a conferir (desfocada, escura ou com luz estourada), categoria desconhecida ou a IA sem resposta.
- **Recusada:** imprópria, com dados pessoais à mostra (documento, placa de veículo, tela com dados, receita), que não combina com o segmento ou de qualidade baixa; na odontologia, também a foto de paciente ou de resultado. Se a análise errou, você ainda pode aprovar, menos a imprópria e a de paciente.
- **Repetida:** quase igual a outra foto da empresa.

### O link para o dono mandar as fotos

Com o site de demonstração pronto, clique em **Criar link para o dono** e mande o link para ele (**Copiar link para o dono**).
- O dono abre no celular, escreve o nome, marca a autorização e envia as fotos. O texto da autorização fica registrado em cada foto, com a versão. Ele acompanha o status de cada uma na mesma página.
- O link vale 14 dias. **Trocar o link** faz o anterior parar na hora, e **Cancelar o link** também. As fotos já enviadas ficam.
- **Limites:** 10 envios a cada 10 minutos por conexão, 15 fotos por dia pelo link e 40 no total por empresa. A página fica fora do Google (noindex) e só aceita envios feitos por ela mesma.
- Foto em HEIC (iPhone) não é aceita, e a página mostra como mandar em JPEG.

### O que o sistema faz com cada foto

- **Confere** o formato pelo conteúdo do arquivo (JPEG, PNG ou WebP de verdade), o tamanho (até 20 MB) e as medidas (lado menor com 600 px ou mais, até 50 megapixels, sem animação).
- **Regrava** a foto girada do jeito certo e **sem os dados da câmera** (EXIF, localização GPS, aparelho e data):
  - WebP em 480, 800, 1200 e 1600 px, sem aumentar a foto (os sites usam o WebP com `srcset`);
  - um JPEG de 1200 px para a prévia do link e um de 768 px para a análise.
  - O arquivo original não fica guardado.
- **Mede** a nitidez, a luz, as cores, os lados calmos (onde um texto cabe) e a assinatura de fotos quase iguais.
- **A IA analisa** a foto (cerca de US$ 0,02 por foto, dentro do limite de gasto da IA no mês):
  - a categoria (fachada, ambiente interno, ambiente externo, equipe, produtos, serviços, equipamentos, estrutura, resultados ou identidade visual/logotipo);
  - a qualidade e os problemas, e se combina com o segmento;
  - as pessoas (rostos, se dá para reconhecer, crianças) e os dados pessoais à mostra;
  - o ponto de foco, o lado calmo para texto, o texto alternativo, o que se vê (com a confiança) e as cores do logotipo.
  - Cada foto ganha uma função na página (abertura, sobre, serviços, cardápio, equipe, estrutura, galeria, localização ou marca), que você pode trocar.
- **Privacidade:**
  - os arquivos ficam em `DATA_DIR/fotos-reais/<empresa>/` (pasta 700, arquivos 600);
  - as miniaturas só abrem com login (no painel) ou pelo link do dono (só as fotos que ele mandou);
  - nada da foto vai para os registros (logs);
  - excluir a empresa apaga as fotos dela.

### Importar do Perfil da Empresa no Google (opcional)

Quando estiver configurado, a página do link do dono ganha o botão **Importar do Perfil da Empresa no Google**. O dono entra com a conta Google dele e autoriza. O sistema:
- aceita só quem é proprietário ou administrador do perfil, e só o perfil com o mesmo Place ID da empresa (nunca uma empresa de nome parecido ou de outra cidade);
- importa só as fotos publicadas pela empresa, nunca as dos clientes: até 30 por vez, sem repetir as já importadas;
- usa o acesso só durante a importação: não guarda o acesso e cancela no fim. Fica só o registro da autorização.

Para ligar:
1. **Acesso à API:** peça o acesso no formulário de contato das APIs do Perfil da Empresa (*GBP API contact form*), na opção **Application for Basic API Access**.
   - O Google pede um perfil verificado e ativo há mais de 60 dias, um site da empresa desse perfil e o número do projeto do Google Cloud. Use um e-mail que seja proprietário ou administrador desse perfil.
   - A análise leva cerca de 14 dias. Para saber se foi aprovado, veja a cota da API no Google Cloud: com 0 pedidos por minuto, ainda não foi; com 300, foi.
2. **No Google Cloud**, depois da aprovação, ative no projeto: **My Business Account Management API**, **My Business Business Information API** e **Google My Business API** (a das fotos).
3. **Tela de consentimento OAuth:** tipo externo, com o escopo `https://www.googleapis.com/auth/business.manage`. Até o Google verificar o app, aparece o aviso "app não verificado" e só entram até 100 usuários de teste (cadastre o e-mail do dono em **Usuários de teste**).
4. **Credenciais → Criar credenciais → ID do cliente OAuth → Aplicativo da Web**, com o URI de redirecionamento autorizado `https://<endereço das prévias>/oauth/gbp/retorno` (o mesmo endereço dos links das prévias).
5. **Na Railway**, em **Variables**: `GBP_CLIENT_ID` e `GBP_CLIENT_SECRET`, do passo 4. Se o retorno usar outro endereço, crie também `GBP_REDIRECT_URI` com ele.

Sem essas variáveis, o botão não aparece, e nada muda.

## Fotos reais nos sites

Os sites novos dos 3 nichos do motor novo (odontologia, barbearia e pizzaria) mostram **só fotos da própria empresa**, cada uma no lugar certo e com um texto que combina com ela. Nada de foto de banco, foto gerada ou foto de outra empresa. Os sites feitos antes desta regra continuam como estão; os que ainda não foram enviados, o robô refaz (veja abaixo).

**De onde vêm as fotos, nesta ordem:**
1. **As fotos autorizadas** pela empresa e aprovadas (até 12). Elas chegam por 3 caminhos: enviadas por você na ficha, mandadas pelo dono pelo link ou importadas do Perfil da Empresa no Google (veja [Fotos da empresa (autorizadas)](#fotos-da-empresa-autorizadas)).
2. **As fotos do Google**, ao vivo e com o crédito (até 8), dentro das regras do Google (veja [Fotos do Google ao vivo](#fotos-do-google-ao-vivo)). Na odontologia, só as publicadas pela própria clínica. Se alguma autorizada veio do Perfil da Empresa, saem as do Google publicadas pela empresa, porque seriam as mesmas fotos.
- No máximo 14 fotos por site, sem fotos quase iguais e sem repetir a mesma foto em duas seções.

**Como o site usa as fotos:**
- **A IA vê só as autorizadas** (uma cópia pequena, sem os dados da câmera), com o que a análise viu em cada uma. Ela escreve só o que dá para ver na foto e o que está na ficha. As fotos do Google vão só como dados (tamanho e orientação).
- **A abertura** usa a melhor foto autorizada deitada (1000 px ou mais e nota 6 ou mais), com o texto por cima só no lado calmo da foto. Com foto do Google, a foto fica ao lado do texto, nunca por baixo dele. Sem foto boa, a abertura é só tipográfica: o título grande, as informações da empresa e os grafismos da direção, sem nada desenhado no lugar da foto.
- **Cada foto no seu lugar**, pela função que a análise deu (você pode trocar na ficha): a equipe no "sobre", os serviços nos cortes da barbearia, a estrutura no ambiente e a fachada na localização. O logotipo não entra na galeria: ele dá até 3 cores para o site, com o contraste conferido.
- **Odontologia:** sem imagens do banco. Os momentos e os tratamentos sem foto ficam só com tipografia (numerados quando são passos).
- **Localização:** a foto da fachada autorizada. Sem ela, o endereço e o botão do mapa.
- **Formato:** WebP em 480, 800 e 1200 px (`srcset`), com largura e altura. A foto da abertura carrega primeiro e as outras, quando aparecem na tela.
- **Prévia do link** (WhatsApp e redes sociais): a foto da abertura autorizada. Sem ela, a prévia sai sem imagem. A mensagem do WhatsApp leva a mesma foto como miniatura (192 px). Foto do Google nunca vai na prévia nem na miniatura.
- **Foto removida ou desaprovada** depois sai do site na hora, sem imagem quebrada.
- **A conferência** confere o crédito em cada foto do Google, nenhum texto por cima delas, nenhuma foto de banco e nenhuma repetida. Ela também passa pelo site uma vez sem as fotos do Google, para provar que o desenho se sustenta sem elas. A avaliação confere se cada texto combina com o que se vê na foto.

### A regra absoluta: só fotos reais, nada desenhado no lugar de foto

Nenhum site da GBL usa imagem ilustrativa, foto de banco, foto gerada, desenho (de dente, tesoura, pizza ou outro) ou foto de pessoa que não é da empresa. Onde falta foto, **nada fica no lugar dela**: a seção é redesenhada só com tipografia, cor, filetes e espaço. Ícones, só pequenos, em botões, menus e contatos.

**No motor (todos os sites novos dos 3 nichos):** a marca `reais` no DNA (vem com as fotos reais) tira da página:
- a ilustração da abertura tipográfica (a pizza, a tesoura e o dente desenhados): sem foto boa, a abertura é só tipografia;
- o quadro com as iniciais no lugar do retrato do profissional (a equipe vira cartões só de texto) e as iniciais gigantes atrás do cartão do dentista;
- o ícone no lugar da foto de um item (os cartões, o carrossel, o mosaico, as abas, a lista e a tabela de serviços, tratamentos e sabores), o ícone grande da janela "Conhecer" de cada tratamento e a coluna de foto vazia do "sobre" em colagem;
- nos passos, na linha do tempo e nos diferenciais, o número no lugar do ícone;
- no cardápio do pedido online, o ícone de pizza no lugar da foto do sabor: sem foto real do sabor, o item mostra o nome, a descrição, o preço e o botão;
- as instruções da IA e do avaliador falam a mesma coisa: com 3 fotos boas, use as 3 onde elas mais valem, e a abertura sem foto é tipográfica, sem desconto por isso.

**Na conferência (bloqueia a aprovação):** nas fotos reais, a conferência aponta como **erro** (o site não sai) qualquer desenho grande na página, a ilustração da abertura, o quadro com iniciais, o ícone no lugar de foto, a moldura de foto sem foto e o quadro que só mostra um ícone ou uma letra, no celular, no computador e na passada sem as fotos do Google. Continuam valendo as de antes: nenhuma imagem de banco, o crédito em cada foto do Google, nenhum texto por cima delas, nenhuma foto repetida e nenhuma quebrada.

**No envio automático:** só sai sozinho o site com as fotos reais e a marca `reais`. O site do motor de antes, o de imagens de banco e o de desenhos ficam para o robô refazer (ou para você), e o site novo cuja estrutura não monta fica com erro (o robô monta de novo), em vez de sair com a página de antes.

**Os sites feitos antes da regra:** uma vez, ao iniciar, todos os sites com as fotos reais ganham a marca (os desenhos saem da página, inclusive nos já enviados). Os que o robô ainda pode mandar (não enviados, sem a sua aprovação, sem mensagem editada) voltam para ele conferir e avaliar de novo antes de qualquer envio, e a ficha avisa. Os sites com imagens de banco continuam na fila do "refazer com as fotos reais" e não saem sozinhos.

**Página de agendamento:** as fotos do Google entram ao vivo, como no site: a que não está disponível no momento sai da página, em vez de virar um bloco cinza. (Num caso raro, a foto ainda pode virar um bloco cinza: quando o limite do dia acaba, ou o Google falha, entre a página abrir e a foto carregar.)

**O site oficial (.zip):**
- leva só as fotos autorizadas que a página usa, nos tamanhos que ela pede (`fotos/<id>-<largura>.webp`), já sem os dados da câmera e da localização, e nenhuma foto do Google;
- o `LEIA-ME` traz a seção **Fotos autorizadas pela empresa**, com cada foto: a função no site, o texto alternativo, por onde veio, quem autorizou e quando, a autorização das pessoas que aparecem e o texto da autorização;
- para tirar uma foto: **Remover** no bloco **Fotos da empresa** da ficha e exporte o .zip de novo;
- **publicar sem fotos:** um site novo sem nenhuma foto autorizada não exporta direto. O botão **Exportar (.zip)** pergunta antes: "Este site não tem nenhuma foto autorizada pela empresa. O site oficial sai sem fotos, porque as do Google não podem ir para outro site. Publicar sem fotos?". O .zip só sai com o seu OK.

**O robô que refaz com as fotos reais** (com o envio automático ligado): um site por vez, na mesma cota do dia dos outros "refazer" (até 5 por dia e no máximo metade do limite de sites do dia). Antes, ele guarda uma cópia do site, que volta se algo der errado, e o link continua o mesmo. A ordem:
1. **Fotos novas:** a empresa mandou fotos depois do site.
   - O robô espera 30 minutos sem foto nova (e nenhuma em análise), para refazer uma vez só, e refaz no máximo 1 vez por dia por site.
   - O site refeito volta para a sua aprovação: nenhuma mensagem sai antes dela.
   - Ele não refaz sozinho o site que você aprovou, o de mensagem editada por você nem o que está fora do robô. A ficha mostra as fotos fora do site, e **Refazer site** fica com você.
   - Site já enviado só é refeito com foto que o próprio dono mandou (pelo link ou pelo Perfil da Empresa), porque foi ele que pediu.
2. **Odontologia com imagens do banco:** as demonstrações feitas antes desta regra, ainda não enviadas.
3. **Os outros sites do motor novo** feitos antes desta regra, ainda não enviados.
- Em cada grupo, os da fila do robô vêm primeiro, depois os mais antigos. Nos grupos 2 e 3, cada site tem uma tentativa só: se não der, o site anterior continua.
- Os sites de antes do motor novo ficam com o "refazer com o motor novo", que já sai com as fotos reais.
- No modo automático, o site que espera ser refeito não sai sozinho antes disso.
- **Na ficha** (bloco **Fotos da empresa**): quantas fotos autorizadas e do Google o site usa, as fotos novas ainda fora do site, "na fila para refazer" (e por quê), a espera de 30 minutos, "site refeito com as fotos" (com "espera a sua aprovação") ou "não deu para refazer; o site anterior continua". **Na aba Aprovar:** quantos sites esperam.

**Custos:**
- **Fotos do Google:** cerca de US$ 7 por 1.000 fotos mostradas, e as primeiras 1.000 do mês são grátis. Com o limite de 300 por dia, no máximo cerca de US$ 56 por mês. Na prática, menos: só carregam as fotos que aparecem na tela. A lista de fotos, a conferência e os robôs não pagam.
- **Análise de cada foto autorizada:** cerca de US$ 0,02.
- **Montar ou refazer um site:** parecido com antes. A IA volta a ver fotos, agora só as autorizadas.

**O que você precisa configurar:**
- **A chave do Google** de sempre (`GOOGLE_PLACES_API_KEY`, na Railway), com a **Places API (New)** ativa: ela serve a busca de empresas e as fotos ao vivo (veja [Chave do Google](#chave-do-google-places-api)). Recomendado: um alerta de gasto na conta de cobrança do Google Cloud.
- **Opcional:** o Perfil da Empresa no Google (veja [Importar do Perfil da Empresa no Google](#importar-do-perfil-da-empresa-no-google-opcional)).
- Nada mais: as fotos autorizadas ficam na mesma pasta de dados (`DATA_DIR`) e usam a mesma IA.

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

O teste usa um Google, um WhatsApp e uma IA **simulados**: não precisa de internet, não gasta cota nem créditos e não envia mensagem de verdade.
- No teste do envio automático, o tempo corre 600 vezes mais rápido (1 hora = 6 segundos), para conferir os limites.
- O `test/site.js` confere a biblioteca dos sites:
  - o contraste de todas as paletas;
  - as regras do projeto da IA;
  - todas as aberturas e variantes;
  - o modo demonstração e a versão oficial;
  - a nota.
- O `test/pedidos.js` confere os pedidos online das pizzarias:
  - o motor: o preço de cada pizza (meio a meio pelo sabor mais caro e pela média, borda por tamanho, adicionais, ingredientes), o combo, as combinações recusadas, a taxa por bairro, o pedido mínimo, os cupons, o troco, o horário, o preço recalculado no envio, as etapas, o cancelamento e o pagamento;
  - os números do painel (previsto, confirmado e recebido separados), os cadastros e as permissões;
  - a demonstração (o cardápio do site, bairros só reais, entrega pela ficha, pedidos fictícios sem telefone), as páginas, as fotos dos sabores, o site com os pedidos online, a mensagem de 2 links e as pizzarias feitas antes.
- O `test/agenda.js` confere o agendamento das barbearias:
  - o motor de horários;
  - os dados de exemplo;
  - as páginas do agendamento e do painel;
  - que os outros nichos continuam iguais.
- O `test/agenda-oficial.js` confere a versão oficial com um servidor de verdade e uma pasta de dados temporária:
  - ativação e senha;
  - 20 pedidos ao mesmo tempo para o mesmo horário: só 1 confirma;
  - consultar, remarcar e cancelar;
  - limites e privacidade;
  - falha na gravação, arquivo danificado e cópias de segurança;
  - o .zip.
- O `test/odontologia.js` e o `test/odontologia-agenda.js` conferem o site de odontologia (as 7 identidades, as imagens ilustrativas sempre com o selo e longe da equipe e da estrutura, as fotos autorizadas só no oficial, as regras dos textos, nada de avaliação) e o agendamento e o painel da demonstração.
- O `test/ilustrativas.js` confere o banco de imagens ilustrativas: os arquivos do catálogo e seus limites de tamanho, as regras de onde cada foto pode aparecer e a escolha fixa por clínica e variada entre clínicas.
- O `test/odontologia-estrutura.js` e o `test/odontologia-modulos.js` conferem a estrutura própria da odontologia: cada módulo nas 7 identidades (demonstração e oficial), abas e carrossel sem JavaScript, as regras do montador, 50 clínicas com estruturas variadas, a mesma clínica dando sempre a mesma página e a correção automática pelas medições.
- O `test/odontologia-padrao.js` confere o padrão de qualidade: a régua e as capturas do padrão antes das do site na revisão (com cache), o pedido igual ao de sempre sem padrão e nos outros nichos, marcar e tirar com login, a cópia que sobrevive ao vencimento e a marcação automática (com um nome fictício).
- O `test/odontologia-refazer.js` confere o robô refazendo os sites do modelo anterior: quem é refeito e quem não é, um por vez, o limite do dia, a cópia que volta (falha, projeto padrão, site com erro e reinício no meio) e o modo automático.
- O `test/regressao.js` confere que o HTML dos outros nichos e o das prévias de odontologia do modelo anterior continuam idênticos.
- O `test/criativo-motor.js`, o `test/criativo-barbearia.js` e o `test/criativo-pizzaria.js` conferem a direção criativa nos 3 nichos:
  - a lista curta pelos dados da empresa, sem sorteio;
  - o plano, a correção automática e as fotos;
  - o estilo exclusivo e o que o conferidor tira;
  - a demonstração, a versão oficial e o .zip;
  - a IA simulada: resposta normal, recusada, fora do formato e cortada.
- O `test/criativo-semelhanca.js` confere a comparação com os sites anteriores e a correção do site parecido demais.
- O `test/criativo-composicao.js` confere também as peças revistas pela avaliação de verdade nos três nichos (a numeração em sequência, a abertura sem o horário de funcionamento, os próximos horários uma vez só, os títulos longos e o CSS só com a marca), a oferta sem foto nos itens (na criação, nos sites que ganharam a marca depois e nos feitos antes dela, nos três nichos), o que a segunda rodada apontou (os fundos alternados, a numeração com a clínica e o agendamento, as frases fixas revistas, a faixa diferente do agendamento, o pedido à IA e o CSS), e a composição da primeira dobra: as classes da primeira tela, a escolha sem sorteio e com menos repetição, o lado só com o título que cabe, seis clínicas seguidas com seis primeiras telas diferentes, as classes e o CSS só nos sites novos, a correção do site parecido demais (só a composição quando basta, a primeira dobra quando não), a correção do celular com a foto em pé e a mudança dos sites já montados (só os que o robô pode mandar, com a trava do envio, uma vez só).
- O `test/composicao-navegador.js` confere no navegador cada lado e cada arranjo, em 360, 390, 430, 768 e 1440 px: a foto e o botão na primeira tela, a ordem de cada arranjo, o título sem palavra partida, o crédito do Google inteiro, o tablet como era e a foto do lado escolhido no computador.
- O `test/criativo-refazer.js` confere o robô refazendo os sites feitos antes, nos 3 nichos.
- O `test/regressao-criativo.js` trava as páginas dos sites da direção criativa (clínicas, barbearias e pizzarias): a mesma empresa dá sempre a mesma página.
- A metodologia nova de qualidade (veja [Qualidade dos sites](#qualidade-dos-sites)):
  - o `test/qualidade-liberacao.js` confere o padrão: cada uma das 9 condições bloqueia sozinha, a média exata e os status;
  - o `test/qualidade-agentes.js` confere o avaliador (nota sem evidência não conta, os critérios medidos, sem a justificativa do criador) e o corretor (operações aceitas e recusadas, o resto do site idêntico);
  - o `test/qualidade-ciclo.js` confere o ciclo: a melhora até "Aprovado" com a confirmação, a regressão descartada, a nota empacada, os limites, os botões, as rotas e o robô;
  - o `test/robo-automatico.js` confere o envio automático só com site 100%: a reserva à frente (5 sites abaixo do padrão não travam o robô), o envio só do "Aprovado" com a avaliação confirmada, a segunda chance (quem entra, as lições, a outra direção, o melhor dos dois e os reinícios), os separados, a conferência do link sem IA, as novas tentativas das montagens que falharam, a espera das fotos do Google, o freio e o relatório;
  - o `test/qualidade-criador.js` confere as instruções do criador, a marca das peças revistas, a abertura tipográfica com ilustração e as peças revistas na calibração (as galerias da odontologia, a equipe em lista, o "sobre" com valores e em colagem, a linha do tempo, a panorâmica, o mosaico dos tratamentos, o convite dividido e a tabela sem botões), só nos sites novos e nos corrigidos.
- As fotos:
  - o `test/fotos-google.js` confere as fotos do Google ao vivo, com um Google simulado: os campos pedidos, o redirecionamento, a conferência sem custo, os robôs, o nome de foto vencido, o limite do dia, nada guardado no disco, o crédito, a CSP, o WhatsApp sem miniatura e a limpeza feita uma vez só;
  - o `test/fotos-reais.js` confere as fotos autorizadas: formatos e recusas (inclusive HEIC), limites, a foto regravada sem EXIF nem GPS, os tamanhos, a nitidez, as repetidas, as regras da análise (com a IA simulada), as permissões dos arquivos e a fila;
  - o `test/fotos-dono.js` confere a página do dono com um servidor de verdade: link vencido, trocado e cancelado, envio de outra origem, os limites, o noindex e as rotas do painel;
  - o `test/criativo-fotos.js` confere os sites com as fotos reais nos 3 nichos, em 6 casos (nenhuma foto, só do Google, só autorizadas, misturadas, muitas e poucas ou ruins): a escolha e a capa, nenhuma foto de banco, nenhum texto por cima de foto do Google, nenhuma foto repetida, o WebP com `srcset`, a prévia do link, as cores do logotipo com contraste, o .zip só com as autorizadas e o registro no LEIA-ME, o "publicar sem fotos", a miniatura do WhatsApp, a regra das fotos reais (nada desenhado no lugar de foto em nenhuma das páginas, a marca nos sites feitos antes, uma vez só, e a trava do envio automático) e, sem a marca, as páginas de sempre;
  - o `test/fotos-refazer.js` confere o robô que refaz com as fotos reais: quem espera e em que ordem, a cota dividida com os outros "refazer", a espera de 30 minutos e o limite de 1 vez por dia das fotos novas, o site já enviado só com foto do dono, a cópia que volta (falha, projeto padrão, site com erro e reinício no meio), o envio automático esperando a sua aprovação e os dados da ficha;
  - o `test/gbp.js` confere a importação do Perfil da Empresa com um Google simulado: o PKCE, nenhum acesso guardado, o Place ID diferente recusado, o papel sem permissão recusado, nunca as fotos dos clientes e o acesso cancelado no fim.
- O `test/consultorio-oficial.js` confere a versão oficial do consultório, também com um servidor de verdade:
  - ativação só com o responsável técnico e o CRO;
  - 20 pedidos ao mesmo tempo para o mesmo horário: só 1, nos dois tipos de confirmação;
  - o pedido que aguarda segura o horário e entra no limite por paciente;
  - a sessão de um consultório não abre outro;
  - o .zip exige o CRO;
  - a demonstração não grava nada no servidor;
  - as fotos autorizadas: as recusas, a rotação corrigida sem EXIF nem GPS, o .zip e o **Remover** apagando os arquivos.

Para testar o agendamento e o painel num navegador de verdade, no celular e no computador (usa o mesmo Chromium da conferência):
- barbearia: a demonstração (`test/agenda-navegador.js`) e a versão oficial (`test/oficial-navegador.js`: duas abas disputando o mesmo horário, internet caindo, login e painel do dono);
- odontologia: a demonstração (`test/odontologia-navegador.js`), os módulos da estrutura própria (`test/odontologia-modulos-navegador.js`: abas e carrossel com clique e teclado, fotos e selos, botão na primeira dobra, movimento reduzido, de 360 a 1440 px) e a versão oficial (`test/consultorio-navegador.js`: o paciente nos dois tipos de confirmação, o consultório confirma e recusa no painel e o paciente vê a resposta, a resposta que se perde no caminho, duas abas disputando o mesmo horário);
- a conferência completa dos sites (`test/qa-navegador.js`), com as medições da odontologia e a regra das fotos reais (a página só com texto e foto real passa; a ilustração, as iniciais, o ícone no lugar de foto, a moldura vazia e a letra num quadro são apontados);
- as evidências da conferência nova (`test/qualidade-navegador.js`: um site bom e um com defeitos de propósito, que perde nota na evidência certa) e o painel da metodologia nova (`test/qualidade-painel-navegador.js`: notas, rodadas, antes e depois, evidências, os botões, os separados, o relatório da qualidade, o freio e os sites corrigidos ou refeitos por dia, no computador e no celular);
- a direção criativa (`test/criativo-navegador.js`): cada cabeçalho e cada primeira dobra de 360 a 1920 px, a página inteira, o teclado, o movimento reduzido e o estilo exclusivo, nas clínicas, nas barbearias e nas pizzarias (o pedido pelo formulário, com entrega ou retirada);
- as fotos do Google ao vivo (`test/fotos-google-navegador.js`: as prévias dos 3 nichos com o crédito em 360 e 1440 px, sem deslocar o desenho, sem imagem quebrada e com o Google fora do ar) e as fotos autorizadas (`test/fotos-reais-navegador.js`: o bloco da ficha no computador e no celular e a página do dono no celular);
- os sites novos com as fotos reais (`test/fotos-sites-navegador.js`): 2 sites por nicho, um com a capa autorizada (o texto no lado calmo da foto) e outro com a capa do Google (a foto ao lado do texto), em 360 e 1440 px. Confere as autorizadas em WebP pela rota delas, o crédito em cada foto do Google, nenhum texto por cima delas, nenhuma foto repetida, nenhuma imagem de banco, a prévia do link, o movimento reduzido, a conferência com os blocos neutros e sem as fotos do Google, e a conferência completa num site de cada nicho. Com `LIGHTHOUSE=<caminho do cli.js do Lighthouse>`, mede também o Lighthouse no celular em cada site (meta: 90 ou mais); com `CAPTURAS=<pasta>`, guarda a primeira tela de cada site (390 e 1440 px);
- nos dois nichos, a mesma rotina com que a conferência dos sites percorre o agendamento;
- os pedidos online das pizzarias (`test/pedidos-navegador.js`): o pedido completo em 390 e 1440 px (com e sem entrega), o preço da tela igual ao do motor, o carrinho guardado ao recarregar, cupom, remover, a finalização com os erros de cada etapa, o acompanhamento mudando sozinho quando o painel avança (outra aba), o painel (confirmar, preparo, pagamento, indisponível, a média, bairro novo, pausar, vendas), sem rolagem lateral, sem erro no console e nenhum dado digitado saindo do aparelho.

```bash
npm run test:navegador
```

## Variáveis opcionais

| Variável | Para quê |
|---|---|
| `CHROMIUM_PATH` | Caminho do navegador que confere os sites. Não precisa: o sistema acha sozinho o Chromium do `Dockerfile`. |
| `PREVIA_URL` | Endereço público das prévias, com um domínio seu (ex.: `https://previa.seudominio.com.br`). Sem ela, no Railway, usa o endereço público dele. |
| `DATA_DIR` | Pasta dos dados (no Docker já é `/data`). |
| `SESSION_SECRET` | Segredo das sessões. Sem ele, o segredo é derivado da senha, e trocar a senha desconecta todo mundo. |
| `GBP_CLIENT_ID` e `GBP_CLIENT_SECRET` | Ligam a importação do Perfil da Empresa no Google (veja [Importar do Perfil da Empresa no Google](#importar-do-perfil-da-empresa-no-google-opcional)). |
| `GBP_REDIRECT_URI` | Endereço de retorno do login do Google, se não for `<endereço das prévias>/oauth/gbp/retorno`. |

População por município: IBGE, Censo 2022 (dados do pacote `municipios-br`, licença CC0 — domínio público; veja `src/data/LICENSE-municipios-br.txt`).

## Sites dos clientes

Cada site fica em `sites/<cliente>/`, com o próprio README. Primeiro: [`sites/vamos-sorrir`](sites/vamos-sorrir/README.md).
