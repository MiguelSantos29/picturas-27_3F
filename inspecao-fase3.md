# Inspeção da fase 3

Commit inspecionado: `d16f93e`, no ramo `f3/5-fecho`. Só leitura: nada foi corrigido.

## Totais

| Gravidade | Passagem 1 | Passagem 2 | Passagem 3 | Total |
| --- | --- | --- | --- | --- |
| Alta | 2 | 0 | 1 | 3 |
| Média | 21 | 0 | 1 | 22 |
| Baixa | 24 | 1 | 0 | 25 |

Retirados: 7. Dos 50 problemas, 13 já vêm da base.

## Como ler

- "Já vem da base" quer dizer que o problema já existia no commit 0523102.
- "Experimentado" quer dizer que foi visto a acontecer. "Só lido" quer dizer que foi confirmado nos dois ficheiros.
- As passagens 1 e 2 correram em parte misturadas e os problemas só foram escritos aqui no fim. Por isso, a passagem indicada em alguns é aproximada.

## Lista

- **1** (alta, passagem 1, da base): Um identificador mal formado faz cair o serviço projects
- **2** (alta, passagem 3, da base): Um `share` em forma de objeto também faz cair o serviço projects
- **3** (alta, passagem 1, da base): Dois descarregamentos do ZIP ao mesmo tempo dão erro ou um ZIP incompleto
- **4** (média, passagem 1): Na página de partilha, um M4A aparece como imagem partida
- **5** (média, passagem 1): Exportar para PDF falha, sem aviso, quando os resultados são WebP
- **6** (média, passagem 1, da base): A pré-visualização guardada de um projeto dá 404 noutro projeto
- **7** (média, passagem 1, da base): O registo de uma conta escreve a palavra-passe na consola
- **8** (média, passagem 1, da base): A limitação "resultado mais antigo" está mal descrita
- **9** (média, passagem 1): Os contratos chamam propostas a exemplos já implementados
- **10** (média, passagem 1): O exemplo da estimativa de juntar não tem `audioMB`
- **11** (média, passagem 1): O pico de memória indicado no L23 não é o maior medido
- **12** (média, passagem 1): Os modelos dizem que o gateway confirma a partilha
- **13** (média, passagem 1): A regra RN5 de converter não refere a rotação em VP9
- **14** (média, passagem 1): O diagrama de atividades verifica o disco antes de "outra execução em curso"
- **15** (média, passagem 1): TST-COM-29 está "passou" sem o limite do áudio
- **16** (média, passagem 1): TST-COM-28 pede 5 falhas provocadas e 3 foram simuladas
- **17** (média, passagem 1): TST-CONVERT-27 está "passou" com um vídeo de 10 s em vez de 30 s
- **18** (média, passagem 1): Os testes unitários não usam uma base de dados em memória
- **19** (média, passagem 1): O L14 diz-se medido ao valor inteiro, mas não foi
- **20** (média, passagem 1): O README fala de três ferramentas de vídeo, mas descreve cinco
- **21** (média, passagem 1, da base): O README diz que as alterações ao frontend se veem no contentor
- **22** (média, passagem 1): O README diz que o WebSocket só funciona no porto 8080
- **23** (média, passagem 1): O README recomenda o ffmpeg do Homebrew, com o qual 6 testes falham
- **24** (média, passagem 1): O AGENTS.md não refere o espaço `audio` do armazenamento
- **25** (baixa, passagem 1): Duas mensagens de erro do armazenamento não referem `audio`
- **26** (baixa, passagem 1): Aplicar num projeto sem ficheiros mostra um texto novo em inglês
- **27** (baixa, passagem 1): A lista de ferramentas mostra "convert" em vez de "Converter formato"
- **28** (baixa, passagem 1, da base): O ecrã ainda usa "Meus Filtros" para os conjuntos
- **29** (baixa, passagem 1, da base): Apagar um vídeo mostra "Image ... deleted successfully."
- **30** (baixa, passagem 1): O máximo de 4 conjuntos está repetido em quatro sítios
- **31** (baixa, passagem 1, da base): Campos sem uso no modelo do projeto, com um comentário falso
- **32** (baixa, passagem 1, da base): Importações sem uso nas rotas do projects
- **33** (baixa, passagem 1): O comentário da estimativa no gateway não refere `videos`
- **35** (baixa, passagem 1): O registo da execução tem campos que os contratos não listam
- **36** (baixa, passagem 1): O espaço usado com 600 s tem dois valores
- **37** (baixa, passagem 1): A razão dada para os resultados parciais já não é verdade
- **38** (baixa, passagem 1): A DA-08 conta 15 ferramentas de imagem, mas são 16
- **39** (baixa, passagem 1): A arquitetura diz que o projects ganha dois módulos
- **40** (baixa, passagem 1): Nem todas as técnicas de risco estão no slide indicado
- **41** (baixa, passagem 1): As séries de conversão usaram Premium, mas o requisito pede Free
- **42** (baixa, passagem 1): TST-MERGE-26 pede um disco limitado e usou espaço simulado
- **43** (baixa, passagem 1): TST-COM-18 está marcado como automático, mas não há teste no repositório
- **44** (baixa, passagem 1): Um comentário do teste de orientação está desatualizado
- **45** (baixa, passagem 1): Um comentário do teste de áudio não corresponde ao que se testa
- **46** (baixa, passagem 1): Um parâmetro da moldura tem o nome errado num teste
- **47** (baixa, passagem 1, da base): O README conta cerca de 25 contentores, mas são 33
- **48** (baixa, passagem 1, da base): O README abrevia mal uma variável
- **49** (baixa, passagem 1): README e AGENTS dizem que um áudio sem uso é apagado
- **50** (baixa, passagem 2): Apagar o projeto ou a conta deixa pastas vazias no volume
- **57** (média, passagem 3): O L22 não é testado aos 9, 10 e 11 min, nem com relógio simulado

## Problemas

### 1. Um identificador mal formado faz cair o serviço projects

- **Passagem:** 1 · **Gravidade:** alta · **Tipo:** código · **Origem:** já vem da base
- `projects/middleware/projectVersion.js:10`: a leitura não tem `try/catch`; com `abc` o Mongoose lança CastError e o processo termina
- `projects/middleware/checkIds.js:3`: aceita qualquer palavra, não só um identificador do MongoDB
- `projects/routes/projects.js:1639`: esta rota também não tem `try/catch` (só lido)
- `docs/F3-contratos.md:543`: um projeto que não existe dá 404 nos pedidos que o alteram
- **Qual está certo:** Nenhum: o código está errado. Qualquer sessão, até anónima, derruba o serviço de todos. O Docker volta a arrancá-lo, mas as execuções em "A iniciar" falham.
- **Correção proposta:** Apanhar o erro nos middlewares assíncronos (responder 400 ou 404) e aceitar em `checkIds.js` só identificadores válidos do MongoDB nos campos que o são. O mesmo acontece se o MongoDB falhar nesse instante.
- **Prova:** Experimentado na instância de teste: `POST /projects/<eu>/abc/clear` deu 500 e o contentor reiniciou (contador de 0 para 1).

### 2. Um `share` em forma de objeto também faz cair o serviço projects

- **Passagem:** 3 · **Gravidade:** alta · **Tipo:** código · **Origem:** já vem da base
- `projects/middleware/shareAuth.js:15`: sem `try/catch`; um objeto dá CastError e o processo termina
- `apiGateway/auth/auth.js:61`: só trata o `share` como texto; se for objeto, valida a sessão e reencaminha-o na mesma
- **Qual está certo:** Nenhum: o código está errado. É o mesmo tipo de erro do n.º 1, por outra entrada.
- **Correção proposta:** Recusar no gateway um `share` que não seja texto, como já se faz com o `owner`, e apanhar o erro em `checkSharePermission`.
- **Prova:** Experimentado na instância de teste: `GET .../process/run?share[x]=1` deu 500 e o contentor reiniciou. O mesmo na rota que abre o projeto. `?share=a&share=b` deu 404, sem reiniciar.

### 3. Dois descarregamentos do ZIP ao mesmo tempo dão erro ou um ZIP incompleto

- **Passagem:** 1 · **Gravidade:** alta · **Tipo:** código · **Origem:** já vem da base
- `projects/routes/projects.js:799`: a pasta `tmp` é a mesma para todos os pedidos do projeto
- `projects/routes/projects.js:828`: o primeiro a acabar apaga os ficheiros do outro
- `docs/UC-F3-02-gerir-audio.md:143`: os resultados podem descarregar-se no pacote com todos
- **Qual está certo:** O requisito. O código entrega um ficheiro incompleto com estado 200, sem aviso.
- **Correção proposta:** Uma pasta por pedido, ou juntar os ficheiros diretamente em memória, sem passar pelo disco.
- **Prova:** Experimentado na instância de teste: 4 imagens, duas séries de 5 pares de pedidos. Em todos os pares, um deu 601. O outro deu 200, mas com 3904 ou 5669 bytes em vez de 7434 em 3 dos 5 pares da primeira série e em 1 dos 5 da segunda. Com 8 pedidos, um deu 200 com 110 bytes.

### 4. Na página de partilha, um M4A aparece como imagem partida

- **Passagem:** 1 · **Gravidade:** média · **Tipo:** código
- `frontend/app/share/[linkId]/page.tsx:191`: tudo o que não é vídeo é mostrado como imagem
- `docs/F3-contratos.md:569`: um projeto partilhado tem o tipo `audio`, e o ecrã mostra um leitor de som
- **Qual está certo:** Os contratos. O servidor devolve `media_type: "audio"`, mas a página ignora-o.
- **Correção proposta:** Usar `isAudio` na página e mostrar `<audio controls>`, como no ecrã dos resultados.
- **Prova:** Experimentado na instância de teste, com browser: 1 imagem com largura 0 e nenhum leitor de som.

### 5. Exportar para PDF falha, sem aviso, quando os resultados são WebP

- **Passagem:** 1 · **Gravidade:** média · **Tipo:** código
- `frontend/lib/projects.ts:698`: tudo o que não acaba em .jpg ou .jpeg é lido como PNG
- `docs/F3-arquitetura.md:257`: a exportação em PDF ficou igual
- **Qual está certo:** O código está errado: converter para WebP tornou este caso normal.
- **Correção proposta:** Converter WebP para PNG no browser antes de juntar ao PDF, ou esconder a opção, e mostrar um erro quando falhar.
- **Prova:** Experimentado na instância de teste, com browser: com JPEG descarrega `e2e_results.pdf`; com WebP não descarrega nada nem mostra aviso.

### 6. A pré-visualização guardada de um projeto dá 404 noutro projeto

- **Passagem:** 1 · **Gravidade:** média · **Tipo:** código · **Origem:** já vem da base
- `projects/utils/cacheKey.js:14`: a chave tem o ficheiro e as ferramentas, mas não o projeto
- `projects/routes/projects.js:970`: o endereço usa o projeto atual, onde o ficheiro não existe
- **Qual está certo:** O código está errado: `previewCache` guarda o `project_id`, mas não é usado.
- **Correção proposta:** Usar o `project_id` guardado para criar o endereço.
- **Prova:** Experimentado na instância de teste: o mesmo vídeo e o mesmo brilho em dois projetos da mesma conta. No primeiro, 200; no segundo, o ficheiro indicado dá 404.

### 7. O registo de uma conta escreve a palavra-passe na consola

- **Passagem:** 1 · **Gravidade:** média · **Tipo:** código · **Origem:** já vem da base
- `users/routes/users.js:166`: escreve o corpo todo, com a palavra-passe em claro
- `users/auth/auth.js:30`: escreve os dados da conta, com o email, em cada pedido validado
- `docs/F3-arquitetura.md:304`: as limitações da base em contas não referem isto
- **Qual está certo:** O código está errado. Vem da base, mas falta nas limitações.
- **Correção proposta:** Retirar esses `console.log`, ou registar a falha nas limitações.
- **Prova:** Experimentado na instância de teste: as palavras-passe das contas de teste estão no registo do contentor `users`.

### 8. A limitação "resultado mais antigo" está mal descrita

- **Passagem:** 1 · **Gravidade:** média · **Tipo:** documento · **Origem:** já vem da base
- `docs/F3-arquitetura.md:297`: diz que só acontece num projeto processado várias vezes, e que não foi experimentado
- `projects/routes/projects.js:1711`: apaga um só resultado, mesmo que a execução tenha dado vários
- **Qual está certo:** O código mostra que o documento está incompleto: com extrair fotogramas acontece logo na primeira execução.
- **Correção proposta:** Acrescentar o caso dos fotogramas à limitação e dizer que foi experimentado.
- **Prova:** Experimentado na instância de teste: 1 vídeo e 3 fotogramas; depois de apagar o vídeo, 2 fotogramas continuam nos resultados.

### 9. Os contratos chamam propostas a exemplos já implementados

- **Passagem:** 1 · **Gravidade:** média · **Tipo:** documento
- `docs/F3-contratos.md:5`: os contratos descrevem a versão atual
- `docs/F3-contratos.md:159`: os exemplos são propostas
- `docs/F3-contratos.md:778`: os nomes dos campos são propostas
- **Qual está certo:** A introdução. O fecho retirou "(proposta)" dos exemplos, mas estas duas frases ficaram.
- **Correção proposta:** Retirar "são propostas" nas duas frases.
- **Prova:** Só lido

### 10. O exemplo da estimativa de juntar não tem `audioMB`

- **Passagem:** 1 · **Gravidade:** média · **Tipo:** documento
- `docs/F3-contratos.md:606`: sem `audioMB`
- `projects/routes/projects.js:1475`: vem sempre na resposta
- **Qual está certo:** O código e o outro exemplo da mesma secção.
- **Correção proposta:** Acrescentar `"audioMB": 50`.
- **Prova:** Só lido

### 11. O pico de memória indicado no L23 não é o maior medido

- **Passagem:** 1 · **Gravidade:** média · **Tipo:** documento
- `docs/F3-contratos.md:30`: pico de 2,29 GB em 4K
- `docs/F3-testes.md:383`: pico com cache de 2729 MiB (2,86 GB) em 4K
- **Qual está certo:** O ficheiro dos testes, com uma medição mais recente.
- **Correção proposta:** Escrever 2,86 GB, com cache, ou dizer que 2,29 GB é o valor sem legendas.
- **Prova:** Só lido; contas refeitas: 2188 MiB = 2,29 GB.

### 12. Os modelos dizem que o gateway confirma a partilha

- **Passagem:** 1 · **Gravidade:** média · **Tipo:** documento
- `docs/F3-modelos.md:56`: o gateway confirma a sessão, o dono e a partilha
- `docs/F3-arquitetura.md:260`: a partilha é validada pelo `projects`
- `projects/middleware/shareAuth.js:21`: é aqui que se valida
- **Qual está certo:** A arquitetura e o código.
- **Correção proposta:** "O gateway confirma a sessão e o dono; o `projects` confirma a partilha".
- **Prova:** Só lido

### 13. A regra RN5 de converter não refere a rotação em VP9

- **Passagem:** 1 · **Gravidade:** média · **Tipo:** documento
- `docs/UC-F3-03-converter-formato.md:76`: só tem as exceções dos 10 bits e da imagem que começa tarde
- `docs/F3-contratos.md:350`: VP9 com rotação para WebM também é recodificado
- `projects/utils/conversion.js:41`: faz o que os contratos dizem
- **Qual está certo:** Os contratos e o código.
- **Correção proposta:** Acrescentar a exceção à RN5.
- **Prova:** Só lido

### 14. O diagrama de atividades verifica o disco antes de "outra execução em curso"

- **Passagem:** 1 · **Gravidade:** média · **Tipo:** diagrama
- `docs/diagramas/atividades-projeto.puml:9`: o espaço em disco faz parte da primeira validação
- `projects/utils/runManager.js:313`: só é visto depois de registar a execução, por isso PROJECT_BUSY vem primeiro e a execução fica Falhada
- **Qual está certo:** O código, que segue a secção 5.1 dos contratos.
- **Correção proposta:** Passar o espaço em disco para um passo próprio, entre "Outra execução em curso?" e "Operações disponíveis?".
- **Prova:** Só lido

### 15. TST-COM-29 está "passou" sem o limite do áudio

- **Passagem:** 1 · **Gravidade:** média · **Tipo:** teste
- `docs/REQ-F3-COM-comuns.md:95`: o MVP pede duração, tamanho e áudio, em cada perfil, e o valor visível nos dois ecrãs
- `docs/F3-testes.md:587`: duração e tamanho em Free, duração em Premium
- **Qual está certo:** O critério. O código lê as variáveis, mas a prova não está completa.
- **Correção proposta:** Executar o que falta (tamanho em Premium, áudio nos dois perfis e o ecrã de áudio) ou marcar como parcial.
- **Prova:** Em parte: com `AUDIO_*_MAX_SIZE_MB` e `VIDEO_PREMIUM_MAX_SIZE_MB` mudadas, o módulo dá os novos valores. A recusa e o ecrã não foram experimentados.

### 16. TST-COM-28 pede 5 falhas provocadas e 3 foram simuladas

- **Passagem:** 1 · **Gravidade:** média · **Tipo:** teste
- `docs/REQ-F3-COM-comuns.md:77`: sem espaço, serviço terminado e saída inválida têm de ser provocadas
- `docs/F3-testes.md:586`: INSUFFICIENT_STORAGE, PROCESSING_INTERRUPTED e OUTPUT_CHECK_FAILED: simulados
- **Qual está certo:** Os dois são verdadeiros, mas "passou" não corresponde ao critério escrito.
- **Correção proposta:** Acertar o critério para aceitar respostas simuladas, ou provocar as três. PROCESSING_INTERRUPTED já foi visto a sério no TST-COM-27.
- **Prova:** Só lido

### 17. TST-CONVERT-27 está "passou" com um vídeo de 10 s em vez de 30 s

- **Passagem:** 1 · **Gravidade:** média · **Tipo:** teste
- `docs/F3-testes.md:170`: D02 com brilho, 30 s
- `docs/F3-testes.md:558`: com D01, que tem 10 s
- `Tools/video/tests/test_conversion.py:108`: o teste usa um excerto curto
- **Qual está certo:** O plano e o requisito pedem 30 s. O resultado deve ser igual, porque a compressão é a mesma.
- **Correção proposta:** Repetir com 30 s, ou mudar os dados do teste.
- **Prova:** Só lido

### 18. Os testes unitários não usam uma base de dados em memória

- **Passagem:** 1 · **Gravidade:** média · **Tipo:** documento
- `docs/F3-testes.md:11`: sem serviços; base de dados em memória
- `projects/tests/helpers/world.js:11`: usa um MongoDB verdadeiro; sem ele os testes são saltados
- `README.md:678`: confirma-o
- **Qual está certo:** O código e o README.
- **Correção proposta:** "MongoDB descartável em contentor".
- **Prova:** Experimentado: as suites correram com um contentor `mongo:4.4`.

### 19. O L14 diz-se medido ao valor inteiro, mas não foi

- **Passagem:** 1 · **Gravidade:** média · **Tipo:** documento
- `docs/F3-testes.md:264`: mede-se uma vez, antes da entrega
- `docs/F3-testes.md:342`: 2 h 55 min: não medido
- **Qual está certo:** A tabela dos resultados.
- **Correção proposta:** Dizer que o valor inteiro não foi medido e que o MVP usa 40 min.
- **Prova:** Só lido

### 20. O README fala de três ferramentas de vídeo, mas descreve cinco

- **Passagem:** 1 · **Gravidade:** média · **Tipo:** documento
- `README.md:495`: três, só de vídeo, e as imagens saltam-nas
- `README.md:576`: são cinco, e converter também se aplica a imagens
- **Qual está certo:** A segunda parte.
- **Correção proposta:** "five project-wide tools", com converter como exceção para imagens.
- **Prova:** Só lido

### 21. O README diz que as alterações ao frontend se veem no contentor

- **Passagem:** 1 · **Gravidade:** média · **Tipo:** documento · **Origem:** já vem da base
- `README.md:623`: o frontend monta o código, e basta usar `bun dev` para recarregar
- `docker-compose.yaml:541`: monta em `/app`
- `frontend/Dockerfile:3`: a aplicação corre noutra pasta
- **Qual está certo:** O Dockerfile. Nem com `bun dev` as alterações chegavam à aplicação.
- **Correção proposta:** Montar em `/usr/src/app`, ou retirar o frontend dessa frase e a sugestão de `bun dev`.
- **Prova:** Confirmado no contentor: a aplicação corre em `/usr/src/app`.

### 22. O README diz que o WebSocket só funciona no porto 8080

- **Passagem:** 1 · **Gravidade:** média · **Tipo:** documento
- `README.md:746`: o endereço do WebSocket assume 8080
- `frontend/lib/queries/projects.ts:99`: usa o endereço da página
- **Qual está certo:** O código, mudado na etapa 1.
- **Correção proposta:** Deixar só o `FRONTEND_URL`.
- **Prova:** Experimentado: a instância de teste funciona no porto 18080.

### 23. O README recomenda o ffmpeg do Homebrew, com o qual 6 testes falham

- **Passagem:** 1 · **Gravidade:** média · **Tipo:** documento
- `README.md:654`: basta o ffmpeg do Homebrew
- `AGENTS.md:178`: os 6 testes de legendas só passam no contentor
- **Qual está certo:** O AGENTS.md.
- **Correção proposta:** Dizer no README que, com esse ffmpeg, os 6 testes de legendas falham.
- **Prova:** Confirmado que o ffmpeg deste computador não tem o filtro `subtitles`. Os 6 testes não foram repetidos fora do contentor.

### 24. O AGENTS.md não refere o espaço `audio` do armazenamento

- **Passagem:** 1 · **Gravidade:** média · **Tipo:** documento
- `AGENTS.md:31`: quatro espaços
- `imageStorageService/utils/stages.js:1`: cinco espaços
- **Qual está certo:** O código.
- **Correção proposta:** Acrescentar `audio`.
- **Prova:** Só lido

### 25. Duas mensagens de erro do armazenamento não referem `audio`

- **Passagem:** 1 · **Gravidade:** baixa · **Tipo:** código
- `imageStorageService/route/images.js:21`: quatro espaços
- `imageStorageService/route/copy.js:15`: quatro espaços
- `imageStorageService/utils/stages.js:1`: cinco
- **Qual está certo:** A lista. `upload.js` e `delete.js` já estão certos.
- **Correção proposta:** Acrescentar `audio` às duas mensagens.
- **Prova:** Só lido

### 26. Aplicar num projeto sem ficheiros mostra um texto novo em inglês

- **Passagem:** 1 · **Gravidade:** baixa · **Tipo:** código
- `projects/utils/runManager.js:415`: texto em inglês, que não existia na base
- `docs/REQ-F3-COM-comuns.md:100`: não pode haver textos novos em inglês
- **Qual está certo:** O requisito, que está como parcial.
- **Correção proposta:** Usar INSUFFICIENT_INPUTS, que já tem texto em português, ou traduzir.
- **Prova:** Experimentado na instância de teste, com browser: o aviso mostra "The project has no files to process".

### 27. A lista de ferramentas mostra "convert" em vez de "Converter formato"

- **Passagem:** 1 · **Gravidade:** baixa · **Tipo:** código
- `frontend/components/toolbar/sortable-tool-item.tsx:24`: só traduz juntar e áudio
- `frontend/lib/error-messages.ts:79`: o nome existe
- **Qual está certo:** O nome em português, usado no resto do ecrã.
- **Correção proposta:** Juntar `convert` à lista.
- **Prova:** Experimentado na instância de teste, com browser.

### 28. O ecrã ainda usa "Meus Filtros" para os conjuntos

- **Passagem:** 1 · **Gravidade:** baixa · **Tipo:** código · **Origem:** já vem da base
- `frontend/components/presets/presets-dialog.tsx:233`: "Filtros"
- `docs/F3-modelos.md:31`: o termo é "conjunto"
- **Qual está certo:** O glossário.
- **Correção proposta:** "Os meus conjuntos".
- **Prova:** Só lido

### 29. Apagar um vídeo mostra "Image ... deleted successfully."

- **Passagem:** 1 · **Gravidade:** baixa · **Tipo:** código · **Origem:** já vem da base
- `frontend/components/project-page/project-image.tsx:224`: chama imagem a um vídeo
- `docs/F3-modelos.md:12`: ficheiro é imagem ou vídeo
- **Qual está certo:** O glossário.
- **Correção proposta:** Usar "Ficheiro".
- **Prova:** Só lido

### 30. O máximo de 4 conjuntos está repetido em quatro sítios

- **Passagem:** 1 · **Gravidade:** baixa · **Tipo:** código
- `users/routes/presets.js:48`: a regra
- `frontend/components/presets/presets-dialog.tsx:66`: número fixo
- `frontend/lib/error-messages.ts:66`: número fixo, embora o servidor envie `max`
- **Qual está certo:** Hoje coincidem. Se a regra mudar, o ecrã fica errado.
- **Correção proposta:** Usar `{max}` no texto.
- **Prova:** Só lido

### 31. Campos sem uso no modelo do projeto, com um comentário falso

- **Passagem:** 1 · **Gravidade:** baixa · **Tipo:** código · **Origem:** já vem da base
- `projects/models/project.js:73`: o comentário diz que serve para calcular a devolução
- `projects/models/project.js:57`: nunca é lido
- `projects/models/process.js:13`: nunca é lido
- `projects/utils/runManager.js:93`: a devolução é calculada aqui
- **Qual está certo:** O gestor de execuções.
- **Correção proposta:** Retirar os campos e o comentário. `resultsToken` também só é escrito.
- **Prova:** Só lido

### 32. Importações sem uso nas rotas do projects

- **Passagem:** 1 · **Gravidade:** baixa · **Tipo:** código · **Origem:** já vem da base
- `projects/routes/projects.js:11`: não é usada
- `projects/routes/projects.js:32`: não é usada
- **Qual está certo:** Sobras sem efeito.
- **Correção proposta:** Retirar as duas linhas.
- **Prova:** Só lido

### 33. O comentário da estimativa no gateway não refere `videos`

- **Passagem:** 1 · **Gravidade:** baixa · **Tipo:** código
- `apiGateway/routes/projects.js:381`: sem `videos`
- `projects/routes/projects.js:1486`: a resposta tem `videos`
- **Qual está certo:** O código.
- **Correção proposta:** Acrescentar `videos`.
- **Prova:** Só lido

### 34. O comentário do recorte e da velocidade não corresponde ao código

- **Passagem:** 1 · **Gravidade:** baixa · **Tipo:** código
- **RETIRADO:** as ferramentas escondem-se sozinhas quando o projeto não tem vídeos; o comentário está certo.
- `frontend/components/toolbar/toolbar.tsx:96`: só com vídeos
- `frontend/components/toolbar/toolbar.tsx:97`: aparece aqui sem condição; a condição está dentro da ferramenta, se existir
- **Prova:** Só lido

### 35. O registo da execução tem campos que os contratos não listam

- **Passagem:** 1 · **Gravidade:** baixa · **Tipo:** documento
- `docs/F3-contratos.md:789`: sem `needed`, `refundOps` nem `hasFolder`
- `projects/models/run.js:55`: existem, tal como `needed`, `hasFolder`, `step`, `input`, `waiting` e `outputs`
- **Qual está certo:** O código.
- **Correção proposta:** Acrescentar os campos, ou dizer que a tabela só tem os principais.
- **Prova:** Só lido

### 36. O espaço usado com 600 s tem dois valores

- **Passagem:** 1 · **Gravidade:** baixa · **Tipo:** documento
- `docs/F3-contratos.md:71`: 2,51 GB
- `docs/F3-testes.md:327`: 2,46 GB
- **Qual está certo:** Os dois foram medidos; 2,46 GB é o mais recente, como explica a matriz.
- **Correção proposta:** Usar 2,46 GB nos contratos.
- **Prova:** Só lido

### 37. A razão dada para os resultados parciais já não é verdade

- **Passagem:** 1 · **Gravidade:** baixa · **Tipo:** documento
- `docs/F3-testes.md:356`: quase sempre porque depende de uma ferramenta de outra etapa
- `docs/F3-testes.md:541`: falta uma passagem manual no Firefox
- **Qual está certo:** A matriz: os 6 parciais esperam por verificações manuais.
- **Correção proposta:** "quase sempre uma verificação manual".
- **Prova:** Só lido

### 38. A DA-08 conta 15 ferramentas de imagem, mas são 16

- **Passagem:** 1 · **Gravidade:** baixa · **Tipo:** documento
- `docs/F3-arquitetura.md:226`: 15
- `Tools/convert/convert.py:13`: o `convert` também o usa: 16 ficheiros
- **Qual está certo:** O código.
- **Correção proposta:** "16", ou "às 15 da base e ao `convert`".
- **Prova:** Contado no repositório.

### 39. A arquitetura diz que o projects ganha dois módulos

- **Passagem:** 1 · **Gravidade:** baixa · **Tipo:** documento
- `docs/F3-arquitetura.md:56`: só o gestor de execuções e as regras
- `projects/utils/conversion.js:1`: há também `audio.js`, `audioFiles.js`, `resultFiles.js` e `conversion.js`
- **Qual está certo:** O código.
- **Correção proposta:** "dois módulos principais".
- **Prova:** Só lido

### 40. Nem todas as técnicas de risco estão no slide indicado

- **Passagem:** 1 · **Gravidade:** baixa · **Tipo:** documento
- `docs/F3-arquitetura.md:29`: todas vêm do slide 8, p. 16
- `docs/F3-arquitetura.md:33`: "leitura do código" não está nessa página, tal como em R11, nem "modelo de estados" em R1, R2 e R3
- **Qual está certo:** O slide, que lista só: design patterns, domain modeling, throughput modeling, security analysis, prototyping e as de engenharia.
- **Correção proposta:** Marcar essas técnicas com "(não vem no slide)", como no R10.
- **Prova:** Conferido com o texto do slide.

### 41. As séries de conversão usaram Premium, mas o requisito pede Free

- **Passagem:** 1 · **Gravidade:** baixa · **Tipo:** documento
- `docs/UC-F3-03-converter-formato.md:150`: perfil Free, com `FREE_DAILY_OP` a 1000
- `docs/F3-testes.md:402`: conta Premium
- **Qual está certo:** O resultado é o mesmo, porque o perfil não muda a compressão, e o desvio está declarado.
- **Correção proposta:** Aceitar os dois perfis nas condições de verificação.
- **Prova:** Só lido

### 42. TST-MERGE-26 pede um disco limitado e usou espaço simulado

- **Passagem:** 1 · **Gravidade:** baixa · **Tipo:** documento
- `docs/F3-testes.md:275`: área com tamanho fixo
- `docs/F3-testes.md:496`: espaço livre simulado
- **Qual está certo:** O desvio está declarado na matriz.
- **Correção proposta:** Acertar a forma de medir.
- **Prova:** Só lido

### 43. TST-COM-18 está marcado como automático, mas não há teste no repositório

- **Passagem:** 1 · **Gravidade:** baixa · **Tipo:** teste
- `docs/F3-testes.md:193`: integração, automático
- `Tools/video/tests/test_audio.py:66`: só há comparações parciais, sem o nome TST-COM-18
- **Qual está certo:** O resultado diz que passou, com um guião temporário que não se pode repetir.
- **Correção proposta:** Dizer no plano que foi um guião fora do repositório, ou juntar o teste.
- **Prova:** Pesquisados os nomes TST em todos os testes. TST-COM-29 está na mesma situação.

### 44. Um comentário do teste de orientação está desatualizado

- **Passagem:** 1 · **Gravidade:** baixa · **Tipo:** teste
- `Tools/video/tests/test_orientation_and_limits.py:61`: o caso do som que acaba 0,2 s antes falha
- `Tools/video/tests/test_audio_length.py:52`: esse caso já funciona e tem testes próprios
- **Qual está certo:** Os testes mais recentes.
- **Correção proposta:** Atualizar o comentário.
- **Prova:** Só lido

### 45. Um comentário do teste de áudio não corresponde ao que se testa

- **Passagem:** 1 · **Gravidade:** baixa · **Tipo:** teste
- `e2e/tests/audio.test.js:64`: fala de juntar
- `e2e/tests/audio.test.js:66`: o teste só retira a ferramenta
- **Qual está certo:** O código do teste.
- **Correção proposta:** Corrigir ou retirar o comentário.
- **Prova:** Só lido

### 46. Um parâmetro da moldura tem o nome errado num teste

- **Passagem:** 1 · **Gravidade:** baixa · **Tipo:** teste
- `projects/tests/runs.test.js:12`: `bordersWidth`
- `projects/utils/toolRules.js:315`: o nome certo é `borderWidth`
- **Qual está certo:** O código. Não tem efeito, porque a ferramenta é simulada.
- **Correção proposta:** Corrigir o nome.
- **Prova:** Só lido

### 47. O README conta cerca de 25 contentores, mas são 33

- **Passagem:** 1 · **Gravidade:** baixa · **Tipo:** documento · **Origem:** já vem da base
- `README.md:221`: cerca de 25
- `docker-compose.yaml:302`: 33 serviços com `docker compose config --services`
- **Qual está certo:** O compose.
- **Correção proposta:** "33 containers".
- **Prova:** Contado com o comando.

### 48. O README abrevia mal uma variável

- **Passagem:** 1 · **Gravidade:** baixa · **Tipo:** documento · **Origem:** já vem da base
- `README.md:418`: sugere `VIDEO_PREMIUM_SIZE_MB`
- `docker-compose.yaml:149`: o nome certo
- **Qual está certo:** O compose.
- **Correção proposta:** `_MAX_SIZE_MB`, como na linha do Free.
- **Prova:** Só lido

### 49. README e AGENTS dizem que um áudio sem uso é apagado

- **Passagem:** 1 · **Gravidade:** baixa · **Tipo:** documento
- `README.md:572`: apagado quando nenhuma ferramenta o usa
- `AGENTS.md:100`: o mesmo
- `docs/F3-modelos.md:71`: se nunca foi usado, fica até se apagar o projeto
- **Qual está certo:** Os modelos e o código.
- **Correção proposta:** Acrescentar "once it was used".
- **Prova:** Só lido

### 50. Apagar o projeto ou a conta deixa pastas vazias no volume

- **Passagem:** 2 · **Gravidade:** baixa · **Tipo:** código
- `projects/utils/runFiles.js:34`: só apaga a pasta da execução
- `docs/F3-contratos.md:568`: diz que apaga a pasta da execução, o que é verdade
- **Qual está certo:** Sobra sem efeito: `users/<id>/projects/<id>/runs` fica, sem ficheiros.
- **Correção proposta:** Apagar também a pasta do projeto quando fica vazia.
- **Prova:** Experimentado na instância de teste: depois de apagar o projeto ou a conta a meio de uma execução, ficam as pastas, sem nenhum ficheiro.

### 51. Mensagens de atividade atrasadas podem fazer expirar uma execução

- **Passagem:** 1 · **Gravidade:** média · **Tipo:** código
- **RETIRADO:** só aconteceria com a fila parada durante 360 min; com o MongoDB em baixo, a expiração também não corre.
- `projects/utils/runManager.js:558`: renova o prazo
- **Prova:** Só lido

### 52. A resposta do reorder é 201 no gateway e 200 ou 204 no projects

- **Passagem:** 1 · **Gravidade:** média · **Tipo:** código
- **RETIRADO:** os contratos explicam a diferença.
- `docs/F3-contratos.md:159`: explicado
- **Prova:** Só lido

### 53. O diagrama de casos de uso só deixa um registado guardar e aplicar conjuntos

- **Passagem:** 1 · **Gravidade:** média · **Tipo:** diagrama
- **RETIRADO:** está certo: no ecrã, um anónimo não vê conjuntos para aplicar.
- `docs/diagramas/casos-de-uso.puml:42`: só o registado
- **Prova:** Experimentado na instância de teste: guardar dá 403 a um anónimo.

### 54. F3-testes diz que na pré-visualização só se provocou INVALID_TRIM

- **Passagem:** 1 · **Gravidade:** média · **Tipo:** teste
- **RETIRADO:** "nesta" é a pré-visualização; a matriz fala da execução.
- `docs/F3-testes.md:438`: parecia contradizer a matriz
- **Prova:** Só lido

### 55. Funções de `processBatch.js` e `commitRunIfActive` sem uso

- **Passagem:** 1 · **Gravidade:** média · **Tipo:** código
- **RETIRADO:** as duas são usadas em produção.
- `projects/utils/runManager.js:359`: são usadas
- **Prova:** Só lido

### 56. Limpar as ferramentas não atualiza o projeto no ecrã

- **Passagem:** 1 · **Gravidade:** média · **Tipo:** código
- **RETIRADO:** a atualização chega pelo evento PROJECT_CLEARED.
- `frontend/providers/project-provider.tsx:245`: o ecrã é atualizado pelo evento
- **Prova:** Só lido

### 57. O L22 não é testado aos 9, 10 e 11 min, nem com relógio simulado

- **Passagem:** 3 · **Gravidade:** média · **Tipo:** teste
- `docs/F3-testes.md:246`: 9 min em curso, 10 min dá 503, 11 min já falhou
- `docs/F3-testes.md:262`: relógio simulado
- `projects/tests/runs.test.js:3`: o prazo passa a 1 segundo real
- `projects/tests/runs.test.js:152`: só prova que o prazo acaba com 503
- **Qual está certo:** O teste mostra o que foi provado: o código de erro. O valor de 10 min e os casos de 9 e 11 min não têm teste.
- **Correção proposta:** Testar os três valores, ou acertar a tabela e a nota.
- **Prova:** Só lido

## Percursos da passagem 2

| Percurso | Como foi visto |
| --- | --- |
| Três ferramentas em Free com 5 operações | na instância: estimativa 5, sobram 0, a segunda execução dá QUOTA_EXCEEDED |
| Anónimo a converter imagens | na instância: converte sem gastar; com vídeo dá PROFILE_NOT_ALLOWED |
| Extrair o som, com um vídeo sem som | na instância: concluída com falhas, devolve 1 |
| Converter para MOV, partilha, descarregamento e ZIP | na instância; daqui vieram os n.os 3 e 4 |
| Guardar e aplicar um conjunto noutro projeto | na instância |
| Apagar um vídeo, o projeto e a conta durante uma execução | na instância; daqui veio o n.º 50 |
| Juntar com vídeo retirado, imagem e falha a meio | leitura do código e testes automáticos da suite |
| Música no vídeo final, com troca do áudio no arranque | leitura do código e testes automáticos da suite |
| Cancelar, expirar, reiniciar o projects e matar o worker, em cada estado | leitura do código e testes automáticos; não repetido à mão nesta inspeção |

## Suites

Corridas no início, sem falhas: `projects` 220, `users` 26, `apiGateway` 36, `frontend` 37, browser 50, vídeo 360.
Os comandos do README para o `frontend` e o `projects` também correram na instância de teste. A imagem de lá tem testes um pouco mais antigos; o código da aplicação comparado (`frontend`, `projects`, `users`, `apiGateway`, `video_tool`, `convert.py`) é igual ao do commit.

## O que não foi verificado

- Slide 9, página 14: é uma figura e só foi lido o texto.
- Medições longas (4K, séries de 20, 40 min): não repetidas, como pedido. Só se compararam os valores entre documentos.
- `docker compose up --build` de raiz e `docker compose down`: não corridos.
- `python -m pytest -q convert utils` do README: não corrido, por faltarem dependências neste computador.
- TST-CONVERT-26 e as passagens manuais que já estavam por fazer.

## Ficheiros da fase 3

186 ficheiros, lidos ao longo da inspeção. Os `.svg` foram conferidos por nova geração a partir do `.puml`.

- `.env.example`
- `AGENTS.md`
- `AUTHORS.md`
- `README.md`
- `Tools/convert/Dockerfile`
- `Tools/convert/convert.py`
- `Tools/convert/requirements.txt`
- `Tools/convert/tests/test_convert.py`
- `Tools/utils/tests/test_tool_msg.py`
- `Tools/utils/tool_msg.py`
- `Tools/video/audio.py`
- `Tools/video/cancellation.py`
- `Tools/video/conversion.py`
- `Tools/video/formats.py`
- `Tools/video/heartbeat.py`
- `Tools/video/merge.py`
- `Tools/video/requirements-dev.txt`
- `Tools/video/subtitles.py`
- `Tools/video/tests/calibrate_estimate.py`
- `Tools/video/tests/conversion_modes.json`
- `Tools/video/tests/test_audio.py`
- `Tools/video/tests/test_audio_length.py`
- `Tools/video/tests/test_conversion.py`
- `Tools/video/tests/test_merge.py`
- `Tools/video/tests/test_orientation_and_limits.py`
- `Tools/video/tests/test_subtitles.py`
- `Tools/video/tests/test_timeline.py`
- `Tools/video/tests/test_worker.py`
- `Tools/video/video.py`
- `Tools/video/video_processor.py`
- `apiGateway/auth/auth.js`
- `apiGateway/package.json`
- `apiGateway/routes/projects.js`
- `apiGateway/routes/subscriptions.js`
- `apiGateway/routes/users.js`
- `apiGateway/tests/access.test.js`
- `apiGateway/tests/deployment.test.js`
- `docker-compose.yaml`
- `docs/20261221__pictuRAS__fase_3__guidelines_v2.pdf`
- `docs/F3-arquitetura.md`
- `docs/F3-contratos.md`
- `docs/F3-modelos.md`
- `docs/F3-testes.md`
- `docs/REQ-F3-COM-comuns.md`
- `docs/UC-F3-01-juntar-videos.md`
- `docs/UC-F3-02-gerir-audio.md`
- `docs/UC-F3-03-converter-formato.md`
- `docs/diagramas/atividades-projeto.puml`
- `docs/diagramas/atividades-projeto.svg`
- `docs/diagramas/casos-de-uso.puml`
- `docs/diagramas/casos-de-uso.svg`
- `docs/diagramas/componentes.puml`
- `docs/diagramas/componentes.svg`
- `docs/diagramas/deployment.puml`
- `docs/diagramas/deployment.svg`
- `docs/diagramas/dominio.puml`
- `docs/diagramas/dominio.svg`
- `docs/diagramas/ecra-audio.puml`
- `docs/diagramas/ecra-audio.svg`
- `docs/diagramas/ecra-converter.puml`
- `docs/diagramas/ecra-converter.svg`
- `docs/diagramas/ecra-execucao.puml`
- `docs/diagramas/ecra-execucao.svg`
- `docs/diagramas/ecra-juntar.puml`
- `docs/diagramas/ecra-juntar.svg`
- `docs/diagramas/estados-execucao.puml`
- `docs/diagramas/estados-execucao.svg`
- `docs/diagramas/estilo.iuml`
- `docs/diagramas/seq-cancelar.puml`
- `docs/diagramas/seq-cancelar.svg`
- `docs/diagramas/seq-converter-mov.puml`
- `docs/diagramas/seq-converter-mov.svg`
- `docs/diagramas/seq-juntar-falha.puml`
- `docs/diagramas/seq-juntar-falha.svg`
- `docs/diagramas/seq-juntar.puml`
- `docs/diagramas/seq-juntar.svg`
- `docs/diagramas/seq-substituir-audio.puml`
- `docs/diagramas/seq-substituir-audio.svg`
- `docs/ia/documentos-fase3.md`
- `docs/ia/etapa1-base-comum.md`
- `docs/ia/etapa2-juntar.md`
- `docs/ia/etapa3-audio.md`
- `docs/ia/etapa4-converter.md`
- `docs/ia/etapa5-fecho.md`
- `e2e/.gitignore`
- `e2e/helpers.js`
- `e2e/package.json`
- `e2e/tests/access.test.js`
- `e2e/tests/audio.test.js`
- `e2e/tests/convert.test.js`
- `e2e/tests/errors.test.js`
- `e2e/tests/merge.test.js`
- `e2e/tests/presets.test.js`
- `e2e/tests/runs.test.js`
- `frontend/app/dashboard/[pid]/page.tsx`
- `frontend/app/share/[linkId]/page.tsx`
- `frontend/components/assistant/ai-assistant-dialog.tsx`
- `frontend/components/presets/presets-dialog.tsx`
- `frontend/components/project-page/confirm-run-dialog.tsx`
- `frontend/components/project-page/project-image-list.tsx`
- `frontend/components/project-page/project-image.tsx`
- `frontend/components/project-page/run-failures-dialog.tsx`
- `frontend/components/toolbar/applied-tools-list.tsx`
- `frontend/components/toolbar/audio-tool.tsx`
- `frontend/components/toolbar/convert-tool.tsx`
- `frontend/components/toolbar/merge-tool.tsx`
- `frontend/components/toolbar/sortable-tool-item.tsx`
- `frontend/components/toolbar/toolbar-button.tsx`
- `frontend/components/toolbar/toolbar.tsx`
- `frontend/hooks/use-project-run.ts`
- `frontend/lib/audio.ts`
- `frontend/lib/convert.ts`
- `frontend/lib/error-messages.ts`
- `frontend/lib/merge.ts`
- `frontend/lib/mutations/projects.ts`
- `frontend/lib/presets.ts`
- `frontend/lib/projects.ts`
- `frontend/lib/queries/projects.ts`
- `frontend/lib/run-progress.ts`
- `frontend/lib/tool-types.ts`
- `frontend/lib/utils.ts`
- `frontend/providers/project-provider.tsx`
- `frontend/tests/audio.test.ts`
- `frontend/tests/convert.test.ts`
- `frontend/tests/error-messages.test.ts`
- `frontend/tests/merge.test.ts`
- `frontend/tests/run-progress.test.ts`
- `frontend/tests/run-to-follow.test.ts`
- `frontend/tests/utils.test.ts`
- `imageStorageService/route/delete.js`
- `imageStorageService/route/upload.js`
- `imageStorageService/utils/stages.js`
- `nginx/nginx.conf`
- `projects/controllers/project.js`
- `projects/controllers/run.js`
- `projects/middleware/checkIds.js`
- `projects/middleware/shareAuth.js`
- `projects/models/project.js`
- `projects/models/result.js`
- `projects/models/run.js`
- `projects/package.json`
- `projects/routes/projects.js`
- `projects/tests/audio-files.test.js`
- `projects/tests/audio-rules.test.js`
- `projects/tests/audio-runs.test.js`
- `projects/tests/audio-upload.test.js`
- `projects/tests/convert-routes.test.js`
- `projects/tests/convert-rules.test.js`
- `projects/tests/convert-runs.test.js`
- `projects/tests/helpers/world.js`
- `projects/tests/identifiers.test.js`
- `projects/tests/merge-routes.test.js`
- `projects/tests/merge-runs.test.js`
- `projects/tests/rabbit-mq.test.js`
- `projects/tests/runs.test.js`
- `projects/tests/tool-rules.test.js`
- `projects/tests/video-limits.test.js`
- `projects/utils/audio.js`
- `projects/utils/audioFiles.js`
- `projects/utils/conversion.js`
- `projects/utils/imageStorage.js`
- `projects/utils/passingErrors.js`
- `projects/utils/project_msg.js`
- `projects/utils/quota.js`
- `projects/utils/rabbit_mq.js`
- `projects/utils/resultFiles.js`
- `projects/utils/runErrors.js`
- `projects/utils/runFiles.js`
- `projects/utils/runManager.js`
- `projects/utils/runs.js`
- `projects/utils/toolRules.js`
- `projects/utils/uniqueNames.js`
- `projects/utils/video.js`
- `rabbitMQ/definitions.json`
- `rabbitMQ/rabbitmq.conf`
- `users/controllers/quota.js`
- `users/controllers/user.js`
- `users/models/preset.js`
- `users/models/user.js`
- `users/package.json`
- `users/routes/presets.js`
- `users/routes/users.js`
- `users/tests/account.test.js`
- `users/tests/presets.test.js`
- `users/tests/quota.test.js`
- `wsGateway/index.js`
