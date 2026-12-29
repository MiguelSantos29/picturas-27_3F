# UC-F3-03 — Converter formato

## Cabeçalho

| Secção | Detalhes |
| --- | --- |
| *ID do Caso de Uso* | UC-F3-03 |
| *Nome* | Converter formato |
| *Versão* | v1.1 |
| *Autor* | Miguel Santos (PL2-G4) |
| *Data* | 2026-12-28 |
| *Origem* | Base: PL2-G4/UC-VID-011 e PL2-G4/REQ-VID-CONVERT-*. Ideias pontuais: PL1-G1/UC-VID-003 e PL3-G5/UC-VID-004. |
| *Objetivo* | Permitir ao utilizador receber os resultados do projeto no formato e na qualidade que escolher. Termos: glossário em `F3-modelos.md`. |
| *Âmbito* | Ferramentas e processamento em lote dos projetos do PictuRAS. |
| *Ator Principal* | Utilizador com perfil *Free* ou *Premium* e permissão de edição no projeto. Para converter imagens, também o utilizador *anónimo*. |
| *Stakeholders e Interesses* | - *Utilizador*: quer um ficheiro que funcione no destino, com o tamanho e a qualidade que escolheu.<br> - *Sistema PictuRAS*: deve evitar recodificar quando não é preciso.<br> - *Administrador*: quer controlar o tempo de processamento e o espaço usado. |
| *Pré-condições* | - O utilizador tem sessão iniciada, ou é anónimo e só converte imagens.<br> - O utilizador tem permissão de edição no projeto.<br> - O projeto tem pelo menos um vídeo aceite no carregamento (MP4, MOV ou WebM) ou uma imagem. |
| *Trigger* | O utilizador escolhe a ferramenta "Converter formato". |

## Fluxo principal

| Passo | Ação do Ator | Resposta do Sistema |
| --- | --- | --- |
| 1 | O utilizador abre o projeto e escolhe "Converter formato". | O sistema apresenta o formato atual de cada vídeo, os formatos de saída, as qualidades e as predefinições. |
| 2 | O utilizador escolhe o formato e a qualidade, ou uma predefinição. | O sistema indica se cada vídeo fica sem alteração, é copiado ou é recodificado, e apresenta o tamanho estimado. |
| 3 | O utilizador guarda a configuração. | O sistema valida o formato e acrescenta a conversão ao projeto como último passo (REQ-F3-COM-003). |
| 4 | O utilizador confirma a execução. | O sistema apresenta o número de operações, valida as combinações e a quota, e debita as operações. |
| 5 | — | O sistema aplica as ferramentas anteriores, converte cada vídeo resultante e mostra o progresso. |
| 6 | — | O sistema verifica cada vídeo convertido e guarda-o como resultado. Se for MOV, cria também a cópia para o leitor. |
| 7 | O utilizador abre os resultados. | O sistema reproduz cada vídeo no leitor e permite descarregá-lo no formato escolhido. |

## Fluxos alternativos

| Fluxo | Descrição |
| --- | --- |
| *FA1 – Predefinição* | No passo 2, o utilizador escolhe Web ou Mobile → O sistema preenche só o formato e a qualidade. O utilizador pode alterar os dois antes de confirmar. |
| *FA2 – Cópia sem recodificar* | No passo 5, a qualidade é alta e a imagem ou o som já têm o codec do formato de saída, sem terem sido alterados → O sistema copia essa parte sem perda, mesmo que tenha de recodificar a outra. |
| *FA3 – Conversão sem alteração* | No passo 5, nenhuma ferramenta alterou o vídeo, o original já tem o formato e os codecs de saída e a qualidade é alta → O sistema entrega um vídeo igual ao original e não conta a operação. |
| *FA4 – Cancelamento* | Nos passos 5 e 6, o utilizador cancela → O sistema interrompe o processamento, descarta os resultados da execução e devolve as operações (REQ-F3-COM-008, REQ-F3-COM-012, REQ-F3-COM-013). Se já estiver a guardar os resultados, nada muda (RUN_FINISHED, REQ-F3-COM-038). |
| *FA5 – Imagens* | No passo 2, o projeto tem imagens → O sistema permite escolher também um formato para as imagens. Se não for escolhido, as imagens não são convertidas: uma imagem sem outras ferramentas sai como cópia igual. |
| *FA6 – Projeto com juntar* | No passo 5, o projeto tem juntar → O sistema converte o vídeo final e os vídeos retirados da lista. |
| *FA7 – Perfil Premium* | No passo 4, o utilizador é Premium → O sistema não debita quota (REQ-F3-COM-023). |
| *FA8 – Guardar num conjunto de ferramentas* | Depois do passo 3, o utilizador guarda as ferramentas num conjunto → O sistema guarda o formato e a qualidade, que não dependem do projeto (REQ-F3-COM-031). As ferramentas que dependem de um ficheiro do projeto ficam de fora, com aviso (REQ-F3-COM-032, REQ-F3-COM-033). |
| *FA9 – Alterar ferramentas durante a execução* | Nos passos 5 e 6, o utilizador altera as ferramentas do projeto → O sistema cancela a execução e devolve as operações (REQ-F3-COM-040). Se já estiver a guardar os resultados, aceita a alteração e termina com o que tinha (RC6). |

## Exceções

Faltam aqui os erros que são iguais nos três casos de uso e que estão no catálogo de `F3-contratos.md`, secção 5: PERMISSION_DENIED, PROFILE_NOT_ALLOWED, INVALID_PARAMETERS, SOURCE_UNAVAILABLE, INSUFFICIENT_STORAGE, PROCESSING_INTERRUPTED e RUN_CANCELLED. Quando há um código mais preciso do que PROCESSING_FAILED, usa-se esse.

| Condição | Comportamento do Sistema |
| --- | --- |
| *Formato de saída não suportado.* | No passo 3, o sistema rejeita a configuração e indica os formatos aceites (UNSUPPORTED_TARGET_FORMAT). |
| *Combinação não permitida.* | Nos passos 3 ou 4, o sistema rejeita a combinação e indica a ferramenta incompatível (INVALID_CHAIN, REQ-F3-COM-004). |
| *Quota diária insuficiente.* | No passo 4, o sistema rejeita a execução (QUOTA_EXCEEDED, REQ-F3-COM-007). |
| *Vídeo convertido inválido.* | No passo 6, o sistema descarta o ficheiro e trata o caso como falha desse vídeo (OUTPUT_CHECK_FAILED). |
| *Falha no processamento de um vídeo.* | Nos passos 5 e 6, o sistema descarta o resultado desse vídeo, devolve as suas operações e avisa o utilizador (PROCESSING_FAILED). Os outros continuam. |
| *Outra execução em curso no projeto.* | No passo 4, o sistema rejeita a execução (PROJECT_BUSY, REQ-F3-COM-021). |
| *Execução expirada.* | Nos passos 5 e 6, a execução fica sem atividade até ao prazo. Os resultados já prontos ficam; os ficheiros em falta falham e as operações dos vídeos em falta são devolvidas. Com a junção por acabar, vale a RC4 (PROCESSING_TIMEOUT, REQ-F3-COM-036). |
| *Nenhuma ferramenta se aplica ao projeto.* | No passo 4, o sistema rejeita a execução, por exemplo com um formato de vídeo num projeto só com imagens (INSUFFICIENT_INPUTS). |

## Pós-condições

| Tipo | Resultado |
| --- | --- |
| *Garantia de Sucesso* | Cada vídeo resultante está no formato e na qualidade escolhidos e pode ser visto no leitor. Os originais ficam iguais. As operações ficam debitadas (só Free). |
| *Garantia Mínima* | Um vídeo que falha não tem resultado parcial e as suas operações são devolvidas. Num cancelamento não há resultados novos. Os originais ficam iguais. |

## Regras de negócio e restrições

| ID | Regra |
| --- | --- |
| *RN1* | Só utilizadores Free e Premium com permissão de edição podem converter vídeos. Os utilizadores anónimos só podem converter imagens. |
| *RN2* | Formatos de saída de vídeo: MP4 (H.264/AAC), MOV (H.264/AAC) e WebM (VP9/Opus). Sem AVI e sem saída em H.265. |
| *RN3* | Qualidade alta, média ou baixa. Por omissão é alta. Cada formato tem um só valor de compressão por nível, e a média usa a compressão atual da base. Com qualidade alta: (1) um original já no formato e nos codecs de saída fica igual; (2) um original noutro formato, com os mesmos codecs, é copiado sem perda; (3) a imagem ou o som que tiver outro codec é recodificado com o nível alto, e o resto é copiado; (4) um vídeo já alterado por outra ferramenta, incluindo o vídeo final, é escrito uma só vez, com o nível alto. Média e baixa recodificam sempre, mesmo que o formato seja igual. |
| *RN4* | Predefinições: Web é MP4 com qualidade média; Mobile é MP4 com qualidade baixa. Só preenchem o formato e a qualidade. O utilizador pode alterar os dois antes de confirmar. |
| *RN5* | A cópia sem recodificar exige qualidade alta e um codec já igual ao de saída. Avalia-se em separado para a imagem e para o som, e só vale para o que as outras ferramentas não alteraram. Um vídeo com cor de 10 bits conta como codec diferente, porque muitos browsers não o reproduzem. Exceção: uma imagem que comece mais de 0,1 s depois do início do ficheiro é sempre recodificada, porque tem de ser preenchida desde 0. O mesmo vale para uma imagem VP9 com rotação guardada num MP4 ou MOV que passe a WebM, porque os leitores de WebM ignoram a rotação. |
| *RN6* | A conversão conserva a duração, a resolução e os fps. Se os fps variarem ao longo do vídeo e houver recodificação, usa-se a média, como na base. Uma dimensão ímpar ganha um píxel quando o vídeo é recodificado, como na base. |
| *RN7* | O leitor mostra uma cópia MP4 de cada resultado MOV. A cópia não aparece como resultado nem no descarregamento. |
| *RN8* | A conversão só é grátis quando o resultado é igual ao ficheiro original: nenhuma ferramenta alterou o vídeo, o formato e os codecs já são os de saída e a qualidade é alta. Um vídeo já editado e o vídeo final contam sempre 1 operação. As legendas contam sempre como edição, mesmo que o vídeo não tenha fala, porque isso só se sabe na execução. |
| *RN9* | Ordem: efeitos de cada vídeo, áudio de cada vídeo, juntar, áudio do vídeo final, converter. Cada passo é opcional. |
| *RN10* | Conta 1 operação por cada vídeo convertido, exceto quando o resultado é igual ao original (RN8). Com juntar, conta 1 pelo vídeo final e 1 por cada vídeo retirado, com a mesma exceção. A cópia para o leitor não conta. |
| *RN11* | Os originais nunca são alterados. |
| *RN12* | A pré-visualização não inclui a conversão. |
| *RN13* | Formatos de saída de imagem: PNG, JPEG e WebP. No JPEG, a transparência passa a fundo branco. Como as outras ferramentas simples de imagem, não gasta quota. |
| *RN14* | Combinações das ferramentas F3. Permitidas: qualquer efeito de vídeo, incluindo legendas, recorte temporal e velocidade, com qualquer ferramenta F3; juntar com remover ou substituir áudio; juntar com converter; remover ou substituir áudio com converter. Não permitidas: extrair áudio com juntar, com converter ou com extrair fotogramas; extrair fotogramas com juntar, com remover ou substituir áudio ou com converter. |
| *RN15* | Projetos: com um só vídeo, converte esse vídeo; com vários vídeos, converte todos para o mesmo formato; em projetos com imagens e vídeos, cada tipo tem a sua escolha de formato. Uma escolha para um tipo que o projeto não tem é aceite, ignorada e conta 0 operações. |

## Assunções

| ID | Assunção |
| --- | --- |
| *A1* | Os formatos MP4 e WebM reproduzem-se nos browsers de referência sem cópia. Se o teste do REQ-F3-CONVERT-024 o desmentir, a RN7 passa a incluir o WebM. O MOV é sempre visto através da cópia MP4. |
| *A2* | O vídeo produzido sem conversão continua a ser MP4, como na base. |
| *A3* | A quota diária é reposta às 00:00 UTC, como na base. |

## Questões em aberto e resolução

| ID | Questão | Resolução / Decisão |
| --- | --- | --- |
| *Q1* | As predefinições Web e Mobile mudam a resolução? | Decidido: não. Só preenchem o formato e a qualidade, que o utilizador pode alterar antes de confirmar (RN4). |
| *Q2* | Um vídeo já no formato escolhido gasta quota? | Decidido: só é grátis quando o resultado é igual ao ficheiro original (RN8). Um vídeo já editado, ou com qualidade média ou baixa, gasta 1 operação, mesmo que o formato seja igual. |
| *Q3* | Os utilizadores anónimos podem converter imagens? | Decidido: sim, porque a base já lhes permite as ferramentas simples de imagem. Não podem converter vídeos. |
| *Q4* | Como se vê um resultado MOV num browser que não o reproduz? | Decidido: o leitor usa uma cópia MP4 e o descarregamento entrega o MOV (RN7). |
| *Q5* | O utilizador escolhe um formato por vídeo? | Não. Há um só formato para todos os vídeos da execução. |
| *Q6* | A que corresponde cada nível de qualidade? | Decidido: um valor fixo por formato e por nível, em `F3-contratos.md`. A média é a compressão atual da base (REQ-F3-CONVERT-027). |

## Requisitos funcionais

A coluna "Novo/Alt" compara com a base: NOVO não existe lá, ALT muda algo que já existe. A coluna "Refinamento" compara com a fase 1.

| ID | Requisito | Prioridade | Novo/Alt | Origem | Justificação | Critério de aceitação (teste de validade) | Refinamento |
| --- | --- | --- | --- | --- | --- | --- | --- |
| REQ-F3-CONVERT-001 | O sistema deve permitir escolher o formato de saída dos vídeos entre MP4, MOV e WebM. | Deve ter | NOVO | UC-F3-03 (Passo 2, RN2); PL2-G4/REQ-VID-CONVERT-002; PL1-G1/REQ-VID-CONV-001 | A base só produz MP4. | **TST-CONVERT-01**: Dado um projeto com 1 vídeo, Quando o utilizador abre a ferramenta, Então pode escolher exatamente MP4, MOV ou WebM. | Refinado: sai o AVI e entra o WebM. |
| REQ-F3-CONVERT-002 | O sistema deve apresentar o formato atual de cada vídeo. | Deveria ter | NOVO | UC-F3-03 (Passo 1); PL2-G4/REQ-VID-CONVERT-001 | Ajuda a decidir se vale a pena converter. | **TST-CONVERT-02**: Dado um vídeo MOV com H.264 e AAC, Quando o utilizador abre a ferramenta, Então vê "MOV (H.264/AAC)" junto do nome do vídeo; Dado um vídeo MP4 com os mesmos codecs, Então vê "MP4 (H.264/AAC)". | Refinado: passa a mostrar todos os vídeos do lote; prioridade desce para "Deveria ter". |
| REQ-F3-CONVERT-003 | O sistema deve permitir escolher a qualidade do vídeo convertido entre alta, média e baixa. | Deve ter | NOVO | UC-F3-03 (Passo 2, RN3); PL2-G4/UC-VID-011 (Q1); Fase 3: a fase 1 adiou esta escolha | O utilizador troca qualidade por tamanho. | **TST-CONVERT-03**: Dado um vídeo MP4 de 30 s 1920×1080 com brilho, Quando é convertido para MP4 nas três qualidades, Então o ficheiro de qualidade baixa é menor do que o de média, que é menor do que o de alta. | Novo |
| REQ-F3-CONVERT-004 | O sistema deve preencher as opções de conversão com os valores da predefinição escolhida. | Deveria ter | NOVO | UC-F3-03 (FA1, RN4); PL3-G5/UC-VID-004 (FA3) | Serve quem não conhece formatos de vídeo. | **TST-CONVERT-04**: Dado a ferramenta aberta, Quando o utilizador escolhe Web, Então ficam selecionados MP4 e qualidade média; Quando escolhe Mobile, Então ficam selecionados MP4 e qualidade baixa; Quando muda o formato para WebM antes de confirmar, Então a configuração guardada é WebM com qualidade baixa. | Novo |
| REQ-F3-CONVERT-005 | O sistema deve indicar o modo de conversão previsto para cada vídeo: sem alteração, cópia, recodificação. | Poderia ter | NOVO | UC-F3-03 (Passo 2, RN5); PL2-G4/REQ-VID-CONVERT-003 | Explica diferenças de tempo, de qualidade e de quota. Avisa quando a conversão conta 1 operação num vídeo que já está no formato escolhido. O valor vem do pedido de estimativa (`F3-contratos.md`, secção 6.1). | **TST-CONVERT-05**: Dado um MP4 H.264/AAC sem efeitos e a qualidade alta, Quando o utilizador escolhe MP4, Então vê "sem alteração"; Quando escolhe MOV, Então vê "cópia sem perda"; Quando escolhe WebM, Então vê "recodificação". Dado um MP4 H.264/AAC com brilho e a qualidade alta, Quando o utilizador escolhe MP4, Então vê também o aviso "Este vídeo já está neste formato. A conversão conta 1 operação." | Refinado: por vídeo, por causa do lote. |
| REQ-F3-CONVERT-006 | O sistema deve apresentar o tamanho estimado de cada vídeo convertido. | Poderia ter | NOVO | UC-F3-03 (Passo 2); PL3-G5/REQ-VID-CONV-008 | Ajuda a escolher a qualidade antes de gastar quota. O valor vem do pedido de estimativa e a fórmula está em `F3-contratos.md`, secção 1.2. | **TST-CONVERT-06**: Dado um vídeo de 60 s 1920×1080, Quando o utilizador escolhe WebM com qualidade média, Então vê um tamanho estimado em MB. | Novo |
| REQ-F3-CONVERT-007 | O sistema deve produzir cada vídeo convertido com os codecs do formato escolhido. | Deve ter | NOVO | UC-F3-03 (Passo 5, RN2); PL2-G4/REQ-VID-CONVERT-005; PL1-G1/REQ-VID-CONV-001 | Garante ficheiros previsíveis para outras aplicações. | **TST-CONVERT-07**: Dado um MP4 H.264/AAC, Quando é convertido para WebM, Então o resultado é WebM com imagem VP9 e som Opus; Dado um vídeo sem som, Então o resultado não tem faixa de som; Dado um MP4 com 2 faixas de som, Então o resultado tem só uma, com o som da primeira. | Refinado: sai o AVI (MPEG-4 Part 2/MP3) e entra o WebM (VP9/Opus). |
| REQ-F3-CONVERT-008 | O sistema deve conservar na conversão a duração, a resolução e os fps do vídeo. | Deve ter | NOVO | UC-F3-03 (Passo 5, RN6); PL2-G4/REQ-VID-CONVERT-007 | Só o formato deve mudar. | **TST-CONVERT-08**: Dado um WebM de 10 s 1280×720 a 25 fps, Quando é convertido para MP4, Então o resultado tem 10 s (± 0,1 s), 1280×720 e 25 fps. | Refinado: a dimensão ímpar ganha um píxel em vez de perder um, como na base; a duração tem tolerância. |
| REQ-F3-CONVERT-009 | O sistema deve copiar sem recodificar a imagem e o som que cumprem as condições de cópia. | Deveria ter | NOVO | UC-F3-03 (FA2, RN5); PL2-G4/REQ-VID-CONVERT-006 | Evita perda de qualidade e reduz o tempo de processamento. | **TST-CONVERT-09**: Dado um MP4 H.264/AAC sem efeitos, Quando é convertido para MOV com qualidade alta, Então a imagem e o som codificados são idênticos, bit a bit, aos do original; Quando um MP4 H.264/AAC é convertido para MP4 com qualidade média, Então a imagem é recodificada. | Refinado: as condições passam a incluir a qualidade alta e as da RN5. |
| REQ-F3-CONVERT-010 | O sistema deve reproduzir no leitor uma cópia MP4 de cada resultado MOV. | Deve ter | NOVO | UC-F3-03 (Passos 6-7, RN7, Q4); PL2-G4/REQ-VID-CONVERT-008 | Alguns browsers não reproduzem MOV. | **TST-CONVERT-10**: Dado um resultado MOV de 10 s, Quando o utilizador o abre no leitor do Firefox, Então vê o vídeo do início ao fim. | Refinado: só para MOV, porque o AVI saiu. |
| REQ-F3-CONVERT-011 | O sistema deve entregar no descarregamento só os ficheiros no formato escolhido. | Deve ter | NOVO | UC-F3-03 (Passo 7, RN7); PL2-G4/UC-VID-011 (passo 7) | A cópia para o leitor não pode ser confundida com o resultado. | **TST-CONVERT-11**: Dado 2 vídeos convertidos para MOV, Quando o utilizador descarrega os resultados, Então recebe 2 ficheiros MOV e nenhum MP4. | Refinado: exclui a cópia do descarregamento. |
| REQ-F3-CONVERT-012 | O sistema deve converter todos os vídeos resultantes da execução para o formato escolhido. | Deve ter | NOVO | UC-F3-03 (Passo 5, FA6, RN15); PL3-G5/UC-VID-004 (FA1); Fase 3: o enunciado exige regras para o lote | Uma só escolha serve todo o lote. | **TST-CONVERT-12**: Dado V1 e V2 juntos, V3 fora da lista e converter para WebM, Quando a execução termina, Então os resultados são 2 vídeos WebM. | Novo |
| REQ-F3-CONVERT-013 | O sistema deve aplicar o formato de vídeo só aos vídeos do projeto. | Deve ter | NOVO | UC-F3-03 (FA5, Exceção 8, RN15); Fase 3: um projeto pode ter imagens e vídeos | Uma imagem não pode ser convertida para um formato de vídeo. | **TST-CONVERT-13**: Dado 1 vídeo e 1 imagem PNG com brilho e converter para MOV, Quando a execução termina, Então os resultados são um MOV e um PNG com brilho; Dado o mesmo projeto sem brilho, Então o PNG do resultado é igual ao original e só conta a conversão do vídeo; Dado um projeto só com imagens e converter para MOV, Então a configuração é aceite e a execução é recusada com INSUFFICIENT_INPUTS, sem debitar. | Novo |
| REQ-F3-CONVERT-014 | O sistema deve rejeitar um formato de saída fora da lista suportada. | Deve ter | NOVO | UC-F3-03 (Exceção 1, RN2); PL2-G4/REQ-VID-CONVERT-004 | Protege contra pedidos feitos fora da interface. | **TST-CONVERT-14**: Dado um pedido de conversão para AVI, Quando é submetido, Então recebe UNSUPPORTED_TARGET_FORMAT e as ferramentas do projeto ficam iguais. | Refinado: o formato igual ao atual deixa de ser rejeitado (REQ-F3-CONVERT-017). |
| REQ-F3-CONVERT-015 | O sistema deve rejeitar a conversão numa execução com extração de fotogramas. | Deve ter | NOVO | UC-F3-03 (Exceção 2, RN14); PL2-G4/REQ-VID-CONVERT-009 | As duas ferramentas são o último passo. A combinação com extrair áudio está no REQ-F3-AUDIO-021. | **TST-CONVERT-15**: Dado um projeto com extrair fotogramas, Quando o utilizador acrescenta converter, Então recebe INVALID_CHAIN e as ferramentas do projeto ficam iguais. | Refinado: aplica a regra do último passo a uma ferramenta que não existia na fase 1. |
| REQ-F3-CONVERT-016 | O sistema deve verificar cada vídeo convertido antes de o disponibilizar. | Deve ter | NOVO | UC-F3-03 (Passo 6, Exceção 4); PL1-G1/UC-VID-003 (passo 5) | Um ficheiro truncado pode ser produzido sem mensagem de erro. | **TST-CONVERT-16**: Dado um vídeo de 30 s cujo ficheiro convertido tem só 20 s, Quando o sistema o verifica, Então o vídeo não aparece nos resultados e o utilizador recebe OUTPUT_CHECK_FAILED. | Novo |
| REQ-F3-CONVERT-017 | O sistema deve manter igual ao original um vídeo sem alterações quando a conversão não muda o formato, os codecs nem a qualidade. | Deveria ter | NOVO | UC-F3-03 (FA3, RN8); PL2-G4/REQ-VID-CONVERT-004 | No lote, um vídeo que já está no formato escolhido não deve impedir os outros. Recodificá-lo só perderia qualidade. | **TST-CONVERT-17**: Dado V1 MP4 H.264/AAC e V2 WebM, sem efeitos, Quando são convertidos para MP4 com qualidade alta, Então a execução termina sem erros e o resultado de V1 é idêntico ao original. | Refinado: a fase 1 rejeitava o pedido com SAME_FORMAT. |
| REQ-F3-CONVERT-018 | O sistema deve excluir da contagem de operações a conversão cujo resultado é igual ao ficheiro original. | Deveria ter | NOVO | UC-F3-03 (FA3, RN8, Q2); Fase 3: segue a regra decidida para remover num vídeo sem som | O utilizador não paga quando recebe o ficheiro que já tinha. Nos outros casos vale a regra geral, que é simples de explicar. | **TST-CONVERT-18**: Dado um utilizador Free com 5 operações e os vídeos V1 e V2 do TST-CONVERT-17, Quando converte para MP4 com qualidade alta, Então fica com 4 operações disponíveis; com 5 operações e qualidade média, Então fica com 3. Dado 5 operações e um vídeo MP4 com brilho, Quando converte para MP4 com qualidade alta, Então fica com 3 (1 do brilho e 1 da conversão). Repetir com legendas num vídeo sem fala, em vez de brilho: fica também com 3. | Novo |
| REQ-F3-CONVERT-019 | O sistema deve permitir escolher o formato de saída das imagens entre PNG, JPEG e WebP. | Poderia ter | NOVO | UC-F3-03 (FA5, RN13); Fase 3: o enunciado sugere aplicar as ferramentas também a imagens | Torna a ferramenta útil em projetos de imagens. | **TST-CONVERT-19**: Dado uma imagem PNG de 800×600, Quando um utilizador Free e um anónimo a convertem para WebP, Então ambos obtêm um WebP de 800×600. | Novo |
| REQ-F3-CONVERT-020 | O sistema deve usar fundo branco nas zonas transparentes de uma imagem convertida para JPEG. | Poderia ter | NOVO | UC-F3-03 (RN13); Fase 3: o JPEG não guarda transparência | Evita um fundo preto inesperado. | **TST-CONVERT-20**: Dado um PNG com o canto superior esquerdo transparente, Quando é convertido para JPEG, Então esse canto é branco (cada componente RGB ≥ 250). | Novo |
| REQ-F3-CONVERT-021 | O sistema deve excluir da contagem de operações a conversão de imagens. | Poderia ter | NOVO | UC-F3-03 (RN13); Fase 3: na base, só as ferramentas de IA contam nas imagens | Mantém a regra das ferramentas simples de imagem. | **TST-CONVERT-21**: Dado um utilizador Free com 5 operações, Quando converte 10 imagens para WebP, Então continua com 5 operações disponíveis. | Novo |
| REQ-F3-CONVERT-027 | O sistema deve usar na qualidade média a compressão que a base usa sem conversão. | Deveria ter | NOVO | UC-F3-03 (Passo 2, RN3, Q6); Fase 3: os níveis precisam de uma referência conhecida | O utilizador conhece o resultado médio: é igual ao que a aplicação já produz. | **TST-CONVERT-27**: Dado um vídeo de 30 s com brilho, Quando é processado sem conversão e com conversão para MP4 de qualidade média, Então o tamanho dos dois resultados difere no máximo 1%. | Novo |

## Requisitos não funcionais

| ID | Requisito | Qualidade | Prioridade | Novo/Alt | Origem | Critério (teste de validade) |
| --- | --- | --- | --- | --- | --- | --- |
| REQ-F3-CONVERT-022 | O sistema deve concluir a conversão com recodificação para MP4 de um vídeo de 60 s em ≤ 2 min. | Eficiência de desempenho / Desempenho | Deveria ter | NOVO | UC-F3-03 (Passo 5); PL1-G1/REQ-VID-CONV-006 | **TST-CONVERT-22**: Dado um WebM VP9 de 59,9 s 1920×1080, Quando são feitas 20 conversões seguidas para MP4, Então pelo menos 19 terminam em ≤ 2 min. |
| REQ-F3-CONVERT-023 | O sistema deve concluir a conversão para WebM de um vídeo de 60 s em ≤ 6 min. | Eficiência de desempenho / Desempenho | Deveria ter | NOVO | UC-F3-03 (Passo 5); PL1-G1/UC-VID-003 (A4) | **TST-CONVERT-23**: Dado um MP4 H.264 de 60 s 1920×1080, Quando são feitas 20 conversões seguidas para WebM, Então pelo menos 19 terminam em ≤ 6 min. |
| REQ-F3-CONVERT-024 | O sistema deve apresentar cada resultado de vídeo num formato reproduzível nos browsers de referência. | Compatibilidade / Operacional | Deve ter | NOVO | UC-F3-03 (Passo 7, RN7); PL2-G4/REQ-VID-NFR-022 | **TST-CONVERT-24**: Dado um resultado MP4, um WebM e um MOV de 60 s, Quando são abertos no leitor no Chrome e no Firefox, Então os três reproduzem do início ao fim com som, o MOV através da cópia MP4. |
| REQ-F3-CONVERT-025 | O sistema deve produzir vídeos convertidos sem erros de descodificação. | Fiabilidade / Operacional | Deve ter | NOVO | UC-F3-03 (Passo 6); PL2-G4/REQ-VID-NFR-011 | **TST-CONVERT-25**: Dado 9 conversões (entradas MP4, MOV e WebM para cada formato de saída), Quando cada resultado é descodificado por completo, Então há 0 erros. |
| REQ-F3-CONVERT-026 | O sistema deve estimar o tamanho do vídeo convertido com um erro ≤ 30%. | Usabilidade / Usabilidade | Poderia ter | NOVO | UC-F3-03 (Passo 2); PL3-G5/REQ-VID-CONV-008 | **TST-CONVERT-26**: Dado 10 vídeos não usados na calibração, 8 deles excertos de vídeos de telemóvel, Quando são convertidos para WebM com qualidade média, Então a diferença entre o tamanho estimado e o real é ≤ 30% do real em pelo menos 8 dos 10 e em pelo menos 7 dos 8 de telemóvel. |

### Alvos MVP e valores alvo

| ID | Alvo MVP | Valor alvo (produção) | Condições de verificação |
| --- | --- | --- | --- |
| REQ-F3-CONVERT-022 | ≤ 2 min em 95% das conversões. Vem do alvo do PL1-G1. | ≤ 1 min em 95% das conversões. Proposta própria. | WebM VP9/Opus de 59,9 s 1920×1080 a 30 fps, qualidade alta, perfil Free ou Premium (a conversão é a mesma), 1 execução de cada vez. Medir do início do processamento ao resultado, sem tempo de espera. Registar a máquina. Em Free, com `FREE_DAILY_OP` a 1000 (`F3-testes.md`, secção 5.1). |
| REQ-F3-CONVERT-023 | ≤ 6 min em 95% das conversões. Proposta própria: o triplo do MP4, porque o PL1-G1 indica que VP9 é mais lento e deixou o valor por fixar. | ≤ 3 min em 95% das conversões. Proposta própria. | MP4 H.264/AAC de 60 s 1920×1080 a 30 fps, qualidade alta, perfil Free ou Premium (a conversão é a mesma), 1 execução de cada vez. Medir do início do processamento ao resultado, sem tempo de espera. Registar a máquina. Em Free, com `FREE_DAILY_OP` a 1000 (`F3-testes.md`, secção 5.1). |
| REQ-F3-CONVERT-024 | Reprodução completa de MP4, WebM e MOV (pela cópia MP4) no Chrome e no Firefox. | Reprodução completa de MP4, WebM e MOV (pela cópia MP4) no Chrome, Firefox, Safari e Edge. | Um vídeo de 60 s por formato, com som, perfil Free. No MOV, abrir o resultado no leitor e não o ficheiro descarregado. Registar as versões estáveis usadas. |
| REQ-F3-CONVERT-025 | 0 erros nas 9 conversões. | 0 erros nas 9 conversões em cada nova versão. | Vídeos de 10 s 1280×720 com som, qualidade alta, perfil Free. Repetir com as três entradas sem som. Com `FREE_DAILY_OP` a 1000 (`F3-testes.md`, secção 5.1). |
| REQ-F3-CONVERT-026 | Erro ≤ 30% em pelo menos 8 dos 10 vídeos e em pelo menos 7 dos 8 de telemóvel. Proposta própria, não medida. | Erro ≤ 15%, com as mesmas contagens. Proposta própria, não medida. | 10 vídeos 1080p, perfil Free: 8 excertos de 25 s de 4 vídeos de telemóvel, 1 do Mandela e 1 sintético, com cerca de 30 s. Os fatores são calibrados antes, com 4 excertos de outros 2 vídeos de telemóvel. Comparar o valor apresentado com o tamanho do ficheiro. O relatório mostra os 10 valores. Com `FREE_DAILY_OP` a 1000 (`F3-testes.md`, secção 5.1). |

## Ideias de outras equipas

| Origem | Ideia | Decisão | Requisito ou motivo |
| --- | --- | --- | --- |
| PL1-G1/REQ-VID-CONV-001 | Saída em WebM (VP9/Opus) | Aceite | REQ-F3-CONVERT-001, REQ-F3-CONVERT-007 |
| PL1-G1/UC-VID-003 (passo 5) | Verificar o ficheiro produzido | Aceite | REQ-F3-CONVERT-016 |
| PL3-G5/UC-VID-004 (FA3) | Predefinições Web e Mobile | Aceite, sem mudar a resolução | REQ-F3-CONVERT-004 |
| PL3-G5/REQ-VID-CONV-008 | Estimar o tamanho do resultado | Aceite como "Poderia ter" | REQ-F3-CONVERT-006, REQ-F3-CONVERT-026 |
| PL3-G5/UC-VID-004 (FA1) | Converter vários vídeos com os mesmos parâmetros | Aceite | REQ-F3-CONVERT-012 |
| PL1-G1/UC-VID-003 (RN4) | Escolher a resolução de saída | Rejeitada | A base já tem a ferramenta redimensionar. |
| PL1-G1/REQ-VID-CONV-003 | Rejeitar um pedido que não muda nada | Rejeitada | No lote, o vídeo segue igual (REQ-F3-CONVERT-017). |
| PL1-G1/REQ-VID-CONV-004 | Não aceitar WebM como entrada | Rejeitada | A base já aceita WebM no carregamento. |
| PL3-G5/UC-VID-004 (RN3) | Converter sem gastar quota | Rejeitada | Contraria a regra da base, que conta cada efeito por vídeo. |
