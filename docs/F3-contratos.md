# F3 — Contratos das ferramentas

Limites, entradas, saídas, combinações, quota, erros e mensagens das três ferramentas da fase 3. Este ficheiro é o único sítio com os valores: os outros apontam para aqui. Os termos estão no glossário de [F3-modelos.md](F3-modelos.md).

A base comum e as três ferramentas estão implementadas, e os contratos descrevem a versão atual. "A base" é a aplicação original, no commit `0523102`: "na base" diz como era. *Novo* quer dizer que não existia na base da aplicação. Os valores medidos estão em [F3-testes.md](F3-testes.md), secção 6.

## 1. Limites

"Base" quer dizer que o limite já existe no repositório oficial. 1 MB conta como 1024 × 1024 bytes, como na base.

| ID | Limite | Free | Premium | Onde se configura | Erro | Origem | Requisito |
| --- | --- | --- | --- | --- | --- | --- | --- |
| L1 | Duração de cada vídeo carregado | 60 s | 600 s | `VIDEO_FREE_MAX_DURATION_S`, `VIDEO_PREMIUM_MAX_DURATION_S` | texto da base | Base | REQ-F3-COM-029 |
| L2 | Tamanho de cada vídeo carregado | 100 MB | 1024 MB (1 GB) | `VIDEO_FREE_MAX_SIZE_MB`, `VIDEO_PREMIUM_MAX_SIZE_MB` | texto da base | Base | REQ-F3-COM-029 |
| L3 | Resolução de cada vídeo carregado | 1920×1080 | 3840×2160 | fixo em `projects/utils/video.js` | texto da base | Base | REQ-F3-COM-030, REQ-F3-COM-051 |
| L4 | Duração total da junção | 60 s | 600 s | as mesmas de L1 | LIMIT_EXCEEDED | Novo | REQ-F3-MERGE-015 |
| L5 | Tamanho total da junção | 100 MB | 1024 MB (1 GB) | as mesmas de L2 | LIMIT_EXCEEDED | Novo | REQ-F3-MERGE-016 |
| L6 | Número mínimo de vídeos a juntar | 2 | 2 | fixo | INSUFFICIENT_INPUTS | Novo | REQ-F3-MERGE-014 |
| L7 | Número máximo de vídeos a juntar | sem máximo | sem máximo | — | — | Novo | REQ-F3-MERGE-025 |
| L8 | Tamanho do áudio de substituição | 50 MB | 50 MB | `AUDIO_FREE_MAX_SIZE_MB`, `AUDIO_PREMIUM_MAX_SIZE_MB` | LIMIT_EXCEEDED | Novo | REQ-F3-AUDIO-011 |
| L10 | Operações por dia (reposição às 00:00 UTC) | 5 | sem limite | `FREE_DAILY_OP` | QUOTA_EXCEEDED | Base; o código de erro é novo | REQ-F3-COM-007, REQ-F3-COM-023 |
| L11 | Execuções em simultâneo por projeto | 1 | 1 | fixo | PROJECT_BUSY | Novo | REQ-F3-COM-021 |
| L12 | Tentativas de processamento de uma tarefa | 2 | 2 | `VIDEO_MAX_ATTEMPTS` | PROCESSING_INTERRUPTED | Novo | REQ-F3-COM-027 |
| L13 | Expiração de uma execução sem atividade | 360 min com vídeos, 30 min só com imagens | igual | `RUN_VIDEO_TIMEOUT_MIN`, `RUN_IMAGE_TIMEOUT_MIN` | PROCESSING_TIMEOUT | Novo | REQ-F3-COM-036 |
| L22 | Prazo do arranque de uma execução | 10 min (proposta não medida) | igual | `RUN_START_TIMEOUT_MIN` | PROCESSING_TIMEOUT | Novo | REQ-F3-COM-011 |
| L24 | Guardar os resultados no fim da execução | 3 tentativas de 10 min cada (proposta não medida) | igual | `RUN_SAVE_ATTEMPTS`, `RUN_SAVE_TIMEOUT_MIN` | PROCESSING_INTERRUPTED | Novo | REQ-F3-COM-036 |
| L14 | Tempo máximo de uma tarefa até ser confirmada | 3 h (10 800 000 ms) | igual | `consumer_timeout` em `rabbitMQ/rabbitmq.conf` | PROCESSING_INTERRUPTED | Alterado: por omissão são 30 min | REQ-F3-COM-046 |
| L15 | Espaço em disco livre para juntar | fórmula abaixo | igual | `MERGE_DISK_BITS_PER_PIXEL` (1), `MERGE_DISK_MARGIN_MB` (100) | INSUFFICIENT_STORAGE | Novo | REQ-F3-MERGE-026 |
| L16 | Workers de vídeo | 1 | igual | `VIDEO_WORKERS` | — | Novo | REQ-F3-COM-048 |
| L23 | Memória de cada réplica do `video_tool` | 3 GB (maior pico medido, a 2026-12-28: 2,86 GB com cache, em 4K com legendas e juntar) | igual | `VIDEO_MEM_LIMIT` | PROCESSING_INTERRUPTED | Novo | REQ-F3-COM-027, REQ-F3-MERGE-025 |
| L17 | Duração da pré-visualização | 3 s | 3 s | `VIDEO_PREVIEW_SECONDS` | — | Base | REQ-F3-COM-020 |
| L18 | Fator de velocidade | 0,25 a 5 | igual | fixo em `Tools/video/video_processor.py` | INVALID_SPEED | Base | REQ-F3-COM-016 |
| L19 | Fotogramas extraídos por vídeo | 1 a 100 | igual | fixo em `Tools/video/frame_extraction.py` | texto da base no pedido, INVALID_EXTRACTION na execução | Base; o código de erro é novo | REQ-F3-COM-016 |
| L20 | Conjuntos de ferramentas por utilizador, e ferramentas por conjunto | 4 conjuntos, mínimo de 2 ferramentas | igual | fixo em `users/routes/presets.js` | PRESET_TOO_SMALL (mínimo), PRESET_LIMIT (máximo) | Base; os códigos de erro são novos | REQ-F3-COM-032 |
| L21 | Validade das ligações temporárias aos ficheiros | 60 min | igual | fixo em `imageStorageService` | — | Base | REQ-F3-AUDIO-026 |

O anónimo não pode carregar vídeos, não tem operações e só usa a conversão de imagens.

O número L9 foi retirado e não se volta a usar.

**L3.** O limite compara o lado maior e o lado menor, como na base. Por isso não depende da orientação: um Free pode carregar 1920×1080, 1080×1920 e 1920×1080 com rotação de 90°. Em tudo o resto, a resolução de um vídeo é a que se vê, já com a rotação (REQ-F3-COM-051).

**L4.** A duração conta depois do recorte e da velocidade. A soma tem uma tolerância de 0,1 s: 60,1 s é aceite, 60,2 s não. Um recorte ou uma velocidade que não se possam aplicar são ignorados nesta conta: a execução arranca e esse vídeo falha com INVALID_TRIM ou INVALID_SPEED. A duração de um vídeo vai do início do ficheiro ao fim da imagem, tanto no `projects` como no worker: se a imagem começar aos 0,4 s e durar 10 s, conta 10,4 s. Um som mais longo do que a imagem não conta.

**L13 e L14.** O prazo de uma execução (360 min) é maior do que o de uma tarefa (180 min), para a execução não expirar com uma tarefa ainda válida. O prazo só é renovado pelas respostas das tarefas e pelo sinal de atividade que o worker envia ao `projects` (secção 6.2). Um vídeo à espera na fila não dá sinal, por isso com muita fila uma execução pode expirar sem ter começado. Os valores devem ser revistos com medições. Ao expirar, o `projects` deixa o sinal de cancelamento e ignora as respostas tardias. Todas as tarefas respondem, incluindo as que são descartadas na fila (secção 6.2). A pasta da execução é apagada com a última resposta ou, se alguma não chegar, no arranque seguinte do `projects`.

**L22.** Vai da criação da execução (T1) até as tarefas estarem enviadas. O pedido só recebe 201 nesse momento. Se o arranque falhar ou for cancelado antes, o próprio pedido recebe o erro e nada fica debitado no fim:

| O que acontece no arranque | Código | HTTP |
| --- | --- | --- |
| Um original não se consegue ler, ou a cópia do áudio de substituição falha | SOURCE_UNAVAILABLE | 503 |
| As tarefas não se conseguem enviar para a fila | PROCESSING_INTERRUPTED | 503 |
| O `users` não responde ao débito | PROCESSING_INTERRUPTED | 503 |
| O arranque passa do prazo | PROCESSING_TIMEOUT | 503 |
| O disco enche ao copiar os ficheiros | INSUFFICIENT_STORAGE | 507 |
| O débito é recusado, por exemplo com duas execuções ao mesmo tempo em projetos diferentes | QUOTA_EXCEEDED | 403 |
| A execução é cancelada | RUN_CANCELLED | 409 |

- No último caso a execução fica Cancelada; nos outros fica Falhada. Aparece também na consulta da última execução.
- **Conflito de versão.** Não é uma falha do arranque. A versão compara-se antes de criar o registo e outra vez logo depois, sempre antes do débito: o pedido recebe o 409 da base (secção 5.3) e não fica nenhuma execução registada. Depois dessa comparação, um ficheiro novo entra só na execução seguinte e mudar ferramentas cancela esta (T4). O arranque já não sobe a versão do projeto, como fazia na base, para essas alterações não receberem um conflito.
- **Débito sem resposta.** O `projects` não sabe se debitou, por isso envia logo a devolução com o mesmo `runId`. Ela fecha a execução no `users`: devolve o que foi debitado e impede um débito atrasado.
- **Envio para a fila.** Só conta como enviada uma tarefa que o RabbitMQ confirmou. Na base, `projects/utils/rabbit_mq.js` não pedia confirmação.
- As tarefas que já tenham sido enviadas são descartadas pelo sinal de cancelamento.
- Na base, o `nginx` não definia um prazo em `/api-gateway/`, por isso valia o de omissão, 60 s, e o browser receberia um 504 antes do fim de um arranque longo. Agora tem `proxy_read_timeout` de 11 min. **Tem de ficar sempre acima do L22: quem mudar um muda o outro.**
- Se a ligação cair na mesma, o ecrã lê a última execução e repete a leitura enquanto o estado for `starting`.

**L24.** Guardar os resultados é copiá-los para o armazenamento e publicá-los. Se as 3 tentativas falharem, a execução passa a Falhada com PROCESSING_INTERRUPTED (T18): apaga o que já guardou, devolve tudo, mantém os resultados anteriores e liberta o projeto. Se o `projects` reiniciar a meio, as tentativas recomeçam. Se o projeto tiver sido apagado entretanto, vale a RC6: não fica nenhum resultado e a quota continua debitada.

**L23.** O limite vale para cada réplica. Se for atingido e o worker cair, vale a regra das 2 tentativas (L12) e o vídeo falha com PROCESSING_INTERRUPTED. Se só o ffmpeg for terminado, o worker continua e responde PROCESSING_FAILED. Os outros serviços não têm limite: o seu consumo não mudou nesta fase, e um valor mal escolhido podia parar uma ferramenta de IA que funciona.

**L15.** A estimativa é prudente de propósito: 1 bit por píxel dá mais do que o espaço usado (com 600 s, 2,46 GB usados para 8,08 GB estimados). As medições estão na secção 6 de `F3-testes.md`. Espaço estimado, em bytes:

```
cópias      = tamanho dos originais do projeto e do áudio de substituição, que a execução copia para a sua pasta
intermédios = soma de (duração × largura × altura × fps) de cada vídeo da lista, depois dos seus efeitos
final       = 0,5 × duração total × largura × altura × fps do primeiro vídeo da lista
retirados   = 0,5 × soma de (duração × largura × altura × fps) de cada vídeo fora da lista, depois dos seus efeitos
espaço      = cópias + (intermédios + final + retirados) × 1 bit ÷ 8 + 100 MiB
```

Ao converter para MOV, *final* e *retirados* contam a dobrar, por causa da cópia MP4 para o leitor. Assume-se que os resultados das imagens cabem na margem de 100 MiB. O tamanho de cada imagem é guardado ao carregar (`size_bytes`); uma imagem carregada antes desta fase não o tem e conta também para a margem. *Intermédios* conta todos os vídeos da lista, por segurança, mesmo os que passam diretamente à junção.

Os intermédios são quase sem perda, por isso contam por inteiro; os resultados são comprimidos e contam metade. O valor de 1 bit por píxel é uma proposta própria, confirmada por medição a 2026-12-28. A conta vê cada execução sozinha: duas junções ao mesmo tempo podem passar as duas. É uma limitação assumida. Se o disco acabar a meio, a execução falha com INSUFFICIENT_STORAGE e devolve as operações.

| Exemplo | Vídeo produzido | Cópias | Espaço, com a margem de 100 |
| --- | --- | --- | --- |
| 2 vídeos de 10 s 1280×720 a 30 fps, de 4 059 755 bytes cada (D01) | (552 960 000 + 276 480 000) ÷ 8 = 98,9 MiB | 7,7 MiB | 206,6 MiB |
| O mesmo, com um terceiro vídeo igual fora da lista e conversão para MOV | (552 960 000 + 2 × 276 480 000 + 2 × 138 240 000) ÷ 8 = 164,8 MiB | 11,6 MiB | 276,4 MiB |
| 60 s no total 1920×1080 a 30 fps, com 100 MB de originais | (3 732 480 000 + 1 866 240 000) ÷ 8 = 667,4 MiB | 100 MiB | 867,4 MiB |
| Primeiro de 10 s 1920×1080 e segundo de 50 s 640×360, ambos a 30 fps, com 40 MB de originais | (967 680 000 + 1 866 240 000) ÷ 8 = 337,8 MiB | 40 MiB | 477,8 MiB |

### 1.1 Valores de qualidade

Um valor por formato e por nível (REQ-F3-CONVERT-003, REQ-F3-CONVERT-027). A média do MP4 é a compressão atual da base, lida em `Tools/video/video_processor.py`. Os outros valores são propostas não medidas.

| Formato | Alta | Média | Baixa |
| --- | --- | --- | --- |
| MP4 e MOV, imagem H.264 (`libx264`, `veryfast`) | CRF 18 | CRF 23 | CRF 28 |
| MP4 e MOV, som AAC | 192 kbps | 128 kbps | 96 kbps |
| WebM, imagem VP9 (`libvpx-vp9`) | CRF 24 | CRF 31 | CRF 37 |
| WebM, som Opus | 160 kbps | 128 kbps | 96 kbps |

- CRF menor quer dizer melhor qualidade e ficheiro maior.
- O VP9 usa `-deadline good -cpu-used 4 -row-mt 1`, com 8 fios. Medido com D03 e com um vídeo 4K: o nível 5 demora mais do dobro no 1080p e dá o mesmo tamanho.
- Sem a ferramenta converter, um vídeo editado sai em MP4 com o nível médio, como na base.
- Intermédios (DA-04): H.264 com CRF 12 e som sem compressão (proposta não medida). Vale também para a gravação das legendas em cadeias com ferramentas F3. Sem ferramentas F3, as legendas ficam como na base, com CRF 23 e AAC.
- Imagens: JPEG e WebP com qualidade 90, PNG sem perda (proposta não medida). O utilizador não escolhe a qualidade das imagens.

### 1.2 Tamanho estimado de uma conversão

O tamanho é calculado pelo `projects`, no pedido de estimativa (secção 6.1). Todos os fatores são propostas não medidas, porque falta a calibração com vídeos de telemóvel (REQ-F3-CONVERT-026). Estão num só sítio, `PICTURE_FACTORS` em `projects/utils/conversion.js`. `Tools/video/tests/calibrate_estimate.py` mede-os. Antes de se medir o erro, são calibrados com 4 excertos de 2 vídeos de telemóvel (D23, em `F3-testes.md`, secção 2). O erro mede-se com 10 vídeos que não entram na calibração: 8 excertos de outros 4 vídeos de telemóvel, 1 do Mandela (D22) e 1 sintético (D19).

```
imagem  = taxa do original × fator × (píxeis por segundo da saída ÷ píxeis por segundo do original) × duração da saída ÷ 8
som     = kbps da secção 1.1 × 1000 × duração da saída ÷ 8, ou 0 se não houver som
tamanho = imagem + som
```

- *Taxa do original* = tamanho × 8 ÷ duração do ficheiro carregado, em bits por segundo. *Píxeis por segundo* = largura × altura × fps.
- A duração, a resolução e os fps da saída são os que ficam depois dos efeitos.
- Num vídeo sem alteração ou copiado, o tamanho estimado é o do original.
- No vídeo final, a imagem é a soma das parcelas dos vídeos da lista, cada uma com a sua duração e com a resolução e os fps do primeiro.

| Fator | Alta | Média | Baixa |
| --- | --- | --- | --- |
| MP4 e MOV | 1,8 | 1,0 | 0,6 |
| WebM | 1,2 | 0,7 | 0,4 |

Exemplo: um MP4 de 60 s, 45 MiB e 1920×1080, para WebM média com som. Imagem: 45 × 0,7 = 31,5 MiB. Som: 128 kbps × 60 s = 0,9 MiB. Total: 32,4 MiB.

## 2. Fichas das ferramentas

**Comum a todas**
- O pedido é o que a base já usa para acrescentar uma ferramenta: `POST /:user/:project/tool`, com `procedure` e `params`. Mudar uma ferramenta usa o `PUT` existente, com as mesmas validações.
- Exige sessão válida, permissão de edição (PERMISSION_DENIED) e, para vídeo, perfil Free ou Premium (PROFILE_NOT_ALLOWED).
- Sem sessão válida, ou num projeto de outra pessoa sem partilha, o `api_gateway` responde 401, como na base e sem código. PERMISSION_DENIED (403) vem do `projects` e é para quem tem acesso ao projeto, mas só de leitura.
- **Sessão e endereço (muda a base).** Vale para todas as rotas do `api_gateway` que já exigem sessão. O utilizador da sessão tem de ser o do endereço e, se vier `?owner=`, também o do `owner`. Se não for, a resposta é 401 e o pedido não sai do `api_gateway`.
  - A única exceção são as rotas de um projeto concreto que passam o `share` ao `projects`, que o valida. A partilha legítima (`?owner=...&share=...`) continua a funcionar como na base. Com `share`, o `owner` tem de ser um só identificador (letras, algarismos, `-` e `_`); repetido, em objeto ou com outros caracteres, a resposta é 400.
  - A mesma regra dos identificadores vale para tudo o que o `api_gateway`, o `projects` e o `users` colam em endereços internos: os identificadores do endereço, o `user_id` do corpo de `POST /subscriptions` e o cabeçalho `X-Caller-Id`.
  - Em todas as outras dessas rotas, incluindo as de `users` e a lista e a criação de projetos, o `share` não dispensa nada.
  - `GET /share/:shareId/project` não tem utilizador no endereço: exige só sessão válida. O `projects` valida a ligação: responde 404 se não existir e 410 se tiver sido revogada. A página de partilha (`frontend/app/share/[linkId]/page.tsx`) chama esta rota sem `?share=` quando o utilizador fez login. Na base recebia 401 e mostrava "Invalid or revoked link", mesmo com uma ligação válida.
  - Os identificadores do endereço só podem ter letras, números, `_` e `-`; outros recebem 400. Sem isto, um `../` codificado levava o pedido ao projeto de outra pessoa depois de a sessão ter sido comparada. Pela mesma razão, o email do login vai codificado para o `users`.
  - Porquê: na base, em `apiGateway/auth/auth.js`, qualquer `share`, mesmo inventado, dispensava a comparação, e o `owner` nunca era comparado. Assim, `GET /projects/A?share=x` devolvia os projetos de A, e `PUT /users/A?share=x` permitia mudar os dados e a password de A. Foi lido no código, não experimentado. Sem esta regra, o REQ-F3-AUDIO-026 não se cumpre.
  - Ficam como estão as rotas que já não pediam sessão na base: registo, login, abrir um conjunto partilhado, `GET /users/validate/:user` (o `users` verifica o token) e `GET /users/:user`. Esta última é uma limitação da base (`F3-arquitetura.md`, secção 7).
- **Portos e consola (muda a base).** A regra anterior só serve se não houver outro caminho. O `projects` trata um pedido sem `share` como sendo do dono, e o `img_storage` dá ligações assinadas sem pedir sessão. Por isso:
  - No `docker-compose.yaml`, todos os portos publicados ficam em `127.0.0.1`, exceto o do `nginx` (8080). Na base aceitavam ligações de outras máquinas. Continuam a servir para depurar no próprio computador.
  - A rota `/s3-console/` saiu do `nginx`. Dava a consola do SeaweedFS (porto 8888) sem pedir sessão. Foi confirmado com a imagem 4.47: listava e devolvia os ficheiros.
  - A rota `/s3/` fica, porque exige um endereço assinado.
- Numa ferramenta F3, um campo desconhecido, em falta ou com um valor não aceite dá INVALID_PARAMETERS. Uma combinação não permitida dá INVALID_CHAIN.
- As ferramentas da base ficam como estão: não ganham validação de valores ao guardar. Um recorte com o fim antes do início ou fora da duração do vídeo dá INVALID_TRIM na execução, e uma velocidade fora de 0,25 a 5 dá INVALID_SPEED. A extração de fotogramas é verificada nos dois momentos, como na base: no pedido, com o texto da base; na execução, com INVALID_EXTRACTION.
- Se os fps variarem ao longo de um vídeo e ele for recodificado, usa-se a média, como na base, e a saída tem fps constantes.
- **Formato do original.** O ffprobe dá o mesmo nome de formato a MP4 e MOV. O que os distingue é a marca do ficheiro (`major_brand`): `qt` é MOV, e um ficheiro sem marca também; as outras são MP4.
- **Várias faixas de som.** Usa-se a primeira, como na base. Só um resultado igual ao original fica com todas.
- **Duração do som (regra geral).** Sempre que o som é recodificado, fica com a duração da imagem: se for mais curto acaba em silêncio e se for mais longo é cortado. Vale em qualquer execução, com ou sem conversão, mesmo que a imagem seja copiada. Um som copiado fica como estava, com a sua duração.
- **Nome ao descarregar um só resultado (corrige a base).** É o nome do ficheiro com `_edited` e a extensão do resultado, uma só vez: `a_edited.mov`. Na base ia sem extensão e era o browser que a escolhia: um MOV saía como `a_edited.txt`. Vale para vídeos, imagens e M4A. Um resultado sem extensão continua como na base. No ZIP, os nomes não mudam.
- **Verificação.** Antes de responder, o worker abre cada ficheiro que produziu e compara a duração com a esperada. A tolerância é ± 0,1 s, ou 1 fotograma quando este dura mais (vídeos abaixo de 10 fps). Se a imagem e o som de um vídeo tiverem durações diferentes, a esperada é a da imagem. Se não começarem ao mesmo tempo, há uma só linha de tempo: a imagem é preenchida desde 0 com o primeiro fotograma e o som fica no seu lugar, com silêncio antes. Um recorte que comece depois da última imagem é um intervalo inválido. No vídeo final é ± 0,1 s mais 1 fotograma por vídeo da lista, aos fps do vídeo final: com 2 vídeos a 30 fps são 0,17 s, com 30 são 1,1 s. Fora disso, ou se o ficheiro não abrir, é OUTPUT_CHECK_FAILED.
- **Ficheiros sem nada para fazer.** Numa execução com pelo menos uma ferramenta F3, uma imagem sem ferramentas que se lhe apliquem tem como resultado uma cópia igual, feita pelo `projects`, sem gastar quota. Sem ferramentas F3 fica como na base, que não lhe dá resultado (REQ-F3-COM-030).
- **Execução sem nada para fazer.** Se nenhuma ferramenta se aplicar a nenhum ficheiro do projeto, a execução é recusada, como a base já faz com efeitos de vídeo num projeto sem vídeos. Com ferramentas F3, o erro é INSUFFICIENT_INPUTS (REQ-F3-CONVERT-013).
- A base responde a um pedido aceite com o código HTTP 204, sem conteúdo. O `api_gateway` transforma-o em 201 ao acrescentar, que é o que o browser recebe.
- Um pedido rejeitado recebe esta estrutura:

```json
{ "code": "LIMIT_EXCEEDED", "details": { "limit": "duration", "value": 65, "max": 60, "unit": "s" } }
```

### 2.1 Juntar (`merge`)

| Entrada | Tipo | Obrigatória | Valores aceites | Por omissão | Validação e erro |
| --- | --- | --- | --- | --- | --- |
| `order` | lista de identificadores de vídeo | Não | Vídeos do projeto, sem repetições, pela ordem final | Todos os vídeos, pela ordem do projeto | Menos de 2: INSUFFICIENT_INPUTS. Repetido, desconhecido ou imagem: INVALID_PARAMETERS |

| Saída | Valor |
| --- | --- |
| Ficheiros | 1 vídeo final, mais 1 vídeo por cada vídeo retirado e 1 imagem por cada imagem do projeto (uma cópia igual, se nenhuma ferramenta se lhe aplicar) |
| Formato | MP4 (H.264/AAC), ou o escolhido em converter. O vídeo final é sempre recodificado. Num vídeo retirado sem efeitos, a imagem H.264 de 8 bits é copiada, como em 2.2 |
| Nome | `<nome do projeto>-final`. Os caracteres `/ \ : * ? " < > \|` passam a `_`; se não sobrar nenhum, o nome é `video-final` |
| Onde aparece | Nos resultados do projeto, em primeiro lugar |
| Duração | Soma das durações depois do recorte e da velocidade, com ± 0,1 s mais 1 fotograma por vídeo da lista |
| Resolução e fps | Os do primeiro vídeo da lista, depois dos efeitos. Uma dimensão ímpar ganha um píxel, como na base. Com fps variáveis conta a média |
| Som | Estéreo a 48 kHz. Sem faixa de som se nenhum vídeo da lista tiver som depois do áudio de cada vídeo |

- **Pré-condições:** pelo menos 2 vídeos no projeto; limites L4, L5 e L15 respeitados na execução.
- **Quota:** 1 operação, mais 1 por cada efeito de cada vídeo.

| Caso-limite | Resultado esperado |
| --- | --- |
| Um só vídeo no projeto | Rejeitado: INSUFFICIENT_INPUTS |
| Projeto passa a ter um só vídeo depois de configurar | A execução é rejeitada: INSUFFICIENT_INPUTS. As outras ferramentas continuam a poder ser mudadas |
| Um dos vídeos sem som | Silêncio durante esse vídeo |
| Nenhum vídeo com som, depois do áudio de cada vídeo | Vídeo final sem faixa de som |
| Vídeos com luz em gama completa (0 a 255) e em gama normal (16 a 235) | Gama normal, com os mesmos brancos e cinzentos |
| Som mono e estéreo, 44,1 e 48 kHz | Estéreo a 48 kHz |
| Proporções diferentes | Barras pretas, imagem centrada |
| Vídeos de duração muito diferente | Cada um ocupa a sua duração |
| Vídeo abrandado | Conta a duração já abrandada |
| Primeiro vídeo com fps variáveis | Vídeo final com fps constantes, iguais à média do primeiro |
| Falha num vídeo da lista | Sem vídeo final; os retirados e as imagens ficam |
| Projeto misto | As imagens têm o seu resultado, fora do vídeo final. Sem ferramentas de imagem, são cópias iguais |
| Vídeo com várias faixas de som | Usa a primeira |
| Projeto "Férias" com um vídeo retirado chamado `Férias-final.mp4` | O vídeo final fica com o nome; o outro passa a `Férias-final-2.mp4` |

Pedido e resposta:

```json
{ "procedure": "merge", "params": { "order": ["id_v2", "id_v1"] } }
```

```json
{ "status": 204 }
```

### 2.2 Remover áudio (`audio_remove`)

| Entrada | Tipo | Obrigatória | Valores aceites | Por omissão | Validação e erro |
| --- | --- | --- | --- | --- | --- |
| `target` | texto | Não | `each` (todos os vídeos), `one` (um vídeo), `final` (vídeo final) | `each` | Outro valor, ou `final` sem juntar: INVALID_PARAMETERS |
| `imgId` | identificador de vídeo | Só com `one` | Vídeo do projeto | — | Em falta ou desconhecido: INVALID_PARAMETERS |

| Saída | Valor |
| --- | --- |
| Ficheiros | 1 vídeo por cada vídeo do projeto; os do alvo sem som |
| Formato | MP4, ou o escolhido em converter. A imagem H.264 de 8 bits sem efeitos é copiada; as outras, incluindo H.264 de 10 bits, são recodificadas para H.264 de 8 bits |
| Nome | O do original, com a extensão do formato |
| Duração, resolução, fps | Iguais às do vídeo de entrada (± 0,1 s). Uma dimensão ímpar ganha um píxel se houver recodificação |

- **Pré-condições:** o projeto tem pelo menos um vídeo (INSUFFICIENT_INPUTS). O alvo ainda não tem ferramenta de áudio (INVALID_CHAIN).
- **Quota:** 1 operação por cada vídeo do alvo que tem som.

| Caso-limite | Resultado esperado |
| --- | --- |
| Vídeo sem som | O som não muda e não conta. O formato segue a regra geral: um WebM sai em MP4 |
| Vídeo com várias faixas de som | Saem todas |
| Alvo `final` sem som em nenhum vídeo da lista, depois do áudio de cada vídeo | Nada muda e não conta |
| O vídeo do alvo é eliminado, o projeto fica sem vídeos, ou juntar é retirada | A ferramenta sai do projeto e o utilizador é avisado |
| Projeto misto | As imagens não são afetadas; sem ferramentas de imagem, saem como cópias iguais |

```json
{ "procedure": "audio_remove", "params": { "target": "one", "imgId": "id_v1" } }
```

```json
{ "status": 204 }
```

### 2.3 Substituir áudio (`audio_replace`)

Primeiro carrega-se o ficheiro (`POST /:user/:project/audio`, novo) e depois acrescenta-se a ferramenta.

| Entrada | Tipo | Obrigatória | Valores aceites | Por omissão | Validação e erro |
| --- | --- | --- | --- | --- | --- |
| `audio` (no carregamento) | ficheiro | Sim | MP3 ou M4A, até 50 MB (L8) | — | Formato ou conteúdo inválido: UNSUPPORTED_AUDIO. Tamanho: LIMIT_EXCEEDED |
| `audioId` | identificador | Sim | Áudio carregado neste projeto | — | Desconhecido: INVALID_PARAMETERS |
| `target` | texto | Não | `each`, `one`, `final` | `each` | Como em 2.2 |
| `imgId` | identificador de vídeo | Só com `one` | Vídeo do projeto | — | Como em 2.2 |

| Saída | Valor |
| --- | --- |
| Ficheiros | 1 vídeo por cada vídeo do projeto; os do alvo com o novo som |
| Formato e nome | Como em 2.2 |
| Duração, resolução, fps | Iguais às do vídeo de entrada (± 0,1 s). Uma dimensão ímpar ganha um píxel se houver recodificação |
| Som | Só o áudio carregado, a começar no início do vídeo |

- **Pré-condições:** as de 2.2.
- **Quota:** 1 operação por cada vídeo do alvo, com ou sem som.
- **Vida do ficheiro:** RN16 do UC-F3-02. Um ficheiro carregado e nunca usado é apagado com o projeto.

| Caso-limite | Resultado esperado |
| --- | --- |
| Áudio mais curto do que o vídeo | Silêncio até ao fim |
| Áudio mais longo | Cortado no fim do vídeo |
| Vídeo sem som | Passa a ter som e conta 1 operação |
| MP3 com imagem de capa | Aceite; a capa é ignorada |
| Nome ou extensão que não corresponde ao conteúdo | Conta só o conteúdo: um MP3 chamado `a.m4a` é aceite e um WAV chamado `a.mp3` não |
| M4A com um vídeo, ou com outro codec que não AAC ou ALAC | Rejeitado: UNSUPPORTED_AUDIO |
| Alvo `final` | Música contínua ao longo de todos os vídeos |
| Trocar o ficheiro ou retirar a ferramenta a meio da execução | A execução é cancelada; o ficheiro é apagado logo que deixe de estar a ser copiado |
| Guardar num conjunto de ferramentas | A ferramenta fica de fora e o utilizador é avisado |

```json
{ "procedure": "audio_replace", "params": { "target": "final", "audioId": "id_a1" } }
```

Resposta ao carregamento do ficheiro:

```json
{ "audioId": "id_a1", "name": "musica.mp3", "duration": 182.4, "size_bytes": 4378112 }
```

### 2.4 Extrair áudio (`audio_extract`)

| Entrada | Tipo | Obrigatória | Valores aceites | Por omissão | Validação e erro |
| --- | --- | --- | --- | --- | --- |
| `target` | texto | Não | `each`, `one` | `each` | `final` ou outro valor: INVALID_PARAMETERS |
| `imgId` | identificador de vídeo | Só com `one` | Vídeo do projeto | — | Em falta ou desconhecido: INVALID_PARAMETERS |

| Saída | Valor |
| --- | --- |
| Ficheiros | 1 M4A por cada vídeo do alvo com som. Os vídeos fora do alvo saem como em 2.2: sem efeitos, a imagem H.264 de 8 bits é copiada |
| Formato | M4A com AAC. Copiado se o original já for AAC e não houver recorte nem velocidade; nos outros casos, 192 kbps (proposta não medida) |
| Nome | O do original, com a extensão `.m4a` |
| Duração | A do vídeo depois do recorte e da velocidade (± 0,1 s) |

- **Pré-condições:** as de 2.2. É sempre o último passo.
- **Quota:** 1 operação por cada vídeo do alvo, mais as de recorte temporal e velocidade. Os outros efeitos não contam nem são aplicados aos vídeos do alvo.

| Caso-limite | Resultado esperado |
| --- | --- |
| Vídeo sem som | Falha só esse vídeo: NO_AUDIO_STREAM, operação devolvida |
| Todos os vídeos sem som | A execução falha e devolve tudo |
| Várias faixas de som | Usa a primeira |
| `clip.mov` e `clip.webm` | `clip.m4a` e `clip-2.m4a` |
| Projeto misto | As imagens têm o seu resultado normal; sem ferramentas de imagem, são cópias iguais |
| Pré-visualizar | Mostra o vídeo com o seu som original, depois do recorte e da velocidade |

```json
{ "procedure": "audio_extract", "params": { "target": "each" } }
```

```json
{ "status": 204 }
```

### 2.5 Converter vídeo (`convert`, parte `video`)

Há uma só ferramenta converter por projeto, com uma parte para os vídeos e outra para as imagens. Pelo menos uma tem de estar preenchida.

| Entrada | Tipo | Obrigatória | Valores aceites | Por omissão | Validação e erro |
| --- | --- | --- | --- | --- | --- |
| `video.format` | texto | Sim, na parte `video` | `mp4`, `mov`, `webm` | — | Outro: UNSUPPORTED_TARGET_FORMAT |
| `video.quality` | texto | Não | `high`, `medium`, `low` | `high` | Outro: INVALID_PARAMETERS |

| Saída | Valor |
| --- | --- |
| Ficheiros | 1 vídeo por cada vídeo resultante, incluindo o vídeo final |
| Formato | MP4 ou MOV com H.264/AAC; WebM com VP9/Opus |
| Nome | O do vídeo, com a nova extensão |
| Onde aparece | Nos resultados. No MOV, o leitor usa uma cópia MP4 que não se descarrega |
| Duração, resolução, fps | Iguais às do vídeo de entrada (± 0,1 s). Uma dimensão ímpar ganha um píxel se houver recodificação. Numa cópia, a rotação guardada no ficheiro mantém-se |

- **Pré-condições:** o projeto tem pelo menos um vídeo ou uma imagem. Num projeto sem vídeos, esta parte é aceite, ignorada e conta 0 operações. O anónimo não a pode guardar (PROFILE_NOT_ALLOWED).
- **Quota:** 1 operação por cada vídeo, exceto quando o resultado é igual ao ficheiro original.

| Vídeo que chega à conversão | Alta | Média ou baixa |
| --- | --- | --- |
| Original, mesmo formato e codecs (*) | Fica igual, **0 operações** | Recodifica, 1 operação |
| Original, outro formato, mesmos codecs (*) | Copia sem perda, 1 operação | Recodifica, 1 operação |
| Original, com a imagem ou o som noutro codec | Recodifica só essa parte e copia a outra, 1 operação | Recodifica, 1 operação |
| Já editado, ou vídeo final | Uma só escrita, com o nível alto, 1 operação | Uma só escrita, com esse nível, 1 operação |

(*) E a imagem começa com o ficheiro. Se começar mais de 0,1 s depois, é recodificada, porque tem de ser preenchida desde 0: o `mode` é `reencode` e conta 1 operação. O mesmo vale para uma imagem VP9 com rotação guardada num MP4 ou MOV que passe a WebM, porque os leitores de WebM ignoram a rotação.

"Já editado" quer dizer que outra ferramenta alterou a imagem ou o som. A escrita única é a da parte alterada: em alta, o som que nenhuma ferramenta mudou é copiado se já tiver o codec de saída, e a imagem também se só mudou o som. Remover áudio num vídeo sem som não altera nada. As legendas contam sempre como edição, mesmo num vídeo sem fala.

| Caso-limite | Resultado esperado |
| --- | --- |
| Vídeo sem som | Resultado sem faixa de som |
| MP4 com som em Opus para MP4, qualidade alta | A imagem é copiada, o som é recodificado, 1 operação |
| H.264 ou VP9 com cor de 10 bits | Conta como codec diferente: a imagem é recodificada |
| Projeto misto | Cada tipo tem o seu formato; sem parte `image`, as imagens sem outras ferramentas saem como cópias iguais |
| Só a parte `video`, num projeto só com imagens | Aceite ao guardar. Se nenhuma outra ferramenta se aplicar, a execução é recusada: INSUFFICIENT_INPUTS |
| Vídeo com várias faixas de som | Usa a primeira. Se o resultado for igual ao original, ficam todas |
| Com juntar | Converte o vídeo final e os retirados |

```json
{ "procedure": "convert", "params": { "video": { "format": "webm", "quality": "medium" } } }
```

```json
{ "status": 204 }
```

### 2.6 Converter imagem (`convert`, parte `image`)

| Entrada | Tipo | Obrigatória | Valores aceites | Por omissão | Validação e erro |
| --- | --- | --- | --- | --- | --- |
| `image.format` | texto | Sim, na parte `image` | `png`, `jpeg`, `webp` | — | Outro: UNSUPPORTED_TARGET_FORMAT |

| Saída | Valor |
| --- | --- |
| Ficheiros | 1 imagem por cada imagem do projeto |
| Nome | O da imagem, com a nova extensão (`.png`, `.jpg`, `.webp`) |
| Resolução | Igual |

- **Pré-condições:** o projeto tem pelo menos uma imagem ou um vídeo. O anónimo pode usar esta parte. Num projeto sem imagens, é aceite e ignorada.
- **Quota:** não gasta operações.

| Caso-limite | Resultado esperado |
| --- | --- |
| PNG com transparência para JPEG | Fundo branco |
| Fotografia com a orientação só indicada no ficheiro (EXIF) | A imagem é rodada e a indicação sai |
| Imagem já no formato escolhido | O conteúdo fica igual. Só a extensão pode mudar: `.jpeg` passa a `.jpg` |
| Projeto misto, só com a parte `image` | Os vídeos sem outras ferramentas saem como em 2.2, sem gastar quota |
| Imagem corrompida | Falha só essa imagem: PROCESSING_FAILED |
| Imagem com mais de 16383 píxeis de lado, para WebP | O formato não a aceita. Falha só essa imagem: PROCESSING_FAILED |
| Ferramenta de IA que devolve texto antes de converter | O texto fica nos resultados e a imagem é convertida |

```json
{ "procedure": "convert", "params": { "image": { "format": "webp" } } }
```

```json
{ "status": 204 }
```

## 3. Matriz de combinações

### 3.1 Ferramentas F3 entre si e com extrair fotogramas

"Não" dá sempre INVALID_CHAIN. Completa a RN13 do UC-F3-01, igual à RN14 dos UC-F3-02 e UC-F3-03, com os casos de alvos diferentes e de ferramentas repetidas.

| Ferramentas | Permitido | Razão | Requisito |
| --- | --- | --- | --- |
| Juntar + remover áudio | sim | Antes ou depois de juntar, conforme o alvo | REQ-F3-AUDIO-002 |
| Juntar + substituir áudio | sim | Idem, com música contínua no vídeo final | REQ-F3-AUDIO-015 |
| Juntar + extrair áudio | não | Extrair é o último passo e não dá um vídeo | REQ-F3-AUDIO-021 |
| Juntar + converter | sim | Converte o vídeo final | REQ-F3-CONVERT-012 |
| Juntar + extrair fotogramas | não | Extrair fotogramas é o último passo | REQ-F3-MERGE-023 |
| Remover + substituir áudio, alvos diferentes | sim | Cada vídeo tem uma só ferramenta de áudio | REQ-F3-AUDIO-016 |
| Remover + substituir áudio, mesmo alvo | não | Anulam-se | REQ-F3-AUDIO-016 |
| Remover ou substituir + extrair áudio, alvos diferentes | sim | Idem | REQ-F3-AUDIO-016 |
| Remover ou substituir + extrair áudio, mesmo alvo | não | Uma só ferramenta de áudio por vídeo | REQ-F3-AUDIO-016 |
| Remover ou substituir áudio + converter | sim | Converter é o último passo | REQ-F3-COM-003 |
| Remover ou substituir áudio + extrair fotogramas | não | As imagens não têm som | REQ-F3-AUDIO-022 |
| Extrair áudio + converter | não | As duas são o último passo | REQ-F3-AUDIO-021 |
| Extrair áudio + extrair fotogramas | não | As duas são o último passo | REQ-F3-AUDIO-021 |
| Converter + extrair fotogramas | não | As duas são o último passo | REQ-F3-CONVERT-015 |
| Juntar + juntar | não | Uma junção por projeto | REQ-F3-COM-045 |
| Converter + converter | não | Uma conversão por projeto | REQ-F3-COM-045 |

As regras de converter valem para a ferramenta inteira, mesmo que só tenha a parte das imagens.

### 3.2 Ferramentas F3 com os efeitos da base

| Efeito da base | Juntar | Remover | Substituir | Extrair áudio | Converter | Razão | Requisito |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Brilho (`brightness`) | sim | sim | sim | sim, sem efeito | sim | Aplica-se à imagem de cada vídeo, antes | REQ-F3-COM-003 |
| Contraste (`contrast`) | sim | sim | sim | sim, sem efeito | sim | Idem | REQ-F3-COM-003 |
| Saturação (`saturation`) | sim | sim | sim | sim, sem efeito | sim | Idem | REQ-F3-COM-003 |
| Binarização (`binarization`) | sim | sim | sim | sim, sem efeito | sim | Idem | REQ-F3-COM-003 |
| Rodar (`rotate`) | sim | sim | sim | sim, sem efeito | sim | Idem; no primeiro vídeo muda a resolução do vídeo final | REQ-F3-MERGE-008 |
| Redimensionar (`resize`) | sim | sim | sim | sim, sem efeito | sim | Idem | REQ-F3-MERGE-008 |
| Recortar a imagem (`cut`) | sim | sim | sim | sim, sem efeito | sim | Idem | REQ-F3-MERGE-008 |
| Borda (`border`) | sim | sim | sim | sim, sem efeito | sim | Idem | REQ-F3-MERGE-008 |
| Recorte temporal (`trim`) | sim | sim | sim | sim | sim | Muda a duração antes de juntar ou extrair | REQ-F3-MERGE-013, REQ-F3-AUDIO-018 |
| Velocidade (`speed`) | sim | sim | sim | sim | sim | Idem | REQ-F3-MERGE-013, REQ-F3-AUDIO-018 |
| Legendas (`subtitles`) | sim | sim | sim | sim, sem efeito | sim | Usam o som original e ficam na imagem | REQ-F3-COM-003 |

"Sem efeito" quer dizer que não muda o M4A e não conta para a quota (REQ-F3-AUDIO-023).

A marca de água e as ferramentas de IA só existem para imagens: a base recusa-as em projetos com vídeos. Num projeto só de imagens, combinam com converter (REQ-F3-CONVERT-019).

## 4. Quota: exemplos

Todos com um utilizador Free com 5 operações. As regras estão em REQ-F3-COM-005 (uma por ferramenta e por vídeo), REQ-F3-MERGE-021 (juntar conta 1) e REQ-F3-CONVERT-018 (converter é grátis só se o resultado for igual ao original).

| Caso | Cálculo | Débito | Devolução | Fica com |
| --- | --- | --- | --- | --- |
| E1. 3 vídeos, brilho, juntar, substituir o áudio do vídeo final | 3 × 1 + 1 + 1 | 5 | 0 | 0 |
| E2. 6 vídeos, só juntar | 1 | 1 | 0 | 4 |
| E3. 2 vídeos, brilho, juntar, converter para WebM | 2 + 1 + 1 | 4 | 0 | 1 |
| E4. 2 vídeos, brilho, juntar, converter para MP4 alta | 2 + 1 + 1; o vídeo final nunca é igual a um original | 4 | 0 | 1 |
| E5. V1 MP4 (H.264/AAC) e V2 WebM, sem efeitos, converter para MP4 alta | 0 + 1; V1 fica igual ao original | 1 | 0 | 4 |
| E6. O mesmo, com qualidade média | 1 + 1 | 2 | 0 | 3 |
| E7. V1 com som e V2 sem som, remover áudio | 1 + 0 | 1 | 0 | 4 |
| E8. 1 vídeo com brilho, recorte temporal e extrair áudio | 0 + 1 + 1 | 2 | 0 | 3 |
| E9. 3 vídeos com brilho, juntar V1 e V2; V2 **falha** | 3 + 1; devolve brilho de V1 e V2 e juntar | 4 | 3 | 4 |
| E10. 2 vídeos para WebM; um **falha** | 2; devolve 1 | 2 | 1 | 4 |
| E11. V1 com som e V2 sem som, extrair áudio | 1 + 1; V2 falha e devolve 1 | 2 | 1 | 4 |
| E12. 2 vídeos com brilho e juntar; **cancelada** | 2 + 1; devolve tudo | 3 | 3 | 5 |
| E13. A mesma, cancelada **depois de terminar** | 2 + 1; não devolve | 3 | 0 | 2 |
| E14. 3 vídeos para WebM; **expira** com 2 prontos | 3; devolve o que falta | 3 | 1 | 3 |
| E15. 2 vídeos com brilho e juntar; expira durante a junção | 2 + 1; não há vídeo final | 3 | 3 | 5 |
| E16. 2 imagens com remover fundo (IA); uma falha | 2; repetir é grátis | 2 | 0 | 3 |
| E17. 1 vídeo MP4 com brilho, converter para MP4 alta | 1 + 1; o vídeo foi editado | 2 | 0 | 3 |
| E18. 6 vídeos com brilho | 6 é mais do que 5: QUOTA_EXCEEDED | 0 | 0 | 5 |
| E19. 2 vídeos com brilho, juntar, substituir o áudio do vídeo final e converter para WebM; a junção **falha** | 2 + 1 + 1 + 1; devolve tudo | 5 | 5 | 5 |
| E20. 1 vídeo MP4 sem fala, com legendas, converter para MP4 alta | 1 + 1; as legendas contam como edição | 2 | 0 | 3 |
| E21. 3 vídeos com brilho, juntar V1 e V2; os três ficam prontos e a execução **expira** durante a junção | 3 + 1; devolve brilho de V1 e V2 e juntar; V3 fica e é pago | 4 | 3 | 4 |
| E22. 2 vídeos com brilho; os dois ficam prontos, mas os resultados **não se conseguem guardar** | 2; devolve tudo (T18) | 2 | 2 | 5 |

- Premium: os cálculos são iguais, mas não há débito nem devolução.
- A devolução vai para quem iniciou a execução e para o dia do débito, mesmo que o cancelamento seja depois das 00:00 UTC.
- Devolve-se o que ficou registado na execução como debitado. Por isso, mudar de perfil a meio não altera a devolução, e cancelar antes do débito não devolve nada nem debita depois.
- Com a junção por acabar (falha ou expiração), devolve-se tudo o que servia o vídeo final: os efeitos de todos os vídeos da lista, mesmo os já prontos, a junção, o áudio do vídeo final e a sua conversão. Os ficheiros fora da lista já prontos ficam e são pagos.
- Ferramentas de IA: a base guarda no projeto quantas já foram pagas (`chargedAdvancedTools`). O novo valor só é escrito no projeto no fim da execução. Num cancelamento, num arranque que falha ou numa falha ao guardar os resultados, fica o que tinha antes. Sem isso, repetir seria grátis depois da devolução.

## 5. Catálogo de erros

O servidor envia o código; o frontend tem o texto. `{...}` são valores que vêm em `details`.

### 5.1 Pedido rejeitado: nada fica debitado no fim

Só estes erros têm código HTTP: 400 pedido inválido, 403 perfil, permissão ou quota, 409 conflito de estado, 413 tamanho, 415 tipo de ficheiro, 503 arranque que falhou, 507 disco. Num arranque que falha, a execução já tinha sido criada: aparece também na consulta da última execução (L22).

| Código | Quando acontece | Texto para o utilizador | Devolve quota | Requisito | HTTP |
| --- | --- | --- | --- | --- | --- |
| PROFILE_NOT_ALLOWED | Um anónimo usa uma ferramenta de vídeo | Precisas de uma conta para editar vídeo. | não se aplica | REQ-F3-COM-001 | 403 |
| PERMISSION_DENIED | Tem acesso ao projeto, mas só de leitura. Sem partilha ou sem sessão, a resposta é o 401 da base (secção 5.3) | Não tens permissão para fazer isto neste projeto. | não se aplica | REQ-F3-COM-002, REQ-F3-AUDIO-026 | 403 |
| INVALID_CHAIN | Ferramentas que não se podem combinar | Não é possível usar "{ferramenta A}" com "{ferramenta B}". Retira uma delas. | não se aplica | REQ-F3-COM-004, REQ-F3-COM-045 | 400 |
| INVALID_PARAMETERS | Um valor não aceite numa ferramenta F3 | A configuração desta ferramenta não é válida. | não se aplica | REQ-F3-COM-044 | 400 |
| INSUFFICIENT_INPUTS | Menos de 2 vídeos para juntar, nenhum para o áudio, ou uma execução em que nenhuma ferramenta tem nada para fazer | Juntar: São precisos pelo menos 2 vídeos para usar esta ferramenta. Áudio: Esta ferramenta precisa de pelo menos um vídeo. Execução: Nenhuma ferramenta se aplica aos ficheiros deste projeto. | não se aplica | REQ-F3-MERGE-014, REQ-F3-AUDIO-031, REQ-F3-CONVERT-013 | 400 |
| LIMIT_EXCEEDED | Um limite de duração ou de tamanho foi passado | Junção: O total é {value} {unit} e o limite do teu perfil é {max} {unit}. Áudio: O ficheiro tem {value} MB e o limite do teu perfil é {max} MB. | não se aplica | REQ-F3-MERGE-015, REQ-F3-MERGE-016, REQ-F3-AUDIO-011 | 413 no tamanho, 400 na duração |
| UNSUPPORTED_AUDIO | Áudio de outro formato ou inválido | O ficheiro de áudio não é válido. Usa MP3 ou M4A. | não se aplica | REQ-F3-AUDIO-010 | 415 |
| UNSUPPORTED_TARGET_FORMAT | Formato de saída não aceite | Este formato não está disponível. Escolhe {formats}. | não se aplica | REQ-F3-CONVERT-014 | 400 |
| QUOTA_EXCEEDED | Mais operações do que as disponíveis | Esta execução precisa de {needed} operações e tens {available} disponíveis hoje. | não se aplica | REQ-F3-COM-007 | 403 |
| PROJECT_BUSY | Já há uma execução em curso | Este projeto já está a ser processado. Espera que termine ou cancela. | não se aplica | REQ-F3-COM-021 | 409 |
| RUN_FINISHED | Cancelar uma execução terminada ou a finalizar | A execução já terminou ou está a guardar os resultados. | não | REQ-F3-COM-038 | 409 |
| RUN_CANCELLED | A execução foi cancelada durante o arranque. É a resposta ao pedido de execução, não ao de cancelar | Execução cancelada. As operações foram devolvidas. | sim, tudo | REQ-F3-COM-008 | 409 |
| PRESET_TOO_SMALL | Conjunto com menos de 2 ferramentas guardáveis | Um conjunto precisa de pelo menos 2 ferramentas que se possam guardar. | não se aplica | REQ-F3-COM-032 | 400 |
| PRESET_LIMIT | Guardar um quinto conjunto | Já tens 4 conjuntos guardados. Elimina um para guardares outro. | não se aplica | REQ-F3-COM-032 | 409 |
| SOURCE_UNAVAILABLE | No arranque, um original não se consegue ler ou o áudio não se consegue copiar. Na estimativa e no pedido de execução, não se conseguem ler os dados de um vídeo carregado antes da fase 3. Na pré-visualização, o áudio não se consegue copiar | Não foi possível ler os ficheiros do projeto. Tenta novamente. | sim, tudo; na estimativa e na pré-visualização não se aplica | REQ-F3-COM-011 | 503 |
| PROCESSING_TIMEOUT | O arranque passou do prazo (L22) | O processamento parou por falta de resposta. | sim, tudo | REQ-F3-COM-011 | 503 |
| PROCESSING_INTERRUPTED | No arranque, as tarefas não se conseguem enviar para a fila, ou o `users` não responde ao débito | O processamento foi interrompido. Tenta novamente. | sim, tudo | REQ-F3-COM-011 | 503 |
| INSUFFICIENT_STORAGE | Sem espaço para a junção, antes de começar, ou disco cheio no arranque | Não há espaço suficiente para processar. Tenta mais tarde. | sim, se já debitou | REQ-F3-MERGE-026, REQ-F3-COM-011 | 507 |

### 5.2 Falha durante a execução

Estes erros chegam no evento de fim e na consulta da última execução, e não têm código HTTP. Um arranque que falha está na secção 5.1, porque o próprio pedido recebe o erro. Por isso, um arranque que falha ou é cancelado não envia `process-finished`: assim não há dois avisos. A exceção é o reinício do `projects` no arranque: a ligação cai e o ecrã lê a consulta. "Sim" quer dizer que devolve as operações do vídeo que falhou. Numa junção, devolve as de todos os vídeos da lista e as do vídeo final: juntar, o seu áudio e a sua conversão.

| Código | Quando acontece | Texto para o utilizador | Devolve quota | Requisito |
| --- | --- | --- | --- | --- |
| PROCESSING_FAILED | Falha sem causa mais precisa | Não foi possível processar o ficheiro. | sim | REQ-F3-MERGE-019, REQ-F3-COM-042 |
| NO_AUDIO_STREAM | Extrair o som de um vídeo sem som | O vídeo não tem som. | sim | REQ-F3-AUDIO-019 |
| OUTPUT_CHECK_FAILED | O ficheiro produzido está truncado ou não abre | O resultado ficou com erros e foi descartado. | sim | REQ-F3-MERGE-022, REQ-F3-AUDIO-005, REQ-F3-CONVERT-016 |
| INSUFFICIENT_STORAGE | O disco acaba durante o processamento | Não há espaço suficiente para processar. Tenta mais tarde. | sim | REQ-F3-MERGE-026 |
| PROCESSING_TIMEOUT | A execução expirou depois de arrancar (L13) | O processamento parou por falta de resposta. | sim | REQ-F3-COM-036 |
| PROCESSING_INTERRUPTED | O worker caiu nas 2 tentativas, o serviço de projetos reiniciou no arranque da execução, ou os resultados não se conseguiram guardar (L24) | O processamento foi interrompido. Tenta novamente. | sim; no arranque e ao guardar, tudo | REQ-F3-COM-011, REQ-F3-COM-027, REQ-F3-COM-036 |
| INVALID_VIDEO | Vídeo corrompido | O vídeo está corrompido ou não pode ser lido. | sim | REQ-F3-COM-016 |
| INVALID_TRIM | Recorte fora da duração, ou com o fim antes do início | O recorte não é válido para a duração deste vídeo. | sim | REQ-F3-COM-016 |
| INVALID_SPEED | Velocidade fora de 0,25 a 5 | A velocidade está fora dos valores permitidos. | sim | REQ-F3-COM-016 |
| INVALID_EXTRACTION | Extração de fotogramas inválida | Não é possível extrair essas imagens deste vídeo (máximo de 100). | sim | REQ-F3-COM-016 |
| UNSUPPORTED_EFFECT | Efeito que não existe para vídeo | Um dos efeitos não está disponível para este ficheiro. | sim | REQ-F3-COM-016 |

Exceção: uma imagem com ferramentas de IA que falha não devolve operações (REQ-F3-COM-043). Se a falha for ao guardar os resultados, devolve.

### 5.3 Erros da base sem código novo

Os erros da base que não são das ferramentas F3 ficam como estão, no estado HTTP e no texto:

| Situação | HTTP | O que o ecrã faz |
| --- | --- | --- |
| Sem sessão válida, ou projeto de outra pessoa sem partilha | 401, do `api_gateway` | Ao abrir ou recarregar a página com a sessão expirada, termina-a e cria uma sessão anónima. A meio do uso, mostra um erro com o texto do servidor, em inglês |
| Projeto inexistente | 404 nos pedidos que o alteram e nas ligações de partilha; 501 ao abrir um projeto próprio | Numa ligação de partilha: "Link de partilha inválido". Com 404, um erro com o texto do servidor. Com 501, o texto da ação |
| Erro 5xx sem código num pedido do projeto, por exemplo com um serviço em baixo | 500, 501 ou 503, só com texto | O texto da ação, em português. O do servidor não aparece, porque pode dizer nomes de serviços (REQ-F3-COM-028; muda a base) |
| Conflito de versão | 409, com `message` e `serverVersion` | Ao mudar as ferramentas, pela barra, pelos três ecrãs novos, por um conjunto, pelo assistente ou na lista (reordenar, retirar, desfazer e limpar): "Conflito de edição", e recarrega o projeto. Nos outros pedidos, como carregar ficheiros ou mudar o nome, o erro genérico da ação. Nas ferramentas, a versão é comparada antes das regras: na base, um separador antigo podia receber um erro sobre ferramentas que não via |
| Partilhar um projeto com alterações por guardar | 409, com `code: "UNSAVED_CHANGES"`, `message` e `serverVersion` | O ecrã avisa antes de fazer o pedido: "Alterações não guardadas". Não é um conflito de versão |
| Identificador mal formado no endereço, ou `share` ou `owner` que não seja um só texto válido | 400 "Invalid identifier" | O ecrã nunca os envia. Na base, faziam cair o `projects` |
| Falha inesperada no `projects`, por exemplo com a base de dados em baixo | 500 "Internal error" | O texto da ação, em português. A causa fica só no registo |
| O ZIP dos resultados não se consegue criar | 601, só com texto | "Erro no download" |
| Limite de presenças (2 editores, se o dono não for Premium) | 429, com `active` e `limit` | Ao abrir um projeto partilhado: "Limite de colaboradores atingido". Nos outros pedidos, o erro genérico da ação |

PROJECT_BUSY, RUN_FINISHED, RUN_CANCELLED, PRESET_LIMIT e UNSAVED_CHANGES também usam o 409, mas trazem `code`. O conflito de versão é o único que traz `serverVersion` sem `code`. O nome repetido ao guardar um conjunto continua a ser um 409 da base só com texto.

## 6. Mensagens e interface

### 6.1 Pedidos HTTP

| Pedido | O que mudou face à base |
| --- | --- |
| `POST /:user/:project/tool` e `PUT .../tool/:tool` | Aceitam as ferramentas F3, ordenam e validam. O ecrã de áudio guarda por `reorder`, com a lista toda, para trocar as ferramentas do mesmo alvo num só passo. Os erros têm código |
| `POST /:user/:project/dirty` | Guarda só a marca de alterações por guardar. Já não exige `X-Project-Version` nem sobe a versão. Na base, abrir um projeto noutro separador fazia falhar o Aplicar dos que já estavam abertos. A partilha continua a recusar um projeto com alterações por guardar |
| `POST /:user/:project/audio` | Novo, também no `api_gateway`. Carrega o áudio de substituição e responde 201 (secção 2.3). Não leva `X-Project-Version` nem muda a versão, porque o projeto só muda quando a ferramenta é guardada. Não há pedido para o ler: `GET /:user/:project` traz só o nome e a duração dos que estão em uso (`audios`), para o ecrã |
| `POST /:user/:project/process/estimate` | Novo, também no `api_gateway`. Estimativa, sem debitar nem guardar nada (abaixo) |
| `GET /:user/:project/process/run` | Novo, também no `api_gateway`. Devolve a última execução (abaixo). `GET .../process` já existe na base e continua a descarregar o ZIP |
| `POST /:user/:project/video` | Guarda também a rotação (`rotation`), o formato de cor (`pix_fmt`) e a marca do ficheiro (`major_brand`). Num vídeo carregado antes, leem-se quando forem precisos |
| `POST /:user/:project/process` | Os erros têm código; a resposta aceite (201) só chega depois de as tarefas estarem enviadas e inclui `runId`. As respostas de um arranque que falha ou é cancelado estão no L22. O atalho da base, que não executa quando nada mudou, só vale com três condições juntas: a execução custa 0 operações, a última ficou Concluída sem falhas, e as ferramentas e os ficheiros são os mesmos. Nesse caso responde 201 com `completed: true` e sem `runId`. Em todos os outros casos volta a processar |
| `DELETE /:user/:project/process` | Já não exige `X-Project-Version`: cancelar não depende da versão nem a muda, e assim funciona também durante o arranque. Qualquer pessoa com permissão de edição pode cancelar. Devolve tudo a quem pagou e deixa `chargedAdvancedTools` como estava antes da execução; RUN_FINISHED se já terminou ou está a finalizar |
| `POST /:user/:project/clear` | Limpar o projeto cancela a execução que ainda não está a finalizar e apaga também o áudio de substituição. Se ela estiver a finalizar, termina e publica os seus resultados (RC6) |
| `POST /:user/:project/preview/:img` | Já existia. Num vídeo, inclui agora o áudio desse vídeo e ignora juntar, o áudio do vídeo final e converter. Com extrair áudio, mostra o vídeo com o som original, depois do recorte e da velocidade. Não cria execução, não debita e pode ser pedida durante uma execução. O resultado chega no evento `preview-ready` e um erro no `preview-error`, com código, como na base |
| `POST /:user/:project/reorder` | Tem dois usos, que se distinguem pelo corpo. Uma lista de ferramentas, como na base, é reordenar as do próprio projeto: o recorte e a velocidade mantêm-se. O assistente de IA da base usa esta forma para trocar todas as ferramentas pela sua sugestão: as ferramentas F3 que não vierem na lista saem do projeto e o seu áudio é apagado. `{ "source": "preset", "tools": [...] }` é aplicar um conjunto: ignora o recorte e a velocidade com `imgId` e devolve os seus nomes em `omitted` (RC3), com `applied`, que é falso se não sobrar nenhuma ferramenta; nesse caso o projeto fica como estava. Nos dois casos valida tudo antes de mudar |
| `DELETE /:user/:project/img/:img` e `DELETE .../tool/:tool` | Se uma ferramenta de áudio ficar sem alvo, a resposta inclui `removedTools`, uma lista com `procedure`, `reason` (`VIDEO_DELETED`, `NO_VIDEOS` ou `NO_FINAL_VIDEO`) e, no primeiro motivo, `name`, o nome do vídeo. Só o vê quem fez a alteração. O `api_gateway`, que na base respondia sempre 204 sem conteúdo, responde 200 com o corpo quando há `removedTools` |
| `DELETE /:user/:project` | Cancela a execução e apaga o áudio de substituição e a pasta da execução. Se ela estiver a finalizar, já não se cancela, mas os resultados que está a guardar também são apagados. As cópias MP4 dos resultados MOV saem. Os originais e os resultados que a base deixa no armazenamento continuam lá: é uma limitação da base |
| `GET /:user/:project/process/url` | Cada MOV traz também `player_url`, a cópia para o leitor. Um M4A tem o tipo `audio`; na base só havia imagem, vídeo e texto. O mesmo tipo e o `player_url` valem nos resultados de um projeto partilhado (`GET /share/:shareId/project`) e no ecrã, que mostra um leitor de som |
| `POST` e `PATCH /users/:user/presets` | Tiram as referências a vídeos e as ferramentas que dependem de um ficheiro do projeto (RC1 e RC2); a resposta inclui `omitted`, com os nomes das que ficaram de fora por dependerem de um ficheiro, `conflicting`, com as duas de áudio que passariam a chocar, e `widened`, com as que passaram a ser de todos os vídeos. O quinto conjunto dá PRESET_LIMIT |
| `GET /users/:user/process/:n` | Só entre serviços; é o pedido com que a base já debitava. Leva agora `runId` |
| `POST /users/:user/process/refund/:n` | Só entre serviços. Leva agora `runId` |
| `DELETE /users/:user` | Apagar a conta apaga mesmo os projetos. Na base, o `users` chamava `https://projects:10002/projects/<id>`, que não existe; agora chama `https://projects:9001/<id>`. Cada projeto segue as regras de apagar um projeto: cancela a execução e apaga a pasta e o áudio de substituição (REQ-F3-AUDIO-028) |

**Débito e devolução.** São identificados pela execução: cada uma tem no máximo um débito e uma devolução. Repetir um pedido com o mesmo `runId` dá a mesma resposta e não muda a quota outra vez.

- O `users` guarda, no dia do débito (UTC), o que cada execução debitou e devolveu. A devolução vai para esse dia; na base ia para o dia em que era pedida.
- Débito aceite: 200 com `{ "charged": 3, "day": "2026-12-27" }`. Débito recusado: 403 com QUOTA_EXCEEDED e, em `details`, `needed` e `available`.
- Devolução: 200 com `{ "refunded": 1 }`. Nunca passa do que foi debitado.
- Uma devolução de uma execução ainda sem débito deixa-a fechada: um débito que chegue depois responde `charged: 0`. É o caso de cancelar com o débito a caminho.
- Uma devolução que falha, ou que fica sem resposta, fica pendente no registo da execução (`refundPending`). O `projects` repete-a de minuto a minuto e também quando arranca, sempre com o mesmo `runId`. Se a conta já não existir, deixa de a repetir.
- Em Premium, `charged` e `refunded` são 0.

**Falhas passageiras.** De minuto a minuto, o `projects` retoma também as execuções a finalizar que ninguém está a guardar e fecha, com PROCESSING_INTERRUPTED e devolução, as que ficaram a iniciar para lá do prazo do arranque (L22) sem um pedido à espera. Resultados já publicados não voltam a ser guardados. Uma resposta da `project_queue` só sai da fila depois de tratada: com o MongoDB ou o RabbitMQ em baixo, é repetida até resultar; uma mensagem que falha por si, 3 vezes, é descartada e fica no registo.

**Estimativa.** Pode levar `tools`, com a configuração ainda por guardar; sem ela, usa a do projeto. Valida como a execução e dá os mesmos erros, exceto os da quota e do disco. Com `tools` vazio, devolve 0 operações e os limites, em vez do erro da base: é assim que os ecrãs sabem os limites antes de haver uma ferramenta. `mode` refere-se à imagem: `unchanged` (sem alteração), `copy` (cópia, mesmo que o som seja recodificado) ou `reencode` (recodificação).

Exemplo: converter para MP4 alta. V1 é um MP4 sem efeitos. V2 é um MP4 1920×1080 de 60 s e 45 MiB, com som, recortado para 30 s: 1 operação do recorte e 1 da conversão.

```json
{ "operations": 2,
  "limits": { "durationS": 60, "sizeMB": 100, "audioMB": 50 },
  "videos": [
  { "imgId": "id_v1", "mode": "unchanged", "estimatedBytes": 4059755 },
  { "imgId": "id_v2", "mode": "reencode", "estimatedBytes": 43187328 } ] }
```

`limits` são os limites em vigor do perfil de quem pede (L4, L5 e L8). `operations` e `limits` vêm sempre. Sem conversão de vídeos, `videos` não vem. É o caso de extrair áudio e dos projetos só com imagens.

Com juntar, os vídeos da lista dão lugar a uma só entrada em `videos`, com `"imgId": null`, que é o vídeo final. A resposta traz também a duração total, em segundos, o tamanho total dos originais e os ajustes de cada vídeo da lista que muda, calculados pelo `projects`. Em cada um só vêm os campos do que muda; `bars` acompanha `resolution`. Só há silêncio a acrescentar se algum vídeo da lista tiver som. Se um limite for passado, o erro LIMIT_EXCEEDED já traz o total e o máximo.

Exemplo: juntar V1 (20 s, 1920×1080 a 30 fps, com som) e V2 (10 s, 1080×1920 a 25 fps, sem som), sem converter:

```json
{ "operations": 1,
  "limits": { "durationS": 60, "sizeMB": 100, "audioMB": 50 },
  "totalDuration": 30, "totalBytes": 18874368,
  "adjustments": [
    { "imgId": "id_v2", "resolution": "1920x1080", "bars": true, "fps": 30, "silence": true } ] }
```

**Última execução.** Pode ler quem tem acesso ao projeto; o aviso só é mostrado a quem a iniciou (RC11), por isso `startedByMe` diz se foi quem pergunta. Se ainda não houve execuções, `runId` vem a `null`.

```json
{ "runId": "id_run", "status": "completed_with_failures", "stage": null, "percent": 100, "refunded": 1,
  "failed": [{ "imgId": "id_v2", "name": "festa.mov", "code": "INVALID_VIDEO" }], "startedByMe": true }
```

| `status` | Estado |
| --- | --- |
| `starting` | A iniciar |
| `processing` | A processar |
| `merging` | A juntar |
| `finalizing` | A finalizar |
| `completed` | Concluída |
| `completed_with_failures` | Concluída com falhas |
| `failed` | Falhada |
| `cancelled` | Cancelada |

`stage` é `effects`, `merge` ou `null`. `percent` vem das respostas das tarefas e do último sinal de atividade, por isso pode ter até 1 min de atraso. Um separador que recebe PROJECT_BUSY lê logo a última execução e, se foi iniciada pela mesma conta, acompanha-a até ao fim, sem mostrar o erro. Enquanto a execução está em curso, o ecrã de quem a iniciou repete a consulta de 5 em 5 s, para não depender só dos eventos, e junta-lhe a percentagem de cada vídeo que recebe do worker. Enquanto não conhecer nenhuma percentagem, por exemplo logo depois de recarregar, mostra só o estado, com o texto "A processar…", sem número. `imgId` e `name` são `null` quando a falha não é de um ficheiro, por exemplo no arranque, ao guardar os resultados ou numa junção sem vídeo culpado.

### 6.2 Mensagens entre serviços

| Mensagem | De → para | Fila | Campos novos ou alterados |
| --- | --- | --- | --- |
| Efeitos de um vídeo | `projects` → `video_tool` | `video_queue` | `runId`, `jobId`, `progress`; `tools` só com os efeitos deste vídeo; `audio`; `output` com o formato, a qualidade, se pode copiar e se é intermédio |
| Junção | `projects` → `video_tool` | `video_queue` | `runId`, `jobId`, `progress`, `mode: "merge"`, `inputs` (vídeo e ficheiro, por ordem), `audio`, `output` |
| Conversão de uma imagem | `projects` → `convert_tool` | `convert_queue` (nova) | O formato habitual das ferramentas de imagem, com `format`. Procura o sinal de cancelamento antes de começar e, se o encontrar, responde `cancelled` |
| Pré-visualização de um vídeo | `projects` → `video_tool` | `video_queue` | `mode: "effects"`, `preview: true`, `progress` e `audio`. Leva `previewId` em vez de `runId`. Não envia sinal de atividade |
| Resposta do worker | `video_tool` → `projects` | `project_queue` | `runId`, `jobId`; `output.playerURI` no MOV; códigos novos; num erro, `error.imgId` com o vídeo culpado, também na junção, ou `null` se não houver um. `status` tem também `cancelled`: a tarefa foi interrompida ou descartada na fila |
| Sinal de atividade | `video_tool` → `projects` | `project_queue` | Novo: `type: "activity"`, `runId`, `jobId`, `attempt`, `stage`, `percent`. Sai no início de cada tentativa e, com o progresso, no máximo 1 por minuto |
| Erro de uma ferramenta de imagem | ferramenta → `projects` | `project_queue` | Mesmos campos. Foi corrigido `Tools/utils/tool_msg.py`, que na base falhava ao enviar um erro. Um pedido que a ferramenta não consegue ler, por exemplo sem um parâmetro, também recebe este erro e a ferramenta continua a trabalhar |
| Progresso | `video_tool` → `ws_gateway` | `ws_queue` | `runId`, `stage` (`effects` ou `merge`). Só serve para o ecrã |
| Progresso de uma imagem | `projects` → `ws_gateway` | `ws_queue` | O `process-update` da base, agora com `projectId`, `runId` e `percent`. Serve só para o progresso e não indica o fim |
| Erro durante uma execução | — | — | O `process-error` da base já não sai. As falhas vão todas no `process-finished` (RC7) |
| Fim da execução | `projects` → `ws_gateway` | `ws_queue` | Nova: evento `process-finished`, a única indicação do fim |

Os exemplos são mensagens reais, copiadas da fila a 2026-12-29. `…` abrevia a pasta da execução, `./images/users/<dono>/projects/<projeto>/runs/<runId>`. Os ficheiros produzidos ficam em `out/<imgId>/<passo>/<nome>`, e o vídeo final em `out/final/<nome>`. O `jobId`, que é também o `messageId`, é `<runId>-<imgId>-<passo>` ou, na junção, `<runId>-final`. O passo é o número da ferramenta na cadeia de uma imagem; um vídeo tem um só, o 0.

Efeitos de um vídeo, com áudio substituído e intermédio para a junção:

```json
{
  "messageId": "6b33d77ef501adde2ddf080c-6b33d77df501adde2ddf0746-0",
  "timestamp": "2026-12-29T15:53:34.154Z",
  "procedure": "video",
  "parameters": {
    "mode": "effects",
    "runId": "6b33d77ef501adde2ddf080c",
    "jobId": "6b33d77ef501adde2ddf080c-6b33d77df501adde2ddf0746-0",
    "imgId": "6b33d77df501adde2ddf0746",
    "input": "…/src/6b33d77df501adde2ddf0746/b.mp4",
    "tools": [{ "procedure": "brightness", "params": { "brightness": 1.3 } }],
    "audio": { "mode": "replace", "uri": "…/src/audio/6b33d77df501adde2ddf0771" },
    "preview": false,
    "output": { "format": "mp4", "intermediate": true, "allowCopy": true, "uri": "…/out/6b33d77df501adde2ddf0746/0/b.mp4" },
    "progress": { "user": "6b33d77d103a9aaaa938e54d", "projectId": "6b33d77df501adde2ddf0739", "imgId": "6b33d77df501adde2ddf0746" }
  }
}
```

`audio.mode` é `remove`, `replace` ou `extract`; só `replace` leva `uri`. Sem ferramenta de áudio, `audio` não aparece. Num resultado que não é intermédio, `output` leva `quality` em vez de `intermediate`. Ao extrair, `format` é `m4a` e não há `quality`.

**Copiar ou recodificar.** `output.allowCopy` é decidido pelo `projects` e vem sempre. O worker só copia uma faixa, de imagem ou de som, com três condições juntas: `allowCopy` é verdadeiro, nada alterou essa faixa e ela já tem o codec de saída (na imagem, H.264 só de 8 bits). Uma imagem que comece mais de 0,1 s depois do início do ficheiro também é recodificada, porque tem de ser preenchida desde 0. Se a imagem e o som forem copiados e o formato não mudar, o ficheiro fica igual ao original.

| Caso | `allowCopy` |
| --- | --- |
| Com ferramentas F3, sem converter vídeos: resultado ou M4A | verdadeiro |
| Intermédio para a junção, com ou sem conversão | verdadeiro |
| Converter com qualidade alta | verdadeiro |
| Converter com qualidade média ou baixa | falso |
| Junção | falso |
| Pré-visualização, e execuções sem ferramentas F3 | falso, para o resultado ser o da base |

Ao converter vídeos, `output` leva também `convert: true`, no vídeo que é convertido. Diz ao worker que o MP4 médio é uma conversão e não o resultado da base: os passos anteriores ficam quase sem perda (DA-04). No MOV, a resposta traz `output.playerURI`.

**Nomes que mudaram nas mensagens do vídeo.** O `projects` e o `video_tool` têm de ser atualizados ao mesmo tempo.

| Na base | Agora |
| --- | --- |
| `inputImageURI` | `input`; na junção, `inputs` |
| `outputImageURI` | `output.uri` |
| `tools`, `preview` | iguais |
| `progress` (`user`, `projectId`, `imgId`) | igual. `user` é quem iniciou a execução; sem ele, o worker não envia progresso. Na junção, `imgId` é `null` |

Na pré-visualização, os ficheiros ficam em `…/preview/<previewId>/`, fora da pasta de qualquer execução. O áudio de substituição é copiado para lá antes de enviar a mensagem. A pasta é apagada depois de o worker responder e de o `projects` guardar o resultado. Se o áudio não se conseguir copiar, o pedido recebe 503 com SOURCE_UNAVAILABLE.

Junção:

```json
{
  "messageId": "6b33d77ef501adde2ddf080c-final",
  "timestamp": "2026-12-29T15:53:43.351Z",
  "procedure": "video",
  "parameters": {
    "mode": "merge",
    "runId": "6b33d77ef501adde2ddf080c",
    "jobId": "6b33d77ef501adde2ddf080c-final",
    "inputs": [
      { "imgId": "6b33d77df501adde2ddf075c", "uri": "…/out/6b33d77df501adde2ddf075c/0/a.mp4" },
      { "imgId": "6b33d77df501adde2ddf0746", "uri": "…/out/6b33d77df501adde2ddf0746/0/b.mp4" }
    ],
    "output": { "format": "mp4", "quality": "medium", "allowCopy": false, "uri": "…/out/final/e2e-final.mp4" },
    "progress": { "user": "6b33d77d103a9aaaa938e54d", "projectId": "6b33d77df501adde2ddf0739", "imgId": null }
  }
}
```

Com uma ferramenta de áudio no vídeo final, leva também `audio`, com a mesma forma.

**Tarefas interrompidas.** Todas as tarefas respondem. Uma tarefa parada pelo sinal de cancelamento, ou descartada quando sai da fila, responde com `status: "cancelled"`, sem `error`. Uma tarefa cuja pasta já não existe conta como cancelada. Não é uma falha: não entra no aviso nem na quota. A pasta da execução é apagada com a última resposta.

```json
{ "messageId": "video-35ac5349-b008-4ccc-8c4e-45b8f81d97e9",
  "correlationId": "6b33d7cff501adde2ddf0e48-6b33d7cff501adde2ddf0e14-0",
  "timestamp": "2026-12-29T15:54:58.100107+00:00", "status": "cancelled",
  "runId": "6b33d7cff501adde2ddf0e48", "jobId": "6b33d7cff501adde2ddf0e48-6b33d7cff501adde2ddf0e14-0",
  "metadata": { "processingTime": 2521.067, "microservice": "picturas-video-tool-ms" } }
```

Fim da execução:

```json
{ "type": "process-finished", "user": "6b33d7cd103a9aaaa938e5ac", "projectId": "6b33d7d4f501adde2ddf0f1a",
  "runId": "6b33d7d4f501adde2ddf0f7d", "status": "completed_with_failures", "refunded": 1,
  "failed": [{ "imgId": "6b33d7d4f501adde2ddf0f27", "name": "x.mp4", "code": "NO_AUDIO_STREAM" }] }
```

`user` é quem iniciou a execução: só essa pessoa recebe o evento (RC11). `status` é um dos quatro estados finais da secção 6.1 e `refunded` é o número de operações devolvidas. Num cancelamento, `failed` vem vazio. Os outros campos são os da consulta da última execução.

O worker da base envia códigos numéricos. O `projects` traduz-os: 2000 e 2001 PROCESSING_FAILED, 2002 UNSUPPORTED_EFFECT, 2003 INVALID_TRIM, 2004 INVALID_VIDEO, 2005 INVALID_SPEED. São novos: 2006 INVALID_EXTRACTION, 2007 NO_AUDIO_STREAM, 2008 OUTPUT_CHECK_FAILED, 2009 INSUFFICIENT_STORAGE, 2010 PROCESSING_INTERRUPTED. O 2010 é enviado pelo worker que recebe a mesma tarefa pela terceira vez: as 2 tentativas já se gastaram (L12) e ele não a processa.

**Progresso.** Vale uma parte cada tarefa de vídeo enviada, cada imagem com ferramentas e a junção. Um ficheiro que não precisa de tarefa não conta. Com 3 vídeos com brilho e juntar há 4 partes de 25%; se um deles não tiver efeitos nem áudio próprio, passa diretamente à junção e há 3 partes. Os 100% só aparecem com o evento de fim (REQ-F3-COM-017). Numa segunda tentativa o vídeo recomeça do zero, mas o ecrã mantém o maior valor já mostrado. Quem abre ou recarrega a página lê o estado na consulta da última execução.

### 6.3 Ecrãs

Esboços: mostram o conteúdo, não o aspeto final. As três ferramentas aparecem na barra de ferramentas. Juntar e gerir áudio só aparecem em projetos com vídeos.

**Juntar vídeos.** Lista com todos os vídeos, ordem com botões (também com o teclado), ajustes por vídeo e totais face aos limites. Os três vêm do pedido de estimativa (secção 6.1). Os ajustes usam a resolução que se vê: um vídeo gravado ao alto com rotação no ficheiro aparece como 1080×1920.

![Ecrã juntar](diagramas/ecra-juntar.svg)

**Gerir áudio.** O modo, o alvo e, só ao substituir, o ficheiro. Indica os vídeos sem som. O limite do ficheiro vem do pedido de estimativa.

![Ecrã gerir áudio](diagramas/ecra-audio.svg)

**Converter formato.** As predefinições só preenchem os campos. A tabela diz o que acontece a cada vídeo. O aviso aparece em cada vídeo que já está no formato escolhido e cuja conversão conta 1 operação (REQ-F3-CONVERT-005). O esboço mostra a predefinição Web já escolhida; sem predefinição, a qualidade começa em alta. O formato dos vídeos também pode ficar em "Não converter", para converter só as imagens; com as duas partes assim, não há nada para guardar.

![Ecrã converter](diagramas/ecra-converter.svg)

**Execução.** Confirmação com o número de operações, progresso e um só aviso de falhas no fim. Quem recarrega a página volta a vê-lo até o fechar ou até haver outra execução. O browser guarda o `runId` do último aviso fechado; noutro browser, pode voltar a aparecer.

![Ecrãs da execução](diagramas/ecra-execucao.svg)

**Outros avisos**

| Situação | O que o utilizador vê |
| --- | --- |
| Guardar um conjunto com ferramentas que dependem de um ficheiro do projeto | "Conjunto guardado sem Substituir áudio e Recorte temporal, porque dependem de ficheiros deste projeto." |
| O mesmo, com uma só ferramenta | "Conjunto guardado sem Recorte temporal, porque depende de ficheiros deste projeto." |
| Guardar um conjunto com duas ferramentas de áudio que passariam a chocar | "Conjunto guardado sem Remover áudio e Extrair áudio, porque não podem aplicar-se as duas a todos os vídeos." |
| Guardar um conjunto com uma ferramenta de um só vídeo | "No conjunto, Remover áudio passa a aplicar-se a todos os vídeos." |
| Aplicar um conjunto antigo ou partilhado com um recorte ou uma velocidade de um vídeo | "Conjunto aplicado sem Recorte temporal, porque depende de um ficheiro de outro projeto." |
| O mesmo, sem sobrar nenhuma ferramenta | "O conjunto não foi aplicado, porque todas as ferramentas dependem de ficheiros de outro projeto." |
| Aplicar um conjunto que o projeto não aceita | O texto do erro; as ferramentas ficam como estavam |
| Alterar ferramentas numa execução que ainda não está a finalizar | "Este projeto está a ser processado. Se continuares, a execução é cancelada e as operações são devolvidas." |
| O vídeo a que a ferramenta de áudio se aplicava foi eliminado | "Remover áudio foi retirada, porque o vídeo {nome} já não existe." |
| O projeto ficou sem vídeos e havia uma ferramenta de áudio | "Remover áudio foi retirada, porque o projeto já não tem vídeos." |
| Alterar ferramentas ou ficheiros quando a execução já está a finalizar | "A execução está a guardar os resultados. A alteração conta para a próxima." |
| Juntar foi retirada e havia uma ferramenta de áudio no vídeo final | "Substituir áudio foi retirada, porque o projeto já não tem vídeo final." |
| Converter um vídeo que já está no formato escolhido, quando conta 1 operação | "Este vídeo já está neste formato. A conversão conta 1 operação." |
| Confirmar uma execução sem operações a pagar, como a de ferramentas simples só com imagens | "Esta execução não gasta operações." Em Premium não aparecem as operações disponíveis |
| Execução cancelada | "Execução cancelada. As operações foram devolvidas." |

### 6.4 Registo da execução (`runs`)

Um documento por execução, no MongoDB do `projects` (DA-02).

| Campo | O que guarda |
| --- | --- |
| `_id` | O `runId` |
| `projectId`, `ownerId` | O projeto e o seu dono |
| `startedBy` | Quem iniciou, pagou e recebe o aviso |
| `status`, `open` | O estado (secção 6.1). `open` é verdadeiro até ao estado final |
| `tools` | Cópia das ferramentas no momento do pedido |
| `files` | Por ficheiro: `imgId`, `name`, `inList`, `jobId` (`null` se não precisar de tarefa), operações debitadas, se está pronto, falhou ou falta, e o código do erro |
| `final` | O mesmo para o vídeo final, com a ordem da lista (`order`), o vídeo culpado se a junção falhar (`imgId`) e se a tarefa já chegou à fila (`sent`); `null` sem juntar. Se o serviço parar antes de a enviar, volta a enviá-la, com o mesmo `jobId` |
| `needed`, `charged`, `chargeDay` | Operações de que a execução precisa, operações debitadas e dia do débito |
| `refunded`, `refundOps`, `refundPending` | Operações devolvidas, operações a pedir ao `users` na devolução, e se ela ainda está por confirmar |
| `hasFolder` | Se a pasta da execução ainda existe, para ser apagada no arranque seguinte |
| `token` | Liga a execução aos seus resultados. É o número da execução no projeto (`activeToken`), que a base já usava. Só é atribuído depois de o pedido ser aceite: um pedido recusado, por PROJECT_BUSY ou por versão, não muda nada no projeto |
| `chargedAdvancedTools` | Quantas ferramentas de IA ficam pagas com esta execução. Só passa para o projeto se ela não for cancelada nem falhar no arranque ou ao guardar |
| `percent`, `stage` | O último progresso conhecido |
| `error` | O código, quando a falha é do arranque ou ao guardar os resultados |
| `startedAt`, `processingStartedAt`, `lastActivityAt`, `endedAt` | Início, início do processamento (o primeiro sinal de atividade), última atividade (L13) e fim |

Um índice único em `projectId`, só para os documentos com `open` verdadeiro, impede duas execuções em curso no mesmo projeto.
