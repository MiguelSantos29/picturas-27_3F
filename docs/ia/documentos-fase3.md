# Registo de IA — Documentos da fase 3

Ferramenta: Claude Code (Claude Opus 5.6). Data: 27 de dezembro de 2026. Só foram escritos documentos em `docs/`, em doze voltas; a sexta e a décima primeira foram só de leitura. O código e os testes não foram alterados. No fim da segunda, da quinta, da sétima, da oitava, da nona, da décima e da décima segunda volta foram feitos commits locais.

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

## Sexto prompt

Só leitura: não alterou nenhum ficheiro. Deu uma lista de 52 problemas.

````markdown
# Varredura geral aos documentos da fase 3: 4 iterações de 3 voltas, só leitura

Procura erros, falhas, coisas incompletas, ambiguidades e contradições nos documentos da fase 3. Fazes 3 voltas completas e depois repetes esse conjunto mais 3 vezes, à procura do que escapou: 4 iterações, 12 leituras no total.

Não corrijas nada: não alteres ficheiros do repositório, não faças commit nem push e não implementes código. Vai anotando num ficheiro temporário fora do repositório (/tmp/varredura-f3.md), com a iteração e a volta em que estás, para poderes continuar se fores interrompido. Não pares a meio para perguntar. Devolve tudo no fim.

## Âmbito
- docs/UC-F3-01, 02 e 03, docs/REQ-F3-COM-comuns.md, docs/F3-modelos.md, F3-contratos.md, F3-arquitetura.md, F3-testes.md e docs/diagramas/ (.puml e .svg).
- Para confirmar, só leitura: o enunciado em docs/, os slides em docs/Teo/, AGENTS.md, docker-compose.yaml e o código da base em main.
- Fora do âmbito: docs/fase1/ e o ramo f3/01-execucoes.

## Regras
- Em cada volta lê os ficheiros por inteiro. Não uses só pesquisas nem o que te lembras da volta anterior.
- Cada problema precisa de prova: ficheiro, linha e a frase em causa. Numa contradição, cita os dois lados.
- Antes de anotar, tenta provar que estás errado: procura se outro documento já responde. Se responder, não anotes.
- Não inventes problemas para encher nem para justificar uma volta. "Nada novo nesta volta" é uma resposta válida, mas não é razão para parar mais cedo.
- Os requisitos estão congelados. Ideias novas não são erros: põe-nas à parte, em "Trabalho futuro".
- As decisões já tomadas (DA e questões "Decidido") não se rediscutem, exceto se causarem uma contradição ou forem impossíveis de cumprir.
- Os valores "(a confirmar por medição)" não são erros.

## As 3 voltas de cada iteração

### Volta 1: cada documento por si
- Requisitos: vagos, com duas exigências numa só, impossíveis de testar, sem origem, prioridade ou justificação que faça sentido.
- Casos de uso: passos em falta, exceções sem tratamento, fluxos alternativos que não voltam a lado nenhum.
- Contratos: inputs sem validação ou sem erro, outputs por definir, exemplos JSON que não respeitam a própria ficha.
- Diagramas: vê cada SVG em imagem. Texto cortado, setas erradas, UML mal usada.
- Português, termos fora do glossário e tabelas mal formatadas.

### Volta 2: os documentos uns contra os outros e contra a base
- Segue cada um dos 139 requisitos: caso de uso, regra, contrato, componente, decisão, teste e resultado esperado. Todos têm de dizer o mesmo.
- Compara limites, unidades, códigos de erro, textos, contas de quota, estados e nomes em todos os sítios onde aparecem. Refaz as contas.
- Compara os diagramas com o texto e com as tabelas de estados e de mensagens.
- Confirma no código cada afirmação sobre "a base" ou "hoje".
- Confirma se tudo o que o enunciado pede está coberto e indica onde.

### Volta 3: tentar partir o que está escrito
Segue cenários passo a passo nos documentos e anota onde a resposta falta, é dupla ou não é possível:
- as três ferramentas juntas com efeitos, recorte, velocidade, legendas e imagens no mesmo projeto;
- vídeos sem som, com várias faixas, com rotação, com dimensões ímpares, com fps variáveis, com durações e formatos diferentes, e o mesmo nome repetido;
- falha, cancelamento, expiração e reinício em cada estado, e dois acontecimentos ao mesmo tempo;
- passagem da meia-noite UTC a meio de uma execução, quota no limite e mudança de perfil;
- projeto partilhado: quem paga, quem vê o aviso, quem pode cancelar e o que acontece se perder o acesso;
- conjuntos de ferramentas aplicados a projetos diferentes, e vídeos ou áudio eliminados a meio;
- vários workers, disco cheio e fila longa;
- cada teste: é mesmo possível executá-lo com os dados, o perfil e os limites indicados? Falharia se o requisito não fosse cumprido?

## As 4 iterações
Cada iteração faz as 3 voltas completas, com uma forma de ler diferente, para não falhar sempre no mesmo sítio:
- Iteração 1: ordem normal, do início ao fim.
- Iteração 2: ordem inversa. Começa pelos testes e recua até aos requisitos e aos casos de uso. Dentro de cada ficheiro, começa pela última secção.
- Iteração 3: como quem vai programar só com estes documentos. Para cada ferramenta e cada serviço, anota tudo o que terias de adivinhar ou perguntar.
- Iteração 4: como o professor na defesa. Escolhe os pontos mais fracos, faz a pergunta difícil e vê se os documentos respondem.

A partir da iteração 2:
- Começa por listar as secções e os requisitos que tiveram menos atenção até aí, e dá-lhes prioridade.
- Na volta 3, inventa cenários novos em vez de repetir os anteriores.
- Só no fim da iteração comparas com a lista já anotada. Acrescenta apenas o que é novo e corrige o que estava mal anotado.

No fim da iteração 4, revê a lista toda: confirma cada citação e cada linha, junta repetidos e retira falsos alarmes.

## O que devolver no fim, na conversa
1. Resumo: quantos problemas por gravidade, e quantos novos em cada iteração.
2. Tabela com: número, iteração.volta (por exemplo 3.2), gravidade, tipo (erro, contradição, incompleto, ambíguo, forma), ficheiro e linha, problema com a citação, correção proposta.
   - Crítica: contradição ou falha que levaria a implementar mal.
   - Média: falta informação ou há duas leituras possíveis.
   - Baixa: forma, português ou apresentação.
3. Cobertura do enunciado: cada exigência e onde está respondida, ou "em falta".
4. Falsos alarmes que investigaste e afastaste, uma linha cada.
5. Trabalho futuro, no máximo 5 linhas.
6. Todas as dúvidas para mim numa só lista numerada, com a tua sugestão.
7. O que não conseguiste verificar e porquê.
Mostra tudo na resposta, sem me mandares abrir o ficheiro temporário. No fim, corre git status e confirma que não mudou nada no repositório.
````

## Sétimo prompt

````markdown
Aplica as correções dos 52 problemas da varredura. Só docs/. Não alteres código nem configuração, não toques em docs/fase1/ e não faças push. Continuam a ser 139 requisitos: refina os existentes, não cries novos. Aceito a tua sugestão nas 9 dúvidas e a tua correção proposta em todos os problemas, exceto no que está abaixo.

CRÍTICOS
1. Em "A finalizar", alterar ferramentas ou ficheiros é aceite e a execução termina com o que tinha; as alterações contam para a execução seguinte. Se o projeto for apagado nesse estado, os resultados também são apagados. Texto de RUN_FINISHED: "A execução já terminou ou está a guardar os resultados."
2. Como propuseste. Remover num WebM sem som: som igual, saída em MP4 pela regra geral, 0 operações do remover.
3. O video_tool envia ao projects (project_queue) um sinal de atividade no início de cada tentativa e depois, com o progresso, no máximo 1 por minuto. Só isso e as respostas das tarefas renovam o prazo. O progresso para o ecrã continua a ir pelo ws_gateway. Atualiza a tabela de mensagens, a DA-08, a tática Heartbeat e os diagramas onde fizer falta.

MÉDIOS, com correção diferente ou mais precisa
5. Recorte e velocidade com imgId ficam fora do conjunto, com aviso. Junta-os à RC2 e aos REQ-F3-COM-032 e 033. Regista que isto muda o comportamento da base.
8. Não há rota para ler o áudio. O TST-AUDIO-26 passa a verificar que quem não tem acesso não consegue: carregar ou usar o áudio no projeto de A; usar o identificador do áudio de A num projeto seu; ler o ficheiro diretamente do armazenamento sem ligação assinada.
10. Na configuração valida-se a forma (números, início ≥ 0, fim > início). Um recorte fora da duração só se verifica na execução e dá INVALID_TRIM.
11. O TST-COM-30 corre os testes da base e também casos novos de regressão para L1, L2, L3 e L18. L19: confirma primeiro o que test_frame_extraction.py já cobre e acrescenta só o que faltar. Todos entram na tabela de limites.
14. Pedido de estimativa no projects, sem debitar nada: devolve as operações, o modo por vídeo e o tamanho estimado. Define a fórmula do tamanho por formato e qualidade (a confirmar por medição). O carregamento passa a guardar também a rotação e o formato de cor; para vídeos antigos, lê-se quando for preciso.
15. Ao expirar: deixar o sinal de cancelamento, ignorar respostas tardias e apagar a pasta quando o worker responder ou, se ele morreu, no arranque seguinte do projects. T3: prazo novo de 10 min configurável (a confirmar por medição), com PROCESSING_TIMEOUT. Acrescenta-o à tabela de limites.
21. Coluna HTTP no catálogo, só para erros de pedidos: 400 pedido inválido, 403 perfil, permissão ou quota, 409 conflito de estado, 413 tamanho, 415 tipo de ficheiro, 503 originais indisponíveis, 507 disco. Os erros de processamento chegam no evento final e não têm código HTTP.
23. Apagar o projeto cancela a execução e apaga o áudio e a pasta da execução. Os originais e resultados que a base já deixa ficar são uma limitação conhecida da base: regista-a, sem a corrigir.
24. O atalho só se aplica se as ferramentas e os ficheiros forem os mesmos. Nesse caso responde completed: true sem runId.
26. Fórmula do L15: intermédios = soma de (duração × resolução × fps de cada vídeo depois dos efeitos); resultado = 0,5 × duração total × resolução e fps do primeiro vídeo; soma dos dois × 1 bit ÷ 8 + 100 MiB. Os exemplos atuais têm de continuar a dar 198,9 e 767,4 MiB. Junta um exemplo com resoluções diferentes.
28. Usa 0523102 como commit de partida. Explica que o fork só acrescenta docs/ até 32d37e6.
31. Fica como limitação assumida. Se o disco acabar a meio, a execução falha com INSUFFICIENT_STORAGE e devolve as operações.
33. GET /:user/:project/process devolve a última execução: runId, estado, etapa, progresso e falhas. Liga-o aos REQ-F3-COM-015 e 039.

BAIXOS, com correção mais precisa
39. A execução copia o áudio no arranque. O original só fica protegido até a cópia terminar. Acerta a RN16, o REQ-F3-AUDIO-029 e o seu teste.
46. MP3 real de bitrate alto, um pouco abaixo do tamanho pretendido, com o resto preenchido numa etiqueta ID3. Confirma com ffprobe.
50. Atingir o máximo de 4 conjuntos já dá HTTP 409 na base: acrescenta o código PRESET_LIMIT. O código 2000 do worker traduz-se para PROCESSING_FAILED.

ENUNCIADO
- Na F3-arquitetura.md, secção curta "Escolha das funcionalidades": o interesse de cada uma para os stakeholders e a origem. As três vêm do PL2-G4, o meu grupo (UC-VID-012, UC-VID-002, UC-VID-009 e 011). No catálogo do Anexo A, juntar aparece em 6 equipas, áudio em 3 e converter em 8. Completam-se: preparar, tratar o som e entregar.
- Tabela "Por fazer na implementação": AUTHORS.md, README, AGENTS.md, instruções de execução, registo do código reaproveitado, adaptado ou reescrito, e nenhum segredo no código.

CORRIGIR E VERIFICAR
- Cada mudança tem de ficar igual em todos os sítios: requisito, caso de uso, regra, contrato, erro, teste, quota, estados, rastreabilidade e diagrama.
- Experimenta fora do repositório todos os comandos da tabela de dados de teste, com as características reais e não em versão reduzida. Confirma cada um com ffprobe e corrige os que não derem o indicado.
- Gera os SVG alterados e vê-os em imagem.
- Depois, uma leitura integral e nova dos 8 documentos, do início ao fim, só à procura de contradições criadas por estas correções. Corrige as evidentes e lista as outras.
- Acrescenta este pedido ao registo de IA e faz um só commit local em main.

No fim devolve: uma tabela com os 52 números, "feito" ou "diferente do pedido", e onde; os comandos de teste que falharam; o que a leitura final encontrou; as dúvidas novas numa só lista numerada.
````

A meio, o pedido teve um ajuste:

````markdown
Continua a tarefa de onde ficaste, com as mesmas instruções. Só muda isto: não uses rm. Cria uma pasta nova com D=$(mktemp -d) para os vídeos de teste, escreve sempre com o caminho completo ("$D/d01.mp4") e usa ffmpeg -y para substituir. Não precisas de limpar no fim.
````

## Oitavo prompt

Antes deste pedido, as 5 dúvidas da sétima volta foram aceites sem mudar os documentos.

````markdown
Últimas 6 correções nos documentos da fase 3. Só docs/. Não alteres código nem configuração, não toques em docs/fase1/ e não faças push. Continuam a ser 139 requisitos. As respostas às tuas 5 dúvidas anteriores são "sim" a tudo o que propuseste; na 3, a velocidade fora do intervalo continua a falhar só na execução.

1. Acesso recusado. Confirma em apiGateway/auth/auth.js e em checkSharePermission: sem sessão válida, ou num projeto de outra pessoa sem partilha, o gateway responde 401; com partilha só de leitura, o projects responde 403.
   - Contratos, secções 2 e 5.1: explica os dois casos. O 401 é o da base e não ganha código. PERMISSION_DENIED (403) é para quem tem acesso mas não pode editar.
   - Acerta o REQ-F3-AUDIO-026, as suas condições de verificação e o TST-AUDIO-26 (secções 3.2 e 5): 401 sem partilha ou com sessão expirada; PERMISSION_DENIED com partilha só de leitura; INVALID_PARAMETERS com o audioId de A num projeto de B; recusado na leitura direta do armazenamento.
   - Confirma que o TST-COM-02 usa partilha só de leitura.

2. Arranque que falha (T3, L22). O pedido só recebe 201 depois de as tarefas estarem enviadas. Se o arranque falhar antes disso, o próprio pedido recebe o erro com HTTP 503: SOURCE_UNAVAILABLE ou, passado o prazo, PROCESSING_TIMEOUT. A execução fica Falhada e aparece também na consulta da última execução. Se a ligação cair entretanto, o ecrã lê essa consulta. Escreve-o nas secções 5.1, 5.2 e L22 dos contratos, e no TST-COM-11. O título da 5.1 passa a dizer que nada fica debitado no fim.

3. Conjuntos guardados antes desta versão, ou recebidos por partilha, podem trazer um recorte ou uma velocidade com imgId. Ao aplicar, essas ferramentas são ignoradas e o utilizador é avisado; as outras são aplicadas. Acrescenta à RC3, ao REQ-F3-COM-034 e ao seu teste, ao pedido reorder nos contratos, aos avisos da secção 6.3, à DA-10 e à lista "O que muda no comportamento da base". Diz como se distingue aplicar um conjunto de reordenar as ferramentas do próprio projeto, onde o recorte e a velocidade se mantêm.

4. diagramas/seq-cancelar.puml: "[ainda em curso]" passa a "[antes de finalizar]". Gera o SVG e vê-o em imagem. Procura "em curso" nos 8 documentos e corrige só onde contradiga o glossário.

5. TST-CONVERT-26 e D19: os vídeos sintéticos servem para confirmar que a estimativa aparece, mas não representam vídeos reais. Usa também excertos de vídeos de samples/video, se existirem e forem adequados, e diz quantos. Acrescenta aos contratos (1.2) que os fatores são calibrados com estes vídeos antes de se medir o erro, e que a calibração e o teste não usam os mesmos excertos.

6. Contratos, secção 5: uma nota curta a dizer que os erros da base que não são das ferramentas F3 ficam como estão, sem código novo: sessão (401), projeto inexistente (404), conflito de versão (409) e limite de presenças. Confirma no código o estado HTTP de cada um e o que o ecrã faz hoje.

No fim: atualiza todos os sítios onde cada ponto aparece, corre a tua verificação dos documentos, acrescenta este pedido ao registo de IA e faz um só commit local em main. Não faças outra varredura geral. Devolve um resumo curto por ponto e só dúvidas novas.
````

## Nono prompt

````markdown
Respostas às 2 dúvidas. Só docs/, sem código e sem push. Continuam a ser 139 requisitos.

1. Aceito a mudança no gateway, mas a falha é maior. Em apiGateway/auth/auth.js, qualquer ?share=, mesmo inventado, dispensa a comparação entre o utilizador da sessão e o do endereço, em todas as rotas que usam checkToken. Confirma no código:
   - GET /projects/A?share=x chega ao projects sem o share e devolve os projetos de A;
   - PUT /users/A?share=x chega ao users, que não volta a verificar a sessão, e permite mudar os dados e a password de A.
   Regra a escrever:
   - o utilizador da sessão tem de ser o do endereço e, se vier ?owner=, também o do owner; se não for, 401 e o pedido não sai do gateway;
   - a única exceção são as rotas de um projeto concreto que passam o share ao projects, que o valida;
   - em todas as outras rotas, incluindo as de users e a lista e a criação de projetos, o share não dispensa nada.
   A partilha legítima (?owner=...&share=...) continua a funcionar como hoje.
   Atualiza os contratos, a tabela de impacto da arquitetura, a lista "O que muda no comportamento da base", o REQ-F3-AUDIO-026 e o TST-AUDIO-26. Neste teste, com a sessão de B: ?owner=A sem share, lista de projetos de A com share inventado e alteração da conta de A com share inventado dão 401 e não mudam nada; partilhas válidas, de leitura e de edição, continuam a funcionar. O teste corre só com contas de teste.

2. Vou gravar 6 vídeos meus de telemóvel, com cerca de 1 minuto, 1080p, 30 fps e sem HDR. Ficam fora do Git; nos documentos fica só a descrição e a forma de os preparar, incluindo retirar os metadados de localização.
   - Calibração: 2 desses vídeos, 2 excertos de 25 s de cada.
   - Teste: os outros 4 vídeos, 2 excertos de 25 s de cada, mais 1 do Mandela e 1 sintético: 10 no total.
   - Critério: erro até 30% em pelo menos 8 dos 10 e em pelo menos 7 dos 8 reais. O relatório mostra os 10 valores.
   Atualiza a D19, o TST-CONVERT-26, a secção das medições, o REQ-F3-CONVERT-026 e a secção 1.2 dos contratos, para dizerem todos o mesmo.

No fim: corre a tua verificação dos documentos, atualiza o registo de IA e faz um só commit local em main. Devolve um resumo curto e só dúvidas novas.
````

## Décimo prompt

````markdown
Respostas às 3 dúvidas. Só docs/, sem código e sem push. Continuam a ser 139 requisitos.

1. Sim, só limitação conhecida da base. Nas limitações da arquitetura e no trabalho futuro: as rotas de /subscriptions não verificam a sessão; corrigir implica mudar também o frontend, que hoje não envia o token nesses pedidos.

2. Sim, só limitação, junto com a 1. Confirma e acrescenta que POST /users/ também aceita type "premium" no registo. Escreve a consequência: a quota diária das ferramentas F3 é tão fiável como o perfil guardado em users, e quem mudar o perfil por estas vias fica sem limite.

3. Aceito, mas corrige a justificação: o ecrã usa a rota. frontend/app/share/[linkId]/page.tsx chama fetchSharedProject quando há sessão, sem ?share=. Hoje recebe 401 e a página mostra "Invalid or revoked link". Escreve:
   - a rota passa a exigir só sessão válida; o projects valida a ligação e responde 404 se não existir e 410 se tiver sido revogada;
   - na lista "O que muda no comportamento da base", que a página de partilha passa a abrir para quem já tem sessão;
   - no TST-AUDIO-26, ou no teste de regressão se encaixar melhor: com sessão, abrir uma ligação válida mostra o projeto; uma revogada mostra o aviso; sem sessão continua a pedir login.
   Procura nos documentos a frase de que o ecrã não usa a rota e corrige-a.

A regra do gateway fica fechada aqui. Outras falhas da base em contas ou pagamentos vão diretas para as limitações, sem perguntar. Pergunta só se tocarem em projetos, ficheiros ou execuções.
````

## Décimo primeiro prompt

````markdown
# Varredura geral aos documentos da fase 3: 4 iterações de 3 voltas, só leitura

Procura erros, falhas, coisas incompletas, ambiguidades e contradições nos documentos da fase 3. Fazes 3 voltas completas e depois repetes esse conjunto mais 3 vezes, à procura do que escapou: 4 iterações, 12 leituras no total.

Não corrijas nada: não alteres ficheiros do repositório, não faças commit nem push e não implementes código. Não uses rm. Vai anotando num ficheiro temporário novo, fora do repositório (/tmp/varredura-f3-2.md), com a iteração e a volta em que estás, para poderes continuar se fores interrompido. Não pares a meio para perguntar. Devolve tudo no fim.

Antes de começar, corre git status e git log -1. Se houver alterações por guardar em docs/, diz-me e não comeces.

## Âmbito
- docs/UC-F3-01, 02 e 03, docs/REQ-F3-COM-comuns.md, docs/F3-modelos.md, F3-contratos.md, F3-arquitetura.md, F3-testes.md e docs/diagramas/ (.puml e .svg).
- Para confirmar, só leitura: o enunciado em docs/, os slides em docs/Teo/, AGENTS.md, docker-compose.yaml e o código da base em main.
- Fora do âmbito: docs/fase1/ e o ramo f3/01-execucoes.

## Regras
- Em cada volta lê os ficheiros por inteiro. Não uses só pesquisas nem o que te lembras da volta anterior.
- Regista no ficheiro temporário cada ficheiro lido por inteiro em cada volta. No fim, mostra essa contagem. Se não fizeres alguma leitura, diz qual: não a contes como feita.
- Cada problema precisa de prova: ficheiro, linha e a frase em causa. Numa contradição, cita os dois lados.
- Antes de anotar, tenta provar que estás errado: procura se outro documento já responde. Se responder, não anotes.
- Não inventes problemas para encher nem para justificar uma volta. "Nada novo nesta volta" é uma resposta válida, mas não é razão para parar mais cedo.
- Os requisitos estão congelados em 139. Ideias novas não são erros: põe-nas à parte, em "Trabalho futuro".
- As decisões já tomadas (DA, questões "Decidido", limitações conhecidas e trabalho futuro) não se rediscutem, exceto se causarem uma contradição ou forem impossíveis de cumprir.
- Os valores "(a confirmar por medição)" não são erros.
- Os 52 problemas da varredura anterior e as 6 correções seguintes já foram tratados. Só os voltes a apontar se a correção estiver errada, incompleta ou tiver criado uma contradição.

## As 3 voltas de cada iteração

### Volta 1: cada documento por si
- Requisitos: vagos, com duas exigências numa só, impossíveis de testar, sem origem, prioridade ou justificação que faça sentido.
- Casos de uso: passos em falta, exceções sem tratamento, fluxos alternativos que não voltam a lado nenhum.
- Contratos: inputs sem validação ou sem erro, outputs por definir, exemplos JSON que não respeitam a própria ficha.
- Diagramas: vê cada SVG em imagem. Texto cortado, setas erradas, UML mal usada.
- Português, termos fora do glossário e tabelas mal formatadas.

### Volta 2: os documentos uns contra os outros e contra a base
- Segue cada um dos 139 requisitos: caso de uso, regra, contrato, componente, decisão, teste e resultado esperado. Todos têm de dizer o mesmo.
- Compara limites, unidades, códigos de erro, estados HTTP, textos, contas de quota, estados e nomes em todos os sítios onde aparecem. Refaz as contas.
- Compara os diagramas com o texto e com as tabelas de estados e de mensagens.
- Confirma no código cada afirmação sobre "a base" ou "hoje". Segue cada pedido HTTP novo ou alterado desde o api_gateway até ao serviço.
- Confirma se tudo o que o enunciado pede está coberto e indica onde.

### Volta 3: tentar partir o que está escrito
Segue cenários passo a passo nos documentos e anota onde a resposta falta, é dupla ou não é possível:
- as três ferramentas juntas com efeitos, recorte, velocidade, legendas e imagens no mesmo projeto;
- vídeos sem som, com várias faixas, com rotação, com dimensões ímpares, com fps variáveis, com durações e formatos diferentes, e o mesmo nome repetido;
- falha, cancelamento, expiração e reinício em cada estado, e dois acontecimentos ao mesmo tempo;
- passagem da meia-noite UTC a meio de uma execução, quota no limite e mudança de perfil;
- projeto partilhado: quem paga, quem vê o aviso, quem pode cancelar e o que acontece se perder o acesso;
- conjuntos de ferramentas antigos, partilhados e aplicados a projetos diferentes, e vídeos ou áudio eliminados a meio;
- vários workers, disco cheio e fila longa;
- cada teste: é mesmo possível executá-lo com os dados, o perfil e os limites indicados? Falharia se o requisito não fosse cumprido?

## As 4 iterações
Cada iteração faz as 3 voltas completas, com uma forma de ler diferente, para não falhar sempre no mesmo sítio:
- Iteração 1: ordem normal, do início ao fim, com atenção ao que mudou desde 8d73f12.
- Iteração 2: ordem inversa. Começa pelos testes e recua até aos requisitos e aos casos de uso. Dentro de cada ficheiro, começa pela última secção.
- Iteração 3: como quem vai programar só com estes documentos. Para cada ferramenta e cada serviço, anota tudo o que terias de adivinhar ou perguntar.
- Iteração 4: como o professor na defesa. Escolhe os pontos mais fracos, faz a pergunta difícil e vê se os documentos respondem.

A partir da iteração 2:
- Começa por listar as secções e os requisitos que tiveram menos atenção até aí, e dá-lhes prioridade.
- Na volta 3, inventa cenários novos em vez de repetir os anteriores.
- Só no fim da iteração comparas com a lista já anotada. Acrescenta apenas o que é novo e corrige o que estava mal anotado.

No fim da iteração 4, revê a lista toda: confirma cada citação e cada linha, junta repetidos e retira falsos alarmes.

## O que devolver no fim, na conversa
1. Resumo: quantos problemas por gravidade, quantos novos em cada iteração e quantas leituras completas fizeste de cada ficheiro.
2. Tabela com: número, iteração.volta (por exemplo 3.2), gravidade, tipo (erro, contradição, incompleto, ambíguo, forma), ficheiro e linha, problema com a citação, correção proposta.
   - Crítica: contradição ou falha que levaria a implementar mal.
   - Média: falta informação ou há duas leituras possíveis.
   - Baixa: forma, português ou apresentação.
3. Correções anteriores (as 52 e as 6) que ficaram erradas ou incompletas.
4. Cobertura do enunciado: cada exigência e onde está respondida, ou "em falta".
5. Falsos alarmes que investigaste e afastaste, uma linha cada.
6. Trabalho futuro, no máximo 5 linhas.
7. Todas as dúvidas para mim numa só lista numerada, com a tua sugestão.
8. O que não conseguiste verificar e porquê.
Mostra tudo na resposta, sem me mandares abrir o ficheiro temporário. No fim, corre git status e confirma que não mudou nada no repositório.
````

A IA entregou 28 problemas, mas só fez 2 das 12 leituras completas de cada documento, e disse-o na resposta.

## Décimo segundo prompt

````markdown
Fecho da parte dos requisitos: aplica as 28 correções. Só docs/, sem código, sem configuração e sem push. Continuam a ser 139 requisitos. Aplica a tua correção proposta em todos os pontos, com estas decisões:

Dúvidas
1. Portos: em vez de deixares de publicar só dois, todos os portos do docker-compose.yaml passam a 127.0.0.1, exceto o do nginx (8080). Assim o README continua válido para depurar.
   Falta a via pior: o nginx publica /s3-console/, que dá a consola do SeaweedFS (porto 8888) sem pedir sessão. Foi confirmado com a imagem 4.47: lista e devolve os ficheiros. A rota /s3-console/ sai do nginx; /s3/ fica, porque exige endereço assinado. Escreve isto na arquitetura (impacto do nginx e do compose, vista de deployment se for preciso), nos contratos, em "O que muda no comportamento da base" e na lista do README a atualizar. No TST-AUDIO-26 acrescenta: /s3-console/ não devolve ficheiros nem listagens, /s3/ sem assinatura é recusado, e só o porto 8080 aceita ligações de outra máquina.
2. Sim: atalho só com custo 0, última execução Concluída sem falhas, e as mesmas ferramentas e ficheiros.
3. Sim: recodificar. O REQ-F3-AUDIO-006 passa a dizer H.264 de 8 bits. Acerta também o juntar, se tiver a mesma cópia.
4. Sim: proxy_read_timeout de 11 min em /api-gateway/. Diz que tem de ficar sempre acima do L22 e que quem mudar um muda o outro. Se a ligação cair na mesma, o ecrã lê a última execução.
5. Sim: limite de memória só no video_tool, por réplica, com valor a confirmar por medição. Se o limite for atingido e o worker cair, vale a regra das 2 tentativas e PROCESSING_INTERRUPTED. Justifica numa linha porque os outros não têm.
6. Sim: 409 com RUN_CANCELLED. Liga-o ao requisito do cancelamento que já existe.

Esclarecimentos
- N.º 3: com junção por acabar, devolve tudo o que servia o vídeo final: os efeitos de todos os vídeos da lista, mesmo os já prontos, a junção, o áudio final e a conversão do final. Os ficheiros fora da lista já prontos ficam e são pagos.
- N.º 5: em qualquer falha do arranque, nada fica debitado no fim. Débito recusado: QUOTA_EXCEEDED. Conflito de versão: o 409 da base. Falha na fila ou a copiar o áudio: 503, com um código que já exista no catálogo, se servir.
- N.º 7: débito e devolução identificados pela execução, para repetir o pedido não debitar nem devolver duas vezes. A devolução vai para o dia do débito.
- N.º 9: não cries validação nova para as ferramentas da base. INVALID_PARAMETERS por campo ou valor aplica-se só às ferramentas F3; as da base ficam como estão.
- N.º 10: o cancelamento repõe o valor que chargedAdvancedTools tinha antes da execução.
- N.º 12: sem conversão, estimatedBytes e mode não vêm na resposta.
- N.º 28: conta esses ficheiros na fórmula e refaz os exemplos.

Limitação a confirmar: em wsGateway/index.js, vê se join-project deixa entrar na sala de um projeto sem verificar o acesso. Se deixar, regista-o nas limitações da base.

Verificações finais
- Abre os slides em docs/Teo/ que a arquitetura cita e confirma cada página.
- Reabre e lê por inteiro, depois das correções, cada ficheiro que alteraste. Uma vez chega, mas tem de ser mesmo feita.
- Refaz as contas afetadas, gera os SVG alterados e vê-os em imagem.
- Corre a tua verificação dos documentos, atualiza o registo de IA e faz um só commit local em main.

Devolve um resumo curto por número e só dúvidas que impeçam de implementar.
````

## Décimo terceiro prompt

````markdown
# Varredura geral aos documentos da fase 3: 4 iterações de 3 voltas, só leitura

Procura erros, falhas, coisas incompletas, ambiguidades e contradições nos documentos da fase 3. Fazes 3 voltas completas e depois repetes esse conjunto mais 3 vezes, à procura do que escapou: 4 iterações, 12 leituras no total.

Não corrijas nada: não alteres ficheiros do repositório, não faças commit nem push e não implementes código. Não uses rm. Vai anotando num ficheiro temporário novo, fora do repositório (/tmp/varredura-f3-2.md), com a iteração e a volta em que estás, para poderes continuar se fores interrompido. Não pares a meio para perguntar. Devolve tudo no fim.

Antes de começar, corre git status e git log -1. Se houver alterações por guardar em docs/, diz-me e não comeces.

## Âmbito
- docs/UC-F3-01, 02 e 03, docs/REQ-F3-COM-comuns.md, docs/F3-modelos.md, F3-contratos.md, F3-arquitetura.md, F3-testes.md e docs/diagramas/ (.puml e .svg).
- Para confirmar, só leitura: o enunciado em docs/, os slides em docs/Teo/, AGENTS.md, docker-compose.yaml e o código da base em main.
- Fora do âmbito: docs/fase1/ e o ramo f3/01-execucoes.

## Regras
- Em cada volta lê os ficheiros por inteiro. Não uses só pesquisas nem o que te lembras da volta anterior.
- Regista no ficheiro temporário cada ficheiro lido por inteiro em cada volta. No fim, mostra essa contagem. Se não fizeres alguma leitura, diz qual: não a contes como feita.
- Cada problema precisa de prova: ficheiro, linha e a frase em causa. Numa contradição, cita os dois lados.
- Antes de anotar, tenta provar que estás errado: procura se outro documento já responde. Se responder, não anotes.
- Não inventes problemas para encher nem para justificar uma volta. "Nada novo nesta volta" é uma resposta válida, mas não é razão para parar mais cedo.
- Os requisitos estão congelados em 139. Ideias novas não são erros: põe-nas à parte, em "Trabalho futuro".
- As decisões já tomadas (DA, questões "Decidido", limitações conhecidas e trabalho futuro) não se rediscutem, exceto se causarem uma contradição ou forem impossíveis de cumprir.
- Os valores "(a confirmar por medição)" não são erros.
- Os 52 problemas da varredura anterior e as 6 correções seguintes já foram tratados. Só os voltes a apontar se a correção estiver errada, incompleta ou tiver criado uma contradição.

## As 3 voltas de cada iteração

### Volta 1: cada documento por si
- Requisitos: vagos, com duas exigências numa só, impossíveis de testar, sem origem, prioridade ou justificação que faça sentido.
- Casos de uso: passos em falta, exceções sem tratamento, fluxos alternativos que não voltam a lado nenhum.
- Contratos: inputs sem validação ou sem erro, outputs por definir, exemplos JSON que não respeitam a própria ficha.
- Diagramas: vê cada SVG em imagem. Texto cortado, setas erradas, UML mal usada.
- Português, termos fora do glossário e tabelas mal formatadas.

### Volta 2: os documentos uns contra os outros e contra a base
- Segue cada um dos 139 requisitos: caso de uso, regra, contrato, componente, decisão, teste e resultado esperado. Todos têm de dizer o mesmo.
- Compara limites, unidades, códigos de erro, estados HTTP, textos, contas de quota, estados e nomes em todos os sítios onde aparecem. Refaz as contas.
- Compara os diagramas com o texto e com as tabelas de estados e de mensagens.
- Confirma no código cada afirmação sobre "a base" ou "hoje". Segue cada pedido HTTP novo ou alterado desde o api_gateway até ao serviço.
- Confirma se tudo o que o enunciado pede está coberto e indica onde.

### Volta 3: tentar partir o que está escrito
Segue cenários passo a passo nos documentos e anota onde a resposta falta, é dupla ou não é possível:
- as três ferramentas juntas com efeitos, recorte, velocidade, legendas e imagens no mesmo projeto;
- vídeos sem som, com várias faixas, com rotação, com dimensões ímpares, com fps variáveis, com durações e formatos diferentes, e o mesmo nome repetido;
- falha, cancelamento, expiração e reinício em cada estado, e dois acontecimentos ao mesmo tempo;
- passagem da meia-noite UTC a meio de uma execução, quota no limite e mudança de perfil;
- projeto partilhado: quem paga, quem vê o aviso, quem pode cancelar e o que acontece se perder o acesso;
- conjuntos de ferramentas antigos, partilhados e aplicados a projetos diferentes, e vídeos ou áudio eliminados a meio;
- vários workers, disco cheio e fila longa;
- cada teste: é mesmo possível executá-lo com os dados, o perfil e os limites indicados? Falharia se o requisito não fosse cumprido?

## As 4 iterações
Cada iteração faz as 3 voltas completas, com uma forma de ler diferente, para não falhar sempre no mesmo sítio:
- Iteração 1: ordem normal, do início ao fim, com atenção ao que mudou desde 8d73f12.
- Iteração 2: ordem inversa. Começa pelos testes e recua até aos requisitos e aos casos de uso. Dentro de cada ficheiro, começa pela última secção.
- Iteração 3: como quem vai programar só com estes documentos. Para cada ferramenta e cada serviço, anota tudo o que terias de adivinhar ou perguntar.
- Iteração 4: como o professor na defesa. Escolhe os pontos mais fracos, faz a pergunta difícil e vê se os documentos respondem.

A partir da iteração 2:
- Começa por listar as secções e os requisitos que tiveram menos atenção até aí, e dá-lhes prioridade.
- Na volta 3, inventa cenários novos em vez de repetir os anteriores.
- Só no fim da iteração comparas com a lista já anotada. Acrescenta apenas o que é novo e corrige o que estava mal anotado.

No fim da iteração 4, revê a lista toda: confirma cada citação e cada linha, junta repetidos e retira falsos alarmes.

## O que devolver no fim, na conversa
1. Resumo: quantos problemas por gravidade, quantos novos em cada iteração e quantas leituras completas fizeste de cada ficheiro.
2. Tabela com: número, iteração.volta (por exemplo 3.2), gravidade, tipo (erro, contradição, incompleto, ambíguo, forma), ficheiro e linha, problema com a citação, correção proposta.
   - Crítica: contradição ou falha que levaria a implementar mal.
   - Média: falta informação ou há duas leituras possíveis.
   - Baixa: forma, português ou apresentação.
3. Correções anteriores (as 52 e as 6) que ficaram erradas ou incompletas.
4. Cobertura do enunciado: cada exigência e onde está respondida, ou "em falta".
5. Falsos alarmes que investigaste e afastaste, uma linha cada.
6. Trabalho futuro, no máximo 5 linhas.
7. Todas as dúvidas para mim numa só lista numerada, com a tua sugestão.
8. O que não conseguiste verificar e porquê.
Mostra tudo na resposta, sem me mandares abrir o ficheiro temporário. No fim, corre git status e confirma que não mudou nada no repositório.




Atualização: a versão a rever é o commit fd93b6b. Além das 52 e das 6 correções, já foram tratadas mais 28, as regras de sessão do api_gateway, os portos e a consola do armazenamento. Valem as mesmas regras: só voltes a apontá-las se estiverem erradas, incompletas ou em contradição.
Escreve em /tmp/varredura-f3-3.md, para não misturar com a anterior.
Na iteração 1, dá atenção ao que mudou desde 02aebad.
As 12 leituras são mesmo para fazer: abre os ficheiros em cada volta. Se não as fizeres, diz logo no início da resposta.
Separa no resumo o que impede de implementar do que é só melhoria.
````

A IA entregou 41 problemas. Leu os 8 documentos por inteiro 12 vezes, mas os diagramas em imagem só 4, e disse-o na resposta.

## Décimo quarto prompt

````markdown
Aplica as 41 correções da varredura aos documentos da fase 3, a partir de fd93b6b. Só docs/, sem código, sem configuração e sem push. Continuam a ser 139 requisitos: liga cada caso novo a um requisito e a um teste que já existam. Usa a tua correção proposta, com estas decisões:

Dúvidas
1. Sim, cópia igual e sem gastar quota, mas só numa execução com pelo menos uma ferramenta F3. Sem ferramentas F3, fica como na base (REQ-F3-COM-030).
2. Sim. Nova transição A finalizar → Falhada: 3 tentativas de guardar; depois apaga o que foi guardado, devolve tudo, mantém os resultados anteriores e liberta o projeto. Usa um código que já exista. Se o projeto tiver sido apagado entretanto, vale a RC6.
3. Sim: Concluída com falhas substitui os anteriores; Falhada e Cancelada mantêm-nos.
4. Sim: aceitar, ignorar e contar 0. O anónimo continua a não poder guardar a parte video. Se nenhuma ferramenta tiver nada para fazer no projeto, a execução é recusada, como a base já faz.
5. Corrigir. Atenção: users/routes/users.js chama https://projects:10002/projects/<id>, mas o serviço está em https://projects:9001/<id>, como em apiGateway/routes/projects.js. Estão errados o porto e o caminho. Ao apagar a conta, cada projeto segue as regras de apagar um projeto: execução, pasta e áudio. Liga ao REQ-F3-AUDIO-028.
6. Sim: 0,1 s mais 1 fotograma por vídeo da lista. A tabela de saída, o REQ-F3-MERGE-013, o REQ-F3-MERGE-022 e os testes dizem todos o mesmo.

Esclarecimentos
- N.º 1: campo output.allowCopy, verdadeiro ou falso, decidido pelo projects. O worker só copia se for verdadeiro e se nada tiver alterado essa faixa. Ao extrair, o format é m4a.
- N.º 3 e 4: acerta T5, T6, T7, T9, T10, T14 e T15, a tabela e o diagrama. "Resultado pronto" é um ficheiro que o utilizador vai receber. Entra no glossário.
- N.º 5 e 22: a versão compara-se uma só vez, antes do débito. Em conflito, o pedido recebe o 409 da base e não fica nenhuma execução registada. A linha sai da tabela do L22 e o caso do TST-COM-11 passa a verificar isto. Depois dessa comparação, um ficheiro novo entra só na execução seguinte e mudar ferramentas é sempre T4.
- N.º 6: cancelar deixa de exigir X-Project-Version. Entra em "O que muda no comportamento da base".
- N.º 8: numa execução deixa de sair process-error. process-update continua só para o progresso das imagens e não indica o fim. O fim é sempre process-finished.
- N.º 9: users sem resposta no débito dá 503 com PROCESSING_INTERRUPTED e envia a devolução, que fecha a execução. Uma devolução que falha fica pendente no registo e é repetida com o mesmo runId, também no arranque do projects.
- N.º 14: todas as tarefas respondem, incluindo as descartadas na fila. A pasta sai com a última resposta ou no arranque seguinte.
- N.º 16: o sinal vem de uma linha de execução à parte. Mostra que o processo está vivo, não que o ffmpeg avança: isso continua a ser do L13. O convert_tool usa o mesmo mecanismo.
- N.º 21: prazo novo, CRF 12 e paragem só em cadeias com ferramentas F3 ou no cancelamento. Sem ferramentas F3, as legendas dão o mesmo resultado da base.
- N.º 31: o processo principal de um contentor ignora um SIGKILL ou SIGSTOP enviado de dentro. O video_tool passa a ter init: true no compose, para o worker não ser o processo principal. Os TST-COM-27 e TST-COM-50 atuam sobre o processo do worker. Marca como "a confirmar na implementação".

No fim
- Reabre e lê por inteiro cada ficheiro alterado e percorre a tabela de estados com estes casos: V1 pronto e V2 falhado, os dois na lista; junção pronta antes das imagens; falha ao guardar; expiração em cada estado; ficheiro novo no arranque; cancelar no arranque.
- Refaz as contas afetadas, gera os SVG alterados e vê-os em imagem.
- Corre a tua verificação dos documentos, atualiza o registo de IA e faz um só commit local em main.
- Não faças outra varredura. Devolve um resumo curto por número e só dúvidas que impeçam de implementar.
````

## Décimo quinto prompt

````markdown
Verificação final dos diagramas e das 41 correções da fase 3. Não é para implementar: só podes mudar ficheiros em docs/, e nunca em docs/fase1/.

ANTES
- git status limpo e main em 43a7c67. Se não estiver, para e diz-me.
- Lê por inteiro F3-modelos.md, F3-contratos.md, F3-arquitetura.md, REQ-F3-COM-comuns.md e os três UC-F3. Consulta o código sempre que um diagrama mostre algo que já existe.

PARTE A: os 15 diagramas de docs/diagramas/
Para cada um, lê o .puml, gera o SVG de novo e abre-o como imagem. Não avalies só pelo código.

1. Todos: o SVG corresponde ao .puml atual; está referido no documento certo; os nomes são iguais aos do glossário e dos contratos; a legenda e as cores (existe, alterado, novo) estão certas; não há texto cortado, tapado ou ilegível numa página A4.
2. casos-de-uso: atores e heranças, permissões do anónimo e do registado, e os casos da base afetados iguais aos dos documentos.
3. dominio (o nosso diagrama de classes, ao nível dos conceitos): entidades, atributos, multiplicidades e sentido de cada associação contra a secção de dados dos contratos e os modelos atuais do código.
4. componentes e deployment: cada serviço, fila, base de dados, porto, réplica e ligação contra docker-compose, nginx e as decisões DA. O que já existe confirma-se no código; o que é novo, nos documentos.
5. estados-execucao: faz uma tabela com T1 a T18 e confirma, para cada uma, origem, destino, condição e efeito na quota. Nenhuma pode faltar, sobrar ou ter duas saídas possíveis.
6. atividades-projeto: todos os caminhos chegam a um fim e coincidem com os estados e com os fluxos dos UC.
7. seq-juntar, seq-juntar-falha, seq-substituir-audio, seq-converter-mov e seq-cancelar: segue cada mensagem por ordem. Confirma emissor, recetor, tipo (pedido ou resposta), nome do evento, momento do débito e da devolução, número de operações e estado final contra os contratos, os UC e os requisitos.
8. ecra-juntar, ecra-audio, ecra-converter e ecra-execucao: campos, opções, limites, valores por omissão, textos e contas dos exemplos contra os UC e os contratos.
9. Entre diagramas: o mesmo serviço, evento, estado ou regra não pode aparecer de duas formas diferentes.

PARTE B: as 41 correções
Vê a lista em git show 43a7c67 e em docs/ia/documentos-fase3.md. Para cada uma, abre o sítio corrigido e procura a mesma regra nos outros documentos e diagramas. Classifica como: certa, incompleta ou criou contradição. Não te fies no resumo do commit. Se não conseguires identificar alguma das 41, diz quais.

CORRIGIR
- Corrige os erros factuais, as contradições e o que não se consiga ler. Se mudares um .puml, gera o SVG e volta a vê-lo.
- Não mudes por gosto, não redesenhes o que está certo e não cries diagramas, requisitos ou decisões novas. Zero problemas é um resultado válido.
- Se a correção exigir uma decisão que os documentos não tomam, não decidas: põe na lista de dúvidas, com a tua recomendação.
- Depois de corrigir, repete a verificação só nos diagramas e regras em que mexeste.
- Não uses rm. Para temporários, usa mktemp -d.
- Não pares a meio para perguntar.
- Se mudares alguma coisa, atualiza o registo de IA e faz um só commit local. Sem push.

NO FIM, devolve
1. Tabela dos 15 diagramas: nome, comparado com quê, resultado (certo ou corrigido) e o que mudou.
2. Tabela T1 a T18: certo ou corrigido.
3. As 41 correções, uma linha cada: certa, incompleta ou criou contradição, com ficheiro e secção.
4. Problemas encontrados, por gravidade (crítico, médio, baixo), com o ficheiro, a prova e a correção.
5. O que não conseguiste verificar.
6. Uma só lista numerada de dúvidas.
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
| 52 problemas encontrados na varredura (sexto prompt) | Corrigidos em todos os documentos onde aparecem, sem requisitos novos |
| O progresso só ia para o ecrã, por isso não podia renovar o prazo da execução | Sinal de atividade do worker para o `projects` (DA-08) |
| Alguns comandos dos dados de teste não davam o indicado (D07, D14, A8) | Todos experimentados fora do repositório e confirmados com ffprobe |
| O pedido da última execução usava um caminho que a base já usa para o ZIP | Passou para `GET .../process/run` |
| A leitura final encontrou contradições criadas pelas correções | Corrigidas: devolução da junção em T7, T13 e T15, exemplo da estimativa, limites da velocidade e dos fotogramas, mudanças face à base |
| Os documentos diziam que quem não tem partilha recebia PERMISSION_DENIED | Recebe o 401 da base; PERMISSION_DENIED é só para partilha de leitura |
| Na base, `owner` sem `share`, ou um `share` inventado, passa pela verificação do gateway | O gateway compara sempre a sessão com o endereço e com o `owner`; só as rotas de um projeto aceitam `share` (REQ-F3-AUDIO-026) |
| A estimativa do tamanho era testada quase só com vídeos sintéticos | Passa a usar vídeos de telemóvel, separados entre calibração e teste |
| A IA disse, na resposta da nona volta, que o ecrã não usava `GET /share/:shareId/project` | Usa: a página de partilha chama-a. Com sessão válida, a página passa a abrir |
| 28 problemas encontrados na segunda varredura (décimo primeiro prompt) | Corrigidos em todos os documentos onde aparecem, sem requisitos novos |
| Os portos dos serviços internos e `/s3-console/` davam os ficheiros sem sessão | Os portos passam a `127.0.0.1`, exceto o 8080, e a rota sai do `nginx` (REQ-F3-AUDIO-026) |
| A IA tinha afastado o problema do prazo do `nginx`, porque leu os 3600 s que só valem em `/socket.io` | Prazo de 11 min em `/api-gateway/`, sempre acima do prazo do arranque (L22) |
| A primeira fórmula do disco deixava de fora as cópias dos originais, os vídeos retirados e a cópia do MOV | Contam na fórmula; exemplos e TST-MERGE-26 refeitos (L15) |
| A IA disse que `GET /users/validate/:user` não verificava a sessão | Verifica, no `users`. Só `GET /users/:user` fica como limitação da base |
| Um conjunto antigo podia trazer o recorte de um vídeo de outro projeto | É ignorado ao aplicar, com aviso (RC3) |
| 41 problemas encontrados na terceira varredura (décimo terceiro prompt) | Corrigidos em todos os documentos onde aparecem, sem requisitos novos |
| Nada dizia o que acontece quando os resultados não se conseguem guardar | Transição T18: 3 tentativas, depois Falhada, com tudo devolvido (L24) |
| Com um vídeo da lista pronto e outro falhado, a tabela de estados não dizia onde a execução acabava | "Resultado pronto" definido no glossário; T5 a T7, T9, T10, T14 e T15 reescritas |
| Alterar o projeto durante o arranque dava um conflito de versão em vez de cancelar | A versão compara-se uma só vez, antes do débito, e o arranque deixa de a subir |
| Apagar uma conta não apagava os projetos, porque o `users` chama um endereço errado | Endereço certo, com as regras de apagar um projeto (REQ-F3-AUDIO-028) |
| Os testes que param o worker atuavam sobre o processo principal do contentor, que ignora esses sinais enviados de dentro | `init: true` no `video_tool`, a confirmar na implementação |
| O REQ-F3-COM-050 estava ligado à DA-01, mas o mecanismo está na DA-07 | Ligado à DA-07 na arquitetura e na matriz |
| Verificação final (décimo quinto prompt): os diagramas de componentes e de deployment não mostravam que o `users` chama o `projects` ao apagar uma conta | Ligação acrescentada; nos componentes, também as do `projects` ao MongoDB e ao armazenamento e os avisos do worker |
| Nas sequências de juntar e de converter, o `projects` guardava diretamente no SeaweedFS | Guarda pelo `img_storage`, como no código |
| Faltavam no diagrama de casos de uso três casos da base que os documentos mudam | Eliminar um ficheiro ou o projeto, abrir um projeto partilhado e apagar a conta |
| O esboço da execução devolvia só "as operações deste vídeo", e os tamanhos do esboço de converter não batiam com os do esboço de juntar | Textos e contas dos exemplos acertados |
| Componentes, domínio e atividades ficavam com letra abaixo de 6 pt numa página A4 | Disposição e letra ajustadas |

A verificação final foi feita com um script temporário, fora do repositório. As dúvidas da primeira volta foram decididas no segundo prompt.
