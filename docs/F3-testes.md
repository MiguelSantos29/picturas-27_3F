# F3 — Plano de testes

Como se testam as três ferramentas da fase 3. Os testes automáticos da base comum e das três ferramentas estão escritos. Faltam verificações manuais e a estimativa com vídeos de telemóvel. A coluna "Resultado" da secção 6 diz o que já foi executado e quando.

O texto Dado/Quando/Então de cada teste está nos ficheiros de requisitos. Aqui está o resto: tipo, dados, passos e resultado resumido. Limites (L) e erros em [F3-contratos.md](F3-contratos.md); decisões (DA) e componentes em [F3-arquitetura.md](F3-arquitetura.md).

## 1. Estratégia

| Tipo | O que testa | Ferramenta | Ambiente |
| --- | --- | --- | --- |
| Unitário (U) | Regras, contas de operações, verificação de ficheiros, textos dos erros | `node --test` em `projects`, `users` e `apiGateway`; `bun test` em `frontend`; `pytest` em `Tools/video`, `Tools/convert` e `Tools/utils` | Sem a aplicação. Os que precisam de base de dados usam um MongoDB descartável, num contentor |
| Integração (I) | Vários componentes: execução, quota, worker com ffmpeg real | As mesmas, mais MongoDB 4.4 e RabbitMQ em contentores | Instância Docker separada, com dados próprios |
| Ponta a ponta (E) | O que o utilizador vê | Playwright, em `e2e/` (`README.md` diz como se corre) | Aplicação completa em `https://localhost:8080` |
| Regressão (R) | O que já existia | Testes atuais de `projects` e de `Tools/video`, e os casos novos dos limites da base | Contentores do `docker-compose.yaml` |
| Não funcional (N) | Tempos, memória, fiabilidade, segurança | Guiões de `e2e/measurements/`, `docker stats`, ffprobe | Aplicação completa, máquina registada |

- **Ordem:** unitários e integração em cada alteração; regressão antes de cada junção de código; ponta a ponta e não funcionais antes da entrega.
- **Casos de erro:** os testes de integração usam um worker simulado quando é preciso controlar o momento da falha.
- **Regra:** um teste existente nunca é alterado só para passar.
- **Quota:** cada teste, em cada passagem, usa uma conta Free nova. Os testes da secção 5.1 gastam mais de 5 operações por dia: neles, e só na instância de teste separada, `FREE_DAILY_OP` sobe para 1000. Os testes que verificam a quota correm sempre com o valor 5.
- **Workers:** a integração corre com `VIDEO_WORKERS` a 1 e a 2. O TST-COM-12 e o TST-COM-14 correm só com 1, porque com 2 passariam mesmo que o requisito não fosse cumprido.
- **Legendas:** os testes da base que gravam legendas precisam de um ffmpeg com o filtro `subtitles`; por isso correm no contentor.

## 2. Dados de teste

Todos os vídeos e sons são gerados com ffmpeg, sem material de terceiros. As exceções são D22, com licença livre, e D23, gravados por mim. Os ficheiros não estão no repositório: são gerados quando são precisos, com os comandos abaixo, pelos testes e pelos guiões de `e2e/measurements/` (D02, D03, D07 e D24). Todos os comandos foram experimentados uma vez fora dele, com as características reais, e confirmados com ffprobe (ffmpeg 9.0.2). "×2" quer dizer duas cópias com nomes diferentes, porque a base recusa nomes repetidos no mesmo projeto. Nos comandos, `V` e `S` abreviam `-c:v libx264 -pix_fmt yuv420p` e `-c:a aac -ac 2`.

| ID | Características | Como gerar |
| --- | --- | --- |
| D01 | MP4 10 s 1280×720 30 fps, tom de 440 Hz, estéreo 48 kHz | `ffmpeg -f lavfi -i testsrc2=s=1280x720:r=30 -f lavfi -i sine=f=440:r=48000 -t 10 V S d01.mp4` |
| D02 | Como D01, 20 s 1920×1080 (30 s quando indicado) | mudar `s=1920x1080` e `-t 20` |
| D03 | Como D02, 60 s | mudar `-t 60` |
| D04 | Como D01, sem som | `ffmpeg -i d01.mp4 -c copy -an d04.mp4` |
| D05 | MP4 10 s 1080×1920 25 fps, sem som | `ffmpeg -f lavfi -i testsrc2=s=1080x1920:r=25 -t 10 V d05.mp4` |
| D06 | Vermelho 20 s, verde 35 s, azul 5 s, 1280×720 30 fps | `ffmpeg -f lavfi -i color=red:s=1280x720:r=30 -t 20 V d06r.mp4`, e igual para `green` e `blue` |
| D07 | WebM VP9/Opus 59,9 s 1920×1080 30 fps; versão curta de 10 s 1280×720 25 fps | como D03, com `-t 59.9 -c:v libvpx-vp9 -pix_fmt yuv420p -c:a libopus d07.webm`. Com `-t 60` o ficheiro mede 60,008 s e o Free rejeita-o. Curta: `s=1280x720:r=25` e `-t 10` |
| D08 | MOV H.264/AAC 10 s | `ffmpeg -i d01.mp4 -c copy d08.mov` |
| D09 | Clarão e apito aos 5 s, 10 s, uma versão a 25 e outra a 30 fps | `ffmpeg -f lavfi -i "color=black:s=1280x720:r=25,drawbox=color=white:t=fill:enable='between(t,5,5.1)'" -f lavfi -i "sine=f=1000:r=48000,volume=0:enable='not(between(t,5,5.1))'" -t 10 V S d09.mp4` |
| D10 | Como D01, com 2 faixas de som | `ffmpeg -i d01.mp4 -f lavfi -i sine=f=880 -map 0:v -map 0:a -map 1:a -t 10 -c:v copy -c:a aac d10.mp4` |
| D11 | Como D01, som mono a 44,1 kHz | `ffmpeg -i d01.mp4 -c:v copy -c:a aac -ac 1 -ar 44100 d11.mp4` |
| D12 | Vídeo corrompido | os primeiros 200 000 bytes de d01.mp4 |
| D13 | Vídeos de 20 s com 60 MB e 50 MB certos | como D02, com `-b:v 24M` e `-b:v 20M` (dão cerca de 56 e 48 MB); acertar o tamanho com um bloco `free` no fim, com um guião |
| D14 | WebM de 1279×719, dimensões ímpares | `ffmpeg -f lavfi -i testsrc2=s=1280x720:r=30 -vf crop=1279:719:exact=1 -t 10 -c:v libvpx-vp9 -pix_fmt yuv420p d14.webm`. Pedir 1279×719 ao `testsrc2` dá 1278×718 |
| D15 | H.264 com cor de 10 bits | como D01, com `-pix_fmt yuv420p10le` |
| D16 | Como D02, 1920×1080 com rotação de 90° nos metadados; vê-se em 1080×1920 | `ffmpeg -display_rotation 90 -i d02.mp4 -c copy d16.mp4` |
| D17 | 30 vídeos de 2 s 1920×1080 30 fps | como D02, com `-t 2`, em ciclo |
| D18 | Como D01, 45,2 s | mudar `-t 45.2` |
| D19 | Vídeo sintético de 30 s 1920×1080 30 fps, sem som, com movimento | `ffmpeg -f lavfi -i testsrc2=s=1920x1080:r=30 -t 30 -vf scroll=horizontal=0.005 V d19.mp4`. Confirma que a estimativa aparece, mas não representa um vídeo real |
| D20 | D08 e D07 curto, sem som | `ffmpeg -i d08.mov -c copy -an d20.mov`, e igual para o WebM |
| D21 | MP4 1280×720 com fps variáveis: 30 fps até aos 5 s e 15 fps depois; média de 22,7 | `ffmpeg -f lavfi -i testsrc2=s=1280x720:r=30 -t 10 -vf "select='lt(t,5)+not(mod(n,2))'" -fps_mode vfr V d21.mp4` |
| D22 | Excerto de 33 s do vídeo do Mandela, WebM VP9/Opus 1920×1080 25 fps | `ffmpeg -ss 70 -i samples/video/speech_mandela_177s_1080p.webm -t 30 -c copy d22.webm`. O corte começa no fotograma-chave anterior. Vídeo da simpleshow foundation, CC BY 3.0. É uma animação desenhada, por isso não representa bem uma filmagem |
| D23 | 12 excertos de 25 s de 6 vídeos meus de telemóvel, com cerca de 1 min, 1080p, 30 fps, sem HDR: 2 de cada, sem partes em comum. Vídeos 1 e 2 para calibrar, 3 a 6 para testar | Por gravar. Ficam fora do Git, os vídeos e os excertos. `ffmpeg -ss T -i tel-N.mov -t 25 -map 0:v:0 -map 0:a:0 -c copy -map_metadata -1 -map_chapters -1 d23-N-M.mp4`, com T = 0 e 30. Retira a localização e os outros metadados e mantém a rotação. Confirmar com `ffprobe -show_format -show_streams` que não sobra nenhuma localização. Experimentado só com um vídeo sintético com localização e rotação |
| D24 | Como D02, 600 s (cerca de 470 MB) | mudar `-t 600` |
| A1, A2 | MP3 e M4A de 30 s, tom de 1000 Hz | `ffmpeg -f lavfi -i sine=f=1000:r=48000 -t 30 a1.mp3`, e igual para `a2.m4a` |
| A3, A4 | MP3 de 180 s e de 60 s, tom contínuo | mudar `-t` |
| A5, A6, A7 | WAV; MP3 com o conteúdo trocado por bytes aleatórios; texto com extensão `.mp3` | `ffmpeg -i a1.mp3 a5.wav`; os outros dois com um guião |
| A8 | MP3 de 49, 50 e 51 MB, e de 50 MB + 1 byte | `ffmpeg -f lavfi -i sine=f=1000:r=48000 -t 1250 -ac 2 -b:a 320k -id3v2_version 0 -write_id3v1 0 a8.mp3` (47,7 MB), com o resto preenchido numa etiqueta ID3 no início, com um guião |
| A9 | Som com um apito aos 5 s, 10 s, em MP3 e M4A | o som de D09 |
| I1, I2 | PNG 800×600; PNG com o canto superior esquerdo transparente | um fotograma de D01 redimensionado; I2 com o filtro `geq` |
| I3 | Imagem corrompida | os primeiros 500 bytes de I1 |
| F1 | Falha controlada de um vídeo | recorte temporal de 50 a 60 s num vídeo de 10 s; é aceite na configuração e dá INVALID_TRIM na execução |

F1 é preciso porque um vídeo corrompido (D12) é rejeitado no carregamento e nunca chega à execução. D12 serve para confirmar essa rejeição.

## 3. Casos de teste

Um caso por TST. Tipo: letras da secção 1. Modo: A automático, M manual. Nos não funcionais, automático quer dizer que um guião mede, mas alguém o tem de lançar. A prioridade vem do requisito: "Deve ter" é alta, "Deveria ter" é média, "Poderia ter" é baixa.

### 3.1 Juntar vídeos

| Teste | Requisito | Tipo | Modo | Dados | Passos | Resultado esperado | Prioridade |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TST-MERGE-01 | REQ-F3-MERGE-001 | I | A | V1–V3=D01 | abrir a ferramenta por API sem `order` | lista = ordem do projeto | alta |
| TST-MERGE-02 | REQ-F3-MERGE-002 | E | A | D01 ×3 | mover o último para o início e guardar | ordem guardada é a nova | alta |
| TST-MERGE-03 | REQ-F3-MERGE-003 | E | A | D01 ×3 | desmarcar V2, guardar, voltar a marcar | V2 sai e volta no fim | alta |
| TST-MERGE-04 | REQ-F3-MERGE-004 | I | A | D01 ×3 | guardar a lista, carregar um vídeo, eliminar outro | lista acompanha o projeto | alta |
| TST-MERGE-05 | REQ-F3-MERGE-005 | U | A | durações simuladas | calcular o total da estimativa com velocidade 2× no segundo | 45 s | média |
| TST-MERGE-06 | REQ-F3-MERGE-006 | E | A | D02, D05; repetir com D16 sem som no lugar de D05 | abrir a ferramenta | três ajustes só no segundo; com D16, "1920×1080 com barras" | média |
| TST-MERGE-07 | REQ-F3-MERGE-007 | I | A | D02, D05; repetir com D21 em primeiro | juntar e ler os fps com ffprobe | 30 fps; com D21, 22,7 fps constantes (± 0,1) | alta |
| TST-MERGE-08 | REQ-F3-MERGE-008 | I | A | D02, D01; repetir com D16 em primeiro | juntar e ler a resolução | 1920×1080; com D16, 1080×1920 | alta |
| TST-MERGE-09 | REQ-F3-MERGE-009 | I | A | D02, D05 | juntar e ler píxeis das margens e do centro | margens pretas, imagem centrada | alta |
| TST-MERGE-10 | REQ-F3-MERGE-010 | I | A | D01, D04, D01; repetir com D04 ×2 | juntar e medir o volume por troço | silêncio só no meio; sem faixa quando nenhum tem som | alta |
| TST-MERGE-11 | REQ-F3-MERGE-011 | I | A | D06 | juntar e ler a cor aos 10, 40 e 58 s | vermelho, verde, azul | alta |
| TST-MERGE-12 | REQ-F3-MERGE-012 | I | A | D06 cortados a 10 s | ler os fotogramas à volta dos 10 s | 0 fotogramas com cor misturada | alta |
| TST-MERGE-13 | REQ-F3-MERGE-013 | I | A | D02 com recorte de 5 s, D01 | juntar e ler a duração | 15 s ± 0,17 s (0,1 s mais 2 fotogramas a 30 fps) | alta |
| TST-MERGE-14 | REQ-F3-MERGE-014 | U | A | 1 vídeo, 3 imagens | validar a ferramenta | INSUFFICIENT_INPUTS | alta |
| TST-MERGE-15 | REQ-F3-MERGE-015 | U | A | durações simuladas | validar 65, 60 e 80 s | rejeita, aceita, rejeita | alta |
| TST-MERGE-16 | REQ-F3-MERGE-016 | U | A | tamanhos simulados; D13 na ponta a ponta | validar 110 MB | LIMIT_EXCEEDED com os dois valores | alta |
| TST-MERGE-17 | REQ-F3-MERGE-017 | I | A | D01 ×3 | juntar dois, brilho em todos | 2 resultados | alta |
| TST-MERGE-18 | REQ-F3-MERGE-018 | I | A | D01 ×2, I1 | juntar com brilho; repetir só com juntar | 1 vídeo e 1 imagem; na repetição, a imagem é igual à original e conta 1 operação | alta |
| TST-MERGE-19 | REQ-F3-MERGE-019 | I | A | D01 ×4, worker simulado que falha no terceiro | executar | 0 vídeos finais, PROCESSING_FAILED com o nome do terceiro | alta |
| TST-MERGE-20 | REQ-F3-MERGE-020 | I | A | worker simulado | fazer falhar a tarefa de junção; repetir com A1 no vídeo final e converter para WebM (E19) | quota volta a 5 nos dois | alta |
| TST-MERGE-21 | REQ-F3-MERGE-021 | U | A | 6 vídeos simulados | contar as operações | 1 | alta |
| TST-MERGE-22 | REQ-F3-MERGE-022 | U | A | saída truncada, simulada | verificar 20, 29,8 e 29,9 s quando se esperam 30, com 2 vídeos a 30 fps | OUTPUT_CHECK_FAILED nos dois primeiros; 29,9 s aceite | alta |
| TST-MERGE-23 | REQ-F3-MERGE-023 | U | A | cadeia simulada | validar juntar com extrair fotogramas | INVALID_CHAIN | alta |
| TST-MERGE-24 | REQ-F3-MERGE-024 | N | A | D02 ×3 | 20 junções seguidas | 19 em ≤ 4 min | média |
| TST-MERGE-25 | REQ-F3-MERGE-025 | N | A | D17 | 3 junções em Premium | 60 s ± 1,1 s e pico ≤ 2 GB | média |
| TST-MERGE-26 | REQ-F3-MERGE-026 | I | A | D01 ×2, disco limitado; D24 ×2, com recorte de 0 a 300 s | executar com 206 e com 207 MiB livres; com D24, em Premium, medir o espaço máximo usado | rejeita, aceita; o máximo usado fica abaixo do estimado | média |
| TST-MERGE-27 | REQ-F3-MERGE-027 | N | A | D09 ×6 | juntar e medir clarão e apito | ≤ 100 ms nos 6 pontos | alta |
| TST-MERGE-28 | REQ-F3-MERGE-028 | E | M | D01 ×5 | mover o último para o início só com o teclado | ordem guardada | média |
| TST-MERGE-29 | REQ-F3-MERGE-029 | I | A | D11, D01; repetir com D10 no lugar de D11 | juntar e ler o som com ffprobe | 2 canais, 48 000 Hz; com D10, uma só faixa, com 440 Hz na parte de D10 | alta |
| TST-MERGE-30 | REQ-F3-MERGE-030 | I | A | D01 ×2; projetos "Férias" e "a/b" | juntar e converter para WebM | `Férias-final.webm`, `a_b-final.webm` | média |

### 3.2 Gerir áudio

| Teste | Requisito | Tipo | Modo | Dados | Passos | Resultado esperado | Prioridade |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TST-AUDIO-01 | REQ-F3-AUDIO-001 | E | A | D01 | abrir a ferramenta | três modos | alta |
| TST-AUDIO-02 | REQ-F3-AUDIO-002 | I | A | D01 ×2, I1 | remover só em V1 | só V1 fica sem som | alta |
| TST-AUDIO-03 | REQ-F3-AUDIO-003 | E | A | D01, D04 | abrir a ferramenta | "sem som" só em D04 | média |
| TST-AUDIO-04 | REQ-F3-AUDIO-004 | I | A | D10 | remover e contar as faixas | 0 faixas de som | alta |
| TST-AUDIO-05 | REQ-F3-AUDIO-005 | I | A | D18, A1; saída truncada, simulada | substituir e ler com ffprobe; verificar 30 s quando se esperam 45,2 | duração, resolução e fps iguais; OUTPUT_CHECK_FAILED | alta |
| TST-AUDIO-06 | REQ-F3-AUDIO-006 | I | A | D01; D15 | remover e comparar o resumo de cada fotograma; em D15, ler o formato de cor | D01 com fotogramas iguais; D15 em H.264 de 8 bits | média |
| TST-AUDIO-07 | REQ-F3-AUDIO-007 | I | A | D01, D04; D20 em WebM | remover em todos | 0 erros, D04 com a mesma imagem, D20 em MP4 sem faixa de som | alta |
| TST-AUDIO-08 | REQ-F3-AUDIO-008 | U | A | 2 vídeos simulados | contar as operações | 1 | alta |
| TST-AUDIO-09 | REQ-F3-AUDIO-009 | I | A | A1, A2 | carregar cada um | aceites | alta |
| TST-AUDIO-10 | REQ-F3-AUDIO-010 | I | A | A5, A6, A7 | carregar cada um | UNSUPPORTED_AUDIO nos três | alta |
| TST-AUDIO-11 | REQ-F3-AUDIO-011 | I | A | A8 | carregar com Free e Premium | 51 MB rejeitado nos dois | alta |
| TST-AUDIO-12 | REQ-F3-AUDIO-012 | I | A | D01, tom de 1000 Hz | substituir e analisar as frequências | só 1000 Hz | alta |
| TST-AUDIO-13 | REQ-F3-AUDIO-013 | I | A | D03, A1 | substituir e medir o volume | som até aos 30 s, silêncio depois | alta |
| TST-AUDIO-14 | REQ-F3-AUDIO-014 | I | A | D02, A3 | substituir e ler a duração | 20 s ± 0,1 s | alta |
| TST-AUDIO-15 | REQ-F3-AUDIO-015 | I | A | D02 ×3, A4 | juntar e substituir no vídeo final | tom sem falhas aos 20 e 40 s | alta |
| TST-AUDIO-16 | REQ-F3-AUDIO-016 | U | A | cadeias simuladas | acrescentar substituir para V1 e para o vídeo final | rejeita, aceita | média |
| TST-AUDIO-17 | REQ-F3-AUDIO-017 | I | A | D01 ×3 | extrair | 3 M4A de 10 s, 0 vídeos | alta |
| TST-AUDIO-18 | REQ-F3-AUDIO-018 | I | A | D02 com recorte e 2× | extrair e ler a duração | 5 s ± 0,1 s | alta |
| TST-AUDIO-19 | REQ-F3-AUDIO-019 | I | A | D01, D04 | extrair em Free | 1 M4A, NO_AUDIO_STREAM, 4 operações | alta |
| TST-AUDIO-20 | REQ-F3-AUDIO-020 | E | A | D01 ×2 | abrir os resultados e descarregar | 2 M4A, em separado e no ZIP | alta |
| TST-AUDIO-21 | REQ-F3-AUDIO-021 | U | A | cadeias simuladas | validar as três combinações | INVALID_CHAIN nas três | alta |
| TST-AUDIO-22 | REQ-F3-AUDIO-022 | U | A | cadeia simulada | validar remover com extrair fotogramas | INVALID_CHAIN | média |
| TST-AUDIO-23 | REQ-F3-AUDIO-023 | U | A | 1 vídeo simulado | contar brilho, recorte e extrair | 2 | média |
| TST-AUDIO-24 | REQ-F3-AUDIO-024 | N | A | D03 | 20 remoções seguidas | 19 em ≤ 30 s | média |
| TST-AUDIO-25 | REQ-F3-AUDIO-025 | N | M | D03 com A1, D03 com A2, M4A | abrir no Chrome e no Firefox | reproduz tudo, com som | alta |
| TST-AUDIO-26 | REQ-F3-AUDIO-026 | N | A | A1, utilizadores A e B, anónimo | (1) carregar e usar o áudio no projeto de A sem partilha e com sessão expirada; (2) com a sessão de B: `?owner=A` sem `share`, lista de projetos de A e alteração da conta de A com `share` inventado; `owner` com `?`, `#`, `/` ou `..` codificados, repetido ou em objeto, com `share` (400); (3) partilha só de leitura: abrir o projeto e carregar um áudio; (4) partilha de edição: carregar e usar um áudio; (5) `audioId` de A num projeto de B; (6) pedir o ficheiro em `/s3/` sem ligação assinada, abrir `/s3-console/` e tentar os outros portos publicados a partir de outra máquina; (7) página de partilha: ligação válida e revogada com login, ligação válida sem login; pedir `GET /share/:shareId/project` com uma ligação inexistente e com a revogada | (1) e (2) 401, e a conta e os projetos de A ficam iguais; (3) abre, PERMISSION_DENIED; (4) aceite; (5) INVALID_PARAMETERS; (6) recusado, sem ficheiros nem listagens, e só o 8080 aceita ligações; (7) mostra o projeto, mostra o aviso, pede login; 404 e 410 | alta |
| TST-AUDIO-27 | REQ-F3-AUDIO-027 | N | A | D09, A9 | substituir e medir | ≤ 100 ms | alta |
| TST-AUDIO-28 | REQ-F3-AUDIO-028 | I | A | A1, A2, D03 | trocar, retirar; apagar um projeto com um áudio usado e outro nunca usado; apagar uma conta com 2 projetos com áudio, um deles com uma execução em curso | 0 ficheiros no espaço `audio`; com a conta, também 0 projetos e 0 pastas de execução | alta |
| TST-AUDIO-29 | REQ-F3-AUDIO-029 | I | A | D03, A1, cópia lenta simulada | retirar a ferramenta durante a cópia; repetir depois da cópia | existe até a cópia terminar; na repetição, é apagado logo | alta |
| TST-AUDIO-30 | REQ-F3-AUDIO-030 | E | A | D01 ×3, A1 | eliminar V1; retirar juntar; com remover em todos, eliminar os vídeos todos | as ferramentas saem, cada uma com um aviso | média |
| TST-AUDIO-31 | REQ-F3-AUDIO-031 | U | A | projeto só com I1 | validar remover | INSUFFICIENT_INPUTS | média |

### 3.3 Converter formato

| Teste | Requisito | Tipo | Modo | Dados | Passos | Resultado esperado | Prioridade |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TST-CONVERT-01 | REQ-F3-CONVERT-001 | E | A | D01 | abrir a ferramenta | três formatos | alta |
| TST-CONVERT-02 | REQ-F3-CONVERT-002 | E | A | D08, D01 | abrir a ferramenta | "MOV (H.264/AAC)" e "MP4 (H.264/AAC)" | média |
| TST-CONVERT-03 | REQ-F3-CONVERT-003 | I | A | D02 com brilho, 30 s | converter nos três níveis | tamanhos por ordem | alta |
| TST-CONVERT-04 | REQ-F3-CONVERT-004 | E | A | D01 | escolher Web, Mobile e mudar o formato | campos preenchidos, WebM com baixa | média |
| TST-CONVERT-05 | REQ-F3-CONVERT-005 | E | A | D01; D01 com brilho | escolher MP4, MOV e WebM; com brilho, escolher MP4 alta | três indicações diferentes; com brilho, aviso de que conta 1 operação | baixa |
| TST-CONVERT-06 | REQ-F3-CONVERT-006 | E | A | D03 | escolher WebM média | tamanho em MB visível, igual ao da estimativa; quota igual | baixa |
| TST-CONVERT-07 | REQ-F3-CONVERT-007 | I | A | D01, D04, D10 | converter para WebM | VP9 e Opus; sem faixa em D04; uma só faixa em D10, com 440 Hz | alta |
| TST-CONVERT-08 | REQ-F3-CONVERT-008 | I | A | D07 curto; D14 | converter para MP4 | iguais; D14 ganha um píxel | alta |
| TST-CONVERT-09 | REQ-F3-CONVERT-009 | I | A | D01; D15 | converter para MOV alta; converter D01 para MP4 média | D01 idêntico bit a bit; D15 recodificado; em média, D01 recodificado | média |
| TST-CONVERT-10 | REQ-F3-CONVERT-010 | E | A | D08 | abrir o resultado MOV no Firefox | reproduz até ao fim | alta |
| TST-CONVERT-11 | REQ-F3-CONVERT-011 | E | A | D01 ×2 | converter para MOV e descarregar | 2 MOV, 0 MP4 | alta |
| TST-CONVERT-12 | REQ-F3-CONVERT-012 | I | A | D01 ×3 | juntar dois e converter para WebM | 2 WebM | alta |
| TST-CONVERT-13 | REQ-F3-CONVERT-013 | I | A | D01, I1 | brilho e converter vídeos para MOV; repetir sem brilho; repetir só com I1 | 1 MOV e 1 PNG com brilho; PNG igual ao original, 1 operação; aceite ao guardar e INSUFFICIENT_INPUTS na execução | alta |
| TST-CONVERT-14 | REQ-F3-CONVERT-014 | U | A | — | validar `avi` | UNSUPPORTED_TARGET_FORMAT | alta |
| TST-CONVERT-15 | REQ-F3-CONVERT-015 | U | A | cadeia simulada | validar converter com extrair fotogramas | INVALID_CHAIN | alta |
| TST-CONVERT-16 | REQ-F3-CONVERT-016 | U | A | saída truncada, simulada | verificar 20 s quando se esperam 30 | OUTPUT_CHECK_FAILED | alta |
| TST-CONVERT-17 | REQ-F3-CONVERT-017 | I | A | D01, D07 curto | converter para MP4 alta | D01 igual ao original, 0 erros | média |
| TST-CONVERT-18 | REQ-F3-CONVERT-018 | U | A | V1 e V2 simulados; 1 vídeo com brilho e 1 com legendas sem fala, simulados | contar em alta e em média; contar cada editado em alta | 1 e 2; 2 em cada editado | média |
| TST-CONVERT-19 | REQ-F3-CONVERT-019 | I | A | I1, Free e anónimo | converter para WebP | 800×600 nos dois | baixa |
| TST-CONVERT-20 | REQ-F3-CONVERT-020 | U | A | I2 | converter para JPEG e ler o canto | branco | baixa |
| TST-CONVERT-21 | REQ-F3-CONVERT-021 | I | A | I1 ×10 | converter em Free | 5 operações | baixa |
| TST-CONVERT-22 | REQ-F3-CONVERT-022 | N | A | D07 | 20 conversões para MP4 | 19 em ≤ 2 min | média |
| TST-CONVERT-23 | REQ-F3-CONVERT-023 | N | A | D03 | 20 conversões para WebM | 19 em ≤ 6 min | média |
| TST-CONVERT-24 | REQ-F3-CONVERT-024 | N | M | D03 nos três formatos | abrir no Chrome e no Firefox | reproduz tudo, com som | alta |
| TST-CONVERT-25 | REQ-F3-CONVERT-025 | N | A | D01, D08, D07 curto; sem som, D04 e D20 | 9 conversões com som, 9 sem som, e descodificar tudo | 0 erros | alta |
| TST-CONVERT-26 | REQ-F3-CONVERT-026 | N | A | calibrar: D23, vídeos 1 e 2 (4 excertos); testar: D23, vídeos 3 a 6 (8 excertos), D22 e D19 | acertar os fatores com os 4 primeiros; depois comparar o estimado com o real nos outros 10 | erro ≤ 30% em 8 dos 10 e em 7 dos 8 de telemóvel | baixa |
| TST-CONVERT-27 | REQ-F3-CONVERT-027 | I | A | D02 com brilho, 30 s | processar sem converter e com MP4 média | diferença ≤ 1% | média |

### 3.4 Comuns

| Teste | Requisito | Tipo | Modo | Dados | Passos | Resultado esperado | Prioridade |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TST-COM-01 | REQ-F3-COM-001 | I | A | anónimo e Free | acrescentar remover áudio | PROFILE_NOT_ALLOWED, aceite | alta |
| TST-COM-02 | REQ-F3-COM-002 | I | A | projeto partilhado só para leitura | acrescentar juntar | PERMISSION_DENIED | alta |
| TST-COM-03 | REQ-F3-COM-003 | U | A | cadeia simulada | acrescentar por ordem trocada | ordem fixa | alta |
| TST-COM-04 | REQ-F3-COM-004 | U | A | cadeia simulada | validar extrair áudio com juntar | INVALID_CHAIN com os dois nomes | alta |
| TST-COM-05 | REQ-F3-COM-005 | I | A | D01 ×3, A1 | executar | 5 operações debitadas | alta |
| TST-COM-06 | REQ-F3-COM-006 | E | A | D01 ×2 | abrir a confirmação | "2 operações", quota igual | média |
| TST-COM-07 | REQ-F3-COM-007 | I | A | Free com 1 operação | pedir 2 | 403, QUOTA_EXCEEDED, continua com 1 | alta |
| TST-COM-08 | REQ-F3-COM-008 | I | A | D03; I1 e I2 com ferramenta de IA simulada | executar 3 operações e cancelar; repetir com relógio simulado, das 23:59 às 00:01 UTC; cancelar durante o arranque, sem `X-Project-Version`; com as imagens, cancelar e executar de novo | 5 operações; na repetição, a devolução vai para o dia anterior; o pedido de execução recebe RUN_CANCELLED; com as imagens, a segunda execução debita 2 | alta |
| TST-COM-09 | REQ-F3-COM-009 | I | A | utilizadores A e B | A inicia, B cancela | A recupera, B igual | média |
| TST-COM-10 | REQ-F3-COM-010 | I | A | D01 ×2, F1 num | converter para WebM; repetir, com outra conta, com o `users` em baixo na devolução, e reiniciar o `projects` antes de o `users` voltar | 4 operações nos dois; uma só devolução | alta |
| TST-COM-11 | REQ-F3-COM-011 | I | A | armazenamento que falha, e que não responde, simulados | executar; com relógio simulado, passar os 10 min; repetir com a ligação cortada antes da resposta, com a cópia do áudio a falhar, com a fila em baixo, com o débito recusado, com o `users` sem responder ao débito e com outra versão do projeto | 503 com SOURCE_UNAVAILABLE; 503 com PROCESSING_TIMEOUT; nos outros, a resposta da tabela do L22; em todos, 5 operações e o erro na consulta da última execução; com outra versão, o 409 da base, 5 operações e nenhuma execução registada | média |
| TST-COM-12 | REQ-F3-COM-012 | I | A | D03 em dois projetos, 1 worker | cancelar a primeira | a segunda começa | média |
| TST-COM-13 | REQ-F3-COM-013 | I | A | D01 ×3, com brilho; worker simulado | concluir uma execução; repetir e cancelar com 1 pronto; repetir com os 3 a falhar | resultados anteriores nos dois | alta |
| TST-COM-14 | REQ-F3-COM-014 | I | A | D01 ×3, F1 num, 1 worker; D01 ×2 e I1, com brilho, worker simulado | fazer falhar cada posição, incluindo a última; com outra conta, juntar os 2 com V1 pronto e V2 falhado, primeiro sem I1 e depois com I1; fazer terminar a junção antes de I1 | os outros 2 disponíveis, no lugar dos anteriores; sem I1, Falhada e 0 resultados; com I1, só a imagem; no último, vídeo final e imagem | alta |
| TST-COM-15 | REQ-F3-COM-015 | I | A | a.mp4, b.mp4 com F1 | executar; recarregar a página; fechar o aviso e recarregar | aviso contém "b.mp4"; a consulta da última execução também; depois de fechado, não volta | alta |
| TST-COM-16 | REQ-F3-COM-016 | E | A | D04 | extrair áudio | código e texto em português | alta |
| TST-COM-17 | REQ-F3-COM-017 | E | A | D02 ×3 | juntar e registar os valores mostrados; repetir com o worker terminado a meio | nunca descem, terminam em 100% | alta |
| TST-COM-18 | REQ-F3-COM-018 | I | A | D01 ×2 | executar cada ferramenta, incluindo juntar e converter | SHA-256 dos originais igual | alta |
| TST-COM-19 | REQ-F3-COM-019 | I | A | clip.mov, clip.webm | converter para MP4 e descarregar | clip.mp4 e clip-2.mp4 | alta |
| TST-COM-20 | REQ-F3-COM-020 | I | A | D01 ×2 | pré-visualizar o segundo | 3 s, só esse vídeo, com brilho | média |
| TST-COM-21 | REQ-F3-COM-021 | I | A | D03 | 2 pedidos seguidos e 2 ao mesmo tempo; pedir outra, e com outra versão, a processar e a finalizar | 1 aceite, os outros PROJECT_BUSY; a aceite termina Concluída, com os resultados publicados | alta |
| TST-COM-22 | REQ-F3-COM-022 | I | A | D01 com F1 | procurar o identificador no registo | vídeo e causa | média |
| TST-COM-23 | REQ-F3-COM-023 | I | A | Premium com 5 operações feitas | pedir 3 | aceite | alta |
| TST-COM-24 | REQ-F3-COM-024 | N | A | D13 de 50 MB ×2, com juntar | 20 pedidos, cada um depois de a execução anterior terminar | 19 em ≤ 2 s | média |
| TST-COM-25 | REQ-F3-COM-025 | N | A | D03; D24 em Premium | registar as horas de chegada ao browser | intervalo ≤ 5 s | média |
| TST-COM-26 | REQ-F3-COM-026 | N | A | D03 | 10 cancelamentos a cerca de 50%; mais 1 a gravar legendas e 1 com uma tarefa ainda na fila | 0 processos e 0 temporários em ≤ 5 s; a pasta sai com a última resposta | média |
| TST-COM-27 | REQ-F3-COM-027 | N | A | D03 | terminar o processo do worker à força 2 vezes, dentro do contentor | PROCESSING_INTERRUPTED, quota devolvida | média |
| TST-COM-28 | REQ-F3-COM-028 | N | A | D12 no carregamento e 4 falhas na execução | ler as mensagens no browser | 0 dados internos | alta |
| TST-COM-29 | REQ-F3-COM-029 | N | A | D02 ×2; vídeos e áudio pequenos | mudar o limite para 30 s e juntar; repetir com o tamanho da junção e o do áudio, em Free e Premium | LIMIT_EXCEEDED nos três; os ecrãs mostram o valor em vigor | alta |
| TST-COM-30 | REQ-F3-COM-030 | R | A | testes da base; casos novos para L1, L2, L3, L18 e L19 | correr antes e depois | 0 a falhar | alta |
| TST-COM-31 | REQ-F3-COM-031 | I | A | cadeia simulada | guardar o conjunto e lê-lo; repetir, com brilho e contraste, com remover em V1 e em V2, e com remover em V1 e extrair em V2 | sem `order` nem `imgId`; brilho, contraste e remover uma só vez; só brilho e contraste | média |
| TST-COM-32 | REQ-F3-COM-032 | I | A | cadeias simuladas | guardar com áudio substituído e recorte de V1; guardar sem ferramentas suficientes; guardar um quinto conjunto | 2 ferramentas; PRESET_TOO_SMALL; PRESET_LIMIT | média |
| TST-COM-33 | REQ-F3-COM-033 | E | A | D01 ×2, A1, recorte de V1 | guardar o conjunto | aviso com o nome das duas ferramentas | média |
| TST-COM-34 | REQ-F3-COM-034 | I | A | D01 ×2 noutro projeto; conjunto antigo com brilho, contraste e um recorte com `imgId`, gravado na base de dados | aplicar cada conjunto; reordenar um projeto com recorte | lista com os 2 vídeos; brilho e contraste, com o recorte em `omitted`; ao reordenar, o recorte mantém-se | média |
| TST-COM-35 | REQ-F3-COM-035 | I | A | projeto com 1 vídeo | aplicar um conjunto com juntar | INSUFFICIENT_INPUTS, ferramentas iguais | média |
| TST-COM-36 | REQ-F3-COM-036 | I | A | I1, ferramenta parada, prazo de 1 min; D01 com brilho, armazenamento em baixo ao guardar, simulado | esperar 1 min; concluir uma execução, repetir com contraste e fazer falhar as 3 tentativas de guardar; pedir outra | PROCESSING_TIMEOUT, nova execução aceite; PROCESSING_INTERRUPTED, resultados e quota de antes, nova execução aceite | alta |
| TST-COM-37 | REQ-F3-COM-037 | I | A | worker simulado, relógio simulado | 2 de 3 respondem e o prazo passa; o terceiro responde depois; repetir com um sinal de atividade antes do prazo; repetir, com outra conta, com brilho em 3, juntar 2 e expirar durante a junção | 2 resultados, 3 operações, nada muda com a resposta tardia; com o sinal, não expira; com juntar, 1 resultado e 4 operações | alta |
| TST-COM-38 | REQ-F3-COM-038 | I | A | D01 ×2 | cancelar depois do fim e no instante final | RUN_FINISHED, quota igual | alta |
| TST-COM-39 | REQ-F3-COM-039 | E | A | D01 ×3, F1 em 2 | executar; repetir, com outra conta, com a página fechada no fim | 1 aviso com 2 nomes, 0 eventos `process-error`, também ao abrir a página | média |
| TST-COM-40 | REQ-F3-COM-040 | I | A | D03 ×2, com brilho e contraste | retirar, mudar, reordenar, limpar e aplicar um conjunto a meio; retirar durante o arranque; retirar com a execução a finalizar | cancelada e 5 operações em cada caso; a finalizar, termina com o que tinha | alta |
| TST-COM-41 | REQ-F3-COM-041 | I | A | D03 ×2, D01; I1 e I2 com borda | eliminar V2; carregar V3 a meio e durante o arranque; depois de processar I1, carregar I2 e executar de novo; apagar um projeto com a execução a finalizar | cancela; não cancela, nos dois; 2 imagens nos resultados; 0 resultados guardados | média |
| TST-COM-42 | REQ-F3-COM-042 | I | A | I3 | borda | PROCESSING_FAILED antes de 30 min | alta |
| TST-COM-43 | REQ-F3-COM-043 | I | A | 2 imagens, ferramenta de IA simulada | falhar uma e repetir | 3 operações, repetir não debita e volta a processar | média |
| TST-COM-44 | REQ-F3-COM-044 | U | A | — | validar os três pedidos; validar F1 | INVALID_PARAMETERS nos três; F1 aceite | alta |
| TST-COM-45 | REQ-F3-COM-045 | U | A | cadeia simulada | acrescentar a segunda de cada | INVALID_CHAIN nos dois | média |
| TST-COM-46 | REQ-F3-COM-046 | N | A | tarefa simulada de 40 min; cadeias com legendas, com e sem ferramentas F3 | deixar terminar; ler o prazo e o CRF passados ao ffmpeg das legendas | 1 entrega; 3 h e CRF 12 com F3, 30 min e CRF 23 sem F3 | média |
| TST-COM-47 | REQ-F3-COM-047 | N | A | D02 ×3, com brilho; na junção, brilho e juntar os 3 | reiniciar `projects` 1 vez no arranque, 2 a meio dos efeitos e 2 a meio da junção | arranque: PROCESSING_INTERRUPTED, 0 resultados, tudo devolvido, novo pedido aceite; efeitos: 3 resultados, 3 operações; junção: 1 vídeo final, 4 operações; 0 execuções abertas | média |
| TST-COM-48 | REQ-F3-COM-048 | N | A | D03 ×4 | 3 medições com 1 e com 2 workers | ≤ 70% do tempo | média |
| TST-COM-49 | REQ-F3-COM-049 | N | M | todos os erros do catálogo | rever ecrãs e textos | 0 textos novos em inglês | média |
| TST-COM-50 | REQ-F3-COM-050 | N | A | worker em espera | suspender o processo do worker 5 vezes, dentro do contentor | "unhealthy" em ≤ 60 s | média |
| TST-COM-51 | REQ-F3-COM-051 | I | A | D16 | carregar em Free e aplicar brilho; repetir só com remover áudio; extrair um fotograma de cada resultado com a rotação aplicada, como faz o leitor, e compará-lo com o do original | fotograma de 1080×1920 e imagem correta nos dois; não se usam a largura e a altura gravadas no ficheiro | alta |

## 4. Limites: abaixo, exato e acima

| Limite | Abaixo | Exato | Acima | Teste |
| --- | --- | --- | --- | --- |
| L1 Duração por vídeo, Free | 59,9 s: aceite | 60 s: aceite | 60,1 s: rejeitado no carregamento | TST-COM-30 |
| L2 Tamanho por vídeo, Free | 99 MB: aceite | 100 MB: aceite | 100 MB + 1 byte: rejeitado no carregamento | TST-COM-30 |
| L3 Resolução, Free | 1280×720: aceite | 1920×1080: aceite | 1922×1080: rejeitada no carregamento | TST-COM-30 |
| L3 Resolução de um vídeo com rotação de 90°, Free | 1280×720: aceite | 1920×1080, visto em 1080×1920: aceite | 1922×1080: rejeitada no carregamento | TST-COM-51 |
| L4 Duração da junção, Free | 59,9 s: aceite | 60 s, e 60,1 s pela tolerância: aceite | 60,2 s: LIMIT_EXCEEDED | TST-MERGE-15 |
| L4 Duração da junção, Premium | 599 s: aceite | 600 s: aceite | 601 s: LIMIT_EXCEEDED | TST-MERGE-15 |
| L5 Tamanho da junção, Free | 99 MB: aceite | 100 MB: aceite | 100 MB + 1 byte: LIMIT_EXCEEDED | TST-MERGE-16 |
| L5 Tamanho da junção, Premium | 1023 MB: aceite | 1024 MB: aceite | 1024 MB + 1 byte: LIMIT_EXCEEDED | TST-MERGE-16 |
| L6 Vídeos a juntar | 1: INSUFFICIENT_INPUTS | 2: aceite | 3: aceite | TST-MERGE-14 |
| L8 Áudio | 49 MB: aceite | 50 MB: aceite | 50 MB + 1 byte e 51 MB: LIMIT_EXCEEDED | TST-AUDIO-11 |
| L10 Operações, com 5 disponíveis | 4: aceite | 5: aceite | 6: QUOTA_EXCEEDED | TST-COM-07 |
| L12 Tentativas | 1 interrupção: termina na segunda | 2 interrupções: PROCESSING_INTERRUPTED | não há terceira | TST-COM-27 |
| L13 Expiração, só imagens | 29 min: em curso | 30 min: expira | 31 min: já expirou | TST-COM-36 |
| L13 Expiração, com vídeos | 359 min: em curso | 360 min: expira | 361 min: já expirou | TST-COM-36 |
| L22 Arranque | 9 min: em curso | 10 min: 503, PROCESSING_TIMEOUT | 11 min: já falhou | TST-COM-11 |
| L24 Tentativas de guardar os resultados | 2 falhas: termina na terceira | 3 falhas: Falhada, PROCESSING_INTERRUPTED | não há quarta | TST-COM-36 |
| L14 Tempo de uma tarefa | 2 h 55 min: 1 entrega | não se testa, porque o RabbitMQ verifica por intervalos | 3 h 10 min: segunda entrega | TST-COM-46 |
| Duração do vídeo final, 30 s com 2 vídeos a 30 fps (± 0,17 s) | 29,8 s: OUTPUT_CHECK_FAILED | 30 s: aceite | 30,2 s: OUTPUT_CHECK_FAILED | TST-MERGE-22 |
| L15 Espaço, 206,6 MiB estimados com D01 de 4 059 755 bytes | 206 MiB: INSUFFICIENT_STORAGE | valor calculado ao byte: aceite | 207 MiB: aceite | TST-MERGE-26 |
| L18 Velocidade, mínimo | 0,24: INVALID_SPEED | 0,25: aceite | 0,26: aceite | TST-COM-30 |
| L18 Velocidade, máximo | 4,99: aceite | 5: aceite | 5,01: INVALID_SPEED | TST-COM-30 |
| L19 Fotogramas, mínimo | 0: INVALID_EXTRACTION | 1: aceite | 2: aceite | TST-COM-30 |
| L19 Fotogramas, máximo | 99: aceite | 100: aceite | 101: INVALID_EXTRACTION | TST-COM-30 |
| L20 Conjuntos por utilizador | 3 guardados: aceita outro | o quarto: aceite | o quinto: PRESET_LIMIT | TST-COM-32 |
| L20 Ferramentas num conjunto | 1: PRESET_TOO_SMALL | 2: aceite | 3: aceite | TST-COM-32 |

- L1 a L3, L18 e L19 já existem na base. Os casos entram no TST-COM-30 para detetar regressões:
  - **L1 a L3:** todos novos. Nenhum teste da base chama a validação do carregamento.
  - **L18:** a base já testa 0,1, 0,25, 5 e 6. São novos 0,24, 0,26, 4,99 e 5,01.
  - **L19:** `test_frame_extraction.py` já testa 0, 1, 2, 100 e 101 por número e o máximo de 100 por intervalo. Só o 99 é novo. No pedido, a base rejeita 0 e 101 com o seu texto; INVALID_EXTRACTION é o código do worker.
- L22 e L24 usam um relógio simulado.
- L13 usa um relógio simulado, exceto uma vez com o prazo configurado para 1 min.
- L14 ao valor inteiro (2 h 55 min e 3 h 10 min) não foi medido. O que se mediu foi o alvo MVP: uma tarefa de 40 min com 1 entrega, já acima dos 30 min da base.

## 5. Testes não funcionais

Antes de cada medição regista-se a máquina: modelo, processador, memória, sistema, e o que o Docker pode usar. Sem este registo a medição não conta. Os alvos e as condições completas estão nas tabelas "Alvos MVP" dos requisitos.

| Teste | Como se mede | Repetições | Cumprido quando |
| --- | --- | --- | --- |
| TST-MERGE-24, TST-AUDIO-24, TST-CONVERT-22, TST-CONVERT-23 | No registo da execução, de `processingStartedAt` (o primeiro sinal de atividade) a `endedAt`. Não inclui a espera na fila | 20 seguidas, depois de 1 de aquecimento que não conta | 19 das 20 dentro do alvo |
| TST-MERGE-25 | Memória do contentor `video_tool`, lida uma vez por segundo | 3 junções | O pico das 3 é ≤ 2 GB |
| TST-MERGE-27, TST-AUDIO-27 | Instante do clarão e do apito no ficheiro produzido | 6 pontos; no áudio, MP3 e M4A | Todos ≤ 100 ms |
| TST-MERGE-26 | Espaço livre simulado, num teste do `projects`; espaço máximo ocupado, numa junção real | 3 valores de espaço livre; 1 junção de 600 s em Premium, com D24 ×2 recortados para 300 s | Rejeita abaixo, aceita no valor e acima; o máximo ocupado fica abaixo do estimado |
| TST-AUDIO-25, TST-CONVERT-24 | Ver e ouvir do início ao fim, com as versões dos browsers registadas | 1 por ficheiro e por browser | Todos reproduzem |
| TST-AUDIO-26 | Pedidos ao projeto e à conta de A, `audioId` noutro projeto, leitura em `/s3/` sem assinatura, `/s3-console/` e portos a partir de outra máquina. Só com contas de teste. Comparar a conta e os projetos de A antes e depois | 9 casos recusados: Free sem partilha, anónimo, sessão expirada, `?owner=A` sem `share`, lista de projetos e conta de A com `share` inventado, partilha só de leitura, `audioId` noutro projeto e leitura em `/s3/` sem assinatura. Mais dois fora da aplicação: `/s3-console/` e os 12 outros portos publicados, pelo endereço da máquina na rede. 2 aceites: abrir com partilha de leitura e carregar um áudio com partilha de edição. Página de partilha: válida e revogada com login, válida sem login; pedido direto com ligação inexistente e revogada | 401 nos seis primeiros, depois PERMISSION_DENIED, INVALID_PARAMETERS e recusado. `/s3-console/` sem ficheiros nem listagens; só o 8080 aceita ligações. 0 acessos e 0 alterações. Os 2 aceites funcionam. A página mostra o projeto, o aviso e o pedido de login; 404 e 410 nos pedidos diretos |
| TST-CONVERT-25 | Descodificar tudo com ffmpeg e contar os erros | 9 conversões, mais 9 sem som | 0 erros |
| TST-CONVERT-26 | Diferença entre o tamanho mostrado e o do ficheiro. Antes, os fatores são calibrados com 4 excertos de outros 2 vídeos de telemóvel, convertidos com ffmpeg fora da aplicação | 10 vídeos: 8 excertos de 4 vídeos de telemóvel, 1 do Mandela e 1 sintético. O relatório mostra os 10 valores | Erro ≤ 30% em pelo menos 8 dos 10 e em pelo menos 7 dos 8 de telemóvel |
| TST-MERGE-28 | Manual, sem rato | 2 browsers | Todas as posições se alcançam |
| TST-COM-24 | Tempo do pedido à resposta, no browser | 20 pedidos, cada um depois de a execução anterior terminar | 19 em ≤ 2 s |
| TST-COM-25 | Hora de chegada de cada atualização ao browser | 1 com 60 s (D03); 1 com 600 s em Premium (D24) | Maior intervalo ≤ 5 s |
| TST-COM-26 | Do pedido até não haver processo ffmpeg nem temporários | 10 cancelamentos, mais 1 a gravar legendas e 1 com uma tarefa na fila | Todos em ≤ 5 s |
| TST-COM-27 | Enviar SIGKILL ao processo do worker, a cerca de 50%. O contentor termina e o Docker volta a arrancá-lo (com `init: true`). Parar o contentor com `docker kill` não serve, porque o Docker não o deve reiniciar. O tempo até ao aviso conta da hora da segunda morte, dada pelo Docker, até o aviso se ver na página | 2 interrupções, 3 vezes | Máximo de 2 tentativas e quota devolvida |
| TST-COM-28 | Procurar caminhos, comandos e nomes de serviços nas mensagens | 5 falhas | 0 ocorrências |
| TST-COM-29 | Mudar a variável, reiniciar e repetir | 2 perfis, 3 limites | O novo valor aplica-se sem mudar o código |
| TST-COM-46 | Contar as entregas da tarefa no RabbitMQ | 1 | 1 entrega |
| TST-COM-47 | Reiniciar `projects`; contar resultados e execuções abertas; comparar a quota antes e depois de cada execução. O tempo até retomar conta do arranque do serviço até a execução gravar a primeira novidade | 5 reinícios: 1 no arranque, 2 a meio dos efeitos, 2 a meio da junção | Arranque: Falhada, 0 resultados, diferença de 0 e novo pedido aceite. Efeitos: 3 resultados e diferença de 3. Junção: 1 vídeo final e diferença de 4. Em todos: 0 execuções abertas |
| TST-COM-48 | Tempo total com 1 e com 2 workers | 3 de cada | Mediana com 2 ≤ 70% da mediana com 1 |
| TST-COM-49 | Revisão manual dos ecrãs e do ficheiro de textos | 1 | 0 textos novos em inglês |
| TST-COM-50 | Enviar SIGSTOP ao processo do worker e medir o tempo até o Docker mudar o estado do contentor (com `init: true`) | 5 | Todos em ≤ 60 s |

Se um alvo falhar, regista-se o valor medido. Mudar o alvo é uma decisão minha, justificada no requisito, e nunca se faz só para o teste passar.

### 5.1 Testes com a quota aumentada

Estes testes usam o perfil Free e precisam de mais de 5 operações no mesmo dia. Correm na instância de teste separada, com `FREE_DAILY_OP` a 1000. Os outros limites do perfil Free (duração, tamanho e resolução) ficam iguais.

| Teste | Cálculo | Operações |
| --- | --- | --- |
| TST-MERGE-24 | 21 junções × (3 de brilho + 1 de juntar) | 84 |
| TST-AUDIO-24 | 21 remoções × 1 | 21 |
| TST-CONVERT-03 | 3 níveis × (1 de brilho + 1 de converter) | 6 |
| TST-CONVERT-22 | 21 conversões × 1 | 21 |
| TST-CONVERT-23 | 21 conversões × 1 | 21 |
| TST-CONVERT-25 | 9 conversões em qualidade alta, 3 delas grátis por não mudarem o ficheiro: 6. O mesmo sem som: 6 | 12 |
| TST-CONVERT-26 | 10 vídeos × 1 | 10 |
| TST-COM-13 | 1.ª execução concluída com brilho em 3 vídeos: 3. 2.ª execução, a cancelar: 3, devolvidas no fim. 3.ª execução, com os 3 a falhar: 3, também devolvidas. Contam-se as 3 gastas e as 3 de que cada uma precisa | 6 |
| TST-COM-14 | 3 execuções de 4 (3 de converter + 1 de recorte), cada uma com 2 devolvidas. Na terceira já estão gastas 4 e são precisas mais 4. Os casos com juntar usam outra conta e cabem em 5 | 8 |
| TST-COM-24 | 20 pedidos × 1 de juntar | 20 |
| TST-COM-47 | Arranque: 3 debitadas e devolvidas, 0. Efeitos: 2 × 3 de brilho = 6. Junção: 2 × (3 de brilho + 1 de juntar) = 8. O novo pedido aceite depois do arranque é o primeiro dos efeitos | 14 |

- As contas são por passagem do teste, com uma conta Free nova. As devoluções estão descontadas. Os 4 testes de tempo contam também a execução de aquecimento.
- **Cabem em 5:** todos os outros testes. TST-COM-05, TST-COM-18, TST-COM-37 e TST-COM-39 usam exatamente 5. TST-COM-26 e TST-COM-40 repetem execuções, mas cada cancelamento devolve as operações; no TST-COM-40, só a última execução fica debitada (4).
- **Não gastam quota:** os testes Premium (TST-MERGE-25, TST-COM-23, TST-COM-48), os unitários, a pré-visualização e as ferramentas simples de imagem.
- **Correm sempre com 5:** os testes que verificam a quota. São TST-MERGE-20, TST-MERGE-21, TST-MERGE-26, TST-AUDIO-08, TST-AUDIO-19, TST-AUDIO-23, TST-CONVERT-18, TST-CONVERT-21, TST-COM-05, TST-COM-07 a TST-COM-11, TST-COM-23, TST-COM-27, TST-COM-36, TST-COM-37, TST-COM-38, TST-COM-40, TST-COM-41 e TST-COM-43.
- **TST-COM-47** também confirma o débito, mas pela diferença entre antes e depois de cada execução. Por isso corre com 1000.

### 5.2 Alvos numéricos e valores medidos

Valores de 2026-12-28 e 2026-12-29, na máquina descrita na secção 6, onde estão as condições de cada medição. Na última coluna, "Produção" quer dizer que os dois alvos foram atingidos, e "MVP" que só esse foi. Os alvos completos estão nas tabelas "Alvos MVP" dos requisitos.

| Requisito | Valor medido | Alvo MVP | Valor de produção | Atingido |
| --- | --- | --- | --- | --- |
| REQ-F3-MERGE-024 | máximo de 38,3 s, 20 em 20 | ≤ 4 min em 95% | ≤ 2 min em 95% | Produção |
| REQ-F3-MERGE-025 | 30 vídeos: 653 MiB; 100 vídeos: 701 MiB, com cache | 30 vídeos com ≤ 2 GB | 100 vídeos com ≤ 2 GB | Produção |
| REQ-F3-MERGE-026 | 206 MiB rejeitado e 207 aceite, com espaço simulado; 600 s: usados 2,46 GB de 8,08 estimados. As 50 junções: não medido | Fórmula do L15 | Igual, com 0 falhas por falta de espaço em 50 junções | MVP |
| REQ-F3-MERGE-027 | 13 ms | ≤ 100 ms | ≤ 40 ms | Produção |
| REQ-F3-AUDIO-024 | máximo de 0,50 s, 20 em 20 | ≤ 30 s em 95% | ≤ 10 s em 95% | Produção |
| REQ-F3-AUDIO-026 | 0 acessos nos casos feitos; a partir de outra máquina: não medido. As ligações duram 60 min | 0 acessos | 0 acessos, com ligações de ≤ 15 min | Nenhum ainda: falta um caso do MVP |
| REQ-F3-AUDIO-027 | 13 ms, com MP3 e com M4A | ≤ 100 ms | ≤ 40 ms | Produção |
| REQ-F3-CONVERT-022 | máximo de 7,9 s, 20 em 20 | ≤ 2 min em 95% | ≤ 1 min em 95% | Produção |
| REQ-F3-CONVERT-023 | máximo de 30,3 s, 20 em 20 | ≤ 6 min em 95% | ≤ 3 min em 95% | Produção |
| REQ-F3-CONVERT-025 | 0 erros em 18 conversões (9 com som e 9 sem som) | 0 erros em 9 | 0 erros em 9, em cada nova versão | MVP |
| REQ-F3-CONVERT-026 | não medido: faltam os vídeos de telemóvel | Erro ≤ 30% em 8 de 10 e em 7 de 8 de telemóvel | Erro ≤ 15%, com as mesmas contagens | Não medido |
| REQ-F3-COM-024 | máximo de 0,18 s, 20 em 20 | ≤ 2 s em 95% | ≤ 1 s em 95% | Produção |
| REQ-F3-COM-025 | 60 s: 1,3 s; 600 s: 3,02 s entre atualizações | ≤ 5 s | ≤ 1 s | MVP |
| REQ-F3-COM-026 | 3,5 s no pior caso, a reconhecer a fala; 0,5 s a meio dos efeitos | ≤ 5 s | ≤ 2 s | MVP |
| REQ-F3-COM-027 | 2 tentativas, 0 parciais, tudo devolvido; aviso em 0,7 s no máximo | 2 tentativas, 0 parciais, tudo devolvido | Igual, com aviso em ≤ 10 s | Produção |
| REQ-F3-COM-028 | 0 mensagens com dados internos nos 26 códigos, 12 deles com resposta simulada | 0 em 5 falhas | 0 em todos os códigos | MVP |
| REQ-F3-COM-030 | 0 testes a falhar | 0 testes a falhar | 0 em cada nova versão | MVP |
| REQ-F3-COM-046 | 1 entrega em 40 min; 2 h 55 min: não medido | 1 tentativa em 40 min | 1 tentativa em 2 h 55 min | MVP |
| REQ-F3-COM-047 | 8 reinícios corretos; retomada em 5,9 s no máximo | 5 reinícios corretos | Igual, com retomada em ≤ 30 s | Produção |
| REQ-F3-COM-048 | 54% | ≤ 70% do tempo | ≤ 60% do tempo | Produção |
| REQ-F3-COM-049 | não medido: falta a revisão manual | 0 textos novos em inglês | 0 textos em inglês em toda a edição | Não medido |
| REQ-F3-COM-050 | 32,1 a 47,0 s, sem reinício automático | ≤ 60 s | ≤ 30 s, com reinício automático | MVP |

- Os alvos do REQ-F3-MERGE-028, REQ-F3-AUDIO-025, REQ-F3-CONVERT-024 e REQ-F3-COM-029 são de sim ou não, sem número. O estado deles está na secção 6.
- REQ-F3-CONVERT-025 e REQ-F3-COM-030 ficam no MVP porque a produção pede a repetição em cada nova versão.
- REQ-F3-COM-028 fica no MVP porque a produção pede todos os códigos vistos no browser, e 12 dos 26 só se viram com a resposta do servidor simulada.
- As verificações manuais que faltam não impedem o merge. Ficam como parciais ou por executar na secção 6 e fecham-se depois, em commits próprios.
- O alvo do REQ-F3-COM-025 e o do REQ-F3-COM-026 contam com o pior caso medido.

## 6. Rastreabilidade

Requisito → caso de uso → componente → decisão → teste. "Comum" quer dizer que o requisito vale para os três casos de uso. No resultado, **parcial** quer dizer que os passos executados passaram e que falta o que está indicado, sempre por depender de uma verificação manual ou de outra máquina. Só "passou" fecha o requisito.

Máquina das medições de 2026-12-28 e 2026-12-29: Apple M4 Pro, 24 GB, macOS 15 (Darwin 24.6.0), Docker 28.5.1 com 12 CPU e 7,65 GiB, 1 worker. O limite de 2 GB do REQ-F3-MERGE-025 mede-se com 30 vídeos de 2 s.

Os guiões das séries e das medições no browser estão em `e2e/measurements/`, com as instruções. As outras medições (memória, cancelamentos, reinícios) foram feitas com guiões fora do repositório.

A primeira junção de 600 s em Premium (TST-MERGE-26: D24 ×2, 1920×1080 a 30 fps, cada um recortado para 300 s) chegou a 1950 MiB no `docker stats`, que não separa a memória dos processos da cache de ficheiros.

**Medição em 4K.** Perfil Premium, 3 vídeos de 10 s com brilho, `testsrc2` com som, limite de 3 GB no worker. Na primeira tentativa, a 30 fps, os três vídeos falharam ainda nos efeitos, antes da junção: os processos chegaram a 3049 MiB e o sistema matou-os 3 vezes por falta de memória. O contentor não reiniciou. O código da base falha da mesma maneira com um só destes vídeos. O ffmpeg abria um fio por processador, cada um com imagens inteiras, e `-shortest` guardava imagens à espera do som. Os fios passaram a ter número fixo e o fim do vídeo é dado pela duração. O codificador e o CRF são os mesmos, e a semelhança (SSIM) da junção com o original ficou igual: 0,9507 antes e depois.

Depois da correção (2026-12-28), com leituras do cgroup a cada 0,2 s. A memória dos processos e a cache são picos separados, por isso não se somam:

| Caso | Tempo total (junção) | Processos: efeitos / junção | Cache: efeitos / junção | Pico com cache | Disco usado / estimado | Reinícios |
| --- | --- | --- | --- | --- | --- | --- |
| 3 × 3840×2160 a 30 fps | 60,5 s (12,2 s) | 2141 / 1895 MiB | 156 / 219 MiB | 2188 MiB | 286 / 1502 MiB | 0 |
| 3 × 3840×2160 a 60 fps | 119,5 s (23,5 s) | 1881 / 1725 MiB | 229 / 304 MiB | 2091 MiB | 374 / 2858 MiB | 0 |
| 1920×1080 primeiro, 2 × 3840×2160, a 30 fps | 44,5 s (7,3 s) | 1852 / 574 MiB | 138 / 154 MiB | 1982 MiB | 187 / 930 MiB | 0 |
| 3 × 20 s, 1920×1080 a 30 fps, com brilho | 32,0 s (7,7 s) | 545 / 551 MiB | 123 / 171 MiB | 706 MiB | 199 / 814 MiB | 0 |
| 30 × 2 s, 1920×1080 a 30 fps | 11,8 s (11,3 s) | só junção: 508 MiB | 64 MiB | 575 MiB | 89 / 811 MiB | 0 |
| 600 s: D24 ×2, recortados para 300 s | 214,7 s (68,1 s) | 526 / 604 MiB | 1533 / 1963 MiB | 2596 MiB | 2346 / 7709 MiB | 0 |

No caso de 600 s, o pico é quase todo cache, que o sistema liberta quando precisa. Os seis resultados foram abertos: resolução e fps do primeiro vídeo, 30, 60 ou 600 s certos, som estéreo a 48 kHz. Nos três casos em 4K, a cor e o tom de cada troço confirmam a ordem. O espaço usado ficou entre 11% e 30% do estimado. A estimativa de 1 bit por píxel é prudente de propósito e mantém-se: recusar cedo é melhor do que encher o disco a meio.

**Legendas em 4K.** Perfil Premium, vídeos 3840×2160 a 30 fps de 10 s, com fala em português gerada pela voz do macOS, limite de 3 GB. Na primeira medição, só com legendas, os processos chegaram a 3038 MiB e o ffmpeg foi morto. O modelo da fala passou a sair da memória antes de o ffmpeg começar (de 562 para 82 MiB; volta a carregar-se em cada vídeo, cerca de 0,6 s) e a gravação usa os mesmos fios das outras tarefas. Depois da correção (2026-12-28), sem mudar o contentor, o CRF nem o texto:

| Caso | Tempo | Processos | Cache | Pico com cache | Reinícios |
| --- | --- | --- | --- | --- | --- |
| 1 vídeo, legendas | 57,7 s, com o carregamento inicial do modelo | 2089 MiB | 380 MiB | 2115 MiB | 0 |
| 1 vídeo, brilho e legendas | 26,1 s | 1993 MiB | 501 MiB | 2389 MiB | 0 |
| 3 vídeos, brilho, legendas e juntar | 88,5 s | 2047 MiB | 696 MiB | 2729 MiB | 0 |

A fala foi reconhecida e as legendas veem-se nos resultados. O pico com cache da junção passa de 2,5 GB, mas a cache é libertada quando é precisa: os processos não passam de 2,04 GiB.

**Som e imagem que não começam ao mesmo tempo (2026-12-29).** O fim do vídeo passou a ser o fim da imagem (início mais duração) e só o som é cortado. Os limites de memória mantêm-se, medidos com o mesmo guião:

| Caso | Tempo total (junção) | Processos: efeitos / junção | Pico com cache | Reinícios |
| --- | --- | --- | --- | --- |
| 3 × 3840×2160 a 30 fps, brilho e juntar | 61,9 s (13,2 s) | 1879 / 1734 MiB | 1992 MiB | 0 |
| 3 × 3840×2160 a 30 fps, brilho, legendas e juntar | 86,5 s (12,8 s) | 1994 / 1823 MiB | 2705 MiB | 0 |
| 3 × 3840×2160 a 60 fps, brilho e juntar | 129,3 s (27,7 s) | 1911 / 1780 MiB | 2101 MiB | 0 |
| 1920×1080 primeiro, 2 × 3840×2160, brilho e juntar | 46,7 s (7,7 s) | 1880 / 605 MiB | 2006 MiB | 0 |
| 30 × 2 s, 1920×1080 a 30 fps, só juntar | 12,2 s (11,7 s) | só junção: 590 MiB | 653 MiB | 0 |
| 600 s: D24 ×2, recortados para 300 s, e juntar | 223,8 s (67,0 s) | 667 / 599 MiB | 2297 MiB | 0 |

Repetiram-se também, com a mesma linha de tempo: trocar o áudio em quatro momentos do arranque (RUN_CANCELLED, nada debitado e o áudio antigo apagado), cancelar a meio (0 processos em 96 ms), matar o worker uma vez (termina) e duas vezes (PROCESSING_INTERRUPTED, tudo devolvido), os ficheiros de áudio falsos (415) e a conta de outra pessoa (401, 404 e 400). Tudo como antes. Na aplicação, três vídeos de 10 s, com a imagem atrasada 0,4 s, o som atrasado 0,4 s e a imagem atrasada 0,2 s, deram 260, 250 e 255 fotogramas, com o último fotograma presente. Na junção foram 765, e o desvio máximo foi de 13 ms. O contentor tem o ffmpeg 7.1.6.

**Áudio (2026-12-29).** Mesma máquina, 1 worker, um pedido de cada vez. Remover o som de D03 (60 s, 1920×1080), 20 vezes depois de uma de aquecimento e com a quota de teste: mediana de 0,41 s e máximo de 0,50 s, do início do processamento ao resultado. O desvio de um áudio de substituição, em D09, foi de 13 ms com MP3 e com M4A, a 25 e a 30 fps. Os ficheiros produzidos foram abertos para confirmar faixas, duração, frequências, silêncio e imagem.

**Converter (2026-12-29).** Mesma máquina e 1 worker de 3 GB, um pedido de cada vez. As séries usaram uma conta Premium, em vez da quota de teste; o débito mediu-se em contas Free.

| Medição | Resultado | Alvo |
| --- | --- | --- |
| TST-CONVERT-22: D07 para MP4 alta, 20 vezes depois de uma de aquecimento | mediana 7,8 s, máximo 7,9 s | 19 em 2 min ou menos |
| TST-CONVERT-23: D03 para WebM alta, 20 vezes depois de uma de aquecimento | mediana 30,1 s, máximo 30,3 s | 19 em 6 min ou menos |
| TST-COM-48, primeiro com vídeos pequenos: 4 de 20 s a 1280×720, com brilho, 3 vezes | 1 worker: 15,7, 15,9 e 15,9 s; 2 workers: 8,9, 9,2 e 9,2 s | 70% ou menos: 58% |
| TST-COM-46: tarefa simulada de 40 min, com o worker e o RabbitMQ da aplicação e uma fila de teste | 1 entrega | 1 entrega |

| Caso em 4K a 60 fps | Tempo total | Processos | Pico com cache | Reinícios |
| --- | --- | --- | --- | --- |
| 10 s para MP4 média | 9,9 s | 1191 MiB | 1219 MiB | 0 |
| 10 s para WebM alta | 27,1 s | 1375 MiB | 1465 MiB | 0 |
| 10 s com brilho para MP4 alta | 34,1 s | 1847 MiB | 1926 MiB | 0 |
| 10 s com brilho para WebM alta | 35,5 s | 2103 MiB | 2209 MiB | 0 |
| Juntar 3 × 10 s e converter para MP4 alta | 24,4 s | 1714 MiB | 1866 MiB | 0 |
| Juntar 3 × 10 s e converter para WebM alta | 82,0 s | 1920 MiB | 2165 MiB | 0 |

O TST-COM-48 foi depois repetido com os vídeos do plano (D03 ×4), no fim desta secção de medições. Os tamanhos estimados dos vídeos de teste, que são sintéticos, ficaram longe dos reais: com brilho em D01, MP4 média deu 4,0 MB estimados e 3,2 reais, e WebM média 2,9 e 4,6. Os fatores são ainda os propostos e só se acertam com os vídeos de telemóvel (TST-CONVERT-26).

Na aplicação, e abrindo sempre os ficheiros: as 18 conversões do TST-CONVERT-25 fizeram o que a estimativa dizia; um lote com um vídeo igual, um copiado e um recodificado gastou 2 operações; cancelar a meio parou tudo em 0,4 s; com o worker morto uma vez a conversão terminou, e com duas deu PROCESSING_INTERRUPTED e devolveu tudo.

**Requisitos que estavam parciais (2026-12-29).** Mesma máquina e 1 worker.

TST-COM-25: D24 (600 s, 1920×1080 a 30 fps) com brilho, em Premium, demorou 241 s. O browser recebeu 82 atualizações, com 3,0 s de mediana e 3,02 s de máximo. A primeira chegou 5,0 s depois do pedido, porque antes copia-se o original, e a última 1,7 s antes do fim. O número no ecrã mudou no máximo a cada 4,5 s e nunca desceu.

TST-COM-26: um vídeo de 58 s, 1920×1080, com fala. Em todos os casos a execução ficou cancelada, tudo foi devolvido e não ficou nenhum processo, pasta nem resultado.

| Fase | Tempo até não haver processo nem ficheiros |
| --- | --- |
| A gravar as legendas, 3 vezes, 1 com brilho antes | 0,1 a 0,4 s |
| A reconhecer a fala, antes da correção, 4 vezes | 1,9 a 5,1 s |
| A reconhecer a fala, depois da correção, 4 vezes | 0,4 a 3,5 s |

O pior caso é cancelar logo que o reconhecimento começa: não há processo para matar e a primeira frase demora. O worker passou a ver o cancelamento também depois de detetar a língua.

TST-COM-28: `e2e/tests/errors.test.js` e `e2e/measurements/failures.js`. As respostas simuladas levam também um texto técnico, que não pode aparecer. Os códigos de falha viram-se no aviso do fim da execução e na pré-visualização; nesta só se provocou INVALID_TRIM. O último teste falha se um código com texto no ecrã ficar por experimentar. O vídeo corrompido no carregamento mostra o texto da base, em inglês e sem dados internos.

TST-COM-47: 3 vídeos de 20 s com brilho, em Free, e 0 execuções abertas no fim de cada reinício.

| Momento do reinício | Resultado | Operações gastas |
| --- | --- | --- |
| Arranque, à espera do débito | PROCESSING_INTERRUPTED, 0 resultados; o novo pedido termina | 0 |
| Arranque, já debitado, a copiar os originais | O mesmo | 0 (3 devolvidas) |
| Efeitos, 2 vezes | 3 resultados | 3 |
| Junção, 2 vezes | 1 vídeo final | 4 |
| A guardar os resultados | 3 resultados | 3 |
| A guardar o vídeo final | 1 vídeo final | 4 |

Para apanhar o arranque e o guardar, que são rápidos, pausou-se o `users` ou o armazenamento até ao reinício. Entre o envio de duas mensagens para a fila, ou entre o último efeito e o envio da junção, passam milissegundos: acertar aí num reinício real obrigava a pôr uma espera no código só para o teste. Esses momentos ficam provados só com serviços simulados (`runs.test.js` e `merge-runs.test.js`).

**Últimas medições (2026-12-29).** A mesma máquina (12 CPU no Docker), uma medição de cada vez e contas novas. Exceto onde se diz, com 1 worker.

| Medição | Resultado | Alvo MVP | Produção |
| --- | --- | --- | --- |
| TST-COM-48: D03 ×4 (60 s, 1920×1080 a 30 fps) com brilho, em Premium | 1 worker: 106,8, 106,9 e 109,7 s; 2 workers: 55,4, 57,7 e 58,1 s. Medianas: 54% | 70% ou menos | 60% ou menos |
| TST-COM-50: SIGSTOP ao worker em espera, 5 vezes | "unhealthy" em 32,1, 34,4, 39,2, 40,1 e 47,0 s | 60 s ou menos | 30 s ou menos, com reinício automático |
| TST-COM-27: D03 com brilho, em Free, worker morto 2 vezes, 3 repetições | aviso no browser 0,2, 0,7 e 0,7 s depois da segunda falha | sem tempo | 10 s ou menos |
| TST-COM-47: reiniciar `projects`, 2 vezes nos efeitos e 2 na junção | retomada em 4,2 e 4,4 s nos efeitos, e em 5,9 e 5,9 s na junção | sem tempo | 30 s ou menos |
| TST-MERGE-25: juntar 100 vídeos de 2 s, 1920×1080 a 30 fps, em Premium, 3 vezes | pico dos processos de 538, 537 e 514 MiB; com cache, 695, 700 e 701 MiB; 38 a 42 s | 30 vídeos com 2 GB ou menos | 100 vídeos com 2 GB ou menos |

- **TST-COM-48:** os 4 vídeos dividiram-se 2 a 2 pelos workers. No fim voltou a ficar 1 worker.
- **TST-COM-50:** o sinal de vida só é velho ao fim de 30 s, e o Docker só muda o estado depois de duas verificações falhadas, feitas a cada 10 s. Por isso não chega aos 30 s da produção. O Docker também não reinicia sozinho um contentor "unhealthy".
- **TST-COM-27:** nas 3 repetições a execução ficou Falhada com PROCESSING_INTERRUPTED, com 0 resultados e a operação devolvida. O aviso é rápido porque o contentor volta a arrancar em cerca de 0,1 s.
- **TST-COM-47:** 3 resultados e 3 operações nos efeitos; 1 vídeo final e 4 operações na junção.
- **TST-MERGE-25:** o vídeo final ficou com 200,0 s, e o worker não reiniciou nem ficou sem memória. A memória não cresceu com o número de vídeos: com 30 vídeos, os processos chegaram a 590 MiB.

**Correções da inspeção (2026-12-29).** A mesma máquina, na instância de teste.

TST-COM-28: as 5 falhas do requisito foram provocadas mesmo, sem simular a resposta. Duas já o eram em `errors.test.js`: o vídeo corrompido no carregamento e o vídeo sem som. As outras três:

| Falha | Como se provocou | O que se viu |
| --- | --- | --- |
| Sem espaço | volume de imagens pequeno | antes de começar: 507, 0 operações debitadas; com o worker a escrever: INSUFFICIENT_STORAGE, 1 operação devolvida |
| Saída inválida | só no worker de teste, um ffmpeg que corta a saída | OUTPUT_CHECK_FAILED, operação devolvida |
| Serviço terminado | processo do worker morto 2 vezes | PROCESSING_INTERRUPTED, operação devolvida |

O segundo caso sem espaço mostrou um defeito: o erro era PROCESSING_FAILED. Está corrigido, com teste.

TST-COM-29: os três limites mudados só na configuração, em Free (30 s, 4 MB e áudio de 2 MB) e em Premium (40 s, 6 MB e 3 MB). Acima, LIMIT_EXCEEDED (400 na duração, 413 no tamanho do áudio); os ecrãs mostram o valor em vigor.

| Requisito | Caso de uso | Componentes | Decisão | Teste | Resultado |
| --- | --- | --- | --- | --- | --- |
| REQ-F3-MERGE-001 | UC-F3-01 | Regras das ferramentas | DA-10 | TST-MERGE-01 | passou (2026-12-28) |
| REQ-F3-MERGE-002 | UC-F3-01 | Interface, Regras das ferramentas | DA-10 | TST-MERGE-02 | passou (2026-12-28) |
| REQ-F3-MERGE-003 | UC-F3-01 | Interface, Regras das ferramentas | DA-10 | TST-MERGE-03 | passou (2026-12-28) |
| REQ-F3-MERGE-004 | UC-F3-01 | Regras das ferramentas | DA-10 | TST-MERGE-04 | passou (2026-12-28) |
| REQ-F3-MERGE-005 | UC-F3-01 | Regras das ferramentas, Interface | DA-10 | TST-MERGE-05 | passou (2026-12-28) |
| REQ-F3-MERGE-006 | UC-F3-01 | Interface, Regras das ferramentas | DA-10 | TST-MERGE-06 | passou (2026-12-28) |
| REQ-F3-MERGE-007 | UC-F3-01 | Módulo juntar | DA-03 | TST-MERGE-07 | passou (2026-12-28): com D21, 22,73 fps |
| REQ-F3-MERGE-008 | UC-F3-01 | Módulo juntar | DA-03 | TST-MERGE-08 | passou (2026-12-28); repetido em 2026-12-29 com branco e cinzento em gama completa ao lado dos mesmos em gama normal, nas duas ordens |
| REQ-F3-MERGE-009 | UC-F3-01 | Módulo juntar | DA-03 | TST-MERGE-09 | passou (2026-12-28) |
| REQ-F3-MERGE-010 | UC-F3-01 | Módulo juntar | DA-03 | TST-MERGE-10 | passou (2026-12-28) |
| REQ-F3-MERGE-011 | UC-F3-01 | Módulo juntar | DA-03 | TST-MERGE-11 | passou (2026-12-28) |
| REQ-F3-MERGE-012 | UC-F3-01 | Módulo juntar | DA-03 | TST-MERGE-12 | passou (2026-12-28) |
| REQ-F3-MERGE-013 | UC-F3-01 | Módulo juntar, Gestor de execuções | DA-03 | TST-MERGE-13 | passou (2026-12-28) |
| REQ-F3-MERGE-014 | UC-F3-01 | Regras das ferramentas | DA-10 | TST-MERGE-14 | passou (2026-12-28) |
| REQ-F3-MERGE-015 | UC-F3-01 | Regras das ferramentas | DA-10 | TST-MERGE-15 | passou (2026-12-28); em 2026-12-29, o `projects` conta a duração até ao fim da imagem, como o worker |
| REQ-F3-MERGE-016 | UC-F3-01 | Regras das ferramentas | DA-10 | TST-MERGE-16 | passou (2026-12-28): também com ficheiros reais, 60 e 50 MB |
| REQ-F3-MERGE-017 | UC-F3-01 | Gestor de execuções | DA-03 | TST-MERGE-17 | passou (2026-12-28) |
| REQ-F3-MERGE-018 | UC-F3-01 | Gestor de execuções | DA-03 | TST-MERGE-18 | passou (2026-12-28) |
| REQ-F3-MERGE-019 | UC-F3-01 | Gestor de execuções | DA-03 | TST-MERGE-19 | passou (2026-12-28) |
| REQ-F3-MERGE-020 | UC-F3-01 | Gestor de execuções, Quota | DA-03 | TST-MERGE-20 | passou (2026-12-29): com efeitos, com áudio no vídeo final e com conversão para WebM (E19) |
| REQ-F3-MERGE-021 | UC-F3-01 | Regras das ferramentas | DA-10 | TST-MERGE-21 | passou (2026-12-28) |
| REQ-F3-MERGE-022 | UC-F3-01 | Módulo juntar | DA-03 | TST-MERGE-22 | passou (2026-12-28) |
| REQ-F3-MERGE-023 | UC-F3-01 | Regras das ferramentas | DA-10 | TST-MERGE-23 | passou (2026-12-28) |
| REQ-F3-MERGE-024 | UC-F3-01 | Módulo juntar, Worker | DA-03 | TST-MERGE-24 | passou (2026-12-28): 20 em 20; mediana de 37 s, máximo de 38,3 s |
| REQ-F3-MERGE-025 | UC-F3-01 | Módulo juntar | DA-03 | TST-MERGE-25 | passou (2026-12-29): 30 vídeos, 60,0 s e pico de 653 MiB com cache; 100 vídeos, 200,0 s e pico de 701 MiB |
| REQ-F3-MERGE-026 | UC-F3-01 | Regras das ferramentas, Configuração | DA-04 | TST-MERGE-26 | passou (2026-12-28): 206 e 207 MiB com o espaço livre simulado; com 600 s, 2,46 GB usados para 8,08 GB estimados |
| REQ-F3-MERGE-027 | UC-F3-01 | Módulo juntar | DA-03 | TST-MERGE-27 | passou (2026-12-28): 13 ms nos 6 pontos; repetido em 2026-12-29 com a imagem ou o som atrasados 0,04, 0,2 e 0,4 s: no máximo 13 ms na aplicação, sem fotogramas perdidos no fim |
| REQ-F3-MERGE-028 | UC-F3-01 | Interface | DA-10 | TST-MERGE-28 | parcial (2026-12-28): automático, no Chromium, com 5 vídeos; falta a passagem manual em 2 browsers |
| REQ-F3-MERGE-029 | UC-F3-01 | Módulo juntar | DA-03 | TST-MERGE-29 | passou (2026-12-28) |
| REQ-F3-MERGE-030 | UC-F3-01 | Gestor de execuções | DA-10 | TST-MERGE-30 | passou (2026-12-29): em MP4 e em WebM, com "Férias" e "a/b"; também com um emoji no corte dos 80 caracteres e com caracteres de controlo |
| REQ-F3-AUDIO-001 | UC-F3-02 | Interface | DA-05 | TST-AUDIO-01 | passou (2026-12-29) |
| REQ-F3-AUDIO-002 | UC-F3-02 | Regras das ferramentas, Módulo áudio | DA-10 | TST-AUDIO-02 | passou (2026-12-29) |
| REQ-F3-AUDIO-003 | UC-F3-02 | Interface | DA-10 | TST-AUDIO-03 | passou (2026-12-29) |
| REQ-F3-AUDIO-004 | UC-F3-02 | Módulo áudio | DA-05 | TST-AUDIO-04 | passou (2026-12-29) |
| REQ-F3-AUDIO-005 | UC-F3-02 | Módulo áudio | DA-04 | TST-AUDIO-05 | passou (2026-12-29) |
| REQ-F3-AUDIO-006 | UC-F3-02 | Módulo áudio | DA-04 | TST-AUDIO-06 | passou (2026-12-29) |
| REQ-F3-AUDIO-007 | UC-F3-02 | Módulo áudio | DA-04 | TST-AUDIO-07 | passou (2026-12-29): D20 em MP4 sem faixa de som |
| REQ-F3-AUDIO-008 | UC-F3-02 | Regras das ferramentas | DA-10 | TST-AUDIO-08 | passou (2026-12-29) |
| REQ-F3-AUDIO-009 | UC-F3-02 | Rotas, Armazenamento | DA-09 | TST-AUDIO-09 | passou (2026-12-29) |
| REQ-F3-AUDIO-010 | UC-F3-02 | Rotas | DA-09 | TST-AUDIO-10 | passou (2026-12-29) |
| REQ-F3-AUDIO-011 | UC-F3-02 | Rotas, Configuração | DA-09 | TST-AUDIO-11 | passou (2026-12-29) |
| REQ-F3-AUDIO-012 | UC-F3-02 | Módulo áudio | DA-05 | TST-AUDIO-12 | passou (2026-12-29) |
| REQ-F3-AUDIO-013 | UC-F3-02 | Módulo áudio | DA-05 | TST-AUDIO-13 | passou (2026-12-29): som até aos 30 s e silêncio até aos 60 s |
| REQ-F3-AUDIO-014 | UC-F3-02 | Módulo áudio | DA-05 | TST-AUDIO-14 | passou (2026-12-29): também com 180 s de música em vídeos de 45,2 e 10 s |
| REQ-F3-AUDIO-015 | UC-F3-02 | Módulo áudio, Módulo juntar | DA-03 | TST-AUDIO-15 | passou (2026-12-29): 1000 Hz do início ao fim; nas passagens, o volume mais baixo é 99,8% do normal |
| REQ-F3-AUDIO-016 | UC-F3-02 | Regras das ferramentas | DA-10 | TST-AUDIO-16 | passou (2026-12-29) |
| REQ-F3-AUDIO-017 | UC-F3-02 | Módulo áudio | DA-05 | TST-AUDIO-17 | passou (2026-12-29) |
| REQ-F3-AUDIO-018 | UC-F3-02 | Módulo áudio | DA-05 | TST-AUDIO-18 | passou (2026-12-29): 5,00 s |
| REQ-F3-AUDIO-019 | UC-F3-02 | Módulo áudio, Gestor de execuções | DA-05 | TST-AUDIO-19 | passou (2026-12-29) |
| REQ-F3-AUDIO-020 | UC-F3-02 | Interface, Rotas | DA-09 | TST-AUDIO-20 | passou (2026-12-29) |
| REQ-F3-AUDIO-021 | UC-F3-02 | Regras das ferramentas | DA-10 | TST-AUDIO-21 | passou (2026-12-29) |
| REQ-F3-AUDIO-022 | UC-F3-02 | Regras das ferramentas | DA-10 | TST-AUDIO-22 | passou (2026-12-29) |
| REQ-F3-AUDIO-023 | UC-F3-02 | Regras das ferramentas | DA-10 | TST-AUDIO-23 | passou (2026-12-29) |
| REQ-F3-AUDIO-024 | UC-F3-02 | Módulo áudio | DA-04 | TST-AUDIO-24 | passou (2026-12-29): 20 em 20; mediana de 0,41 s, máximo de 0,50 s |
| REQ-F3-AUDIO-025 | UC-F3-02 | Módulo áudio | DA-05 | TST-AUDIO-25 | parcial (2026-12-29): automático, no Chromium, os três ficheiros até ao fim e com som; falta a passagem manual no Chrome e no Firefox |
| REQ-F3-AUDIO-026 | UC-F3-02 | Rotas, Armazenamento, Configuração | DA-09 | TST-AUDIO-26 | parcial (2026-12-29): sessões, partilha, `owner`, portos na configuração, áudio de outra conta e de outro projeto; falta a tentativa a partir de outra máquina |
| REQ-F3-AUDIO-027 | UC-F3-02 | Módulo áudio | DA-05 | TST-AUDIO-27 | passou (2026-12-29): 13 ms, com MP3 e com M4A, a 25 e a 30 fps |
| REQ-F3-AUDIO-028 | UC-F3-02 | Armazenamento, Rotas | DA-09 | TST-AUDIO-28 | passou (2026-12-29): também na aplicação, com uma conta criada para isso |
| REQ-F3-AUDIO-029 | UC-F3-02 | Gestor de execuções, Armazenamento | DA-09 | TST-AUDIO-29 | passou (2026-12-29): também na aplicação, trocando o áudio 0, 20, 60 e 150 ms depois de aplicar |
| REQ-F3-AUDIO-030 | UC-F3-02 | Regras das ferramentas, Interface | DA-10 | TST-AUDIO-30 | passou (2026-12-29) |
| REQ-F3-AUDIO-031 | UC-F3-02 | Regras das ferramentas | DA-10 | TST-AUDIO-31 | passou (2026-12-29) |
| REQ-F3-CONVERT-001 | UC-F3-03 | Interface | DA-05 | TST-CONVERT-01 | passou (2026-12-29) |
| REQ-F3-CONVERT-002 | UC-F3-03 | Interface | DA-10 | TST-CONVERT-02 | passou (2026-12-29) |
| REQ-F3-CONVERT-003 | UC-F3-03 | Módulo conversão | DA-04 | TST-CONVERT-03 | passou (2026-12-29): D02 com brilho: 20,3, 12,9 e 6,9 MB |
| REQ-F3-CONVERT-004 | UC-F3-03 | Interface | DA-10 | TST-CONVERT-04 | passou (2026-12-29) |
| REQ-F3-CONVERT-005 | UC-F3-03 | Interface, Regras das ferramentas, Rotas | DA-10 | TST-CONVERT-05 | passou (2026-12-29) |
| REQ-F3-CONVERT-006 | UC-F3-03 | Interface, Regras das ferramentas, Rotas | DA-10 | TST-CONVERT-06 | passou (2026-12-29) |
| REQ-F3-CONVERT-007 | UC-F3-03 | Módulo conversão | DA-05 | TST-CONVERT-07 | passou (2026-12-29) |
| REQ-F3-CONVERT-008 | UC-F3-03 | Módulo conversão | DA-04 | TST-CONVERT-08 | passou (2026-12-29) |
| REQ-F3-CONVERT-009 | UC-F3-03 | Módulo conversão | DA-04 | TST-CONVERT-09 | passou (2026-12-29): os dados da imagem e do som são iguais bit a bit |
| REQ-F3-CONVERT-010 | UC-F3-03 | Interface, Módulo conversão | DA-05 | TST-CONVERT-10 | parcial (2026-12-29): automático, no Chromium, até ao fim; falta no Firefox |
| REQ-F3-CONVERT-011 | UC-F3-03 | Rotas, Interface | DA-10 | TST-CONVERT-11 | passou (2026-12-29): no botão de cada ficheiro, no ZIP e num projeto partilhado |
| REQ-F3-CONVERT-012 | UC-F3-03 | Gestor de execuções, Módulo conversão | DA-05 | TST-CONVERT-12 | passou (2026-12-29) |
| REQ-F3-CONVERT-013 | UC-F3-03 | Conversor de imagens, Gestor de execuções | DA-06 | TST-CONVERT-13 | passou (2026-12-29) |
| REQ-F3-CONVERT-014 | UC-F3-03 | Regras das ferramentas | DA-10 | TST-CONVERT-14 | passou (2026-12-29) |
| REQ-F3-CONVERT-015 | UC-F3-03 | Regras das ferramentas | DA-10 | TST-CONVERT-15 | passou (2026-12-29) |
| REQ-F3-CONVERT-016 | UC-F3-03 | Módulo conversão | DA-05 | TST-CONVERT-16 | passou (2026-12-29) |
| REQ-F3-CONVERT-017 | UC-F3-03 | Módulo conversão | DA-04 | TST-CONVERT-17 | passou (2026-12-29) |
| REQ-F3-CONVERT-018 | UC-F3-03 | Regras das ferramentas | DA-10 | TST-CONVERT-18 | passou (2026-12-29) |
| REQ-F3-CONVERT-019 | UC-F3-03 | Conversor de imagens | DA-06 | TST-CONVERT-19 | passou (2026-12-29) |
| REQ-F3-CONVERT-020 | UC-F3-03 | Conversor de imagens | DA-06 | TST-CONVERT-20 | passou (2026-12-29) |
| REQ-F3-CONVERT-021 | UC-F3-03 | Regras das ferramentas, Conversor de imagens | DA-06 | TST-CONVERT-21 | passou (2026-12-29) |
| REQ-F3-CONVERT-022 | UC-F3-03 | Módulo conversão | DA-04 | TST-CONVERT-22 | passou (2026-12-29): 20 em 20, no máximo 7,9 s |
| REQ-F3-CONVERT-023 | UC-F3-03 | Módulo conversão | DA-04 | TST-CONVERT-23 | passou (2026-12-29): 20 em 20, no máximo 30,3 s |
| REQ-F3-CONVERT-024 | UC-F3-03 | Interface, Módulo conversão | DA-05 | TST-CONVERT-24 | parcial (2026-12-29): automático, no Chromium 159, os três formatos até ao fim e com som; falta a passagem manual no Chrome e no Firefox |
| REQ-F3-CONVERT-025 | UC-F3-03 | Módulo conversão | DA-04 | TST-CONVERT-25 | passou (2026-12-29): 18 conversões, 0 erros |
| REQ-F3-CONVERT-026 | UC-F3-03 | Interface, Regras das ferramentas | DA-10 | TST-CONVERT-26 | por executar: faltam os vídeos de telemóvel (D23) |
| REQ-F3-CONVERT-027 | UC-F3-03 | Módulo conversão, Worker | DA-04 | TST-CONVERT-27 | passou (2026-12-29): com D01 e com D02 de 30 s, ficheiros do mesmo tamanho e com a mesma imagem |
| REQ-F3-COM-001 | Comum | Rotas | DA-10 | TST-COM-01 | passou (2026-12-29): com juntar e com remover áudio |
| REQ-F3-COM-002 | Comum | Rotas | DA-10 | TST-COM-02 | passou (2026-12-28) |
| REQ-F3-COM-003 | Comum | Regras das ferramentas | DA-03 | TST-COM-03 | passou (2026-12-29) |
| REQ-F3-COM-004 | Comum | Regras das ferramentas | DA-10 | TST-COM-04 | passou (2026-12-29) |
| REQ-F3-COM-005 | Comum | Regras das ferramentas, Quota | DA-02 | TST-COM-05 | passou (2026-12-29): também na aplicação, 5 operações |
| REQ-F3-COM-006 | Comum | Interface, Regras das ferramentas, Rotas | DA-02 | TST-COM-06 | passou (2026-12-28) |
| REQ-F3-COM-007 | Comum | Quota, Gestor de execuções | DA-02 | TST-COM-07 | passou (2026-12-28) |
| REQ-F3-COM-008 | Comum | Gestor de execuções, Quota | DA-02 | TST-COM-08 | passou (2026-12-28) |
| REQ-F3-COM-009 | Comum | Gestor de execuções, Quota | DA-02 | TST-COM-09 | passou (2026-12-28) |
| REQ-F3-COM-010 | Comum | Gestor de execuções, Quota | DA-02 | TST-COM-10 | passou (2026-12-29): converter para WebM, com o `users` em baixo e o `projects` reiniciado |
| REQ-F3-COM-011 | Comum | Gestor de execuções, Configuração | DA-02 | TST-COM-11 | passou (2026-12-29): com a cópia do áudio a falhar |
| REQ-F3-COM-012 | Comum | Worker, Gestor de execuções | DA-07 | TST-COM-12 | passou (2026-12-28) |
| REQ-F3-COM-013 | Comum | Gestor de execuções | DA-02 | TST-COM-13 | passou (2026-12-28) |
| REQ-F3-COM-014 | Comum | Gestor de execuções | DA-02 | TST-COM-14 | passou (2026-12-29): também a converter |
| REQ-F3-COM-015 | Comum | Gestor de execuções, Avisos, Rotas | DA-02 | TST-COM-15 | passou (2026-12-28) |
| REQ-F3-COM-016 | Comum | Interface, Worker | DA-10 | TST-COM-16 | passou (2026-12-29) |
| REQ-F3-COM-017 | Comum | Interface, Avisos | DA-02 | TST-COM-17 | passou (2026-12-28): com a junção e com o worker terminado a meio |
| REQ-F3-COM-018 | Comum | Worker, Armazenamento | DA-01 | TST-COM-18 | passou (2026-12-29): recorte, brilho, juntar, os três modos de áudio e converter |
| REQ-F3-COM-019 | Comum | Gestor de execuções | DA-02 | TST-COM-19 | passou (2026-12-29): também `clip.mov` e `clip.webm` convertidos para MP4 |
| REQ-F3-COM-020 | Comum | Worker, Rotas | DA-01 | TST-COM-20 | passou (2026-12-29): também com áudio |
| REQ-F3-COM-021 | Comum | Gestor de execuções | DA-02 | TST-COM-21 | passou (2026-12-28): até ao fim da execução, e com dois separadores |
| REQ-F3-COM-022 | Comum | Gestor de execuções | DA-02 | TST-COM-22 | passou (2026-12-28) |
| REQ-F3-COM-023 | Comum | Quota | DA-02 | TST-COM-23 | passou (2026-12-28) |
| REQ-F3-COM-024 | Comum | Rotas, Gestor de execuções | DA-02 | TST-COM-24 | passou (2026-12-28): 20 em 20; no máximo 0,18 s |
| REQ-F3-COM-025 | Comum | Worker, Avisos | DA-08 | TST-COM-25 | passou (2026-12-29): 60 s, no máximo 1,3 s; 600 s em Premium, no máximo 3,0 s entre atualizações e 4,5 s entre valores no ecrã |
| REQ-F3-COM-026 | Comum | Worker, Gestor de execuções | DA-07 | TST-COM-26 | passou (2026-12-29): 10 cancelamentos em 0,5 s ou menos, 1 na fila, 3 a gravar legendas em 0,4 s ou menos e 4 a reconhecer a fala em 3,5 s ou menos |
| REQ-F3-COM-027 | Comum | Worker, Gestor de execuções | DA-07 | TST-COM-27 | passou (2026-12-29): 3 vezes, com aviso no browser no máximo 0,7 s depois da segunda falha |
| REQ-F3-COM-028 | Comum | Gestor de execuções, Avisos | DA-10 | TST-COM-28 | passou (2026-12-29): as 5 falhas do requisito provocadas mesmo, e os 26 códigos vistos no browser, sem dados internos. Provocados: QUOTA_EXCEEDED, INVALID_CHAIN, INSUFFICIENT_INPUTS, LIMIT_EXCEEDED, UNSUPPORTED_AUDIO, PRESET_TOO_SMALL, PRESET_LIMIT, PROCESSING_FAILED, NO_AUDIO_STREAM, INVALID_TRIM, INVALID_SPEED, INSUFFICIENT_STORAGE, OUTPUT_CHECK_FAILED e PROCESSING_INTERRUPTED. Simulados (só a resposta do servidor): PERMISSION_DENIED, PROFILE_NOT_ALLOWED, INVALID_PARAMETERS, UNSUPPORTED_TARGET_FORMAT, PROJECT_BUSY, RUN_FINISHED, RUN_CANCELLED, SOURCE_UNAVAILABLE, PROCESSING_TIMEOUT, INVALID_VIDEO, INVALID_EXTRACTION e UNSUPPORTED_EFFECT |
| REQ-F3-COM-029 | Comum | Configuração, Regras das ferramentas | DA-10 | TST-COM-29 | passou (2026-12-29): duração, tamanho e áudio, em Free e em Premium |
| REQ-F3-COM-030 | Comum | Worker, Rotas | DA-01 | TST-COM-30 | passou (2026-12-28) |
| REQ-F3-COM-031 | Comum | Conjuntos | DA-10 | TST-COM-31 | passou (2026-12-29) |
| REQ-F3-COM-032 | Comum | Conjuntos | DA-10 | TST-COM-32 | passou (2026-12-29) |
| REQ-F3-COM-033 | Comum | Interface, Conjuntos | DA-10 | TST-COM-33 | passou (2026-12-29) |
| REQ-F3-COM-034 | UC-F3-01, UC-F3-02 | Regras das ferramentas, Rotas, Interface | DA-10 | TST-COM-34 | passou (2026-12-29) |
| REQ-F3-COM-035 | UC-F3-01, UC-F3-02 | Regras das ferramentas | DA-10 | TST-COM-35 | passou (2026-12-28) |
| REQ-F3-COM-036 | Comum | Gestor de execuções, Worker, Configuração | DA-08 | TST-COM-36 | passou (2026-12-28) |
| REQ-F3-COM-037 | Comum | Gestor de execuções | DA-02 | TST-COM-37 | passou (2026-12-28) |
| REQ-F3-COM-038 | Comum | Gestor de execuções | DA-02 | TST-COM-38 | passou (2026-12-28) |
| REQ-F3-COM-039 | Comum | Interface, Avisos, Rotas | DA-02 | TST-COM-39 | passou (2026-12-28) |
| REQ-F3-COM-040 | Comum | Gestor de execuções, Rotas | DA-02 | TST-COM-40 | passou (2026-12-28) |
| REQ-F3-COM-041 | UC-F3-01 | Gestor de execuções, Rotas | DA-02 | TST-COM-41 | passou (2026-12-28) |
| REQ-F3-COM-042 | Comum | Ferramentas de imagem | DA-08 | TST-COM-42 | passou (2026-12-28) |
| REQ-F3-COM-043 | UC-F3-03 | Gestor de execuções | DA-02 | TST-COM-43 | passou (2026-12-28) |
| REQ-F3-COM-044 | Comum | Regras das ferramentas | DA-10 | TST-COM-44 | passou (2026-12-29) |
| REQ-F3-COM-045 | UC-F3-01, UC-F3-03 | Regras das ferramentas | DA-10 | TST-COM-45 | passou (2026-12-29) |
| REQ-F3-COM-046 | Comum | Fila, Worker | DA-08 | TST-COM-46 | passou (2026-12-29): 1 entrega; prazos e CRF das legendas nos testes |
| REQ-F3-COM-047 | Comum | Gestor de execuções | DA-02 | TST-COM-47 | passou (2026-12-29): 8 reinícios reais, 2 no arranque, 2 a meio dos efeitos, 2 a meio da junção e 2 a guardar os resultados; os instantes entre duas mensagens para a fila só com serviços simulados; retomada no máximo 5,9 s depois do arranque do serviço |
| REQ-F3-COM-048 | Comum | Configuração, Worker | DA-01 | TST-COM-48 | passou (2026-12-29): D03 ×4, 54% do tempo com 2 workers |
| REQ-F3-COM-049 | Comum | Interface | DA-10 | TST-COM-49 | parcial (2026-12-29): os textos das etapas 1 a 4; falta a revisão manual do autor |
| REQ-F3-COM-050 | Comum | Worker, Configuração | DA-07 | TST-COM-50 | passou (2026-12-29): 5 vezes, entre 32,1 e 47,0 s |
| REQ-F3-COM-051 | Comum | Worker, Rotas | DA-01 | TST-COM-51 | passou (2026-12-29): com brilho e com remover áudio |
