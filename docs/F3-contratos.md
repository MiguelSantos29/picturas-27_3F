# F3 — Contratos das ferramentas

Limites, entradas, saídas, combinações, quota, erros e mensagens das três ferramentas da fase 3. Este ficheiro é o único sítio com os valores: os outros apontam para aqui. Os termos estão no glossário de [F3-modelos.md](F3-modelos.md).

Tudo o que está marcado como *novo* ou *proposta* está por implementar. Nenhum valor foi medido, salvo indicação em contrário.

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
| L14 | Tempo máximo de uma tarefa até ser confirmada | 3 h (10 800 000 ms) | igual | `consumer_timeout` em `rabbitMQ/rabbitmq.conf` | PROCESSING_INTERRUPTED | Alterado: por omissão são 30 min | REQ-F3-COM-046 |
| L15 | Espaço em disco livre para juntar | fórmula abaixo | igual | `MERGE_DISK_BITS_PER_PIXEL` (1), `MERGE_DISK_MARGIN_MB` (100) | INSUFFICIENT_STORAGE | Novo | REQ-F3-MERGE-026 |
| L16 | Workers de vídeo | 1 | igual | `VIDEO_WORKERS` | — | Novo | REQ-F3-COM-048 |
| L17 | Duração da pré-visualização | 3 s | 3 s | `VIDEO_PREVIEW_SECONDS` | — | Base | REQ-F3-COM-020 |
| L18 | Fator de velocidade | 0,25 a 5 | igual | fixo em `Tools/video/video_processor.py` | INVALID_SPEED | Base | REQ-F3-COM-016 |
| L19 | Fotogramas extraídos por vídeo | 1 a 100 | igual | fixo em `Tools/video/frame_extraction.py` | INVALID_EXTRACTION | Base | REQ-F3-COM-016 |
| L20 | Conjuntos de ferramentas por utilizador, e ferramentas por conjunto | 4 conjuntos, mínimo de 2 ferramentas | igual | fixo em `users/routes/presets.js` | PRESET_TOO_SMALL (mínimo) | Base; o código de erro é novo | REQ-F3-COM-032 |
| L21 | Validade das ligações temporárias aos ficheiros | 60 min | igual | fixo em `imageStorageService` | — | Base | REQ-F3-AUDIO-026 |

O anónimo não pode carregar vídeos, não tem operações e só usa a conversão de imagens.

O número L9 foi retirado e não se volta a usar.

**L3.** O limite compara o lado maior e o lado menor, como na base. Por isso não depende da orientação: um Free pode carregar 1920×1080, 1080×1920 e 1920×1080 com rotação de 90°. Em tudo o resto, a resolução de um vídeo é a que se vê, já com a rotação (REQ-F3-COM-051).

**L4.** A duração conta depois do recorte e da velocidade. A soma tem uma tolerância de 0,1 s: 60,1 s é aceite, 60,2 s não.

**L13 e L14.** O prazo de uma execução (360 min) é maior do que o de uma tarefa (180 min), para a execução não expirar com uma tarefa ainda válida. O prazo conta desde o último sinal de atividade. Um vídeo à espera na fila não dá sinal, por isso com muita fila uma execução pode expirar sem ter começado. Os valores devem ser revistos com medições.

**L15.** Espaço estimado, em bytes:

```
1,5 × soma de (duração × largura × altura × fps) × 1 bit ÷ 8 + 100 MiB
```

Cada parcela usa o vídeo depois dos seus efeitos. O fator 1,5 junta os intermédios quase sem perda e o resultado. O valor de 1 bit por píxel é uma proposta (a confirmar por medição).

| Exemplo | Cálculo | Espaço |
| --- | --- | --- |
| 2 vídeos de 10 s 1280×720 a 30 fps | 1,5 × 552 960 000 ÷ 8 = 98,9 MiB, mais 100 | 198,9 MiB |
| 60 s no total 1920×1080 a 30 fps | 1,5 × 3 732 480 000 ÷ 8 = 667,4 MiB, mais 100 | 767,4 MiB |

### 1.1 Valores de qualidade

Um valor por formato e por nível (REQ-F3-CONVERT-003, REQ-F3-CONVERT-027). A média do MP4 é a compressão atual da base, lida em `Tools/video/video_processor.py`. Os outros valores são propostas (a confirmar por medição).

| Formato | Alta | Média | Baixa |
| --- | --- | --- | --- |
| MP4 e MOV, imagem H.264 (`libx264`, `veryfast`) | CRF 18 | CRF 23 | CRF 28 |
| MP4 e MOV, som AAC | 192 kbps | 128 kbps | 96 kbps |
| WebM, imagem VP9 (`libvpx-vp9`) | CRF 24 | CRF 31 | CRF 37 |
| WebM, som Opus | 160 kbps | 128 kbps | 96 kbps |

- CRF menor quer dizer melhor qualidade e ficheiro maior.
- Sem a ferramenta converter, um vídeo editado sai em MP4 com o nível médio, como hoje.
- Intermédios (DA-04): H.264 com CRF 12 e som sem compressão (a confirmar por medição).
- Imagens: JPEG e WebP com qualidade 90, PNG sem perda (a confirmar por medição). O utilizador não escolhe a qualidade das imagens.

## 2. Fichas das ferramentas

**Comum a todas**
- O pedido é o que a base já usa para acrescentar uma ferramenta: `POST /:user/:project/tool`, com `procedure` e `params`. Mudar uma ferramenta usa o `PUT` existente, com as mesmas validações.
- Exige sessão, permissão de edição (PERMISSION_DENIED) e, para vídeo, perfil Free ou Premium (PROFILE_NOT_ALLOWED).
- Um campo desconhecido, em falta ou com um valor não aceite dá INVALID_PARAMETERS. Uma combinação não permitida dá INVALID_CHAIN.
- Os exemplos JSON são **propostas**. A base responde a um pedido aceite com o código HTTP 204, sem conteúdo.
- Um pedido rejeitado recebe esta estrutura (proposta):

```json
{ "code": "LIMIT_EXCEEDED", "details": { "limit": "duration", "value": 65, "max": 60, "unit": "s" } }
```

### 2.1 Juntar (`merge`)

| Entrada | Tipo | Obrigatória | Valores aceites | Por omissão | Validação e erro |
| --- | --- | --- | --- | --- | --- |
| `order` | lista de identificadores de vídeo | Não | Vídeos do projeto, sem repetições, pela ordem final | Todos os vídeos, pela ordem do projeto | Menos de 2: INSUFFICIENT_INPUTS. Repetido, desconhecido ou imagem: INVALID_PARAMETERS |

| Saída | Valor |
| --- | --- |
| Ficheiros | 1 vídeo final, mais 1 vídeo por cada vídeo retirado e 1 imagem por cada imagem do projeto |
| Formato | MP4 (H.264/AAC), ou o escolhido em converter |
| Nome | `<nome do projeto>-final`. Os caracteres `/ \ : * ? " < > \|` passam a `_`; se não sobrar nenhum, o nome é `video-final` |
| Onde aparece | Nos resultados do projeto, em primeiro lugar |
| Duração | Soma das durações depois do recorte e da velocidade (± 0,1 s) |
| Resolução e fps | Os do primeiro vídeo da lista, depois dos efeitos. Uma dimensão ímpar ganha um píxel, como na base |
| Som | Estéreo a 48 kHz. Sem faixa de som se nenhum vídeo da lista tiver som |

- **Pré-condições:** pelo menos 2 vídeos no projeto; limites L4, L5 e L15 respeitados na execução.
- **Quota:** 1 operação, mais 1 por cada efeito de cada vídeo.

| Caso-limite | Resultado esperado |
| --- | --- |
| Um só vídeo no projeto | Rejeitado: INSUFFICIENT_INPUTS |
| Projeto passa a ter um só vídeo depois de configurar | A execução é rejeitada: INSUFFICIENT_INPUTS |
| Um dos vídeos sem som | Silêncio durante esse vídeo |
| Nenhum vídeo com som | Vídeo final sem faixa de som |
| Som mono e estéreo, 44,1 e 48 kHz | Estéreo a 48 kHz |
| Proporções diferentes | Barras pretas, imagem centrada |
| Vídeos de duração muito diferente | Cada um ocupa a sua duração |
| Vídeo abrandado | Conta a duração já abrandada |
| Falha num vídeo da lista | Sem vídeo final; os retirados e as imagens ficam |
| Projeto misto | As imagens têm o seu resultado, fora do vídeo final |
| Projeto "Férias" com um vídeo retirado chamado `Férias-final.mp4` | O vídeo final fica com o nome; o outro passa a `Férias-final-2.mp4` |

Pedido e resposta (proposta):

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
| Formato | MP4, ou o escolhido em converter. A imagem H.264 sem efeitos é copiada; as outras são recodificadas para H.264 |
| Nome | O do original, com a extensão do formato |
| Duração, resolução, fps | Iguais às do vídeo de entrada (± 0,1 s) |

- **Pré-condições:** o projeto tem pelo menos um vídeo (INSUFFICIENT_INPUTS). O alvo ainda não tem ferramenta de áudio (INVALID_CHAIN).
- **Quota:** 1 operação por cada vídeo do alvo que tem som.

| Caso-limite | Resultado esperado |
| --- | --- |
| Vídeo sem som | Segue igual e não conta |
| Vídeo com várias faixas de som | Saem todas |
| Alvo `final` sem som em nenhum vídeo | Nada muda e não conta |
| O vídeo do alvo é eliminado, ou juntar é retirada | A ferramenta sai do projeto e o utilizador é avisado |
| Projeto misto | As imagens não são afetadas |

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
| Duração, resolução, fps | Iguais às do vídeo de entrada (± 0,1 s) |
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
| Alvo `final` | Música contínua ao longo de todos os vídeos |
| Trocar o ficheiro ou retirar a ferramenta a meio da execução | A execução é cancelada; o ficheiro é apagado quando ela parar |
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
| Ficheiros | 1 M4A por cada vídeo do alvo com som. Os vídeos fora do alvo têm o seu resultado normal |
| Formato | M4A com AAC. Copiado se o original já for AAC e não houver recorte nem velocidade; nos outros casos, 192 kbps (a confirmar por medição) |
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
| Projeto misto | As imagens têm o seu resultado normal |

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

- **Pré-condições:** o projeto tem pelo menos um vídeo ou uma imagem.
- **Quota:** 1 operação por cada vídeo, exceto quando o resultado é igual ao ficheiro original.

| Vídeo que chega à conversão | Alta | Média ou baixa |
| --- | --- | --- |
| Original, mesmo formato e codecs | Fica igual, **0 operações** | Recodifica, 1 operação |
| Original, outro formato, mesmos codecs | Copia sem perda, 1 operação | Recodifica, 1 operação |
| Original, codecs diferentes | Recodifica, 1 operação | Recodifica, 1 operação |
| Já editado, ou vídeo final | Uma só escrita, com o nível alto, 1 operação | Uma só escrita, com esse nível, 1 operação |

"Já editado" quer dizer que outra ferramenta alterou a imagem ou o som. Remover áudio num vídeo sem som não altera nada.

| Caso-limite | Resultado esperado |
| --- | --- |
| Vídeo sem som | Resultado sem faixa de som |
| MP4 com som em Opus para MP4, qualidade alta | A imagem é copiada, o som é recodificado, 1 operação |
| H.264 com cor de 10 bits | Conta como codec diferente e é recodificado |
| Projeto misto | Cada tipo tem o seu formato; sem parte `image`, as imagens não mudam |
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

- **Pré-condições:** o projeto tem pelo menos uma imagem ou um vídeo. O anónimo pode usar esta parte.
- **Quota:** não gasta operações.

| Caso-limite | Resultado esperado |
| --- | --- |
| PNG com transparência para JPEG | Fundo branco |
| Imagem já no formato escolhido | Fica igual |
| Imagem corrompida | Falha só essa imagem: PROCESSING_FAILED |
| Ferramenta de IA que devolve texto antes de converter | O texto fica nos resultados e a imagem é convertida |

```json
{ "procedure": "convert", "params": { "image": { "format": "webp" } } }
```

```json
{ "status": 204 }
```

## 3. Matriz de combinações

### 3.1 Ferramentas F3 entre si e com extrair fotogramas

"Não" dá sempre INVALID_CHAIN. É a RN13 do UC-F3-01, igual à RN14 dos UC-F3-02 e UC-F3-03.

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

- Premium: os cálculos são iguais, mas não há débito nem devolução.
- A devolução vai para quem iniciou a execução e para o dia do débito, mesmo que o cancelamento seja depois das 00:00 UTC.

## 5. Catálogo de erros

O servidor envia o código; o frontend tem o texto. `{...}` são valores que vêm em `details`.

### 5.1 Pedido rejeitado: nada é debitado

| Código | Quando acontece | Texto para o utilizador | Devolve quota | Requisito |
| --- | --- | --- | --- | --- |
| PROFILE_NOT_ALLOWED | Um anónimo usa uma ferramenta de vídeo | Precisas de uma conta para editar vídeo. | não se aplica | REQ-F3-COM-001 |
| PERMISSION_DENIED | Sem acesso ou sem permissão de edição | Não tens permissão para fazer isto neste projeto. | não se aplica | REQ-F3-COM-002, REQ-F3-AUDIO-026 |
| INVALID_CHAIN | Ferramentas que não se podem combinar | Não é possível usar "{ferramenta A}" com "{ferramenta B}". Retira uma delas. | não se aplica | REQ-F3-COM-004, REQ-F3-COM-045 |
| INVALID_PARAMETERS | Um valor não aceite | A configuração desta ferramenta não é válida. | não se aplica | REQ-F3-COM-044 |
| INSUFFICIENT_INPUTS | Menos de 2 vídeos para juntar, ou nenhum para o áudio | São precisos pelo menos {min} vídeos para usar esta ferramenta. | não se aplica | REQ-F3-MERGE-014, REQ-F3-AUDIO-031 |
| LIMIT_EXCEEDED | Um limite de duração ou de tamanho foi passado | O total é {value} {unit} e o limite do teu perfil é {max} {unit}. | não se aplica | REQ-F3-MERGE-015, REQ-F3-MERGE-016, REQ-F3-AUDIO-011 |
| UNSUPPORTED_AUDIO | Áudio de outro formato ou inválido | O ficheiro de áudio não é válido. Usa MP3 ou M4A. | não se aplica | REQ-F3-AUDIO-010 |
| UNSUPPORTED_TARGET_FORMAT | Formato de saída não aceite | Este formato não está disponível. Escolhe {formats}. | não se aplica | REQ-F3-CONVERT-014 |
| QUOTA_EXCEEDED | Mais operações do que as disponíveis (HTTP 403) | Esta execução precisa de {needed} operações e tens {available} disponíveis hoje. | não se aplica | REQ-F3-COM-007 |
| PROJECT_BUSY | Já há uma execução em curso | Este projeto já está a ser processado. Espera que termine ou cancela. | não se aplica | REQ-F3-COM-021 |
| RUN_FINISHED | Cancelar uma execução terminada | A execução já terminou. Os resultados estão disponíveis. | não | REQ-F3-COM-038 |
| PRESET_TOO_SMALL | Conjunto com menos de 2 ferramentas guardáveis | Um conjunto precisa de pelo menos 2 ferramentas que se possam guardar. | não se aplica | REQ-F3-COM-032 |

### 5.2 Falha durante a execução

"Sim" quer dizer que devolve as operações do vídeo que falhou. Numa junção, devolve as de todos os vídeos da lista.

| Código | Quando acontece | Texto para o utilizador | Devolve quota | Requisito |
| --- | --- | --- | --- | --- |
| PROCESSING_FAILED | Falha sem causa mais precisa | Não foi possível processar o ficheiro. | sim | REQ-F3-MERGE-019, REQ-F3-COM-042 |
| NO_AUDIO_STREAM | Extrair o som de um vídeo sem som | O vídeo não tem som. | sim | REQ-F3-AUDIO-019 |
| OUTPUT_CHECK_FAILED | O ficheiro produzido está truncado ou não abre | O resultado ficou com erros e foi descartado. | sim | REQ-F3-MERGE-022, REQ-F3-CONVERT-016 |
| INSUFFICIENT_STORAGE | Sem espaço, antes de começar (rejeição) ou durante | Não há espaço suficiente para processar. Tenta mais tarde. | sim, se já foi debitada | REQ-F3-MERGE-026 |
| PROCESSING_TIMEOUT | A execução expirou | O processamento parou por falta de resposta. | sim | REQ-F3-COM-036 |
| PROCESSING_INTERRUPTED | O worker caiu nas 2 tentativas, ou o serviço de projetos reiniciou no arranque da execução | O processamento foi interrompido. Tenta novamente. | sim; no arranque, tudo | REQ-F3-COM-011, REQ-F3-COM-027 |
| SOURCE_UNAVAILABLE | Um original não se consegue ler no arranque | Não foi possível ler os ficheiros originais. Tenta novamente. | sim, tudo | REQ-F3-COM-011 |
| INVALID_VIDEO | Vídeo corrompido | O vídeo está corrompido ou não pode ser lido. | sim | REQ-F3-COM-016 |
| INVALID_TRIM | Recorte fora da duração | O recorte está fora da duração do vídeo. | sim | REQ-F3-COM-016 |
| INVALID_SPEED | Velocidade fora de 0,25 a 5 | A velocidade está fora dos valores permitidos. | sim | REQ-F3-COM-016 |
| INVALID_EXTRACTION | Extração de fotogramas inválida | Não é possível extrair essas imagens deste vídeo (máximo de 100). | sim | REQ-F3-COM-016 |
| UNSUPPORTED_EFFECT | Efeito que não existe para vídeo | Um dos efeitos não está disponível para este ficheiro. | sim | REQ-F3-COM-016 |

Exceção: uma imagem com ferramentas de IA que falha não devolve operações (REQ-F3-COM-043).

## 6. Mensagens e interface

### 6.1 Pedidos HTTP

| Pedido | O que muda |
| --- | --- |
| `POST /:user/:project/tool` e `PUT .../tool/:tool` | Aceitam as ferramentas F3, ordenam e validam. Os erros passam a ter código |
| `POST /:user/:project/audio` | Novo, também no `api_gateway`. Carrega o áudio de substituição |
| `POST /:user/:project/process` | Os erros passam a ter código; a resposta aceite (201) passa a incluir `runId` |
| `DELETE /:user/:project/process` | Devolve tudo a quem pagou; RUN_FINISHED se já terminou |
| `POST /:user/:project/reorder` | Usado também para aplicar um conjunto: valida tudo antes de mudar |
| `DELETE /:user/:project/img/:img` e `DELETE .../tool/:tool` | Se uma ferramenta de áudio ficar sem alvo, a resposta inclui `removedTools`, com o nome e o motivo, para o aviso. Só o vê quem fez a alteração |
| `GET /:user/:project/process/url` | Cada MOV traz também `player_url`, a cópia para o leitor |
| `POST` e `PATCH /users/:user/presets` | Tiram as referências a vídeos e substituir áudio; a resposta inclui `omitted` |

### 6.2 Mensagens entre serviços

| Mensagem | De → para | Fila | Campos novos ou alterados |
| --- | --- | --- | --- |
| Efeitos de um vídeo | `projects` → `video_tool` | `video_queue` | `runId`, `jobId`; `output` com o formato, a qualidade e se é intermédio |
| Junção | `projects` → `video_tool` | `video_queue` | `mode: "merge"`, `inputs` (ficheiros por ordem), `audio`, `output` |
| Conversão de uma imagem | `projects` → `convert_tool` | `convert_queue` (nova) | O formato habitual das ferramentas de imagem, com `format` |
| Resposta do worker | `video_tool` → `projects` | `project_queue` | `runId`; `output.playerURI` no MOV; códigos novos |
| Erro de uma ferramenta de imagem | ferramenta → `projects` | `project_queue` | Mesmos campos. Corrige-se `Tools/utils/tool_msg.py`, que hoje falha ao enviar um erro |
| Progresso | `video_tool` → `ws_gateway` | `ws_queue` | `runId`, `stage` (`effects` ou `merge`) |
| Fim da execução | `projects` → `ws_gateway` | `ws_queue` | Nova: evento `process-finished` |

Junção (proposta):

```json
{
  "messageId": "request-…",
  "procedure": "video",
  "parameters": {
    "mode": "merge",
    "runId": "id_run",
    "inputs": ["…/runs/id_run/out/id_v2/a.mp4", "…/runs/id_run/out/id_v1/b.mp4"],
    "audio": { "mode": "replace", "uri": "…/runs/id_run/src/musica.mp3" },
    "output": { "format": "mp4", "quality": "medium", "uri": "…/runs/id_run/out/final/Férias-final.mp4" }
  }
}
```

Fim da execução (proposta):

```json
{ "projectId": "id_p", "runId": "id_run", "status": "completed",
  "failed": [{ "name": "festa.mov", "code": "INVALID_VIDEO" }] }
```

O worker da base envia códigos numéricos. O `projects` traduz-os: 2001 PROCESSING_FAILED, 2002 UNSUPPORTED_EFFECT, 2003 INVALID_TRIM, 2004 INVALID_VIDEO, 2005 INVALID_SPEED. São novos: 2006 INVALID_EXTRACTION, 2007 NO_AUDIO_STREAM, 2008 OUTPUT_CHECK_FAILED, 2009 INSUFFICIENT_STORAGE.

**Progresso.** Cada ficheiro vale uma parte e a junção vale outra. Com 3 vídeos e juntar há 4 partes de 25%. Os 100% só aparecem com o evento de fim (REQ-F3-COM-017).

### 6.3 Ecrãs

Esboços: mostram o conteúdo, não o aspeto final. As três ferramentas aparecem na barra de ferramentas. Juntar e gerir áudio só aparecem em projetos com vídeos.

**Juntar vídeos.** Lista com todos os vídeos, ordem com botões (também com o teclado), ajustes por vídeo e totais face aos limites. Os ajustes usam a resolução que se vê: um vídeo gravado ao alto com rotação no ficheiro aparece como 1080×1920.

![Ecrã juntar](diagramas/ecra-juntar.svg)

**Gerir áudio.** O modo, o alvo e, só ao substituir, o ficheiro. Indica os vídeos sem som.

![Ecrã gerir áudio](diagramas/ecra-audio.svg)

**Converter formato.** As predefinições só preenchem os campos. A tabela diz o que acontece a cada vídeo. O aviso aparece em cada vídeo que já está no formato escolhido e cuja conversão conta 1 operação (REQ-F3-CONVERT-005).

![Ecrã converter](diagramas/ecra-converter.svg)

**Execução.** Confirmação com o número de operações, progresso e um só aviso de falhas no fim.

![Ecrãs da execução](diagramas/ecra-execucao.svg)

**Outros avisos**

| Situação | O que o utilizador vê |
| --- | --- |
| Guardar um conjunto com substituir áudio | "Conjunto guardado sem Substituir áudio, porque depende de um ficheiro deste projeto." |
| Guardar um conjunto com uma ferramenta de um só vídeo | "No conjunto, Remover áudio passa a aplicar-se a todos os vídeos." |
| Aplicar um conjunto que o projeto não aceita | O texto do erro; as ferramentas ficam como estavam |
| Alterar ferramentas durante uma execução | "Há uma execução em curso. Se continuares, é cancelada e as operações são devolvidas." |
| O vídeo a que a ferramenta de áudio se aplicava foi eliminado | "Remover áudio foi retirada, porque o vídeo {nome} já não existe." |
| Juntar foi retirada e havia uma ferramenta de áudio no vídeo final | "Substituir áudio foi retirada, porque o projeto já não tem vídeo final." |
| Converter um vídeo que já está no formato escolhido, quando conta 1 operação | "Este vídeo já está neste formato. A conversão conta 1 operação." |
| Execução cancelada | "Execução cancelada. As operações foram devolvidas." |
