# Registo de IA — Etapa 3 da fase 3: gerir áudio

Ferramenta: Claude Code (Claude Opus 5.6). Data: 28 e 29 de dezembro de 2026. A IA escreveu o código, os testes e as alterações aos documentos, no ramo `f3/3-audio`, com um commit por bloco. Não fez push nem merge.

## Prompt

````
Etapa 3 da fase 3: gerir áudio (UC-F3-02). É para implementar.

Os documentos em docs/ são a especificação. Lê primeiro AGENTS.md, UC-F3-02, REQ-F3-COM-comuns.md, F3-modelos.md, F3-contratos.md, F3-arquitetura.md, F3-testes.md, ia/etapa1-base-comum.md e ia/etapa2-juntar.md por inteiro.

ANTES DE MEXER
- git status limpo e f3/2-juntar com as decisões e as medições em 4K já em commits (o último é 8739bf7 ou 1096f3d). Se não estiver, para e diz-me.
- O Docker responde e há pelo menos 10 GB livres. Se não, para e diz-me. Não apagues nada para arranjar espaço.
- Cria o ramo f3/3-audio a partir de f3/2-juntar, que ainda não está no main: é de propósito. Não mexas nos ramos anteriores.
- O f3-test-mongo foi parado: cria outro temporário para os testes e para-o no fim.
- Corre os testes que já existem, como ponto de partida.

ÂMBITO, por esta ordem, com pelo menos um commit por bloco
0. Memória das legendas em 4K:
   - Mede primeiro na aplicação, com perfil Premium: 1 vídeo 3840×2160 a 30 fps, de 10 s, com fala e legendas. Depois o mesmo com brilho, e uma junção de 3 vídeos assim. A fala tem de ser reconhecida mesmo; se não conseguires gerar uma, diz-me no fim.
   - Se passar de 2,5 GB ou o worker cair, aplica em subtitles.py o mesmo limite de fios de 6c28f67 e garante que o modelo da fala e o ffmpeg não ocupam memória ao mesmo tempo. Não subas o limite do contentor nem mudes a qualidade ou o texto das legendas. Mede outra vez.
   - Se mesmo assim não couber, regista os valores e segue para o bloco 1.
   - Volta a correr os testes de vídeo antes do commit.
1. Carregamento: POST /:user/:project/audio, no projects e no api_gateway. MP3 e M4A validados pelo conteúdo e não pela extensão, limite L8 aplicado sem ler primeiro o ficheiro todo para a memória, permissões e isolamento entre contas (AUDIO-009, 010, 011, 026). Um audioId de outro projeto é recusado.
2. Regras em toolRules.js: audio_remove, audio_replace e audio_extract, alvos (todos, um, vídeo final), uma ferramenta por vídeo, combinações, custo e projeto sem vídeos. Remover num vídeo sem som não conta; extrair só conta o que altera o som. A estimativa passa a incluir o áudio e audioMB.
3. Vida do ficheiro de áudio: apagar ao trocar, ao retirar a ferramenta, ao limpar ou apagar o projeto e ao apagar a conta, mas nunca antes de uma execução em arranque o copiar (AUDIO-028, 029). Corrige o endereço errado com que o users apaga os projetos. Ferramenta sem alvo sai com aviso (AUDIO-030).
4. Worker: módulo de áudio no video_tool, com um modo por peça (DA-05). Imagem copiada sem recodificar quando só muda o som de H.264 de 8 bits; silêncio no fim ou corte, conforme a duração; M4A com recorte e velocidade; verificação do resultado; NO_AUDIO_STREAM. Usa os limites de fios de 6c28f67 onde houver recodificação.
5. Gestor de execuções: cópia do áudio para a pasta da execução, áudio de cada vídeo antes de juntar e do vídeo final depois, com música contínua. Um vídeo sem som falha sozinho ao extrair. Devoluções, cancelamento e reinício também com áudio. A pré-visualização inclui o áudio do vídeo.
6. Frontend: ecrã de gerir áudio, com modo, alvo, ficheiro, indicação "sem som", erros e avisos em português, utilizável só com o teclado. Nos resultados, um leitor de áudio para o M4A, com descarregamento em separado e no ZIP, também num projeto partilhado.
7. Conjuntos de ferramentas: só o que diz respeito a áudio (RC1 a RC3).
8. O que ficou à espera do áudio na etapa 2: MERGE-020 e os requisitos comuns, na parte do áudio.

FORA DESTA ETAPA: converter formato e melhorias que não estejam nos requisitos.

REGRAS
- Escreve os testes de cada bloco com os identificadores TST do plano e corre-os antes do commit. Nunca alteres um teste existente só para passar.
- Gera os ficheiros de teste com os comandos de F3-testes.md, fora do repositório. Os vídeos de telemóvel (D23) ainda não existem: deixa esses testes por executar.
- Reutiliza a instância picturas-f3e1. Não cries outra. Não toques nos meus outros contentores nem nos meus dados: nada de down -v, prune ou rm. Para temporários, usa mktemp -d. Para testar o apagar de projetos e contas, usa só contas criadas por ti nesse teste.
- Nunca corras medições com mais de 3 GB por worker.
- Segue o estilo do repositório, sem refatorações fora do âmbito nem dependências desnecessárias. Nenhum segredo no código.
- Se um documento estiver errado, escolhe a solução mais simples que cumpra o requisito, corrige-o no mesmo commit e regista isso na lista final.
- Não pares a meio para perguntar, porque não vou estar cá. Só paras se for preciso apagar dados, mexer fora do repositório ou se faltar espaço.
- Commits locais no ramo f3/3-audio. Sem push nem merge.

NO FIM
- Corre todos os testes, incluindo os das etapas 1 e 2 e os do browser.
- Experimenta na instância, com o browser: remover em vídeos com e sem som; substituir com áudio mais curto e mais longo; 3 vídeos juntos com uma só música, sem falhas nas passagens; som diferente num vídeo e no vídeo final; extrair com recorte e 2×; trocar o áudio durante o arranque de uma execução; cancelar e matar o worker a meio; um ficheiro falso com extensão .mp3; outra conta a tentar usar o áudio.
- Confirma nos ficheiros finais as faixas, a duração, as frequências, o silêncio e a imagem. Não te fies só no estado Concluída.
- Mede AUDIO-024 (20 remoções) e AUDIO-027 (desvio, com MP3 e com M4A). Se um valor não cumprir, diz-me: não mudes o limite.
- Preenche a matriz só com testes executados mesmo, com a data. Atualiza README, AGENTS.md, AUTHORS.md e o registo de IA.
- Devolve: o que ficou feito por bloco, requisitos cumpridos e por cumprir, resultados reais (os que falham também), medições, o que mudou nos documentos, o que não conseguiste verificar e uma só lista numerada de dúvidas.
````

A meio da etapa chegou um segundo pedido, com três correções da etapa 2. O texto e os resultados estão em [etapa2-juntar.md](etapa2-juntar.md), secção "Segunda revisão".

## O que foi feito

| Bloco | Commit |
| --- | --- |
| 0. Memória das legendas em 4K | `45f697d` |
| 1. Carregamento do áudio | `f8fe955` |
| 2. Regras, alvos, custo e estimativa | `7c0b375` |
| 3. Vida do ficheiro de áudio | `7fc2ece` |
| 4. Módulo de áudio no worker | `9010d98` |
| 5. Gestor de execuções | `916dce6` |
| 6. Ecrã, leitor de M4A e avisos | `a97f291` |
| 7. Conjuntos de ferramentas | `ac049d4` |
| 8. MERGE-020 e requisitos comuns | nos commits dos blocos 5 a 7, e `05a438f` |

O endereço errado com que o `users` apagava os projetos já tinha sido corrigido na etapa 1 (`5c44783`). Nesta etapa confirmou-se que a conta leva também os áudios.

## O que foi corrigido pelo caminho

| Problema | Correção |
| --- | --- |
| As legendas em 4K passavam de 3 GB e o ffmpeg era morto | O modelo da fala sai da memória antes de o ffmpeg começar, e a gravação usa um número fixo de fios |
| O aviso "deleted successfully" tapava o da ferramenta retirada, porque só cabe um | Mostra-se só o da ferramenta |
| Com música no vídeo final, o som ficava mono | O vídeo final fica sempre em estéreo |
| A imagem que começa tarde era puxada para o início e o som extraído perdia o atraso | Uma só linha de tempo, com a segunda revisão da etapa 2 |

## Testes existentes que mudaram

- `projects/tests/merge-routes.test.js`: os limites esperados ganharam `audioMB: 50`, porque o contrato os pede.
- `test_the_sound_starts_with_the_picture`, escrito nesta etapa: a imagem que começa tarde mantém o seu lugar.

## O que não foi verificado

- Leitura no Google Chrome e no Firefox (TST-AUDIO-25): só no Chromium, de forma automática.
- Acesso a partir de outra máquina (TST-AUDIO-26).
- Vídeos de telemóvel verdadeiros (D23), que ainda não existem.

Resultados e medições: secção 6 de `docs/F3-testes.md`. Os guiões das medições eram temporários e não estão no repositório.
