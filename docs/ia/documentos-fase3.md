# Registo de IA — Documentos da fase 3

Ferramenta: Claude Code (Claude Opus 5.6). Data: 27 de dezembro de 2026. Só foram escritos documentos em `docs/`, em cinco voltas. O código e os testes não foram alterados. No fim da segunda e da quinta volta foram feitos commits, só locais.

## Primeiro prompt

````markdown
# Fase 3 do PictuRAS: fechar requisitos, modelos, contratos, arquitetura e testes

**Nesta tarefa só escreves documentos em `docs/`.** Não alteras código, configuração nem testes, e não fazes commit, push nem merge. A implementação só começa quando eu escrever explicitamente "podes implementar".

Isto é para uma cadeira de Requisitos e Arquitetura de Software. Quem lê tem de conseguir perceber, sem abrir o código, o que cada ferramenta faz, com que limites, como se integra e como se testa. Escreve em português de Portugal, com frases simples. O trabalho é individual, parte do meu grupo (PL2-G4) e vai ser defendido por mim.

## 1. Antes de escrever

1. Confirma que estás no ramo `main` (`git status`). Se houver alterações por guardar, não mudes de ramo: regista-o para o fim e trabalha onde estás.
2. O ramo `f3/01-execucoes` tem código que fica parado. Podes consultá-lo só para leitura, por exemplo com `git show f3/01-execucoes:docs/DA-F3-arquitetura.md`. Aproveita o que serve, mas os documentos descrevem **o que se vai fazer** a partir do repositório oficial. Não digas que algo está implementado.
3. Lê:
   - o enunciado em `docs/`;
   - os 4 ficheiros de requisitos (`docs/UC-F3-*.md` e `docs/REQ-F3-COM-comuns.md`);
   - os slides em `docs/Teo/`: 2 a 4 (requisitos), 6 (modelação), 7 (arquitetura), 8 (riscos), 9 (táticas), 10 (padrões) e 11 (estilos);
   - `docs/fase1/PL2-G4-doc-ext-requisitos.pdf`, para o estilo dos diagramas (cinzento = já existe, azul = novo);
   - `AGENTS.md`, `README.md`, `docker-compose.yaml` e o código dos serviços que vais descrever.

`docs/fase1/` é material restrito: não o alteres nem copies texto de lá, só a referência da origem.

## 2. Decisões fechadas a aplicar

### 2.1 Falhas dos requisitos

Acrescenta ou corrige requisitos, regras e testes para:
1. **Conjuntos de ferramentas guardados (presets da base).** Guardar um conjunto com juntar, áudio ou converter guarda a configuração, mas não a lista de vídeos nem a referência a um vídeo concreto. Substituir áudio não se pode guardar, porque depende de um ficheiro do projeto. Define o que o utilizador vê nesse caso e o que acontece quando o conjunto é aplicado noutro projeto. Usa a palavra "conjunto de ferramentas", para não confundir com as predefinições Web e Mobile.
2. **Áudio carregado.** É apagado quando é trocado por outro, quando a ferramenta é retirada e quando o projeto é apagado. Não pode ser apagado enquanto uma execução o estiver a usar.
3. **Nome do vídeo final.** `<nome do projeto>-final` com a extensão do formato. Os nomes repetidos seguem a regra `clip-2.mp4`.
4. **Qualidade.** Um valor fixo por formato e por nível. "Média" tem a compressão que a base usa hoje. Os requisitos falam só dos níveis; os valores técnicos ficam no ficheiro de contratos, com "(a confirmar por medição)".
5. **Som do vídeo final.** Estéreo a 48 kHz, seja qual for o som de cada vídeo.
6. **Limites.** Uma única tabela, no ficheiro de contratos. Os outros ficheiros apontam para ela, sem valores diferentes.

### 2.2 Execuções

- Numa expiração, os ficheiros já prontos ficam e são pagos. Os que faltam falham e são devolvidos. Numa junção, não há vídeo final.
- A execução expira ao fim de 360 minutos se tiver vídeos e 30 se só tiver imagens. São valores configuráveis, a rever com medições. O limite de 30 minutos do RabbitMQ para confirmar uma mensagem sobe para 3 horas.
- Cancelar depois de terminar não desfaz nada e não devolve quota.
- Sem quota, o pedido é recusado com o código `QUOTA_EXCEEDED`.
- Os textos para o utilizador ficam em português. O sistema usa um código estável por erro.
- As falhas são comunicadas num só aviso no fim da execução.
- Uma falha numa imagem com IA não devolve operações, porque repetir já é grátis na base.
- Alterar as ferramentas do projeto a meio cancela a execução, com devolução.
- Os erros das ferramentas de imagem têm de chegar ao utilizador, corrigindo-os na origem.

### 2.3 Arquitetura

- **DA-01:** um só worker de vídeo (`video_tool`), com um módulo por ferramenta. O número de workers é configurável em `VIDEO_WORKERS`, com 1 por omissão.
- **DA-02:** registo de cada execução no serviço de projetos.
- **DA-03:** junção em duas fases (map-reduce): os efeitos de cada vídeo e, no fim, uma só tarefa que junta, trata o áudio final e converte.
- **DA-04:** uma só compressão final com perda. Os intermédios ficam quase sem perda.
- **DA-05:** Strategy nos modos de áudio e nos formatos de saída.

Acrescenta outras DA se encontrares uma decisão importante sem registo.

## 3. O que entregar

### 3.1 Requisitos: os 4 ficheiros atuais

- Aplica a secção 2 e mantém o formato e as regras de escrita que já usas. Os IDs nunca se reutilizam: os novos continuam a numeração, mesmo que fiquem depois dos não funcionais.
- Cada requisito novo tem prioridade, origem, justificação, critério e teste. Não ponhas tudo em "Deve ter".
- Nos não funcionais, confirma que cada um tem alvo MVP, valor alvo e condições de verificação.
- Relê todos os requisitos e corrige os que forem vagos, repetidos, impossíveis de testar ou contraditórios. Lista o que mudaste.
- No fim, "Questões em aberto" só tem questões decididas.

### 3.2 `docs/F3-modelos.md`

Os diagramas são escritos em PlantUML, em `docs/diagramas/*.puml`, com a imagem gerada em SVG ao lado e incluída no documento. Verifica que todos geram sem erros. Se não tiveres PlantUML, tenta por Docker ou Java sem mudar o projeto. Não envies os diagramas para um serviço online. Se não conseguires gerar, entrega os `.puml` e diz-mo.

Cada diagrama tem um título, uma frase a dizer para que serve e um texto curto a explicá-lo. Conteúdo:
1. **Glossário** dos termos (execução, operação, vídeo final, efeito, ferramenta F3, conjunto de ferramentas...), usados da mesma forma em todos os ficheiros.
2. **Casos de uso:** atores, UC da base afetados e os três novos. Segue o slide 6: verbos, sem decompor um caso de uso em passos.
3. **Modelo de domínio:** conceitos existentes e novos, com multiplicidades. Conceitos do problema, não tabelas nem classes de código.
4. **Estados de uma execução,** com todas as transições, incluindo falha parcial, cancelamento, expiração e reinício.
5. **Atividades:** o caminho completo de um projeto, do pedido ao resultado, com os passos opcionais e as imagens.
6. **Sequências:** juntar vídeos com sucesso; falha de um vídeo durante uma junção; substituir o áudio do vídeo final; converter para MOV com cópia para o leitor; cancelar.

Vários diagramas simples são melhores do que um complicado.

### 3.3 `docs/F3-contratos.md`

1. **Tabela única de limites:** limite, valor Free, valor Premium, onde se configura, código de erro, requisito. Inclui duração, tamanho, resolução, número mínimo de vídeos, áudio carregado, operações por dia, tentativas, expiração e espaço em disco. Distingue o que já existe na base do que é novo.
2. **Uma ficha por ferramenta** (juntar, remover, substituir, extrair, converter vídeo, converter imagem):
   - inputs: nome, tipo, obrigatório, valores aceites, valor por omissão, validação e erro;
   - outputs: ficheiros, formato, codecs, nome, onde aparecem, duração e resolução esperadas;
   - pré-condições, efeito na quota, e casos-limite com o resultado esperado (sem som, durações diferentes, um só vídeo, projeto misto);
   - um exemplo de pedido e de resposta em JSON, claramente marcado como proposta.
3. **Matriz de combinações:** todas as ferramentas F3 entre si e com cada ferramenta da base que se aplica a vídeo, com "sim" ou "não", a razão e o requisito.
4. **Quota:** tabela com exemplos calculados passo a passo, incluindo falha, cancelamento e expiração.
5. **Catálogo de erros:** código, quando acontece, texto em português para o utilizador, se devolve quota, requisito.
6. **Mensagens e interface:** as que mudam entre serviços (campos novos e quem envia a quem), e o que o utilizador vê em cada ferramenta, com um esboço simples de cada ecrã em texto ou PlantUML Salt.

### 3.4 `docs/F3-arquitetura.md`

1. **Riscos primeiro,** como no slide 8: cenário de falha que se possa testar, probabilidade, impacto, técnica usada, decisão tomada e requisito.
2. **Vista de componentes,** com novos e alterados destacados, e **vista de deployment,** com várias réplicas do worker.
3. **Estilos** (slide 11): o que já domina na base e o estilo local de cada ferramenta: map-reduce em juntar, batch-sequential em áudio, pipe-and-filter em converter. Explica porque se adequa e o que se perde. Se um não se adequar, diz porquê e propõe outro.
4. **Padrões** (slide 10): Strategy no áudio e nos formatos; Observer no progresso que já existe. Só entram padrões que resolvem um problema concreto.
5. **Táticas** (slide 9): quais se usam, para que atributo de qualidade e em que requisito não funcional.
6. **Decisões DA-nn:** contexto, decisão, alternativas, consequências boas e más, riscos e requisitos.
7. **Impacto:** o que muda em cada serviço existente e o que fica igual.

Confirma cada nome nos slides e indica o slide. Não atribuas aos slides o que eles não dizem.

### 3.5 `docs/F3-testes.md`

1. **Estratégia:** unitários, integração, ponta a ponta, regressão e não funcionais, com ferramenta e ambiente.
2. **Dados de teste:** cada ficheiro necessário, com características e a forma de o gerar com ffmpeg, para não depender de vídeos de terceiros. Não os geres agora.
3. **Um caso por cada TST:** requisito, tipo, automático ou manual, dados, passos, resultado esperado e prioridade. O texto Dado/Quando/Então fica nos requisitos: aqui não o repitas.
4. **Limites:** testa abaixo, no valor exato e acima.
5. **Testes não funcionais:** como se mede, quantas vezes, em que máquina e quando se considera cumprido.
6. **Rastreabilidade:** requisito → caso de uso → componente → decisão DA → teste. A coluna de resultado fica "por executar".

## 4. Verificação final

Confirma, com um script quando for possível (temporário, fora do repositório), e corrige:
1. Todos os requisitos têm origem, componente e teste, e todos os testes apontam para um requisito que existe.
2. Não há IDs repetidos nem referências partidas entre ficheiros e diagramas.
3. Todos os códigos de erro usados estão no catálogo, e todos os do catálogo são usados.
4. Os limites têm o mesmo valor em todo o lado.
5. A matriz de combinações, as regras de negócio e os requisitos dizem o mesmo.
6. Todos os estados e transições têm requisito ou decisão.
7. Os nomes de serviços, filas e ficheiros existentes estão certos.
8. Nenhum valor é apresentado como medido sem o ter sido.
9. As tabelas e as imagens aparecem bem.
10. `git status` só mostra ficheiros em `docs/`.

## 5. Forma de trabalhar

- **Não pares a meio para perguntar.** Perante uma dúvida ou contradição, escolhe a opção mais simples de desfazer, regista-a e continua.
- Guarda este prompt em `docs/ia/documentos-fase3.md`, com um resumo do que fizeste e do que corrigiste. Serve de evidência para o relatório.
- Prefere tabelas curtas a texto longo. Não repitas entre ficheiros: aponta para o sítio certo.

No fim, responde-me com:
1. os ficheiros criados e alterados, com uma frase cada;
2. o número de requisitos por ficheiro, tipo e prioridade;
3. os requisitos novos e os que corrigiste, com o motivo;
4. o resultado de cada ponto da verificação final;
5. o que falta medir;
6. **todas as dúvidas numa lista numerada**: a pergunta, o que assumiste, a alternativa e o que muda nos documentos se eu escolher a outra;
7. 5 perguntas que o professor pode fazer, com a resposta.

Depois para. **Não implementes nada.**
````

## Segundo prompt

````markdown
Dúvidas fechadas. Continua a ser só documentação. Aceito as tuas escolhas 2 a 8 e 10 a 15. Na 10, o utilizador tem de ser avisado de que a ferramenta foi retirada.

Na 1, conta 1 operação. A conversão só é grátis quando o resultado é igual ao ficheiro original. Corrige CONVERT-018, RN8, RN10, os exemplos de quota e o que depender disto.
Na 9, um áudio carregado e nunca usado é apagado com o projeto. Retira as 24 h de AUDIO-028, L9 e do resto.
Na 18, COM-050 passa a "Deveria ter", ligado aos health checks do enunciado.
Risco R12 confirmado com o código da base: num vídeo com rotação nos metadados, o ffmpeg roda a imagem, mas o código usa a largura e a altura sem rotação, e a imagem sai baralhada. Cria REQ-F3-COM-051, "Deve ter", ALT: "O sistema deve respeitar a orientação de cada vídeo." com o seu teste: um vídeo 1920×1080 com rotação de 90° dá um resultado 1080×1920 com a imagem correta. Atualiza R12, os ajustes previstos em juntar, os limites de resolução, os dados de teste e a rastreabilidade.
Não acrescentes mais requisitos. Ideias novas vão para uma secção "Trabalho futuro" em F3-arquitetura.md.
Repete a verificação final e atualiza docs/ia/documentos-fase3.md.

Depois arruma o git, só com commits locais. Neste passo autorizo os commits:
a. Em f3/01-execucoes, guarda num commit "WIP" as alterações fora de docs/ que ficaram por guardar.
b. No mesmo ramo, faz outro commit com docs/, sem tocar em docs/fase1/ nem docs/Teo/.
c. Muda para main e traz de lá só os documentos da fase 3, com git checkout f3/01-execucoes -- <ficheiros>. Deixa de fora DA-F3-arquitetura.md e ia/etapa-1-execucoes.md, que descrevem o código parado e ficam só no ramo.
d. Faz um commit em main só com esses documentos. Confirma que git diff origin/main --stat só mostra ficheiros em docs/.
Sem push. Se algum passo der conflito, para e mostra-me. Dúvidas no fim, numa lista numerada.
````

## Terceiro prompt

````markdown
Dúvidas fechadas:

Mantém 1 operação e acrescenta o aviso ao esboço do ecrã de converter e ao CONVERT-005: "Este vídeo já está neste formato. A conversão conta 1 operação." Não cries um requisito novo.
Aceito. Confirma só que o TST-COM-51 mede a orientação tal como o utilizador a vê, e não a largura e a altura gravadas no ficheiro.
Aceito.
````

## Quarto prompt

````markdown
Últimos retoques nos documentos da fase 3. Só docs/. Não alteres código nem configuração, não toques em docs/fase1/ e não faças push.

1. F3-testes.md, secções 1 e 5: há testes com perfil Free que gastam mais de 5 operações por dia (por exemplo TST-MERGE-24, TST-AUDIO-24, TST-CONVERT-03, 22, 23, 25 e 26, TST-COM-24 e 47). Acrescenta a regra: na instância de teste separada, FREE_DAILY_OP sobe para 1000 nestes testes; os limites do perfil Free ficam iguais. Os testes que verificam a quota correm sempre com o valor 5. Percorre todos os testes, calcula as operações que cada um gasta e lista na secção 5 todos os que precisam desta regra. Se as condições de verificação nos requisitos precisarem de o dizer, acrescenta-o lá também.

2. REQ-F3-COM-012, no refinamento: "o tempo e a eliminação dos ficheiros temporários passa" deve ser "passam".

3. diagramas/componentes.puml: Juntar, Áudio e Conversão aparecem soltos dentro do video_tool. Mostra que o worker recebe a tarefa da video_queue e chama cada módulo. Acrescenta a ligação de users ao MongoDB, que falta. Atualiza a frase da F3-arquitetura.md que explica porque não tinham setas.

4. diagramas/dominio.puml: há multiplicidades sobrepostas junto a Utilizador e a Ficheiro. Ajusta só a disposição, sem mudar as relações.

Gera de novo os SVG e confirma que abrem sem erros. Não acrescentes requisitos. No fim, um resumo curto e todas as dúvidas numa só lista numerada.
````

## Quinto prompt

````markdown
Respostas às dúvidas. Só docs/, sem push.

1. TST-COM-47 / REQ-F3-COM-047: o teste contradiz a transição T16. A T16 fica como está. Passa a haver 5 reinícios, com 3 vídeos de 20 s:
   - 1 no arranque (estado "A iniciar"), com brilho: a execução fica Falhada, 0 resultados, todas as operações devolvidas, erro PROCESSING_INTERRUPTED, e um novo pedido é aceite;
   - 2 a meio dos efeitos, com brilho e sem junção: 3 resultados, 3 operações debitadas uma só vez;
   - 2 a meio da junção, com brilho e juntar os 3: 1 vídeo final, 4 operações debitadas uma só vez.
   Em todos: 0 execuções abertas no fim.
   O texto do requisito passa a: "O sistema deve retomar, depois de um reinício do serviço de projetos, uma execução que já começou a processar." O caso do arranque pertence ao REQ-F3-COM-011: refere-o lá.
   Atualiza o critério, o alvo MVP, as condições, as secções 3.4, 5 e 5.1 de F3-testes.md e a T16 (com o código de erro). No catálogo de erros, PROCESSING_INTERRUPTED passa a incluir o reinício no arranque.
2. Sim, corre com 1000 e compara a quota antes e depois de cada execução.
3. As ferramentas assumidas estão certas (no TST-COM-47, conforme o ponto 1). Escreve-as nos dados ou passos dos testes TST-COM-13, 24 e 47, e nas condições de verificação do REQ-F3-COM-024.
4. Mantém a ligação de subscriptions ao MongoDB.
5. Depois disto, corre a verificação dos documentos e faz um só commit local em main com estes ficheiros.
6. docs/fase1/ fica fora desta tarefa. Não mexas nem voltes a perguntar.

Continuam a ser 139 requisitos. No fim, um resumo curto e só dúvidas novas, se houver.
````

## O que foi feito

| Ficheiro | Resumo |
| --- | --- |
| `UC-F3-01`, `UC-F3-02`, `UC-F3-03`, `REQ-F3-COM-comuns` | Decisões fechadas aplicadas, 28 requisitos novos, contradições corrigidas |
| `F3-modelos.md` | Glossário, casos de uso, domínio, estados, atividades e 5 sequências |
| `F3-contratos.md` | Limites, fichas das ferramentas, matriz, quota, erros, mensagens e ecrãs |
| `F3-arquitetura.md` | Riscos, vistas, estilos, padrões, táticas, DA-01 a DA-10, impacto e trabalho futuro |
| `F3-testes.md` | Estratégia, dados, 139 casos, limites, não funcionais e rastreabilidade |
| `diagramas/` | 15 diagramas em PlantUML, com a imagem em SVG, gerados localmente |

## O que foi corrigido pelo caminho

| Problema | Correção |
| --- | --- |
| O espaço em disco era estimado pelo tamanho dos originais, o que contradizia a DA-04 | Estimado pela duração, resolução e fps (REQ-F3-MERGE-026, limite L15) |
| "Alta fica igual" contradizia "alta é maior do que média" num vídeo já editado | Um vídeo editado é escrito uma só vez, com o nível alto (UC-F3-03, RN3 e RN8) |
| Silêncio num vídeo sem som, mesmo quando nenhum tem som | Só há silêncio se outro vídeo da lista tiver som (REQ-F3-MERGE-010) |
| Uma conversão de um vídeo já editado podia ser grátis | Só é grátis quando o resultado é igual ao ficheiro original (REQ-F3-CONVERT-018) |
| O áudio nunca usado era apagado ao fim de 24 h | É apagado com o projeto (REQ-F3-AUDIO-028) |
| A ferramenta de áudio sem alvo saía sem se dizer como | O utilizador é avisado (REQ-F3-AUDIO-030) |
| Um vídeo com rotação nos metadados sai baralhado na base | Novo REQ-F3-COM-051. O problema foi reproduzido uma vez, fora do repositório |
| Pagar a conversão de um vídeo já no formato escolhido podia surpreender | Aviso no ecrã de converter (REQ-F3-CONVERT-005) |
| O TST-COM-51 não dizia como se mede a orientação | Mede-se num fotograma com a rotação aplicada, como o utilizador o vê |
| 11 testes com perfil Free gastavam mais de 5 operações por dia | Regra da quota nos testes e lista em `F3-testes.md`, secção 5.1 |
| Módulos do `video_tool` soltos e ligações ao MongoDB em falta no diagrama de componentes | Ligações acrescentadas |
| O TST-COM-47 contradizia a transição T16 | Só se retoma uma execução que já começou a processar; no arranque, falha com devolução (REQ-F3-COM-011 e 047) |
| Vários erros sem código | Todos têm código e texto no catálogo de `F3-contratos.md` |
| O teste TST-MERGE-19 usava uma falha que dá outro código | Passou a usar uma falha simulada no worker |

A verificação final foi feita com um script temporário, fora do repositório. As dúvidas da primeira volta foram decididas no segundo prompt.
