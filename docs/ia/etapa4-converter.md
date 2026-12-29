# Registo de IA — Etapa 4 da fase 3: converter formato

Ferramenta: Claude Code (Claude Opus 5.6). Data: 29 de dezembro de 2026. A IA escreveu o código, os testes e as alterações aos documentos, no ramo `f3/4-converter`, com pelo menos um commit por bloco. Não fez push nem merge.

## Prompt

````
Etapa 4 da fase 3: converter formato (UC-F3-03). É para implementar e é a última etapa de código.

Os documentos em docs/ são a especificação. Lê primeiro AGENTS.md, UC-F3-03, REQ-F3-COM-comuns.md, F3-modelos.md, F3-contratos.md, F3-arquitetura.md, F3-testes.md e os registos de ia/ das etapas 1 a 3 por inteiro.

RESPOSTAS ÀS DÚVIDAS DA ETAPA 3
1. Imagem que começa mais de 0,1 s depois do ficheiro: aceito que seja recodificada. Regista a exceção em REQ-F3-AUDIO-006 e nas regras de cópia da conversão, onde se aplica da mesma forma.
2. Limite de duração só pela imagem: fica assim.
3. Vídeos carregados antes da correção: basta carregá-los de novo. Não faças migração.
4. Contas e projetos de teste: ficam até ao fim desta etapa. Não os apagues.

ANTES DE MEXER
- git status limpo e f3/3-audio com tudo em commits. Se não estiver, para e diz-me.
- O Docker responde e há pelo menos 10 GB livres. Se não, para e diz-me. Não apagues nada para arranjar espaço.
- Cria o ramo f3/4-converter a partir de f3/3-audio, que ainda não está no main: é de propósito. Não mexas nos ramos anteriores.
- Corre os testes que já existem, como ponto de partida.

ÂMBITO, por esta ordem, com pelo menos um commit por bloco
0. O que ficou por repetir depois da linha de tempo única (7564e5e): trocar o áudio no arranque, cancelar, matar o worker, o ficheiro falso e a outra conta; e as medições de 4K a 60 fps, 1080p em primeiro lugar, 30 vídeos e 600 s. Se algo falhar, corrige antes de continuar.
1. Regras em toolRules.js: ferramenta convert com as partes video e image, valores aceites, uma só por projeto, combinações, perfil (o anónimo só converte imagens), custo com a exceção do resultado igual ao original, e tipos que o projeto não tem. UNSUPPORTED_TARGET_FORMAT.
2. Estimativa: modo de cada vídeo (sem alteração, cópia, recodificação) e tamanho estimado, com a fórmula de F3-contratos.md. O modo previsto tem de ser sempre o que o worker faz: usa os mesmos critérios e testa-o.
3. Worker de vídeo: módulo de conversão, com um formato por peça (DA-05). MP4 e MOV com H.264/AAC, WebM com VP9/Opus, três qualidades. Cópia avaliada em separado para a imagem e para o som. Um vídeo editado, com áudio alterado ou final é escrito uma só vez com perda (DA-04). Rotação, 10 bits, fps variáveis, gama de cor, linha de tempo e verificação do resultado como nas etapas anteriores. Limita os fios também no VP9: em 4K o worker tem de caber nos 3 GB sem mudar o limite.
4. Cópia MP4 para o leitor de cada MOV: guardada com o resultado, apagada com ele, e nunca nos descarregamentos nem no ZIP. player_url também nos projetos partilhados.
5. convert_tool: serviço novo em Tools/convert, com a sua fila, cancelamento, health check e limites como os outros. PNG, JPEG e WebP, fundo branco no JPEG, orientação EXIF respeitada, nome com a nova extensão e nomes repetidos numerados.
6. Gestor de execuções: converter o vídeo final e os separados, imagens no fim da sua cadeia, devoluções, cancelamento, expiração e reinício também com conversão. Sem conversão, tudo continua como estava.
7. Frontend: ecrã de converter, com formato atual, formatos, qualidades, predefinições Web e Mobile, modo e tamanho previstos, e formato das imagens. Textos em português, utilizável só com o teclado. O leitor usa a cópia do MOV.
8. Conjuntos de ferramentas com converter e tudo o que estava parcial à espera da conversão: MERGE-020, MERGE-030 e os requisitos comuns, incluindo COM-046 e COM-048.

FORA DESTA ETAPA: melhorias que não estejam nos requisitos.

REGRAS
- Escreve os testes de cada bloco com os identificadores TST do plano e corre-os antes do commit. Nunca alteres um teste existente só para passar.
- Gera os ficheiros de teste com os comandos de F3-testes.md, fora do repositório. Os vídeos de telemóvel (D23) ainda não existem: deixa CONVERT-026 e os outros testes que dependem deles por executar, mas deixa os fatores da estimativa num só sítio e o guião de calibração pronto a correr.
- Reutiliza a instância picturas-f3e1. Não cries outra. Não toques nos meus outros contentores nem nos meus dados: nada de down -v, prune ou rm. Para temporários, usa mktemp -d.
- Nunca corras medições com mais de 3 GB por worker, nem duas ao mesmo tempo. No teste de vários workers (COM-048), usa vídeos pequenos.
- Segue o estilo do repositório, sem refatorações fora do âmbito nem dependências desnecessárias. Nenhum segredo no código.
- Se um documento estiver errado, escolhe a solução mais simples que cumpra o requisito, corrige-o no mesmo commit e regista isso na lista final.
- Não pares a meio para perguntar, porque não vou estar cá. Só paras se for preciso apagar dados, mexer fora do repositório ou se faltar espaço.
- Commits locais no ramo f3/4-converter. Sem push nem merge.

NO FIM
- Corre todos os testes, incluindo os das etapas anteriores e os do browser.
- Experimenta na instância, com o browser: as 9 conversões entre MP4, MOV e WebM, com e sem som; as três qualidades; um lote com um vídeo igual, um copiado e um recodificado, confirmando o custo; juntar 3 vídeos com música e converter para WebM, com um vídeo separado e uma imagem; MOV no leitor e no descarregamento; PNG transparente para JPEG; anónimo a converter imagens e a tentar vídeo; cancelar e matar o worker a meio; ver, descarregar e apagar resultados num projeto partilhado.
- Confirma nos ficheiros finais o contentor, os codecs, a duração, a resolução, os fps, o som e que descodificam sem erros. Nas cópias, confirma que os dados são idênticos. Não te fies só no estado Concluída.
- Mede CONVERT-022, CONVERT-023 e o pico de memória em 4K para MP4 e para WebM. Se um valor não cumprir, diz-me: não mudes o limite.
- Preenche a matriz só com testes executados mesmo, com a data. Atualiza README, AGENTS.md, AUTHORS.md e o registo de IA.
- Devolve: o que ficou feito por bloco, requisitos cumpridos e por cumprir, resultados reais (os que falham também), medições, o que mudou nos documentos, o que não conseguiste verificar, uma lista do que falta fazer à mão por mim e uma só lista numerada de dúvidas.
````

## O que foi feito

| Bloco | Commit |
| --- | --- |
| 0. Provas e medições repetidas com uma linha de tempo | `f0aaf43` |
| 1. Regras, custo e modos | `030b5d8` |
| 2. Estimativa | `5fa2481` |
| 3. Conversão no worker de vídeo | `a97724c` |
| 4. Cópia MP4 de cada MOV | `b69bf33` |
| 5. Serviço `convert_tool` | `864329c` |
| 6. Gestor de execuções | `4d7937c` |
| 7. Ecrã de converter e leitor | `0c24670` |
| 8. Conjuntos, MERGE-020, MERGE-030 e requisitos comuns | `fa1981d`, `d3b6893` |

## O que foi corrigido pelo caminho

| Problema | Correção |
| --- | --- |
| Descarregar um MOV sozinho dava `a_edited.txt`, porque o browser adivinhava a extensão. Apanhado pelo teste do browser | O nome leva a extensão do resultado |
| A página de um projeto partilhado mostrava os vídeos como imagens partidas | Mostra um leitor, com a cópia do MOV |
| Ao copiar a imagem e recodificar só o som, um som mais curto ou mais longo ficava com a sua duração | O som recodificado passa a ter a duração da imagem, como dizem os contratos |
| Apagar um projeto deixava a cópia MP4, como a base deixa os resultados | A cópia é apagada, porque é da fase 3 |
| O MP4 médio de uma conversão era igual, na mensagem, ao resultado da base | Campo `convert` na mensagem |

## Decisões técnicas da IA

- VP9 com `-cpu-used 4` e 8 fios: o nível 5 demorava mais do dobro no 1080p, com o mesmo tamanho.
- Os casos de cópia ou recodificação estão em `Tools/video/tests/conversion_modes.json`, lido pelos testes do `projects` e do worker, para os dois lados não se afastarem.
- O vídeo intermédio para a junção pode ser copiado mesmo ao converter: evita uma compressão.

## Testes existentes que mudaram

Nenhum. O auxiliar `newAccount` dos testes do browser passou a poder criar uma conta anónima.

## O que não foi verificado

- Leitura no Google Chrome e no Firefox (TST-CONVERT-10 e TST-CONVERT-24): só no Chromium, de forma automática.
- Fatores da estimativa com vídeos de telemóvel (TST-CONVERT-26, D23), que ainda não existem. O guião é `Tools/video/tests/calibrate_estimate.py`.

Resultados e medições: secção 6 de `docs/F3-testes.md`. Os guiões das medições eram temporários e não estão no repositório.

## Respostas às dúvidas e requisitos parciais

### Prompt

````
Respostas às dúvidas da etapa 4:

1. Aceite: o descarregamento de um só ficheiro leva a extensão certa. Regista nos contratos e no README que é uma correção a um comportamento da base, e confirma que há um teste para vídeo, imagem, áudio extraído e nomes que já trazem extensão.
2. Fica assim: quando o som é recodificado, passa a ter a duração da imagem, com ou sem conversão. Confirma que a regra está escrita como geral e não só na conversão.
3. Completa já os quatro requisitos, em commits próprios no f3/4-converter:
   - COM-025: corre o caso de 600 s em Premium.
   - COM-026: cancela durante as legendas e confirma que o processo para, que a operação é devolvida e que não ficam ficheiros.
   - COM-028: mostra no browser todos os códigos de erro que o ecrã pode receber. Podes simular a resposta do servidor nos que são difíceis de provocar, e a matriz deve dizer quais foram simulados.
   - COM-047: cobre os momentos de reinício que faltam. Se algum obrigar a mudar código de produção só para o teste, não o faças: deixa-o como limitação, com a razão.
4. Não apagues as contas nem os projetos de teste: servem para a revisão e para as passagens manuais. Deixa também projects/images como está.

O push das 00:45 foi feito por mim. Não faças push nem merge.
Não alteres os fatores da estimativa (PICTURE_FACTORS) com base nos vídeos sintéticos: espera pelos vídeos de telemóvel. O CONVERT-026 continua por executar.
Não pares a meio. No fim, dá-me o resumo do que mudou, os testes que passaram, o estado de cada um dos quatro requisitos e todas as dúvidas numa só lista numerada.
````

### O que foi feito

| Pedido | Commit |
| --- | --- |
| Nome ao descarregar um só resultado, nos contratos, no README e nos testes | `db65e5d` |
| Duração do som como regra geral, com um teste sem conversão | `e7bae3a` |
| COM-025 | `8ed6f41` |
| COM-026 | `23ac605` |
| COM-028 | `49d57da` |
| COM-047 | `8b71bbf` |

### O que foi corrigido pelo caminho

| Problema | Correção |
| --- | --- |
| Cancelar mal começava o reconhecimento da fala demorou 5,1 s, acima do alvo de 5 s | O worker vê o cancelamento também depois de detetar a língua: 3,5 s no pior caso |
| Quando o `projects` reiniciava durante o pedido, o texto solto do `api_gateway` ("mensagem fallback" ou "Projects service unavailable") chegava ao ecrã | Num pedido do projeto, um erro 5xx sem código mostra o texto da ação, em português |

### Testes existentes que mudaram

O teste do M4A em `e2e/tests/audio.test.js` ficou mais exigente: o nome tem de ser `a_edited.m4a`, e não só começar por `a_edited`.

## Últimas medições antes do merge

### Prompt

````
Os quatro requisitos ficam aceites. Respostas às dúvidas:
1. Aceite: os erros 5xx sem código mostram o texto em português. Regista nos contratos como mudança à base, se ainda não estiver.
2. Fica em inglês. Regista como limitação: os avisos de carregamento da base não foram traduzidos.

Último bloco antes do merge, sem mudar código de produção:

A. Limitações a registar, se ainda não estiverem:
   - O WebP não aceita imagens com mais de 16383 píxeis de lado: essa imagem falha com PROCESSING_FAILED. Vai para os casos-limite da parte de imagens nos contratos.
   - Comportamento da base: num projeto processado várias vezes, apagar um ficheiro só apaga o resultado mais antigo desse ficheiro. Os outros ficam até se limpar o projeto.

B. Medições, na mesma máquina, com os valores escritos em F3-testes.md:
   - COM-048 com os vídeos do requisito: 4 vídeos de 60 s a 1920×1080 com brilho, Premium, 3 vezes com 1 worker e 3 com 2. Repõe 1 worker no fim.
   - COM-050: os 5 tempos até "unhealthy".
   - COM-027: o tempo entre a segunda falha e o aviso no browser.
   - COM-047: o tempo entre o reinício do serviço e a execução retomada.
   - MERGE-025: pico de memória ao juntar 100 vídeos de 2 s a 1080p, em Premium.

C. Em F3-testes.md, acrescenta uma tabela com todos os alvos numéricos: requisito, valor medido, alvo MVP, valor de produção e qual dos dois foi atingido. Onde não houver medição, escreve "não medido". O cancelamento conta com o pior caso, 3,5 s, e o COM-046 fica só no MVP, com 40 min.

Se uma medição falhar o MVP, regista o valor e a causa provável, mas não mudes o alvo nem o código: diz-me no fim.
Usa contas de teste novas ou as que já existem, sem apagar nada. Commits próprios no f3/4-converter, sem push nem merge.
Não pares a meio. No fim, dá-me o resumo, a tabela do ponto C e todas as dúvidas numa só lista numerada.
````

### O que foi feito

| Pedido | Commit |
| --- | --- |
| A: limite do WebP nos contratos; na arquitetura, os avisos de carregamento em inglês e o resultado mais antigo | `63ca012` |
| B: COM-048, COM-050, COM-027, COM-047 e MERGE-025 | `76cf9b5` |
| C: tabela dos alvos numéricos, na secção 5.2 de `docs/F3-testes.md` | `aeceb60` |

O texto dos erros 5xx sem código já estava nos contratos (secção 5.3) como mudança à base. Nenhuma medição falhou o MVP e o código de produção não mudou.

O tempo até ao aviso do COM-027 foi medido duas vezes: na primeira, o relógio podia começar tarde. O valor que conta é o da segunda, com a hora da morte dada pelo Docker.

### Respostas às dúvidas

````
1. COM-047: aceito o critério. Escreve-o no requisito: a retomada conta-se do arranque do serviço até a execução gravar a primeira novidade.
2. COM-028: fica em "MVP". O valor de produção pede todos os códigos vistos no browser, e 15 foram com resposta simulada. Deixa essa nota na tabela.
3. O merge não espera pelas verificações manuais. Ficam como parciais ou por executar e fecham-se depois, em commits próprios.
Faz um commit só de documentação no f3/4-converter, sem push nem merge.
````
