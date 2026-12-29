# Registo de IA — Etapa 2 da fase 3: juntar vídeos

Ferramenta: Claude Code (Claude Opus 5.6). Data: 28 de dezembro de 2026. A IA escreveu o código, os testes e as alterações aos documentos, no ramo `f3/2-juntar`, com pelo menos um commit por bloco. Não fez push nem merge.

## Prompt

````markdown
Etapa 2 da fase 3: juntar vídeos (UC-F3-01). É para implementar.

Os documentos em docs/ são a especificação. Lê primeiro AGENTS.md, UC-F3-01, REQ-F3-COM-comuns.md, F3-modelos.md, F3-contratos.md, F3-arquitetura.md, F3-testes.md e ia/etapa1-base-comum.md por inteiro.

ANTES DE MEXER
- git status limpo e main em 8c330f5. Se não estiver, para e diz-me.
- O Docker responde e há pelo menos 10 GB livres no disco. Se não, para e diz-me. Não apagues nada para arranjar espaço.
- A instância picturas-f3e1 está parcialmente parada (bases de dados, frontend e nginx). Arranca-a sem apagar volumes. A cache de compilação foi limpa, por isso o primeiro build pode demorar.
- Cria o ramo f3/2-juntar a partir de main e corre os testes que já existem, como ponto de partida.

ÂMBITO, por esta ordem, com pelo menos um commit por bloco
0. Correções à base:
   a) POST .../dirty guarda só a sua marca: deixa de comparar e de subir a versão do projeto. Abrir um projeto não pode fazer falhar o Aplicar, nem nesse separador nem noutro já aberto. A partilha continua a recusar projetos com alterações por guardar.
   b) Um separador que recebe PROJECT_BUSY consulta logo a última execução e, se foi iniciada pela mesma conta, acompanha-a até ao fim.
   c) Em F3-contratos.md, a tabela dos estados volta a dizer "A processar": as reticências são só do texto do ecrã.
1. Regras da ferramenta juntar no projects, num só sítio (DA-10): valores aceites, uma só por projeto, limites do perfil, combinações incompatíveis com os nomes das ferramentas, permissão, custo e atualização da lista quando se acrescentam ou apagam vídeos. Prepara as regras para áudio e converter, mas não os implementes.
2. Estimativa: POST .../process/estimate, também no api_gateway, para os efeitos da base e para juntar, com operações, totais, limites e ajustes.
3. Gestor de execuções: estado A juntar (T5, T9, T10, T11), duas fases (DA-03), espaço em disco (L15) antes do débito, falha de um vídeo da lista, devolução de tudo o que servia o vídeo final, expiração, cancelamento e reinício a meio da junção, vídeos retirados como resultados separados e cópia igual das imagens sem ferramentas.
4. Worker: módulo de juntar no video_tool. Resolução e fps do primeiro vídeo, barras, silêncio, estéreo a 48 kHz, corte seco, uma só compressão final com perda (DA-04), rotação, fps variáveis, verificação da duração e imgId do vídeo culpado. O pico de memória não pode crescer com o número de vídeos.
5. Frontend: ecrã de juntar, com ordem por botões e teclado, ajustes, totais face aos limites em vigor, número de operações na confirmação, progresso da junção e textos em português.
6. Conjuntos de ferramentas: só o que diz respeito a juntar (REQ-F3-COM-031 a 035).

FORA DESTA ETAPA: gerir áudio, converter e melhorias que não estejam nos requisitos.

REGRAS
- Escreve os testes de cada bloco com os identificadores TST do plano e corre-os antes do commit. Nunca alteres um teste existente só para passar.
- Gera os vídeos de teste com os comandos de F3-testes.md, fora do repositório. Os vídeos de telemóvel (D23) ainda não existem: deixa esses testes por executar.
- Reutiliza a instância picturas-f3e1. Não cries outra. Não toques nos meus outros contentores nem nos meus dados: nada de down -v, prune ou rm. Para temporários, usa mktemp -d.
- Segue o estilo do repositório, sem refatorações fora do âmbito nem dependências desnecessárias. Nenhum segredo no código.
- Se um documento estiver errado, escolhe a solução mais simples que cumpra o requisito, corrige-o no mesmo commit e regista isso na lista final.
- Não pares a meio para perguntar. Só paras se for preciso apagar dados, mexer fora do repositório ou se faltar espaço.
- Commits locais no ramo f3/2-juntar. Sem push nem merge.

NO FIM
- Corre todos os testes, incluindo os da etapa 1 e os do browser.
- Experimenta na instância, com o browser: juntar 3 vídeos com resolução, fps e som diferentes e um deles ao alto; mudar a ordem com o teclado; retirar um vídeo; um vídeo da lista que falha; cancelar durante a junção; matar o worker durante a junção; recarregar a meio; projeto com vídeos e imagens.
- Abre os vídeos finais e confirma imagem, som, ordem e duração. Não te fies só no estado Concluída.
- Mede o que o plano pede para juntar: tempo com 60 s, memória com 30 vídeos, desvio entre som e imagem, e espaço usado face ao estimado. Se um valor não cumprir, diz-me: não mudes o limite.
- Preenche a matriz só com testes executados mesmo, com a data. Atualiza README, AGENTS.md, AUTHORS.md e o registo de IA.
- Devolve: o que ficou feito por bloco, requisitos cumpridos e por cumprir, resultados reais (os que falham também), medições, o que mudou nos documentos, o que não conseguiste verificar e uma só lista numerada de dúvidas.
````

O `main` local não estava no commit pedido e o serviço `projects` reiniciava com a base de dados parada. A IA parou e perguntou. A resposta foi avançar o `main` com `git merge --ff-only f3/1-base`, arrancar primeiro as bases de dados e fazer a etapa toda sem voltar a perguntar.

## O que foi feito

| Bloco | Commit |
| --- | --- |
| 0. Correções à base | `161b665` |
| 1. Regras da ferramenta juntar | `bedda27` |
| 2. Estimativa | `c093e62` |
| 3. Junção em duas fases no gestor de execuções | `488bf48` |
| 4. Módulo de juntar no worker | `7274e09` |
| 5. Ecrã de juntar e confirmação | `cadc65d` |
| 6. Conjuntos de ferramentas | `59e60fa` |

## O que foi corrigido pelo caminho

| Problema | Correção |
| --- | --- |
| O som mono ficava 3 dB mais baixo no vídeo final | Os dois canais recebem o som original, sem o reduzir |
| Ao fechar, a confirmação mostrava por instantes "não gasta operações" | O número fica até a janela desaparecer. Quem o apanhou foi um teste do browser que já existia |
| A configuração vazia de juntar desaparecia ao guardar um conjunto, porque a biblioteca da base de dados tira objetos vazios | O modelo dos conjuntos conserva-os |
| Três valores esperados em testes novos estavam errados (tamanho depois de rodar 45°, operações com uma imagem, nome dos vídeos nos resultados) | O erro era dos testes, escritos nesta etapa. Mudaram para os valores certos, vistos na especificação ou medidos |

Em dois testes do browser que já existiam mudou a forma, sem lhes tirar exigência: carregar em Apply passa também pela confirmação, e o teste de dois separadores exige agora que os dois acompanhem a execução.

Os guiões das medições e das provas na instância eram temporários e não estão no repositório.

## Revisão: decisões e medição em 4K

````
Decisões sobre as dúvidas da etapa 2:
1. Memória: mantém-se o limite dos 30 vídeos. Regista também os 1950 MiB da junção de 600 s, com a resolução e os fps usados.
2. Espaço: mantém 1 bit por píxel. Regista a medição e que a estimativa é prudente de propósito.
3. Nomes na página de resultados: fica como na base.
4. Uniformiza para "conjunto de ferramentas" (ou "conjunto", se não couber) todos os textos visíveis que dizem "Preset". Não mudes nomes no código, rotas nem dados.
5. Juntar é do projeto inteiro, por isso tem de se poder abrir também a partir da grelha de um projeto com vídeos, sem abrir um deles. Reutiliza o mesmo ecrã e não mostres na grelha as outras ferramentas. Junta um teste do browser.
6. As contas e os projetos de teste ficam para a etapa 3.
7. Sim, para o f3-test-mongo, e só esse.

Falta uma medição: juntar em 4K, com perfil Premium.
- 3 vídeos 3840×2160 a 30 fps, de 10 s cada, com brilho. Repete com 60 fps e com um vídeo 1080p em primeiro lugar.
- Regista o pico de memória, distinguindo a memória dos processos da cache de ficheiros, o tempo, o espaço usado face ao estimado e se o worker reiniciou.
- Abre os resultados e confirma resolução, fps, duração, som e ordem.
- Se passar de 2,5 GB ou o worker cair, reduz o consumo no merge.py (por exemplo, menos threads ou menos fotogramas em espera no codificador) sem mudar a qualidade nem subir o limite do contentor, e mede outra vez, incluindo os 60 s e os 30 vídeos.

Faz commits novos no ramo f3/2-juntar, sem reescrever os que já existem, sem push nem merge. Corre os testes afetados e, no fim, todos uma vez. Devolve o que mudou, as medições e uma só lista de dúvidas.
````

| Pedido | Resultado |
| --- | --- |
| Textos "Preset" | `c59a6a0`. Os erros que o serviço `users` dá em inglês também passaram a ter texto em português |
| Juntar a partir da grelha | `d5e59c4`, com teste do browser |
| Medição em 4K | `6c28f67`. Falhou à primeira por falta de memória, nos efeitos e não na junção. Por isso a correção abrange `video_processor.py`, além de `merge.py`. As medições estão na secção 6 de `docs/F3-testes.md` |

Ao procurar a causa, a IA correu algumas medições isoladas com 6 GB, demasiado para os 7,65 GiB do Docker. Passou para os 3 GB do worker e confirmou que nenhum outro serviço em execução tinha reiniciado.

## Segunda revisão: som e imagem, nome e gama de cor

O pedido chegou durante a etapa 3, por isso os commits estão no ramo `f3/3-audio`. Data: 29 de dezembro de 2026.

````
Correções da revisão da etapa 2. Acaba o bloco em que estás e faz isto a seguir, no ramo f3/3-audio, com commits próprios e antes de continuares. O módulo de áudio depende do ponto 1.

Para cada ponto, escreve primeiro um teste que falhe no contentor.

1. Vídeos em que a imagem e o som não começam no mesmo instante (start_time diferente).
   - Em _process_video, o som sai adiantado: 85 ms com a imagem 0,2 s atrasada, 157 ms com o som 0,2 s atrasado, 299 ms com a imagem 0,4 s atrasada. Já acontecia na base.
   - Desde 6c28f67, o "-t" corta também o fim da imagem e, quando o codificador acaba antes de receber tudo, dá BrokenPipeError (visto com ffmpeg 7.0 e 9).
   - Em merge.py, _picture_duration ignora o start_time: o som fica certo, mas perde-se o fim do vídeo.
   - Correção esperada: uma só linha de tempo. O fim da imagem é start_time + duração, a imagem é preenchida desde 0 e o som fica no seu lugar, com silêncio no início se começar tarde. O mesmo com recorte, velocidade, legendas e pré-visualização. O projects tem de contar a mesma duração nos limites.
   - Testa com atrasos de 0, 0,04, 0,2 e 0,4 s, na imagem e no som, com clarão e apito: desvio ≤ 100 ms e nenhum fotograma perdido no fim. Repete com recorte e com 2×. Os limites de memória do 4K têm de se manter: mede outra vez 4K a 30 fps.
2. finalName corta o nome a meio de um emoji (79 letras + emoji): o worker falha com UnicodeEncodeError. Corta por carácter inteiro, mantém o máximo de 255 bytes e retira os caracteres de controlo, incluindo o nulo.
3. Vídeo "full range" (yuvj420p / color_range pc): regista a versão do ffmpeg do contentor e força a saída em tv (scale=out_range=tv) na junção. Testa um branco e um cinzento em full range ao lado dos mesmos em tv, e com o full range em primeiro lugar: o resultado tem de ser igual nos dois.

Regista os três pontos no registo de IA e atualiza a matriz. Depois continua a etapa 3, com as mesmas regras.
````

Os testes foram escritos primeiro e falharam no código anterior: os do worker no contentor, com o ffmpeg 7.1.6; os do `projects` no computador, e os nomes confirmaram-se depois no contentor. Dois erros eram dos próprios testes novos e foram corrigidos antes de tirar conclusões: a média de cor por fotograma e um cinzento gerado com a gama trocada.

| Ponto | Commit | Resultado |
| --- | --- | --- |
| 1. Uma só linha de tempo | `7564e5e` | Atrasos de 0, 0,04, 0,2 e 0,4 s, na imagem e no som, sem ferramentas de tempo, com recorte e com 2×. O fim de um vídeo é o início da imagem mais a sua duração. O `-t` de entrada do ffmpeg conta desde o primeiro fotograma e não desde o início do recorte, por isso o corte passou a ser feito por um filtro |
| 2. Nome do vídeo final | `0ee98ce` | Corta por carácter completo, incluindo emojis compostos, até 80 caracteres e 240 bytes, mais o fim do nome. Retira os caracteres de controlo |
| 3. Gama completa | `357603d` | O branco saía a 255 e o cinzento a 128, em vez de 235 e 126. O filtro `scale=out_range=tv` corrige os dois. O vídeo final não leva a marca `tv`, porque o x264 não a escreve: é o valor por omissão |

O teste do áudio com a imagem atrasada, escrito nesta etapa 3, seguia a regra anterior, em que a imagem era puxada para o início. Mudou com a regra nova.

Os vídeos carregados antes desta correção mantêm a duração antiga na base de dados. As medições estão na secção 6 de `docs/F3-testes.md`.
