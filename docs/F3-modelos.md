# F3 — Modelos

Vocabulário e diagramas das três ferramentas da fase 3. Descrevem **o que está feito**, a partir do repositório oficial (`main`, commit `0523102`), a que aqui se chama "a base". As três estão implementadas.

Os diagramas estão em `docs/diagramas/`: o ficheiro `.puml` é a fonte e o `.svg` é a imagem gerada. Cores, face à base: cinzento já existia, azul-claro foi alterado, azul é novo.

## 1. Glossário

| Termo | Significado |
| --- | --- |
| *Projeto* | Conjunto de ficheiros de um utilizador e das ferramentas a aplicar-lhes. |
| *Ficheiro* | Imagem ou vídeo carregado no projeto. |
| *Original* | O ficheiro tal como foi carregado. Nunca é alterado. |
| *Ferramenta* | Passo configurado no projeto. Pode ser um efeito ou uma ferramenta F3. |
| *Efeito* | Ferramenta que já existe na base e se aplica a cada ficheiro: brilho, recorte temporal, legendas, etc. |
| *Ferramenta F3* | Juntar, gerir áudio (remover, substituir, extrair) ou converter. |
| *Alvo* | A que se aplica a ferramenta de áudio: todos os vídeos, um vídeo ou o vídeo final. |
| *Lista* | Os vídeos a juntar, por ordem. Um vídeo *retirado* é um vídeo do projeto fora da lista. |
| *Vídeo final* | O vídeo que resulta da junção. |
| *Áudio de substituição* | O ficheiro MP3 ou M4A que o utilizador carrega para trocar o som. |
| *Execução* | Um pedido de processamento de todo o projeto. |
| *Execução em curso* | Execução que ainda não chegou a um estado final. |
| *Tarefa* | Parte de uma execução entregue a um worker, por exemplo os efeitos de um vídeo. |
| *Resultado* | Ficheiro produzido por uma execução e disponível para o utilizador. |
| *Resultado pronto* | Ficheiro já terminado que o utilizador vai receber: uma imagem, um vídeo que não está na lista, um M4A ou o vídeo final. Um vídeo da lista não conta, porque só serve para fazer o vídeo final. |
| *Falha parcial* | Execução em que uns ficheiros falham e outros têm resultado. |
| *Expiração* | Fim automático de uma execução sem atividade. |
| *Operação* | Unidade da quota diária. |
| *Quota* | Operações que um utilizador Free pode gastar por dia. |
| *Débito* e *devolução* | Retirar operações da quota no início e repô-las numa falha ou num cancelamento. |
| *Conjunto de ferramentas* | Ferramentas guardadas para usar noutro projeto. Na base chama-se *preset*. |
| *Predefinição* | Só Web ou Mobile: preenche o formato e a qualidade da conversão. |
| *Cópia sem recodificar* | Mudar o formato do ficheiro sem voltar a comprimir a imagem ou o som. |
| *Cópia para o leitor* | Versão MP4 de um resultado MOV, só para ver no browser. |
| *Worker* | Uma réplica do serviço `video_tool`, que processa vídeos. |
| *Free, Premium, anónimo* | Os três perfis da base. |

## 2. Casos de uso

**Para que serve:** mostra quem usa as ferramentas novas e que casos da base mudam.

![Casos de uso](diagramas/casos-de-uso.svg)

- Os três casos novos são objetivos do utilizador. Os passos de cada um estão nos ficheiros `UC-F3-*`, porque um caso de uso não se decompõe em passos (slide 6, p. 31).
- *Registado* junta Free e Premium. As ações são as mesmas; mudam os limites e a quota.
- O anónimo só converte imagens (REQ-F3-COM-001, REQ-F3-CONVERT-019).
- Quem recebe um projeto partilhado precisa de permissão de edição para o alterar, executar ou cancelar (REQ-F3-COM-002). O aviso final vai só para quem iniciou a execução (RC11).

| Caso da base | O que muda | Requisitos |
| --- | --- | --- |
| Executar as ferramentas do projeto | Uma execução de cada vez, falhas por ficheiro, expiração | REQ-F3-COM-014, REQ-F3-COM-021, REQ-F3-COM-036 |
| Cancelar a execução | Para o processamento e devolve tudo a quem pagou | REQ-F3-COM-008, REQ-F3-COM-009, REQ-F3-COM-012 |
| Alterar as ferramentas do projeto | Cancela a execução que ainda não está a finalizar | REQ-F3-COM-040 |
| Eliminar um ficheiro ou o projeto | Cancela a execução que ainda não está a finalizar. Retira, com aviso, a ferramenta de áudio que fica sem alvo. Com o projeto apagam-se os áudios | REQ-F3-COM-041, REQ-F3-AUDIO-028, REQ-F3-AUDIO-030 |
| Apagar a conta | Apaga também os projetos, com as mesmas regras | REQ-F3-AUDIO-028 |
| Abrir um projeto partilhado | O gateway confirma a sessão e o dono; o `projects` confirma a partilha | REQ-F3-AUDIO-026 |
| Pré-visualizar um ficheiro | Inclui o áudio do vídeo; não inclui juntar nem converter | REQ-F3-COM-020 |
| Descarregar os resultados | Nomes únicos, M4A e sem a cópia para o leitor | REQ-F3-COM-019, REQ-F3-AUDIO-020, REQ-F3-CONVERT-011 |
| Guardar um conjunto de ferramentas | Sem referências a vídeos e sem as ferramentas que dependem de um ficheiro do projeto | REQ-F3-COM-031 a REQ-F3-COM-033 |
| Aplicar um conjunto de ferramentas | Tudo ou nada, aplicado a todos os vídeos. Um recorte ou uma velocidade de um vídeo de outro projeto são ignorados, com aviso (RC3) | REQ-F3-COM-034, REQ-F3-COM-035 |

## 3. Modelo de domínio

**Para que serve:** mostra os conceitos do problema e como se relacionam. Não são tabelas nem classes de código.

![Modelo de domínio](diagramas/dominio.svg)

- Uma *execução* pertence a um projeto e a quem a iniciou, que é quem paga (REQ-F3-COM-009).
- Uma *falha* refere-se a um ficheiro, ou a nenhum quando falha o arranque, ou uma junção sem vídeo culpado.
- O *vídeo final* é um resultado que vem de dois ou mais vídeos. Os outros resultados vêm de um só ficheiro.
- O *áudio de substituição* pertence ao projeto e é usado por uma ferramenta, ou por nenhuma. Se a ferramenta sai, ele é apagado, logo que nenhuma execução o esteja a copiar. Um ficheiro carregado e nunca usado é apagado com o projeto (REQ-F3-AUDIO-028).
- *Gerir áudio* usa zero ou um ficheiro de áudio, porque só o modo substituir precisa dele.
- O projeto tem no máximo uma ferramenta juntar e uma converter (REQ-F3-COM-045).

## 4. Estados de uma execução

**Para que serve:** define quando uma execução começa, muda e acaba, e o que acontece à quota em cada caso.

![Estados de uma execução](diagramas/estados-execucao.svg)

| Transição | De → para | Quando acontece | Quota | Requisito ou decisão |
| --- | --- | --- | --- | --- |
| T1 | início → A iniciar | Pedido válido e nenhuma execução em curso. Se a versão do projeto tiver mudado, o registo é apagado (abaixo) | — | REQ-F3-COM-021, DA-02 |
| T2 | A iniciar → A processar | Operações debitadas e tarefas enviadas | Debita | REQ-F3-COM-005, REQ-F3-COM-007 |
| T3 | A iniciar → Falhada | O arranque falha: não se consegue ler um ficheiro, enviar as tarefas ou debitar, o disco enche, ou passam 10 min (lista em `F3-contratos.md`, L22) | Devolve o que foi debitado | REQ-F3-COM-011 |
| T4 | A iniciar → Cancelada | O utilizador cancela, altera ou apaga o projeto. O pedido de execução recebe RUN_CANCELLED | Devolve o que foi debitado; se ainda não houve débito, já não se debita | REQ-F3-COM-008, REQ-F3-COM-040 |
| T5 | A processar → A juntar | Todos os vídeos da lista terminaram sem falhas. Os outros ficheiros podem ainda estar a ser processados | — | REQ-F3-MERGE-013, DA-03 |
| T6 | A processar → A finalizar | Todos os ficheiros terminaram, não há junção por fazer (não há juntar, ou falhou um vídeo da lista) e há pelo menos um resultado pronto | — | REQ-F3-COM-014 |
| T7 | A processar → Falhada | Todos os ficheiros terminaram, não há junção por fazer e não há nenhum resultado pronto | Devolve as operações dos vídeos e, se havia junção, as do vídeo final | REQ-F3-COM-010 |
| T8 | A processar → Cancelada | O utilizador cancela, altera ou apaga o projeto | Devolve tudo | REQ-F3-COM-008, REQ-F3-COM-040, REQ-F3-COM-041 |
| T9 | A juntar → A finalizar | A junção e todos os outros ficheiros terminaram, com ou sem falhas, e há pelo menos um resultado pronto | — | REQ-F3-MERGE-017, REQ-F3-MERGE-018 |
| T10 | A juntar → Falhada | A junção falhou, todos os outros ficheiros terminaram e não há nenhum resultado pronto | Devolve as operações dos vídeos e do vídeo final | REQ-F3-MERGE-019, REQ-F3-MERGE-020 |
| T11 | A juntar → Cancelada | O utilizador cancela, altera ou apaga o projeto | Devolve tudo | REQ-F3-COM-008, REQ-F3-COM-040, REQ-F3-COM-041 |
| T12 | A finalizar → Concluída | Resultados publicados e nenhuma falha | Fica debitada | REQ-F3-COM-013, DA-02 |
| T13 | A finalizar → Concluída com falhas | Resultados publicados e pelo menos uma falha (falha parcial) | Devolve as operações dos vídeos que falharam. Se a junção falhou, as de todos os vídeos da lista e as do vídeo final | REQ-F3-COM-010, REQ-F3-COM-014, REQ-F3-COM-039 |
| T14 | A processar ou A juntar → A finalizar | A execução expira e há pelo menos um resultado pronto | Devolve as dos vídeos em falta. Se a junção ficou por acabar, devolve também as de todos os vídeos da lista, mesmo os já prontos, e as do vídeo final | REQ-F3-COM-036, REQ-F3-COM-037 |
| T15 | A processar ou A juntar → Falhada | A execução expira sem nenhum resultado pronto | Devolve as operações dos vídeos e, se havia junção, as do vídeo final | REQ-F3-COM-036 |
| T16 | A iniciar → Falhada | O serviço de projetos reinicia durante o arranque. A execução não é retomada e dá PROCESSING_INTERRUPTED | Devolve tudo | REQ-F3-COM-011 |
| T17 | A processar, A juntar ou A finalizar → o mesmo estado | O serviço de projetos reinicia e retoma a execução | — | REQ-F3-COM-047, DA-02 |
| T18 | A finalizar → Falhada | Os resultados não se conseguem guardar em 3 tentativas (`F3-contratos.md`, L24). O que já estava guardado é apagado e a execução dá PROCESSING_INTERRUPTED | Devolve tudo | REQ-F3-COM-010, REQ-F3-COM-036 |

- As transições T14 a T17 não estão no desenho, para ele se ler bem.
- Só pode existir uma execução nos quatro primeiros estados por projeto. Outro pedido recebe `PROJECT_BUSY`.
- **Versão do projeto.** Compara-se antes de criar o registo, para um pedido com uma versão antiga não ocupar o lugar de um pedido válido, e outra vez logo depois de o criar e antes do débito. Se tiver mudado, o pedido recebe o 409 da base e o registo, se já existir, é apagado, como se a T1 não tivesse acontecido. Depois disso, um ficheiro novo entra só na execução seguinte e mudar ferramentas é sempre a T4. O arranque já não sobe a versão. Na base subia-a, e o browser só a recebia no fim, por isso qualquer alteração feita durante o arranque dava um conflito.
- **Resultados anteriores.** Só são substituídos por uma execução Concluída ou Concluída com falhas, no momento em que esta publica os seus. Uma execução Falhada ou Cancelada mantém-nos. A regra é só sobre execuções: mudar ou apagar ferramentas e apagar ficheiros também retira resultados, como na base.
- **Devolução.** É uma só por execução e faz-se ao chegar ao estado final. O que a T14 manda devolver é devolvido com a T13 ou, se guardar falhar, com a T18.
- O pedido de execução só recebe 201 na T2. Na T3 recebe o erro da falha e na T4 recebe 409 com RUN_CANCELLED (`F3-contratos.md`, L22).
- Em *A finalizar* e nos estados finais, um cancelamento recebe `RUN_FINISHED` (REQ-F3-COM-038).
- Em *A finalizar*, alterar ferramentas ou ficheiros é aceite e não cancela: a execução termina com o que tinha e a alteração conta para a seguinte (RC6). Se o projeto for apagado, os resultados que ela está a guardar também são apagados e a quota fica debitada, mesmo que guardar esteja a falhar.
- Ao expirar (T14 e T15), as tarefas que restam são paradas e as respostas tardias são ignoradas. O prazo só é renovado pelas respostas das tarefas e pelo sinal de atividade do worker (DA-08).
- *A iniciar* e *A finalizar* não expiram pela T14 nem pela T15. O arranque tem o seu prazo (T3) e guardar os resultados tem 3 tentativas com prazo (T18).
- Em *A juntar*, os vídeos retirados e as imagens podem ainda estar a ser processados. Se a junção acabar primeiro, a execução espera por eles nesse estado.
- Exemplo: na lista estão V1 e V2, V1 termina e V2 falha. Sem mais ficheiros, não há nenhum resultado pronto e a execução fica Falhada (T7). Com um vídeo retirado ou uma imagem prontos, fica Concluída com falhas (T6 e T13).
- As operações de IA das imagens são exceção: uma falha a processar não as devolve (REQ-F3-COM-043). Um cancelamento, um arranque que falha ou uma falha ao guardar devolve-as, e a ferramenta volta a ser paga na execução seguinte.

## 5. Atividades: do pedido ao resultado

**Para que serve:** mostra o caminho normal de um projeto, com os passos opcionais e as imagens. O cancelamento, a expiração, o arranque falhado e a falha ao guardar estão na secção 4.

![Atividades](diagramas/atividades-projeto.svg)

- As imagens e os vídeos seguem em paralelo e só se encontram no fim.
- Numa execução com ferramentas F3, uma imagem sem ferramentas que se lhe apliquem sai como cópia igual e não gasta quota.
- A ordem é fixa (REQ-F3-COM-003). Extrair áudio é sempre o último passo, por isso não aparece com juntar nem converter.
- Se um vídeo da lista falhar, não há junção, mas os vídeos retirados e as imagens continuam.

## 6. Sequências

Para simplificar, os diagramas não mostram o `nginx` nem o `api_gateway`, por onde passam todos os pedidos do browser. Os avisos para o browser passam pelo `ws_gateway`. O débito é sempre feito no `users`; os diagramas 6.3 e 6.4 mostram-no só como "validar e debitar".

### 6.1 Juntar vídeos com sucesso

**Para que serve:** mostra as duas fases da junção (DA-03): dois vídeos com brilho, 3 operações.

![Juntar vídeos com sucesso](diagramas/seq-juntar.svg)

Os efeitos de cada vídeo são tarefas independentes, uma por vídeo com efeitos ou áudio próprio, que vários workers podem dividir. A junção só começa quando todas terminam, e só essa tarefa faz a compressão final. O sinal de atividade, no máximo 1 por minuto, diz ao `projects` que a execução continua viva; o progresso do ecrã segue outro caminho.

### 6.2 Falha de um vídeo durante uma junção

**Para que serve:** mostra que não há vídeo final, mas o resto do projeto não se perde.

![Falha durante uma junção](diagramas/seq-juntar-falha.svg)

V3 está fora da lista, por isso mantém o seu resultado e a sua operação. O utilizador vê o nome e o motivo; a causa técnica fica só no registo.

### 6.3 Substituir o áudio do vídeo final

**Para que serve:** mostra o carregamento do áudio e o momento em que é usado.

![Substituir o áudio](diagramas/seq-substituir-audio.svg)

O áudio é validado quando é carregado, antes de gastar quota. No arranque, a execução copia-o para a sua pasta e só trabalha com essa cópia; o ficheiro carregado só fica protegido até a cópia terminar. O áudio entra depois da junção, por isso a música é contínua.

### 6.4 Converter para MOV com cópia para o leitor

**Para que serve:** mostra porque existem dois ficheiros e qual deles o utilizador recebe.

![Converter para MOV](diagramas/seq-converter-mov.svg)

O leitor usa a cópia MP4, porque alguns browsers não reproduzem MOV. O descarregamento entrega só o MOV.

### 6.5 Cancelar

**Para que serve:** mostra que cancelar devolve a quota logo e que o processamento para a seguir.

![Cancelar](diagramas/seq-cancelar.svg)

O utilizador não espera pelo worker. Todas as tarefas respondem, mesmo as que ainda estavam na fila, e a pasta da execução sai com a última resposta. Se a execução já terminou, ou está a finalizar, nada muda. Num projeto partilhado, qualquer pessoa com permissão de edição pode cancelar, e a devolução vai para quem pagou.
