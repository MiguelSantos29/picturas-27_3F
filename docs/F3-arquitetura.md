# F3 — Arquitetura

Como as três ferramentas da fase 3 se integraram no PictuRAS. Descreve **o que está feito**, a partir do repositório oficial (`main`, commit de partida `0523102`). Até ao commit `32d37e6`, o meu fork só acrescenta ficheiros em `docs/`: o código é igual ao oficial. Depois disso foram implementados, por esta ordem, a base comum, juntar vídeos, gerir áudio e converter formato.

"A base" é a aplicação nesse commit de partida, antes da fase 3. "Na base" diz como era; o resto descreve a versão atual.

Termos no glossário de [F3-modelos.md](F3-modelos.md); limites (L), erros e mensagens em [F3-contratos.md](F3-contratos.md). As referências a slides indicam o conjunto e a página, por exemplo "slide 8, p. 10". O que não tem slide é decisão ou leitura do código minha.

## Escolha das funcionalidades

As três vêm do PL2-G4, o meu grupo, e completam-se: preparar, tratar o som e entregar. O catálogo é o do Anexo A do enunciado.

| Funcionalidade | Interesse para os stakeholders | Origem | No catálogo |
| --- | --- | --- | --- |
| Juntar vídeos | O utilizador obtém um só vídeo a partir de vários, sem sair do PictuRAS | PL2-G4/UC-VID-012 | 6 equipas |
| Gerir áudio | O utilizador tira, troca ou aproveita o som, que a base não permite tratar | PL2-G4/UC-VID-002 (remover); substituir e extrair usam ideias do PL3-G5/UC-VID-007 | 3 equipas |
| Converter formato | O utilizador recebe um ficheiro que funciona no destino, com o tamanho que escolheu. O administrador evita recodificações desnecessárias | PL2-G4/UC-VID-011. O catálogo junta-lhe o PL2-G4/UC-VID-009 (redimensionar), que a base já faz | 8 equipas |

- **Porquê o PL2-G4.** Conheço os requisitos e as decisões. As ideias de outras equipas que foram aceites estão no fim de cada caso de uso.
- **Articulação.** As três entram na lista de ferramentas, depois dos efeitos da base, e aplicam-se ao lote inteiro. Podem usar-se juntas: juntar, pôr uma música no vídeo final e convertê-lo.
- **Tipos de ficheiro.** Juntar e gerir áudio são só para vídeo, porque uma imagem não tem duração nem som. Converter serve vídeos e imagens.

## 1. Riscos primeiro

A arquitetura parte dos riscos: identificar e ordenar, escolher técnicas, avaliar a redução (slide 8, p. 6). Cada risco é um cenário de falha que se pode testar (slide 8, p. 10). O esforço de desenho é proporcional ao risco (slide 8, p. 18).

Probabilidade e impacto são estimativas minhas: A alta, M média, B baixa. A ordem é a prioridade.

| ID | Cenário de falha | Prob. | Impacto | Técnica (slide 8, p. 16, salvo indicação) | Decisão | Requisito |
| --- | --- | --- | --- | --- | --- | --- |
| R1 | Um de três vídeos falha e o utilizador perde os outros resultados ou as operações | A | A | Modelo de domínio; modelo de estados (não vem no slide) | DA-02 | REQ-F3-COM-010, REQ-F3-COM-014 |
| R2 | Uma ferramenta não responde e o projeto fica bloqueado para sempre | A | A | Modelo de estados (não vem no slide); teste de fiabilidade | DA-02, DA-08 | REQ-F3-COM-036, REQ-F3-COM-042 |
| R12 | Um vídeo de telemóvel gravado ao alto, com a rotação guardada no ficheiro, sai com a imagem baralhada | A | A | Leitura do código (não vem no slide) e protótipo; teste TST-COM-51 | DA-01 | REQ-F3-COM-051 |
| R11 | Um utilizador sem acesso obtém o áudio ou outros dados de outra pessoa | A | A | Análise de segurança; leitura do código (não vem no slide) | DA-09 | REQ-F3-AUDIO-026 |
| R3 | O cancelamento coincide com o fim e o utilizador fica com o resultado e com a quota | M | A | Modelo de estados (não vem no slide) | DA-02 | REQ-F3-COM-008, REQ-F3-COM-038 |
| R4 | Ao juntar vídeos com fps ou som diferentes, o som e a imagem ficam com mais de 100 ms de diferença | M | A | Protótipo, medido com clarão e apito | DA-03, DA-04 | REQ-F3-MERGE-027, REQ-F3-MERGE-029 |
| R5 | Juntar 30 vídeos passa de 2 GB de memória e derruba o worker | M | A | Teste até ao ponto de rutura; protótipo | DA-03 | REQ-F3-MERGE-025 |
| R6 | O disco enche a meio de uma junção e falham também as outras execuções | M | A | Cálculo de carga (volume de dados) | DA-04 | REQ-F3-MERGE-026 |
| R7 | Um vídeo demora mais de 30 min, é entregue outra vez e nunca termina | M | A | Teste de fiabilidade | DA-08 | REQ-F3-COM-046 |
| R9 | Um vídeo cancelado continua a ocupar o worker e atrasa os seguintes | A | M | Protótipo | DA-07 | REQ-F3-COM-012, REQ-F3-COM-026 |
| R10 | Uma ferramenta nova altera o resultado de um projeto que não a usa | M | A | Testes de regressão (não vem no slide) | DA-01, DA-04 | REQ-F3-COM-030 |
| R8 | Um vídeo de 60 s demora mais de 6 min a converter para WebM | M | M | Cálculo de carga; protótipo | DA-01, DA-04 | REQ-F3-CONVERT-023 |

**R12.** Confirmado na base. O ffmpeg roda a imagem ao ler o vídeo, mas `Tools/video/video_processor.py` usava a largura e a altura sem rotação. Foi reproduzido uma vez, fora do repositório, com um vídeo de 2 s 1920×1080 com rotação de 90° e brilho: o resultado saiu em 1920×1080, com a imagem baralhada. O `projects` tinha a mesma falha ao ler a resolução em `projects/utils/video.js`. Subiu na lista porque acontecia sempre com estes vídeos e estragava o resultado. Está corrigido (REQ-F3-COM-051).

## 2. Vistas

A arquitetura documenta-se com vistas (slide 7, p. 29).

### 2.1 Componentes

**Para que serve:** mostra o que se acrescenta e o que muda.

![Componentes](diagramas/componentes.svg)

Os componentes novos vivem dentro de serviços existentes, exceto `convert_tool`. O `video_tool` tem um módulo por ferramenta (DA-01). O `projects` ganha dois módulos principais: o gestor de execuções (DA-02) e as regras das ferramentas (DA-10). O worker recebe cada tarefa da `video_queue` e chama os módulos de que ela precisa: efeitos, juntar, áudio e conversão. Os módulos não falam com a fila nem entre si. As respostas dos workers e o sinal de atividade voltam ao gestor de execuções pela `project_queue`.

No desenho, as setas que saem do `projects` valem para o serviço todo, mesmo quando partem de um só módulo. Por exemplo, as rotas também enviam as pré-visualizações para a fila e guardam os originais, e o gestor também usa o MongoDB e faz o débito no `users`. O `frontend` aparece a chamar o `nginx`, porque o seu código corre no browser; no deployment, é o `nginx` que serve as páginas.

| Componente | Onde fica | Estado |
| --- | --- | --- |
| Interface | `frontend/` | alterado |
| Rotas | `apiGateway/`, `projects/routes/projects.js`, `projects/utils/video.js` | alterado |
| Gestor de execuções | `projects/` (módulo novo e coleção `runs`) | novo |
| Regras das ferramentas | `projects/` (módulo novo) | novo |
| Quota | `users/routes/users.js` | alterado |
| Conjuntos | `users/routes/presets.js` | alterado |
| Armazenamento | `imageStorageService/` | alterado |
| Avisos | `wsGateway/index.js` | alterado |
| Fila | `rabbitMQ/`, `projects/utils/rabbit_mq.js` (confirma o envio) | alterado |
| Worker | `Tools/video/video.py`, `Tools/video/video_processor.py`, `Tools/video/subtitles.py` | alterado |
| Módulo juntar, módulo áudio, módulo conversão | `Tools/video/` (um ficheiro novo cada) | novo |
| Ferramentas de imagem | `Tools/utils/tool_msg.py`, comum a todas | alterado |
| Conversor de imagens | `Tools/convert/`, serviço `convert_tool` | novo |
| Configuração | `docker-compose.yaml`, `nginx/nginx.conf`, `.env.example` | alterado |

### 2.2 Deployment

**Para que serve:** mostra onde corre cada parte e o que cresce quando há mais vídeos.

![Deployment](diagramas/deployment.svg)

- Continua a ser uma máquina com Docker Compose. O `VIDEO_WORKERS` define as réplicas do `video_tool`, com 1 por omissão.
- Só o `nginx` (8080) aceita ligações de outras máquinas. Os outros portos publicados ficam em `127.0.0.1` e servem para depurar no próprio computador.
- As réplicas leem da mesma fila e cada uma trata um vídeo de cada vez.
- Todas partilham o volume `image_data`. Por isso, réplicas em várias máquinas exigiriam um disco partilhado em rede. Fica fora do âmbito.
- Para o desenho se ler, ficam de fora serviços da base sem alteração: `watermark_tool_ms`, `generative-mock` e `mongo-backup`.
- A cor diz respeito ao próprio serviço. A mudança dos portos está na nota e não muda a cor. As bases de dados também ficam como existentes, embora a do `projects` ganhe a coleção `runs`.
- As setas para o `rabbitmq` nos dois sentidos juntam o pedido e a resposta (`project_queue`).
- Cada réplica gasta processador e memória e, com legendas, carrega o seu modelo de voz. Por isso tem um limite de memória (L23). Os outros serviços não têm, porque o seu consumo não muda nesta fase.

## 3. Estilos

Um sistema tem normalmente um estilo dominante e pode usar outros a nível local (slide 11, p. 5). Na prática os estilos aparecem na forma *embodied*, que nem sempre cumpre todas as regras do estilo ideal (slide 11, p. 4).

### 3.1 O que já domina na base

| Estilo | Onde se vê | Slide |
| --- | --- | --- |
| Client-server e N-tier (dominante) | Browser → gateway → serviços → bases de dados | 11, p. 18 a 20 |
| Publish-subscribe (local) | O worker publica o progresso em `ws_queue`, sem saber quem o mostra | 11, p. 16 e 17 |

A fase 3 não muda o estilo dominante. O `ws_gateway` envia dados ao browser sem ele pedir, o que o slide 11, p. 4 descreve como uma forma *embodied* de client-server.

### 3.2 Estilo local de cada ferramenta

| Ferramenta | Estilo | Porque se adequa | O que se perde |
| --- | --- | --- | --- |
| Juntar | Map-reduce (slide 11, p. 6 e 23) | O trabalho divide-se por vídeo (map) e junta-se no fim (reduce). As réplicas trabalham em paralelo e uma falha repete só um vídeo | Ficheiros intermédios em disco; a junção espera pelo vídeo mais lento |
| Gerir áudio | Batch-sequential (slide 11, p. 12 e 13) | Os efeitos terminam e ficam em ficheiro antes de o som ser tratado. Cada etapa testa-se sozinha | Mais espera e mais escrita em disco do que em pipe-and-filter |
| Converter | Pipe-and-filter (slide 11, p. 10 e 11) | Descodificar, tratar e comprimir são filtros que trabalham fotograma a fotograma, sem guardar o vídeo todo em memória | Os filtros não partilham estado; se um falha a meio, recomeça-se tudo |

Os três adequam-se, com dois cuidados:
- **Map-reduce.** O slide fala de grandes volumes e de vários computadores. Aqui são poucos vídeos e uma só máquina. Aproveita-se a divisão do trabalho e a recuperação de falhas, não a escala.
- **Pipe-and-filter.** Vale quando se recodifica. Na cópia sem recodificar há um só passo, e a verificação final lê o ficheiro já completo, como em batch-sequential.

## 4. Padrões

Só entram padrões que resolvem um problema concreto.

| Padrão | Problema | Como se usa | Decisão | Slide |
| --- | --- | --- | --- | --- |
| Strategy | Três modos de áudio e três formatos com o mesmo caminho à volta | Cada modo e cada formato é uma peça com a mesma interface; o worker escolhe a peça | DA-05 | 10, p. 13 a 19 |
| Observer | Várias páginas querem saber o progresso da mesma execução | Já existe: o worker publica e as páginas abertas pelo utilizador recebem. Acrescentam-se a etapa e o fim da execução | DA-02 | 10, p. 21 e 22 |

- No Strategy aplicam-se dois princípios: separar o que varia (slide 10, p. 13) e programar para uma interface (slide 10, p. 15).
- O slide 10, p. 8 classifica Strategy como estrutural. Na literatura mais citada (Gamma et al.) é comportamental.
- O slide 10, p. 32 a 47 apresenta também Decorator. Não se usa: a lista ordenada de ferramentas já resolve o encadeamento.

## 5. Táticas

Uma tática é uma decisão de desenho que influencia um atributo de qualidade (slide 9, p. 5).

| Tática | Atributo | Como se usa | Requisito | Slide |
| --- | --- | --- | --- | --- |
| Exceptions | Disponibilidade | O worker transforma cada erro num código e responde sempre | REQ-F3-COM-028 | 9, p. 11 |
| Heartbeat | Disponibilidade | O worker envia ao `projects` um sinal no início de cada tentativa e, com o progresso, no máximo 1 por minuto. O sinal e as respostas das tarefas renovam o prazo; sem eles, a execução expira | REQ-F3-COM-036 | 9, p. 11 |
| Ping/echo | Disponibilidade | O Docker verifica a cada 10 s o sinal de vida que o processo do worker escreve num ficheiro (DA-07) | REQ-F3-COM-050 | 9, p. 11 |
| Process monitor | Disponibilidade | O Docker reinicia um serviço que caiu e a tarefa volta à fila. Há no máximo 2 tentativas | REQ-F3-COM-027 | 9, p. 13 |
| Transactions | Disponibilidade | O estado muda numa só atualização com condição, que impede colisões entre pedidos simultâneos. A devolução é outro pedido, ao `users`, que se pode repetir sem duplicar | REQ-F3-COM-038 | 9, p. 13 |
| Rollback | Disponibilidade | Os resultados só são publicados no fim; um cancelamento ou uma falha total deixa os anteriores | REQ-F3-COM-013 | 9, p. 14 |
| Introduce concurrency | Desempenho | Vários workers tratam vídeos diferentes | REQ-F3-COM-048 | 9, p. 22 |
| Increase computational efficiency | Desempenho | Copiar sem recodificar quando é possível | REQ-F3-AUDIO-024 | 9, p. 19 |
| Manage event rate | Desempenho | O progresso só é enviado quando sobe pelo menos 2%, como na base, ou ao fim de 3 s, para chegar ao browser em menos de 5 s | REQ-F3-COM-025 | 9, p. 21 |

O slide 9, p. 6 refere também táticas de modificabilidade, segurança, testabilidade e usabilidade, mas não as detalha. Nesses atributos as decisões são: configuração por variáveis (REQ-F3-COM-029), sessão comparada no `api_gateway`, partilha validada no `projects` e um só porto aberto para fora (REQ-F3-AUDIO-026) e módulos que se testam sem a aplicação toda (DA-05).

## 6. Decisões

### DA-01 — Um só worker de vídeo, com réplicas

- **Contexto.** As três ferramentas leem e escrevem vídeo com o ffmpeg, como os efeitos da base. A base tinha um só worker.
- **Decisão.** Ficam no `video_tool`, num módulo cada. `VIDEO_WORKERS` define o número de réplicas (L16). A orientação é tratada uma só vez, ao ler o vídeo: todos os módulos recebem a largura e a altura já com a rotação.
- **Alternativas.** Um microserviço por ferramenta: rejeitada, porque obriga a passar ficheiros grandes entre serviços e a ler e escrever o mesmo vídeo várias vezes.
- **Boas consequências.** Um vídeo passa por várias ferramentas numa só tarefa. Processar mais em paralelo é mudar um número.
- **Más consequências.** As ferramentas não escalam em separado e um erro grave afeta todas.
- **Riscos.** R8, R10 e R12. Com muitas réplicas, falta processador ou memória. O limite por réplica (L23) evita que um vídeo derrube os outros serviços.
- **Requisitos.** REQ-F3-COM-018, REQ-F3-COM-020, REQ-F3-COM-030, REQ-F3-COM-048, REQ-F3-COM-051.

### DA-02 — Registo de cada execução no serviço de projetos

- **Contexto.** A base não guardava a execução. Deduzia que terminou quando já não havia registos `Process`. Não sabia quem pagou nem o que falhou.
- **Decisão.** Uma coleção `runs`, com um documento por execução: quem pagou, estado, operações, resultado de cada ficheiro e devoluções. Um índice único permite uma só execução em curso por projeto. Cada mudança é uma única atualização com condição, porque o MongoDB da base não tem réplicas e por isso não tem transações entre documentos. O débito e a devolução são identificados pela execução, para se poderem repetir sem debitar nem devolver duas vezes. Uma devolução sem resposta fica pendente no registo e é repetida. Se os resultados não se conseguirem guardar em 3 tentativas, a execução falha e liberta o projeto (L24). Os campos estão em `F3-contratos.md`, secção 6.4.
- **Alternativas.** Continuar a contar registos `Process`: rejeitada, não distingue falha de sucesso. Guardar o estado no projeto: rejeitada, cada edição reescreve o projeto.
- **Boas consequências.** A quota fica certa, uma falha não esconde os outros resultados e um reinício não perde uma execução que já começou a processar.
- **Más consequências.** Mais um documento a manter coerente com o projeto. A coleção cresce, porque as execuções antigas não são apagadas.
- **Riscos.** R1, R2 e R3.
- **Requisitos.** REQ-F3-COM-005 a REQ-F3-COM-011, REQ-F3-COM-013 a REQ-F3-COM-015, REQ-F3-COM-017, REQ-F3-COM-019, REQ-F3-COM-021 a REQ-F3-COM-024, REQ-F3-COM-037 a REQ-F3-COM-041, REQ-F3-COM-043, REQ-F3-COM-047.

### DA-03 — Junção em duas fases

- **Contexto.** Cada vídeo tem os seus efeitos, mas a junção precisa de todos.
- **Decisão.** Map-reduce: uma tarefa por vídeo com efeitos ou áudio próprio; quando todas terminam, uma só tarefa junta, trata o áudio final e converte. Essa tarefa acerta a resolução, os fps e o som, e lê um vídeo de cada vez, para a memória não crescer com o número de vídeos. Um vídeo da lista sem efeitos nem áudio próprio passa diretamente à segunda fase. Se um vídeo falhar na segunda fase, a resposta diz qual (`imgId`), para o utilizador ver o nome.
- **Alternativas.** Uma só tarefa para tudo: mais simples, mas não aproveita as réplicas e uma falha no fim repete tudo.
- **Boas consequências.** Os efeitos correm em paralelo. O registo da execução já sabe quando todos terminaram.
- **Más consequências.** Ficheiros intermédios e mais um estado para cancelar e recuperar.
- **Riscos.** R4 e R5.
- **Requisitos.** REQ-F3-COM-003, REQ-F3-MERGE-007 a REQ-F3-MERGE-013, REQ-F3-MERGE-017 a REQ-F3-MERGE-020, REQ-F3-MERGE-022, REQ-F3-MERGE-024, REQ-F3-MERGE-025, REQ-F3-MERGE-027, REQ-F3-MERGE-029, REQ-F3-AUDIO-015.

### DA-04 — Uma só compressão final com perda

- **Contexto.** Cada compressão com perda piora a imagem. Com a DA-03, um vídeo é escrito pelo menos duas vezes.
- **Decisão.** Os intermédios ficam quase sem perda e só a última escrita comprime, com o nível escolhido. Se a imagem não muda e já tem o codec de saída, é copiada; em H.264, só se for de 8 bits e se começar com o ficheiro (até 0,1 s de atraso).
- **Alternativas.** Comprimir normalmente em cada passo: gasta menos disco, mas perde qualidade em cada um.
- **Boas consequências.** A qualidade não depende do número de passos.
- **Más consequências.** Muito mais espaço temporário. Por isso os ficheiros produzidos são estimados pela duração, resolução e fps, e não pelo tamanho dos originais, que só conta para as suas cópias (L15).
- **Limite.** As cadeias sem ferramentas F3 ficam como estão, mesmo as que têm legendas e recomprimem mais do que uma vez (REQ-F3-COM-030). Em cadeias com ferramentas F3, as legendas são gravadas como os outros intermédios, com CRF 12, e o seu prazo passa de 30 min para o da tarefa (L14). Se forem o último passo antes de converter, são logo gravadas no formato e no nível escolhidos, que é a única compressão.
- **Riscos.** R4, R6, R8 e R10.
- **Requisitos.** REQ-F3-MERGE-026, REQ-F3-AUDIO-005 a REQ-F3-AUDIO-007, REQ-F3-AUDIO-024, REQ-F3-CONVERT-003, REQ-F3-CONVERT-008, REQ-F3-CONVERT-009, REQ-F3-CONVERT-017, REQ-F3-CONVERT-022, REQ-F3-CONVERT-023, REQ-F3-CONVERT-025, REQ-F3-CONVERT-027.

### DA-05 — Strategy nos modos de áudio e nos formatos

- **Contexto.** Três modos de áudio e três formatos de vídeo. O resto do processamento é igual.
- **Decisão.** Uma peça por modo e por formato, com a mesma interface. O código comum escolhe a peça.
- **Alternativas.** Condições espalhadas pelo código: menos ficheiros no início, mas cada formato novo obriga a mexer em vários sítios.
- **Boas consequências.** Um formato novo é uma peça nova. Cada peça testa-se sozinha.
- **Más consequências.** Mais ficheiros e mais um nível a seguir na leitura.
- **Riscos.** R10, se a escolha da peça afetar cadeias antigas.
- **Requisitos.** REQ-F3-AUDIO-001, REQ-F3-AUDIO-004, REQ-F3-AUDIO-012 a REQ-F3-AUDIO-014, REQ-F3-AUDIO-017 a REQ-F3-AUDIO-019, REQ-F3-AUDIO-025, REQ-F3-AUDIO-027, REQ-F3-CONVERT-001, REQ-F3-CONVERT-007, REQ-F3-CONVERT-010, REQ-F3-CONVERT-012, REQ-F3-CONVERT-016, REQ-F3-CONVERT-024.

### DA-06 — Conversão de imagens num serviço próprio

- **Contexto.** Na base, cada ferramenta de imagem é um serviço com a sua fila. As imagens não passam pelo `video_tool`.
- **Decisão.** Um serviço `convert_tool`, com a fila `convert_queue` e o formato de mensagem habitual.
- **Alternativas.** Converter no `projects`: rejeitada, ocupa o serviço que atende pedidos. Converter no `video_tool`: rejeitada, as imagens esperavam atrás dos vídeos.
- **Boas consequências.** Segue o padrão do repositório e não toca na cadeia de imagens.
- **Más consequências.** Mais um contentor para uma operação simples.
- **Riscos.** Baixo.
- **Requisitos.** REQ-F3-CONVERT-013, REQ-F3-CONVERT-019 a REQ-F3-CONVERT-021.

### DA-07 — Cancelamento e tentativas pela pasta da execução

- **Contexto.** Na base não havia forma de avisar o worker. Enquanto processa, ele não lê mensagens. O RabbitMQ diz que uma tarefa foi reentregue, mas não quantas vezes.
- **Decisão.** Cada execução tem uma pasta no volume `image_data`. O `projects` deixa lá um sinal de cancelamento. O worker procura-o antes de começar e pelo menos uma vez por segundo, e para o ffmpeg, também o que grava as legendas. Na mesma pasta fica o número de tentativas de cada tarefa (L12). Uma execução expirada deixa o mesmo sinal. Todas as tarefas respondem, incluindo as descartadas na fila.
- **Sinal de vida.** Uma linha de execução à parte escreve a hora num ficheiro do contentor, de 10 em 10 s. O health check do Docker dá o worker como parado quando o ficheiro tem mais de 30 s; medido, o estado muda para "unhealthy" 32 a 47 s depois de o worker parar (TST-COM-50). Funciona também enquanto o worker processa e não lê mensagens. Mostra que o processo está vivo, não que o ffmpeg avança: disso trata a expiração (L13). O `convert_tool` usa o mesmo mecanismo.
- **Processo principal.** O `video_tool` tem agora `init: true` no `docker-compose.yaml`, para o worker não ser o processo principal do contentor, que ignora um SIGKILL ou um SIGSTOP enviado de dentro. Se o worker morrer, o contentor termina e o Docker volta a arrancá-lo (confirmado com o TST-COM-27).
- **Alternativas.** Uma fila de controlo para todos os workers: funciona em várias máquinas, mas exige outra ligação e outra tarefa a correr no worker.
- **Boas consequências.** Sem filas novas. As tarefas canceladas ainda na fila são descartadas.
- **Más consequências.** Depende do volume partilhado, tal como a base. O reconhecimento de voz das legendas só para entre frases, por isso aí o cancelamento demora mais: medido, 3,5 s no pior caso, dentro do alvo de 5 s (TST-COM-26).
- **Riscos.** R9. A pasta só pode ser apagada depois da última resposta. Se alguma não chegar, é apagada no arranque seguinte do `projects`. Uma tarefa que já não encontre a sua pasta é descartada.
- **Requisitos.** REQ-F3-COM-012, REQ-F3-COM-026, REQ-F3-COM-027, REQ-F3-COM-050.

### DA-08 — Prazos da tarefa e da execução

- **Contexto.** O RabbitMQ volta a entregar uma tarefa sem confirmação ao fim de 30 min. Na base, as ferramentas de imagem podiam não responder.
- **Decisão.** Uma tarefa pode demorar até 3 h (L14). Uma execução sem atividade expira ao fim de 360 ou 30 min (L13), e o arranque tem um prazo de 10 min (L22). O progresso do ecrã vai do worker para o `ws_gateway` e não chega ao `projects`. Por isso o worker envia ao `projects`, pela `project_queue`, um sinal de atividade no início de cada tentativa e, com o progresso, no máximo 1 por minuto. Só esse sinal e as respostas das tarefas renovam o prazo. O prazo da execução é maior do que o da tarefa. Os erros das ferramentas de imagem são corrigidos na origem, em `Tools/utils/tool_msg.py`, comum às 15 ferramentas de imagem da base no repositório e ao `convert` (16).
- **Alternativas.** Confirmar a mensagem no início: rejeitada, se o worker caísse perdia-se o vídeo. Só a expiração, sem corrigir os erros: rejeitada, o utilizador esperava 30 min por um erro já conhecido.
- **Boas consequências.** Vídeos longos terminam e os erros chegam logo. O último sinal também serve para mostrar o estado a quem recarrega a página.
- **Más consequências.** Mais uma mensagem por minuto e por vídeo. Um worker parado sem cair só é notado ao fim de muito tempo. Com muita fila, uma execução pode expirar à espera.
- **Riscos.** R2 e R7. A marca de água (`watermark_tool_ms`) vem de uma imagem externa e não se corrige: só a expiração a cobre.
- **Requisitos.** REQ-F3-COM-025, REQ-F3-COM-036, REQ-F3-COM-042, REQ-F3-COM-046.

### DA-09 — Ciclo de vida do áudio de substituição

- **Contexto.** A base só guardava e apagava imagens e vídeos. O áudio não é um ficheiro do projeto como os outros: só serve uma ferramenta.
- **Decisão.** Fica num espaço próprio (`audio`) do armazenamento, ligado à ferramenta. É validado ao carregar. Cada execução copia-o para a sua pasta no arranque. É apagado quando deixa de ser usado, logo que nenhuma execução o esteja a copiar. Se nunca chegou a ser usado, é apagado com o projeto.
- **Alternativas.** Tratar o áudio como mais um ficheiro do projeto: rejeitada, apareceria na lista e no lote. Apagar ao fim de um prazo os ficheiros nunca usados: rejeitada, exige uma tarefa periódica para um caso raro.
- **Boas consequências.** O lote e a lista de ficheiros não mudam.
- **Más consequências.** Mais regras para apagar no momento certo. Um ficheiro nunca usado ocupa espaço até o projeto ser apagado.
- **Riscos.** R11. Na base, o parâmetro `owner`, ou um `share` inventado, dava acesso a dados de outra pessoa; agora o `api_gateway` recusa-o. Os portos dos serviços internos e a consola do armazenamento davam a volta a essa regra: os portos ficam agora em `127.0.0.1` e a consola saiu do `nginx` (`F3-contratos.md`, secção 2).
- **Requisitos.** REQ-F3-AUDIO-009 a REQ-F3-AUDIO-011, REQ-F3-AUDIO-020, REQ-F3-AUDIO-026, REQ-F3-AUDIO-028, REQ-F3-AUDIO-029.

### DA-10 — Regras num só sítio e erros com código

- **Contexto.** Na base, os erros eram frases em inglês e o frontend comparava o texto. As regras das ferramentas estavam espalhadas.
- **Decisão.** O `projects` valida combinações, limites e os valores das ferramentas F3 num só módulo, que também decide se um vídeo pode ser copiado (`allowCopy`) e calcula os totais e os ajustes da junção, para o acrescentar, o reordenar, o aplicar um conjunto, a estimativa e a execução. As ferramentas da base não ganham validação nova: um recorte inválido só falha na execução. O servidor envia códigos e o frontend tem todos os textos em português num só ficheiro. A causa técnica fica no registo, em inglês. O `users` limpa os conjuntos antes de os guardar, incluindo o recorte e a velocidade definidos para um vídeo. Os conjuntos antigos não são alterados: é o `projects` que ignora essas ferramentas ao aplicar. Sabe que é um conjunto porque o pedido `reorder` o diz (`source: "preset"`).
- **Alternativas.** Validar só no frontend: rejeitada, um pedido direto passava. Enviar o texto já em português: rejeitada, espalha traduções por vários serviços.
- **Boas consequências.** A mesma regra vale em todas as rotas. Os testes não dependem do texto.
- **Más consequências.** O `AGENTS.md` da base pedia mensagens em inglês e teve de ser atualizado para esta regra.
- **Riscos.** R10 e R11. Um código sem texto aparece como erro genérico.
- **Requisitos.** REQ-F3-COM-001, REQ-F3-COM-002, REQ-F3-COM-004, REQ-F3-COM-016, REQ-F3-COM-028, REQ-F3-COM-029, REQ-F3-COM-031 a REQ-F3-COM-035, REQ-F3-COM-044, REQ-F3-COM-045, REQ-F3-COM-049, REQ-F3-MERGE-001 a REQ-F3-MERGE-006, REQ-F3-MERGE-014 a REQ-F3-MERGE-016, REQ-F3-MERGE-021, REQ-F3-MERGE-023, REQ-F3-MERGE-028, REQ-F3-MERGE-030, REQ-F3-AUDIO-002, REQ-F3-AUDIO-003, REQ-F3-AUDIO-008, REQ-F3-AUDIO-016, REQ-F3-AUDIO-021 a REQ-F3-AUDIO-023, REQ-F3-AUDIO-030, REQ-F3-AUDIO-031, REQ-F3-CONVERT-002, REQ-F3-CONVERT-004 a REQ-F3-CONVERT-006, REQ-F3-CONVERT-011, REQ-F3-CONVERT-014, REQ-F3-CONVERT-015, REQ-F3-CONVERT-018, REQ-F3-CONVERT-026.

## 7. Impacto nos serviços

| Serviço | O que mudou | O que ficou igual |
| --- | --- | --- |
| `frontend` | Três ecrãs, confirmação com operações, progresso com a junção, fim da execução por evento, estado lido ao abrir a página, leitor de som, textos dos erros num só ficheiro; aviso de conflito em todas as ferramentas; WebP no PDF; avisos quando o PDF, o ZIP ou "Clear Tools" falham | Edição atual, criação de ligações de partilha |
| `nginx` | `proxy_read_timeout` de 11 min em `/api-gateway/`, sempre acima do prazo do arranque (L22): quem mudar um muda o outro. A rota `/s3-console/` saiu, porque dava os ficheiros sem pedir sessão | As outras rotas, incluindo `/s3/`, que exige endereço assinado. O limite de 1100 MB por pedido chega para o áudio |
| `docker-compose.yaml` | Todos os portos publicados ficam em `127.0.0.1`, exceto o 8080 do `nginx`. Limite de memória só no `video_tool`, por réplica (L23), que tem também `init: true`. Health checks do `video_tool` e do `convert_tool`. Serviço e variáveis novos. As chaves das sessões e de cifra vêm do `.env` | Redes, volumes e os números dos portos |
| `api_gateway` | Três rotas novas: carregar o áudio, estimativa e última execução. Ao eliminar um ficheiro ou uma ferramenta, entrega agora o corpo da resposta (`removedTools`). Compara sempre a sessão com o utilizador do endereço e com o `owner` (401); só as rotas de um projeto concreto aceitam `share`, que o `projects` valida. `share` e `owner` têm de ser um só texto válido (400). `GET /share/:shareId/project` exige só sessão válida | O resto da autenticação e as outras rotas |
| `ws_gateway` | Evento `process-finished`; etapa no progresso; o `process-error` já não sai nas execuções | Ligações e salas |
| `projects` | Gestor de execuções, regras, carregamento do áudio, junção, nomes únicos, cópia para o leitor, resolução com a rotação, estimativa, consulta da última execução, sinal de atividade, tipo `audio` nos resultados, cópia das imagens sem ferramentas, confirmação do envio para a fila, cancelar sem versão, apagar o áudio e a pasta com o projeto. Verifica os identificadores do endereço, responde sempre, também quando falha, e faz o ZIP em memória | Limites no carregamento de imagens e vídeos, regras da partilha, cadeia de imagens |
| `users` | Débito e devolução sem repetições, com código de erro; limpeza dos conjuntos; código no limite de conjuntos; endereço certo para apagar os projetos de uma conta; registos sem palavras-passe nem dados da conta | Contas, perfis, limite de 5 operações |
| `subscriptions` | Só os registos: já não mostram o cartão nem o pedido | Tudo o resto |
| `img_storage` | Aceita o espaço `audio` | Os espaços `src`, `out`, `preview` e `preview_cache` |
| `rabbitmq` | `consumer_timeout` de 3 h e a fila `convert_queue` | Filas e exchange atuais |
| `video_tool` | Módulos de juntar, áudio e conversão; cancelamento; tentativas; sinal de atividade; health check; réplicas; leitura do vídeo com a rotação | O resultado dos efeitos, legendas e fotogramas em vídeos sem rotação, sem ferramentas F3 e com som e imagem da mesma duração. Com durações diferentes, ver abaixo |
| Ferramentas de imagem | Corrigido o envio de erros em `Tools/utils/tool_msg.py`; todas têm de ser reconstruídas | O processamento de cada uma |
| `watermark_tool_ms` | Nada: vem de uma imagem externa | Tudo |
| `convert_tool` | Serviço novo, com o mesmo health check do `video_tool` | — |
| MongoDB | Coleção `runs` | Coleções atuais |

As execuções que estiverem a meio quando se instalar esta versão não têm registo e são ignoradas. Convém instalar sem execuções em curso.

**O que mudou no comportamento da base.** Cada ponto diz como é agora e, quando ajuda, como era na base. Estas mudanças também se notam em projetos sem ferramentas F3. São exceções ao REQ-F3-COM-030. As que vêm de um requisito indicam-no:

- falhas, cancelamentos e expirações devolvem agora as operações e deixam ver os outros resultados (REQ-F3-COM-008 a REQ-F3-COM-015, REQ-F3-COM-036 a REQ-F3-COM-039, REQ-F3-COM-042);
- as falhas de uma execução, que na base apareciam uma a uma, chegam num só aviso, no fim (REQ-F3-COM-039);
- cancelar já não exige a versão do projeto, e arrancar uma execução já não a muda (REQ-F3-COM-008, REQ-F3-COM-040, REQ-F3-COM-041);
- uma segunda execução é rejeitada, e mudar o projeto cancela a que ainda não está a finalizar (REQ-F3-COM-021, REQ-F3-COM-040, REQ-F3-COM-041);
- dois resultados com o mesmo nome recebem nomes diferentes; na base, um substituía o outro (REQ-F3-COM-019);
- a imagem de um vídeo com rotação sai correta; na base saía baralhada (REQ-F3-COM-051);
- um recorte ou uma velocidade definidos para um vídeo já não entram nos conjuntos (REQ-F3-COM-032);
- executar outra vez com as mesmas ferramentas, mas com um ficheiro novo, já processa (REQ-F3-COM-041);
- repetir uma execução que não gasta operações volta a processar se a última teve falhas; a base respondia que nada mudou (REQ-F3-COM-043);
- os portos dos serviços internos já não aceitam ligações de outras máquinas, e `/s3-console/` já não existe. No próprio computador, a consola continua em `http://localhost:9090` (REQ-F3-AUDIO-026);
- aplicar um conjunto antigo com um recorte ou uma velocidade definidos para um vídeo ignora essas ferramentas, com aviso (REQ-F3-COM-034);
- um pedido em nome de outra pessoa dá agora 401 no `api_gateway`, com `owner` sem partilha ou com um `share` numa rota que não o valida, como as de `users` e a lista de projetos (REQ-F3-AUDIO-026). A partilha legítima não mudou;
- apagar uma conta apaga agora os seus projetos, com as execuções, as pastas e o áudio. Na base, o `users` chamava um endereço errado e os projetos ficavam (lido no código da base, não experimentado) (REQ-F3-AUDIO-028);
- a página de partilha abre agora para quem já fez login. Na base mostrava "Invalid or revoked link", porque o `api_gateway` recusava o pedido (REQ-F3-AUDIO-026);
- um vídeo com som de duração diferente da imagem fica com a duração da imagem. Na base, 4 s de imagem com 2 s de som e brilho davam 50 fotogramas; agora dão 100 (`F3-contratos.md`, secção 2, "Duração do som");
- um só resultado descarregado tem a extensão do seu formato. Na base ia sem ela, e o browser escolhia (REQ-F3-COM-019);
- um erro 5xx sem código mostra um texto em português; na base aparecia o do servidor (REQ-F3-COM-028);
- marcar o projeto como alterado já não exige nem sobe a versão. Na base, abrir o projeto noutro separador fazia falhar o Aplicar;
- cada Aplicar pede confirmação e mostra as operações (REQ-F3-COM-006);
- no ecrã, "Preset" passou a "conjunto" (REQ-F3-COM-049).

Correções feitas depois da inspeção. Quase todas são de defeitos da base, e nenhuma acrescenta um requisito:

- um identificador mal formado, ou um `share` ou `owner` repetido, vazio ou em objeto, recebe 400. Na base fazia cair o `projects`;
- uma falha inesperada no `projects` recebe sempre resposta: 500 com texto geral, e a causa no registo. Na base, o pedido podia ficar sem resposta e o serviço parar;
- apagar um projeto responde 204 logo que o projeto deixa de existir. Um passo de limpeza que falhe fica no registo e não impede os outros;
- o ZIP é feito em memória. Na base usava uma pasta comum a todos os pedidos;
- a pré-visualização guardada pertence a um só projeto;
- os registos dos serviços já não mostram palavras-passe, sessões nem dados de contas;
- o PDF aceita imagens WebP. O PDF e o ZIP avisam quando falham;
- um conflito de versão mostra "Conflito de edição" e recarrega o projeto em todas as ferramentas, e não só na barra;
- mudar o nome de um projeto usa a versão que o ecrã tem. Antes falhava depois de se mexer nas ferramentas;
- se o disco encher enquanto o worker escreve, o erro é INSUFFICIENT_STORAGE e não PROCESSING_FAILED.

**Limitações conhecidas**

Todas continuam na versão atual. "Na base" quer dizer que já vêm da aplicação original.

- Na base, apagar um projeto não apaga os originais nem os resultados do armazenamento. A fase 3 só apaga o que acrescenta: o áudio, a pasta da execução, as cópias MP4 dos resultados MOV e os resultados que estiverem a ser guardados.
- Na base, num projeto processado várias vezes, apagar um ficheiro só apaga o resultado mais antigo desse ficheiro. Os outros ficam guardados até se limpar o projeto. Com extrair fotogramas acontece logo na primeira execução, porque um vídeo dá vários resultados: experimentado, com 1 vídeo e 3 fotogramas ficaram 2.
- Apagar um projeto ou uma conta deixa no volume a pasta `users/<id>/projects/<id>/runs`, vazia. Não tem ficheiros.
- Os avisos de carregamento da base não foram traduzidos: um vídeo corrompido, por exemplo, mostra "Unreadable or corrupted video file". Não têm dados internos (REQ-F3-COM-028, REQ-F3-COM-049).
- Duas junções ao mesmo tempo podem passar as duas a verificação do disco (L15). Se o disco acabar, a execução falha com INSUFFICIENT_STORAGE e devolve as operações.
- Com muita fila, uma execução pode expirar à espera (L13).
- Sem ferramentas F3, a gravação das legendas mantém o prazo de 30 min da base, embora a tarefa possa demorar até 3 h (REQ-F3-COM-046).
- Se o `projects` estiver em baixo quando se apaga uma conta, a conta é apagada na mesma, como na base, e os projetos ficam.
- Na base, as rotas de `/subscriptions` não verificam a sessão: quem souber o identificador de outra pessoa pode mudar-lhe a subscrição ou o cartão. Corrigir implica mudar também o `frontend`, que ainda não envia o token nesses pedidos. Lido no código, não experimentado.
- Na base, o `users` aceita o perfil que vem no pedido: `POST /users/` aceita `type: "premium"` no registo, e `PUT /users/:user` aceita-o na própria conta. É por este segundo pedido que o ecrã passa a conta a Premium depois do pagamento. Lido no código, não experimentado.
- Por isso, a quota diária das ferramentas F3 é tão fiável como o perfil guardado em `users`: quem mudar o perfil por estas vias fica sem limite.
- Na base, `GET /users/:user` não verifica a sessão: quem souber o identificador de outra pessoa lê o seu nome, email e perfil. Lido no código, não experimentado.
- Na base, o `ws_gateway` deixa entrar na sala de qualquer projeto (`join-project`) sem verificar o acesso, nem sequer a sessão. Quem souber o identificador do projeto recebe as alterações às ferramentas e os números de versão, mas não os ficheiros. O progresso e o aviso final não passam por essa sala. Lido no código, não experimentado.
- Dois segredos da base continuam no repositório: a palavra-passe do RabbitMQ e as chaves privadas dos certificados, do `nginx` e dos serviços internos. Servem só para usar em `localhost`. Os certificados internos já expiraram e não são verificados. As chaves das sessões e de cifra já vêm do `.env`, com valores de desenvolvimento por omissão.

## 8. Trabalho futuro

Ideias que ficam fora desta versão. Não são requisitos.

| Ideia | Porque fica de fora |
| --- | --- |
| Workers em várias máquinas | Exige um disco partilhado em rede ou passar os ficheiros pelo armazenamento |
| Apagar execuções antigas da coleção `runs` | Só importa com muito uso |
| Apagar ao fim de um prazo os áudios nunca usados | Exige uma tarefa periódica |
| Transições entre vídeos | A junção usa corte seco |
| Escolher a faixa ou um intervalo do áudio | Usa-se a primeira faixa e o áudio completo |
| Um formato de saída por vídeo | Uma só escolha serve todo o lote |
| Não contar o tempo de espera na fila para a expiração | O sinal de início já existe (DA-08), mas era preciso um prazo para a espera e outro para o processamento |
| Corrigir os erros da marca de água | A imagem é externa ao repositório |
| Verificar a sessão nas rotas de `/subscriptions` | É uma falha da base em pagamentos. Obriga a mudar também o `frontend`, para enviar o token |
| Não aceitar o perfil vindo do pedido, no registo e na alteração da conta | É uma falha da base em contas. O perfil teria de ser mudado pelo servidor depois do pagamento, e não pelo ecrã |
