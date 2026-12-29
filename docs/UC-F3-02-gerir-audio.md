# UC-F3-02 — Gerir áudio

## Cabeçalho

| Secção | Detalhes |
| --- | --- |
| *ID do Caso de Uso* | UC-F3-02 |
| *Nome* | Gerir áudio (remover, substituir e extrair) |
| *Versão* | v1.1 |
| *Autor* | Miguel Santos (PL2-G4) |
| *Data* | 2026-12-28 |
| *Origem* | Base: PL2-G4/UC-VID-002 e PL2-G4/REQ-VID-AUDIO-* (remover). Ideias pontuais: PL3-G5/UC-VID-007 e PL3-G5/REQ-VID-AUD-* (substituir e extrair). |
| *Objetivo* | Permitir ao utilizador remover o som dos vídeos, substituí-lo por um ficheiro de áudio ou extraí-lo para um ficheiro M4A. Termos: glossário em `F3-modelos.md`. |
| *Âmbito* | Ferramentas e processamento em lote dos projetos do PictuRAS. |
| *Ator Principal* | Utilizador com perfil *Free* ou *Premium* e permissão de edição no projeto. |
| *Stakeholders e Interesses* | - *Utilizador*: quer um vídeo sem som, com outra música, ou só o som do vídeo.<br> - *Sistema PictuRAS*: deve alterar o som sem alterar a imagem.<br> - *Administrador*: quer impedir ficheiros de áudio inválidos ou demasiado grandes. |
| *Pré-condições* | - O utilizador tem sessão iniciada.<br> - O utilizador tem permissão de edição no projeto.<br> - O projeto tem pelo menos um vídeo aceite no carregamento (MP4, MOV ou WebM). |
| *Trigger* | O utilizador escolhe a ferramenta "Gerir áudio". |

## Fluxo principal

| Passo | Ação do Ator | Resposta do Sistema |
| --- | --- | --- |
| 1 | O utilizador abre o projeto e escolhe "Gerir áudio". | O sistema apresenta os modos remover, substituir e extrair, e assinala os vídeos sem som. |
| 2 | O utilizador escolhe o modo e os vídeos a que se aplica. No modo substituir, carrega um ficheiro de áudio. | O sistema valida o formato, o conteúdo e o tamanho do ficheiro de áudio. |
| 3 | O utilizador guarda a configuração. | O sistema acrescenta a ferramenta ao projeto, na posição definida pelo REQ-F3-COM-003. |
| 4 | O utilizador confirma a execução. | O sistema apresenta o número de operações, valida as combinações e a quota, e debita as operações. |
| 5 | — | O sistema aplica os efeitos de cada vídeo, depois remove ou substitui o som, e mostra o progresso. No modo extrair, aplica só o recorte temporal e a velocidade, e extrai o som. |
| 6 | — | O sistema verifica cada ficheiro produzido e guarda um vídeo por cada vídeo processado ou, no modo extrair, um M4A por cada vídeo com som. |
| 7 | O utilizador abre os resultados. | O sistema apresenta os vídeos ou os ficheiros M4A, prontos a descarregar. |

## Fluxos alternativos

| Fluxo | Descrição |
| --- | --- |
| *FA1 – Remover num vídeo sem som* | No passo 4, um dos vídeos não tem som → O sistema não altera o som desse vídeo e não conta a operação. O formato de saída segue a regra geral. |
| *FA2 – Áudio mais curto do que o vídeo* | No passo 5, o ficheiro de áudio acaba antes do vídeo → O sistema deixa o resto do vídeo em silêncio. |
| *FA3 – Áudio mais longo do que o vídeo* | No passo 5, o ficheiro de áudio é mais longo → O sistema corta-o no fim do vídeo. |
| *FA4 – Aplicar ao vídeo final* | No passo 2, o projeto tem juntar e o utilizador escolhe o vídeo final → O sistema remove ou substitui o som depois da junção, com música contínua. |
| *FA5 – Cancelamento* | Nos passos 5 e 6, o utilizador cancela → O sistema interrompe o processamento, descarta os resultados da execução e devolve as operações (REQ-F3-COM-008, REQ-F3-COM-012, REQ-F3-COM-013). Se já estiver a guardar os resultados, nada muda (RUN_FINISHED, REQ-F3-COM-038). |
| *FA6 – Projeto com imagens e vídeos* | No passo 5, o projeto também tem imagens → O sistema aplica a ferramenta só aos vídeos. As imagens seguem o seu processamento habitual. Uma imagem sem ferramentas que se lhe apliquem sai como cópia igual. |
| *FA7 – Perfil Premium* | No passo 4, o utilizador é Premium → O sistema não debita quota (REQ-F3-COM-023). |
| *FA8 – Guardar num conjunto de ferramentas* | Depois do passo 3, o utilizador guarda as ferramentas num conjunto → O sistema guarda remover e extrair para todos os vídeos. Não guarda substituir, nem um recorte ou uma velocidade definidos para um vídeo, e avisa o utilizador (REQ-F3-COM-031, REQ-F3-COM-032, REQ-F3-COM-033). |
| *FA9 – Alterar ferramentas durante a execução* | Nos passos 5 e 6, o utilizador altera as ferramentas do projeto → O sistema cancela a execução e devolve as operações (REQ-F3-COM-040). Se já estiver a guardar os resultados, aceita a alteração e termina com o que tinha (RC6). |
| *FA10 – Trocar o ficheiro de áudio* | Depois do passo 3, o utilizador escolhe outro ficheiro ou retira a ferramenta → O sistema apaga o ficheiro anterior (RN16). |
| *FA11 – Alvo que deixa de existir* | Depois do passo 3, o utilizador elimina o vídeo a que a ferramenta se aplica, elimina o último vídeo do projeto, ou retira a junção quando o alvo é o vídeo final → O sistema retira a ferramenta e avisa o utilizador (REQ-F3-AUDIO-030). |

## Exceções

Faltam aqui os erros que são iguais nos três casos de uso e que estão no catálogo de `F3-contratos.md`, secção 5: PERMISSION_DENIED, PROFILE_NOT_ALLOWED, INVALID_PARAMETERS, SOURCE_UNAVAILABLE, INSUFFICIENT_STORAGE, PROCESSING_INTERRUPTED e RUN_CANCELLED. Quando há um código mais preciso do que PROCESSING_FAILED, usa-se esse.

| Condição | Comportamento do Sistema |
| --- | --- |
| *Ficheiro de áudio inválido ou de outro formato.* | No passo 2, o sistema rejeita o ficheiro e indica os formatos aceites (UNSUPPORTED_AUDIO). |
| *Ficheiro de áudio acima do limite.* | No passo 2, o sistema rejeita o ficheiro e indica o limite (LIMIT_EXCEEDED). |
| *Duas ferramentas de áudio no mesmo vídeo.* | No passo 3, o sistema rejeita a segunda (INVALID_CHAIN). |
| *Extrair num vídeo sem som.* | No passo 5, o sistema dá erro só para esse vídeo e devolve a sua operação (NO_AUDIO_STREAM). |
| *Combinação não permitida.* | Nos passos 3 ou 4, o sistema rejeita a combinação e indica a ferramenta incompatível (INVALID_CHAIN, REQ-F3-COM-004). |
| *Quota diária insuficiente.* | No passo 4, o sistema rejeita a execução (QUOTA_EXCEEDED, REQ-F3-COM-007). |
| *Falha no processamento de um vídeo.* | Nos passos 5 e 6, o sistema descarta o resultado desse vídeo, devolve as suas operações e avisa o utilizador (PROCESSING_FAILED). Os outros continuam. |
| *Outra execução em curso no projeto.* | No passo 4, o sistema rejeita a execução (PROJECT_BUSY, REQ-F3-COM-021). |
| *Projeto sem vídeos.* | Nos passos 1 ou 3, o sistema rejeita a ferramenta (INSUFFICIENT_INPUTS). |
| *Execução expirada.* | Nos passos 5 e 6, a execução fica sem atividade até ao prazo. Os resultados já prontos ficam; os vídeos em falta falham e as suas operações são devolvidas. Com a junção por acabar, vale a RC4 (PROCESSING_TIMEOUT, REQ-F3-COM-036). |
| *Ficheiro produzido inválido.* | No passo 6, o sistema descarta o ficheiro e trata o caso como falha desse vídeo (OUTPUT_CHECK_FAILED). |

## Pós-condições

| Tipo | Resultado |
| --- | --- |
| *Garantia de Sucesso* | Cada vídeo escolhido tem como resultado um vídeo sem som, um vídeo com o novo som ou um M4A. Os originais ficam iguais. As operações ficam debitadas (só Free). |
| *Garantia Mínima* | Um vídeo que falha não tem resultado parcial e as suas operações são devolvidas. Num cancelamento não há resultados novos. Os originais ficam iguais. |

## Regras de negócio e restrições

| ID | Regra |
| --- | --- |
| *RN1* | Só utilizadores Free e Premium com permissão de edição podem gerir o áudio. |
| *RN2* | A ferramenta tem três modos: remover, substituir e extrair. |
| *RN3* | Remover e substituir aplicam-se a todos os vídeos, a um vídeo ou ao vídeo final. Extrair aplica-se a todos os vídeos ou a um vídeo. O vídeo final só se pode escolher quando o projeto tem juntar. |
| *RN4* | Remover retira todas as faixas de som. Extrair usa a primeira faixa. Juntar e converter também usam a primeira, como na base; só um resultado igual ao original fica com todas. |
| *RN5* | Remover num vídeo sem som não altera o som e não gasta quota. O formato de saída segue a regra geral: um WebM sem som sai em MP4, se não houver converter. |
| *RN6* | O áudio de substituição é MP3 ou M4A, com um máximo de 50 MB por omissão nos dois perfis. O valor é configurável. |
| *RN7* | O áudio de substituição começa no início do vídeo e substitui todo o som. Se for mais curto, o resto fica em silêncio. Se for mais longo, é cortado. |
| *RN8* | Cada vídeo recebe no máximo uma ferramenta de áudio. O vídeo final conta como outro vídeo. |
| *RN9* | Extrair dá um M4A por vídeo e é sempre o último passo. O recorte temporal e a velocidade refletem-se no M4A; os efeitos de imagem e as legendas não. |
| *RN10* | Ordem: efeitos de cada vídeo, áudio de cada vídeo, juntar, áudio do vídeo final, converter. Cada passo é opcional. As legendas usam o som original. |
| *RN11* | Conta 1 operação por vídeo a que a ferramenta se aplica, e 1 no vídeo final. No modo extrair, só contam as ferramentas que alteram o som: recorte temporal, velocidade e extrair. |
| *RN12* | Os originais nunca são alterados. |
| *RN13* | A pré-visualização de um vídeo inclui o áudio desse vídeo. O áudio do vídeo final só se ouve no resultado. Com extrair áudio, mostra o vídeo com o seu som original, depois do recorte e da velocidade. |
| *RN14* | Combinações das ferramentas F3. Permitidas: qualquer efeito de vídeo, incluindo legendas, recorte temporal e velocidade, com qualquer ferramenta F3; juntar com remover ou substituir áudio; juntar com converter; remover ou substituir áudio com converter. Não permitidas: extrair áudio com juntar, com converter ou com extrair fotogramas; extrair fotogramas com juntar, com remover ou substituir áudio ou com converter. |
| *RN15* | Projetos: com um só vídeo, a ferramenta aplica-se a esse vídeo; com vários vídeos, aplica-se aos escolhidos e cada um tem o seu resultado; em projetos com imagens e vídeos, só afeta os vídeos. |
| *RN16* | O ficheiro de áudio carregado é apagado quando é trocado por outro, quando a ferramenta é retirada, ou quando o projeto ou a conta são apagados. Um ficheiro carregado e nunca usado é apagado com o projeto. Cada execução copia o ficheiro no arranque: enquanto a cópia não termina, ele não é apagado. |
| *RN17* | Uma ferramenta de áudio é retirada quando o seu alvo deixa de existir: o vídeo é eliminado, o projeto fica sem vídeos (alvo "todos os vídeos") ou, no caso do vídeo final, a junção é retirada. O utilizador é avisado de que a ferramenta foi retirada e porquê. |

## Assunções

| ID | Assunção |
| --- | --- |
| *A1* | A presença de som em cada vídeo é conhecida desde o carregamento, como na base. |
| *A2* | O vídeo final considera-se sem som quando nenhum dos vídeos da lista tem som depois da ferramenta de áudio de cada vídeo. |
| *A3* | O utilizador tem o direito de usar o ficheiro de áudio que carrega. |
| *A4* | A quota diária é reposta às 00:00 UTC, como na base. |

## Questões em aberto e resolução

| ID | Questão | Resolução / Decisão |
| --- | --- | --- |
| *Q1* | Pode combinar-se remover ou substituir áudio com extrair fotogramas? | Decidido: não. As imagens não têm som, por isso o utilizador gastaria quota sem efeito (REQ-F3-AUDIO-022). |
| *Q2* | No modo extrair, os efeitos de imagem contam para a quota? | Decidido: não, porque não mudam o M4A (REQ-F3-AUDIO-023). |
| *Q3* | Qual é o tamanho máximo do ficheiro de áudio? | Decidido: 50 MB por omissão nos dois perfis, configurável. São cerca de 20 min de MP3 a 320 kbps, o que chega para os 600 s Premium. |
| *Q4* | Com juntar configurado, o áudio aplica-se antes ou depois? | Decidido: o utilizador escolhe. "Cada vídeo" é antes de juntar e "vídeo final" é depois. |
| *Q5* | Um vídeo com várias faixas de som permite escolher uma? | Não nesta versão, como em PL2-G4/UC-VID-002 (Q2). Aplica-se a RN4. |
| *Q6* | O que acontece aos vídeos retirados da lista de juntar? | Se o áudio se aplica ao vídeo final, os retirados mantêm o seu som. Se se aplica a todos os vídeos, também os abrange. |
| *Q7* | Quando é apagado o ficheiro de áudio carregado? | Decidido: quando deixa de ser usado pelo projeto (RN16, REQ-F3-AUDIO-028). Se nunca chegou a ser usado, é apagado com o projeto. Mas nunca antes de uma execução em arranque o acabar de copiar (REQ-F3-AUDIO-029). |
| *Q8* | Substituir áudio pode ficar num conjunto de ferramentas? | Decidido: não, porque depende de um ficheiro do projeto. O resto do conjunto é guardado e o utilizador é avisado (REQ-F3-COM-032, REQ-F3-COM-033). |
| *Q9* | O que acontece à ferramenta quando o vídeo a que se aplica é eliminado, quando o projeto fica sem vídeos, ou quando a junção é retirada? | Decidido: a ferramenta é retirada, porque o seu alvo deixou de existir, e o utilizador é avisado (RN17, REQ-F3-AUDIO-030). |

## Requisitos funcionais

A coluna "Novo/Alt" compara com a base: NOVO não existe lá, ALT muda algo que já existe. A coluna "Refinamento" compara com a fase 1.

| ID | Requisito | Prioridade | Novo/Alt | Origem | Justificação | Critério de aceitação (teste de validade) | Refinamento |
| --- | --- | --- | --- | --- | --- | --- | --- |
| REQ-F3-AUDIO-001 | O sistema deve permitir escolher um dos modos de áudio: remover, substituir, extrair. | Deve ter | NOVO | UC-F3-02 (Passo 1, RN2); PL3-G5/REQ-VID-AUD-001, PL3-G5/REQ-VID-AUD-013, PL3-G5/REQ-VID-AUD-014 | Junta numa ferramenta as três ações sobre o som. | **TST-AUDIO-01**: Dado um projeto com 1 vídeo, Quando o utilizador abre "Gerir áudio", Então pode escolher exatamente remover, substituir ou extrair. | Novo |
| REQ-F3-AUDIO-002 | O sistema deve permitir escolher o alvo da ferramenta de áudio: todos os vídeos, um vídeo, vídeo final. | Deve ter | NOVO | UC-F3-02 (Passo 2, FA4, FA6, RN3, RN15); PL2-G4/UC-VID-002 (passo 1) | A fase 1 tratava um vídeo de cada vez; o lote exige uma regra para vários. | **TST-AUDIO-02**: Dado V1 e V2 com som, uma imagem e remover aplicado só a V1, Quando a execução termina, Então V1 não tem som, V2 mantém o som e a imagem não é afetada. | Refinado: além de um vídeo, aceita todos os vídeos ou o vídeo final. O alvo "vídeo final" só existe com juntar e não se aplica a extrair (RN3). |
| REQ-F3-AUDIO-003 | O sistema deve assinalar os vídeos sem som. | Deveria ter | NOVO | UC-F3-02 (Passo 1); PL2-G4/REQ-VID-AUDIO-001 | O utilizador sabe antes da execução onde a ferramenta não tem efeito. | **TST-AUDIO-03**: Dado V1 com som e V2 sem som, Quando o utilizador abre "Gerir áudio", Então só V2 tem a indicação "sem som". | Refinado: passa a informar em vez de bloquear. |
| REQ-F3-AUDIO-004 | O sistema deve produzir um vídeo sem faixas de som no modo remover. | Deve ter | NOVO | UC-F3-02 (Passo 5, RN4); PL2-G4/REQ-VID-AUDIO-005 | É o objetivo do modo remover. | **TST-AUDIO-04**: Dado um vídeo com 2 faixas de som, Quando o modo remover termina, Então o resultado tem 0 faixas de som. | Refinado: a cópia da imagem passa para o REQ-F3-AUDIO-006; sai o AVI. |
| REQ-F3-AUDIO-005 | O sistema deve conservar a duração, a resolução e os fps do vídeo nos modos remover e substituir. | Deve ter | NOVO | UC-F3-02 (Passos 5 e 6, Exceção 11, Garantia de Sucesso); PL2-G4/REQ-VID-AUDIO-006 | Mudar o som não pode mudar a imagem. Uma dimensão ímpar ganha um píxel se houver recodificação, como na base. | **TST-AUDIO-05**: Dado um vídeo de 45,2 s 1280×720 a 30 fps, Quando o som é substituído, Então o resultado tem 45,2 s (± 0,1 s), 1280×720 e 30 fps; Dado um ficheiro produzido com só 30 s, Quando o sistema o verifica, Então é descartado com OUTPUT_CHECK_FAILED. | Refinado: inclui substituir; a duração "exata" passa a ter tolerância. |
| REQ-F3-AUDIO-006 | O sistema deve manter a imagem idêntica à do original quando só altera o som de um vídeo H.264 de 8 bits. | Deveria ter | NOVO | UC-F3-02 (Passo 5); PL2-G4/REQ-VID-AUDIO-005 | Evita perda de qualidade e tempo de processamento. Em 10 bits a imagem é recodificada, porque muitos browsers não a reproduzem. Exceção: uma imagem que comece mais de 0,1 s depois do início do ficheiro também é recodificada, porque tem de ser preenchida desde 0. | **TST-AUDIO-06**: Dado um MP4 H.264/AAC sem efeitos, Quando o som é removido, Então todos os fotogramas do resultado são iguais aos do original; Dado um MP4 H.264 de 10 bits, Então a imagem do resultado é H.264 de 8 bits. | Refinado: descreve o resultado e não a técnica. |
| REQ-F3-AUDIO-007 | O sistema deve aceitar um vídeo sem som no modo remover. | Deve ter | NOVO | UC-F3-02 (FA1, RN5); PL2-G4/REQ-VID-AUDIO-002 | No lote, um vídeo sem som não deve impedir os outros. O formato segue a regra geral: um WebM sai em MP4 e a sua imagem é recodificada. | **TST-AUDIO-07**: Dado V1 com som e V2 sem som, ambos MP4 H.264, Quando o modo remover se aplica aos dois, Então a execução termina sem erros e V2 tem os mesmos fotogramas do original; Dado um WebM sem som, Então sai em MP4, sem faixa de som, e não conta operações. | Refinado: a fase 1 rejeitava o pedido; agora o vídeo é aceite e o seu som não muda. |
| REQ-F3-AUDIO-008 | O sistema deve excluir da contagem de operações a remoção num vídeo sem som. | Deve ter | NOVO | UC-F3-02 (FA1, RN5); PL2-G4/REQ-VID-AUDIO-003 | O utilizador não paga um passo sem efeito. | **TST-AUDIO-08**: Dado um utilizador Free com 5 operações, V1 com som e V2 sem som, Quando remove o som dos dois, Então fica com 4 operações disponíveis. | Refinado: aplica-se a um pedido aceite e não a uma rejeição. |
| REQ-F3-AUDIO-009 | O sistema deve aceitar ficheiros MP3 e M4A como áudio de substituição. | Deve ter | NOVO | UC-F3-02 (Passo 2, RN6); PL3-G5/REQ-VID-AUD-004, PL3-G5/REQ-VID-AUD-005 | São formatos comuns de música e de gravação. | **TST-AUDIO-09**: Dado um MP3 e um M4A válidos de 30 s, Quando o utilizador carrega cada um, Então ambos são aceites. | Novo |
| REQ-F3-AUDIO-010 | O sistema deve validar o conteúdo do áudio de substituição antes de o aceitar. | Deve ter | NOVO | UC-F3-02 (Passo 2, Exceção 1, RN6); PL3-G5/REQ-VID-AUD-006 | Deteta o problema antes de gastar quota. | **TST-AUDIO-10**: Dado um WAV, um MP3 corrompido e um ficheiro de texto com extensão .mp3, Quando o utilizador carrega cada um, Então os três são rejeitados com UNSUPPORTED_AUDIO. | Novo |
| REQ-F3-AUDIO-011 | O sistema deve rejeitar um áudio de substituição com tamanho superior ao limite. | Deve ter | NOVO | UC-F3-02 (Passo 2, Exceção 2, RN6, Q3); Fase 3: um novo carregamento precisa de limite para produção | Protege a memória e o armazenamento. | **TST-AUDIO-11**: Dado o limite por omissão de 50 MB, Quando um utilizador Free e um Premium carregam um MP3 de 51 MB, Então ambos recebem LIMIT_EXCEEDED com "50 MB". | Novo |
| REQ-F3-AUDIO-012 | O sistema deve usar o ficheiro de áudio escolhido como único som do vídeo no modo substituir. | Deve ter | NOVO | UC-F3-02 (Passo 5, RN7); PL3-G5/UC-VID-007 (passo 6) | É o objetivo do modo substituir. | **TST-AUDIO-12**: Dado um vídeo com um tom de 440 Hz e um MP3 com um tom de 1000 Hz, ambos de 10 s, Quando o modo substituir termina, Então o resultado só tem o tom de 1000 Hz. | Novo |
| REQ-F3-AUDIO-013 | O sistema deve deixar em silêncio o tempo do vídeo que o áudio de substituição não cobre. | Deve ter | NOVO | UC-F3-02 (FA2, RN7); PL3-G5/REQ-VID-AUD-009 | Comportamento previsível, sem repetir a música. | **TST-AUDIO-13**: Dado um vídeo de 60 s e um MP3 de 30 s, Quando o modo substituir termina, Então o resultado tem 60 s, com som até aos 30 s e silêncio depois. | Novo |
| REQ-F3-AUDIO-014 | O sistema deve cortar o áudio de substituição no fim do vídeo. | Deve ter | NOVO | UC-F3-02 (FA3, RN7); PL3-G5/REQ-VID-AUD-008 | O som não pode prolongar o vídeo. | **TST-AUDIO-14**: Dado um vídeo de 20 s e um MP3 de 180 s, Quando o modo substituir termina, Então o resultado tem 20 s (± 0,1 s). | Novo |
| REQ-F3-AUDIO-015 | O sistema deve manter o áudio de substituição contínuo ao longo do vídeo final. | Deve ter | NOVO | UC-F3-02 (FA4, RN3); Fase 3: resulta da combinação com juntar | Permite uma só música para todos os vídeos juntos. | **TST-AUDIO-15**: Dado 3 vídeos de 20 s e um MP3 de 60 s com um tom contínuo, Quando o som do vídeo final é substituído, Então o tom não tem interrupções aos 20 s nem aos 40 s. | Novo |
| REQ-F3-AUDIO-016 | O sistema deve rejeitar uma segunda ferramenta de áudio para o mesmo vídeo. | Deveria ter | NOVO | UC-F3-02 (Exceção 3, RN8); Fase 3: as ferramentas do projeto podem repetir-se | Remover e substituir no mesmo vídeo anulam-se. | **TST-AUDIO-16**: Dado remover aplicado a todos os vídeos, Quando o utilizador acrescenta substituir para V1, Então recebe INVALID_CHAIN; Quando o acrescenta para o vídeo final, Então é aceite. | Novo |
| REQ-F3-AUDIO-017 | O sistema deve produzir um ficheiro M4A por cada vídeo com som no modo extrair. | Deve ter | NOVO | UC-F3-02 (Passo 6, RN9, RN15); PL3-G5/REQ-VID-AUD-011 | É o objetivo do modo extrair. | **TST-AUDIO-17**: Dado 3 vídeos de 10 s com som, Quando o modo extrair termina, Então há 3 ficheiros M4A de 10 s (± 0,1 s) e nenhum vídeo nos resultados. | Novo |
| REQ-F3-AUDIO-018 | O sistema deve aplicar ao M4A o recorte temporal e a velocidade do vídeo. | Deve ter | NOVO | UC-F3-02 (Passo 5, RN9); Fase 3: extrair é o último passo e parte do vídeo editado | O utilizador espera o som do vídeo que editou. | **TST-AUDIO-18**: Dado um vídeo de 20 s recortado para 10 s com velocidade 2×, Quando o modo extrair termina, Então o M4A tem 5 s (± 0,1 s). | Novo |
| REQ-F3-AUDIO-019 | O sistema deve dar erro a cada vídeo sem som no modo extrair. | Deve ter | NOVO | UC-F3-02 (Exceção 4); PL3-G5/REQ-VID-AUD-010 | Não existe som para extrair e o utilizador tem de saber porque falta um ficheiro. | **TST-AUDIO-19**: Dado um utilizador Free com 5 operações, V1 com som e V2 sem som, Quando o modo extrair termina, Então há um M4A de V1, um erro NO_AUDIO_STREAM com o nome de V2 e 4 operações disponíveis. | Novo |
| REQ-F3-AUDIO-020 | O sistema deve disponibilizar cada M4A nos resultados do projeto. | Deve ter | NOVO | UC-F3-02 (Passo 7); PL3-G5/REQ-VID-AUD-015 | O utilizador encontra o M4A no mesmo sítio dos outros resultados. | **TST-AUDIO-20**: Dado uma extração com 2 vídeos, Quando o utilizador abre os resultados, Então pode descarregar os 2 M4A em separado ou no pacote com todos. | Novo |
| REQ-F3-AUDIO-021 | O sistema deve rejeitar a extração de áudio em conjunto com qualquer destas ferramentas: juntar, converter, extrair fotogramas. | Deve ter | NOVO | UC-F3-02 (Exceção 5, RN9, RN14); Fase 3: extrair é o último passo e não dá um vídeo | Cada uma destas ferramentas precisa de um vídeo ou é também o último passo. | **TST-AUDIO-21**: Dado um projeto com extrair áudio, Quando o utilizador tenta acrescentar juntar, converter e extrair fotogramas, um de cada vez, Então recebe INVALID_CHAIN nos três casos. | Novo |
| REQ-F3-AUDIO-022 | O sistema deve rejeitar os modos remover e substituir numa execução com extração de fotogramas. | Deveria ter | NOVO | UC-F3-02 (Exceção 5, RN14, Q1); Fase 3: a extração de fotogramas não existia na base da fase 1 | As imagens não têm som, por isso o utilizador gastaria quota sem efeito (Q1). | **TST-AUDIO-22**: Dado um projeto com extrair fotogramas, Quando o utilizador acrescenta remover áudio, Então recebe INVALID_CHAIN e as ferramentas do projeto ficam iguais. | Novo |
| REQ-F3-AUDIO-023 | O sistema deve contar no modo extrair só as ferramentas que alteram o som. | Deveria ter | ALT | UC-F3-02 (Passo 4, RN11, Q2); Fase 3: a regra da base conta todos os efeitos | O utilizador não paga efeitos que não se notam no M4A. | **TST-AUDIO-23**: Dado um utilizador Free com 5 operações e 1 vídeo com brilho, recorte temporal e extrair, Quando a execução começa, Então fica com 3 operações disponíveis. | Novo |
| REQ-F3-AUDIO-028 | O sistema deve apagar o áudio de substituição que deixa de ser usado pelo projeto. | Deve ter | NOVO | UC-F3-02 (FA10, RN16, Q7); Fase 3: a base só apaga imagens e vídeos, e ao apagar uma conta chama um endereço errado e não apaga os projetos | Evita ocupar espaço e guardar ficheiros do utilizador sem necessidade. | **TST-AUDIO-28**: Dado um projeto com substituir áudio e o ficheiro a.mp3, Quando o utilizador troca a.mp3 por b.mp3, Então a.mp3 deixa de existir no armazenamento; Quando retira a ferramenta, Então b.mp3 deixa de existir. Dado um projeto com um ficheiro usado e outro carregado e nunca usado, Quando o projeto é apagado, Então os dois deixam de existir. Dado um utilizador com 2 projetos com áudio, um deles com uma execução em curso, Quando apaga a conta, Então os projetos, os áudios e a pasta da execução deixam de existir. | Novo |
| REQ-F3-AUDIO-029 | O sistema deve conservar o áudio de substituição até cada execução em arranque o copiar. | Deve ter | NOVO | UC-F3-02 (RN16, Q7); Fase 3: a execução trabalha com a sua própria cópia | Apagar o ficheiro a meio da cópia faria falhar o arranque. Depois da cópia, já não é preciso. | **TST-AUDIO-29**: Dado uma execução que está a copiar a.mp3, Quando o utilizador retira a ferramenta, Então a.mp3 existe até a cópia terminar e deixa de existir a seguir; Dado uma execução que já copiou a.mp3, Quando retira a ferramenta, Então a.mp3 é apagado logo. | Novo |
| REQ-F3-AUDIO-030 | O sistema deve retirar do projeto, com aviso ao utilizador, a ferramenta de áudio cujo alvo deixa de existir. | Deveria ter | NOVO | UC-F3-02 (FA11, RN17, Q9); Fase 3: o projeto pode mudar depois de a ferramenta ser guardada | Uma ferramenta sem alvo não tem efeito, e retirá-la sem aviso confundiria o utilizador. | **TST-AUDIO-30**: Dado remover áudio só em V1 e substituir áudio do vídeo final, Quando V1 é eliminado, Então remover áudio sai do projeto; Quando juntar é retirada, Então substituir áudio sai do projeto. Dado remover áudio em todos os vídeos, Quando o último vídeo é eliminado, Então remover áudio sai do projeto. Nos três casos, o utilizador vê um aviso com o nome da ferramenta retirada e o motivo. | Novo |
| REQ-F3-AUDIO-031 | O sistema deve rejeitar uma ferramenta de áudio num projeto sem vídeos. | Deveria ter | NOVO | UC-F3-02 (Exceção 9, RN15); Fase 3: a base aceita a ferramenta e só falha na execução | O utilizador sabe logo que a ferramenta não se aplica a imagens. | **TST-AUDIO-31**: Dado um projeto só com imagens, Quando o utilizador acrescenta remover áudio, Então recebe INSUFFICIENT_INPUTS e as ferramentas do projeto ficam iguais. | Novo |

## Requisitos não funcionais

| ID | Requisito | Qualidade | Prioridade | Novo/Alt | Origem | Critério (teste de validade) |
| --- | --- | --- | --- | --- | --- | --- |
| REQ-F3-AUDIO-024 | O sistema deve concluir a remoção do som de um vídeo H.264 de 60 s em ≤ 30 s. | Eficiência de desempenho / Desempenho | Deveria ter | NOVO | UC-F3-02 (Passo 5); PL2-G4/UC-VID-002 (A2) | **TST-AUDIO-24**: Dado um MP4 H.264 de 60 s 1920×1080 sem efeitos, Quando são feitas 20 remoções seguidas, Então pelo menos 19 terminam em ≤ 30 s. |
| REQ-F3-AUDIO-025 | O sistema deve produzir ficheiros de som reproduzíveis nos browsers de referência. | Compatibilidade / Operacional | Deve ter | NOVO | UC-F3-02 (Passo 7); PL2-G4/REQ-VID-NFR-022 | **TST-AUDIO-25**: Dado um vídeo com som substituído e um M4A extraído, ambos de 60 s, Quando são abertos no Chrome e no Firefox, Então reproduzem do início ao fim com som. |
| REQ-F3-AUDIO-026 | O sistema deve limitar o acesso ao áudio de substituição a quem tem acesso ao projeto. | Segurança / Segurança | Deve ter | NOVO | UC-F3-02 (Passo 2); PL2-G4/REQ-VID-NFR-015 | **TST-AUDIO-26**: Dado um áudio carregado por A, Quando B, sem partilha ou com a sessão expirada, tenta carregar um áudio ou usar o de A nesse projeto, Então recebe HTTP 401; Quando B usa `?owner=A` sem `share`, ou um `share` inventado para ler a lista de projetos de A ou alterar a conta de A, Então recebe HTTP 401 e nada muda; Quando B tem partilha só de leitura e tenta carregar ou usar um áudio, Então recebe PERMISSION_DENIED; Quando tem partilha de edição, Então é aceite; Dado uma ligação de partilha, Quando um utilizador com login a abre, Então vê o projeto se for válida e o aviso se tiver sido revogada; Quando a abre sem login, Então a página pede login; Quando B usa o identificador do áudio de A num projeto do próprio B, Então recebe INVALID_PARAMETERS; Quando alguém pede o ficheiro em `/s3/` sem ligação assinada, ou abre `/s3-console/`, Então não recebe ficheiros nem listagens; Quando outra máquina tenta ligar-se aos portos publicados, Então só o 8080 aceita. |
| REQ-F3-AUDIO-027 | O sistema deve iniciar o áudio de substituição com um desvio ≤ 100 ms do início do vídeo. | Adequação funcional / Desempenho | Deve ter | NOVO | UC-F3-02 (RN7); Fase 3: sem número, a sincronia não se pode testar | **TST-AUDIO-27**: Dado um vídeo com um clarão aos 5 s e um áudio com um apito aos 5 s, Quando o som é substituído, Então a diferença entre clarão e apito é ≤ 100 ms. |

### Alvos MVP e valores alvo

| ID | Alvo MVP | Valor alvo (produção) | Condições de verificação |
| --- | --- | --- | --- |
| REQ-F3-AUDIO-024 | ≤ 30 s em 95% das remoções (a confirmar por medição). Proposta própria: a imagem não é recodificada. | ≤ 10 s em 95% das remoções (a confirmar por medição). | MP4 H.264/AAC de 60 s 1920×1080 a 30 fps, até 100 MB, perfil Free, 1 execução de cada vez. Medir do início do processamento ao resultado, sem tempo de espera. Registar a máquina. Com `FREE_DAILY_OP` a 1000 (`F3-testes.md`, secção 5.1). |
| REQ-F3-AUDIO-025 | Reprodução completa no Chrome e no Firefox. | Reprodução completa no Chrome, Firefox, Safari e Edge. | MP4 com áudio vindo de MP3, MP4 com áudio vindo de M4A e um M4A extraído, 60 s cada, perfil Free. Registar as versões estáveis usadas. |
| REQ-F3-AUDIO-026 | 0 acessos permitidos a quem não tem acesso ao projeto. | 0 acessos permitidos, com ligações temporárias que expiram em ≤ 15 min. O prazo vem do PL2-G4; na base são 60 min. | 4 casos no projeto de A: outro utilizador Free sem partilha (401), anónimo sem partilha (401), sessão expirada (401) e partilha só de leitura (PERMISSION_DENIED). Com a sessão de B, mais três que dão 401 e não mudam nada: `?owner=A` sem `share`, a lista de projetos de A com `share` inventado e a alteração da conta de A com `share` inventado. Mais dois: o identificador do áudio de A num projeto de B (INVALID_PARAMETERS) e a leitura em `/s3/` sem ligação assinada (recusada). Fora da aplicação, mais dois: `/s3-console/` não devolve ficheiros nem listagens, e só o porto 8080 aceita ligações de outra máquina. As partilhas válidas, de leitura e de edição, continuam a funcionar. Na página de partilha, 3 casos: ligação válida com login, ligação revogada com login e ligação válida sem login. Só com contas de teste. Não há nenhum pedido para ler o áudio carregado. |
| REQ-F3-AUDIO-027 | ≤ 100 ms (a confirmar por medição). Proposta própria, igual ao REQ-F3-MERGE-027. | ≤ 40 ms, um fotograma a 25 fps (a confirmar por medição). | Vídeo sintético de 10 s a 25 fps, com MP3 e com M4A, perfil Free. Medir no ficheiro produzido. |

## Ideias de outras equipas

| Origem | Ideia | Decisão | Requisito ou motivo |
| --- | --- | --- | --- |
| PL3-G5/UC-VID-007 (passo 6) | Substituir o som por um ficheiro | Aceite | REQ-F3-AUDIO-009 a REQ-F3-AUDIO-015 |
| PL3-G5/REQ-VID-AUD-011 | Extrair o som para M4A | Aceite, com um ficheiro por vídeo do lote | REQ-F3-AUDIO-017 |
| PL3-G5/UC-VID-007 (FA2) | Silêncio se o áudio for curto, corte se for longo | Aceite | REQ-F3-AUDIO-013, REQ-F3-AUDIO-014 |
| PL3-G5/UC-VID-007 (FA1) | Aviso ao remover e erro ao extrair num vídeo sem som | Adaptada: ao remover, o som não muda e não há erro; ao extrair, o erro é só desse vídeo | REQ-F3-AUDIO-007, REQ-F3-AUDIO-019 |
| PL3-G5/REQ-VID-AUD-015 | Entregar o M4A sem o guardar no projeto | Adaptada: fica nos resultados, como na base | REQ-F3-AUDIO-020 |
| PL3-G5/REQ-VID-AUD-003 | Usar o som de outro vídeo | Rejeitada | Decidido aceitar só MP3 e M4A. O utilizador pode extrair primeiro o M4A. |
| PL3-G5/REQ-VID-AUD-007 | Escolher um intervalo do áudio | Rejeitada | Fora do âmbito desta versão. |
| PL3-G5/UC-VID-007 (RN2) | Gerir áudio sem gastar quota | Rejeitada | Contraria a regra da base, que conta cada efeito por vídeo. |
