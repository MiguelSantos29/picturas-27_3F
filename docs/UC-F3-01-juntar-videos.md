# UC-F3-01 — Juntar vídeos

## Cabeçalho

| Secção | Detalhes |
| --- | --- |
| *ID do Caso de Uso* | UC-F3-01 |
| *Nome* | Juntar vídeos |
| *Versão* | v1.1 |
| *Autor* | Miguel Santos (PL2-G4) |
| *Data* | 2026-12-28 |
| *Origem* | Base: PL2-G4/UC-VID-012 e PL2-G4/REQ-VID-CONCAT-*. Ideias pontuais: PL5-G4/UC-VID-003. |
| *Objetivo* | Permitir ao utilizador juntar dois ou mais vídeos do projeto num único vídeo final, pela ordem que definir. Termos: glossário em `F3-modelos.md`. |
| *Âmbito* | Ferramentas e processamento em lote dos projetos do PictuRAS. |
| *Ator Principal* | Utilizador com perfil *Free* ou *Premium* e permissão de edição no projeto. |
| *Stakeholders e Interesses* | - *Utilizador*: quer um só vídeo a partir de vários, com a ordem que escolheu.<br> - *Sistema PictuRAS*: deve produzir um vídeo contínuo mesmo com vídeos de resolução, fps ou som diferentes.<br> - *Administrador*: quer limitar a duração, o tamanho e o espaço em disco usados. |
| *Pré-condições* | - O utilizador tem sessão iniciada.<br> - O utilizador tem permissão de edição no projeto.<br> - Os vídeos do projeto foram aceites no carregamento (MP4, MOV ou WebM). |
| *Trigger* | O utilizador escolhe a ferramenta "Juntar vídeos". |

## Fluxo principal

| Passo | Ação do Ator | Resposta do Sistema |
| --- | --- | --- |
| 1 | O utilizador abre o projeto e escolhe "Juntar vídeos". | O sistema verifica que o projeto tem pelo menos dois vídeos. |
| 2 | — | O sistema apresenta a lista com todos os vídeos do projeto, pela ordem do projeto. Mostra a duração total estimada e os ajustes que vai fazer a cada vídeo. |
| 3 | O utilizador muda a ordem dos vídeos. | O sistema atualiza a lista, a duração total e os ajustes. |
| 4 | O utilizador guarda a configuração. | O sistema acrescenta a junção às ferramentas do projeto, depois dos efeitos (REQ-F3-COM-003). |
| 5 | O utilizador confirma a execução. | O sistema apresenta o número de operações, valida as combinações, a duração total, o tamanho total, o espaço em disco e a quota, e debita as operações. |
| 6 | — | O sistema aplica os efeitos a cada vídeo e espera que todos os vídeos da lista estejam prontos. |
| 7 | — | O sistema junta os vídeos pela ordem da lista. Ajusta a resolução e os fps aos do primeiro vídeo, com barras pretas e silêncio quando necessário, passa o som a estéreo a 48 kHz e mostra o progresso. |
| 8 | — | O sistema aplica as ferramentas seguintes, verifica o vídeo final e guarda-o como resultado. |
| 9 | O utilizador abre os resultados. | O sistema apresenta o vídeo final, os vídeos retirados da lista e as imagens processadas. |

## Fluxos alternativos

| Fluxo | Descrição |
| --- | --- |
| *FA1 – Retirar um vídeo da lista* | No passo 3, o utilizador retira um vídeo → O sistema atualiza a lista e a duração total. O vídeo sai como resultado normal e pode voltar a entrar na lista. |
| *FA2 – Mudança nos vídeos do projeto* | Depois do passo 4, é carregado ou eliminado um vídeo → O sistema acrescenta o vídeo novo no fim da lista ou retira o eliminado. |
| *FA3 – Projeto com imagens e vídeos* | No passo 2, o projeto também tem imagens → O sistema mostra só os vídeos na lista. As imagens seguem o seu processamento habitual. Uma imagem sem ferramentas que se lhe apliquem sai como cópia igual, sem gastar quota. |
| *FA4 – Cancelamento* | Nos passos 6 a 8, o utilizador cancela → O sistema interrompe o processamento, descarta os resultados da execução e devolve as operações (REQ-F3-COM-008, REQ-F3-COM-012, REQ-F3-COM-013). Se já estiver a guardar os resultados, nada muda (RUN_FINISHED, REQ-F3-COM-038). |
| *FA5 – Perfil Premium* | No passo 5, o utilizador é Premium → O sistema aplica os limites Premium e não debita quota (REQ-F3-COM-023). |
| *FA6 – Guardar num conjunto de ferramentas* | Depois do passo 4, o utilizador guarda as ferramentas num conjunto → O sistema guarda a junção sem a lista de vídeos. Um recorte ou uma velocidade definidos para um vídeo ficam de fora, com aviso. Ao aplicar o conjunto, a lista tem todos os vídeos do projeto de destino, e um recorte ou uma velocidade que venham num conjunto antigo são ignorados, com aviso (REQ-F3-COM-031 a REQ-F3-COM-034). |
| *FA7 – Alterar ferramentas durante a execução* | Nos passos 6 a 8, o utilizador altera as ferramentas do projeto → O sistema cancela a execução e devolve as operações (REQ-F3-COM-040). Se já estiver a guardar os resultados, aceita a alteração e termina com o que tinha (RC6). |

## Exceções

Faltam aqui os erros que são iguais nos três casos de uso e que estão no catálogo de `F3-contratos.md`, secção 5: PERMISSION_DENIED, PROFILE_NOT_ALLOWED, INVALID_PARAMETERS, SOURCE_UNAVAILABLE, PROCESSING_INTERRUPTED e RUN_CANCELLED. Quando há um código mais preciso do que PROCESSING_FAILED, usa-se esse.

| Condição | Comportamento do Sistema |
| --- | --- |
| *Menos de dois vídeos na lista (inclui projetos com um só vídeo).* | Nos passos 1, 4 ou 5, o sistema rejeita a junção (INSUFFICIENT_INPUTS). |
| *Duração total acima do limite do perfil.* | No passo 5, o sistema rejeita a execução e indica a duração total e o limite (LIMIT_EXCEEDED). |
| *Tamanho total acima do limite do perfil.* | No passo 5, o sistema rejeita a execução e indica o tamanho total e o limite (LIMIT_EXCEEDED). |
| *Quota diária insuficiente.* | No passo 5, o sistema rejeita a execução (QUOTA_EXCEEDED, REQ-F3-COM-007). |
| *Combinação não permitida.* | Nos passos 4 ou 5, o sistema rejeita a junção e indica a ferramenta incompatível (INVALID_CHAIN, REQ-F3-COM-004). |
| *Falha num vídeo da lista ou na junção.* | Nos passos 6 a 8, o sistema descarta o vídeo final, devolve as operações dos vídeos da lista, da junção e das ferramentas do vídeo final, e avisa o utilizador (PROCESSING_FAILED). Os vídeos retirados e as imagens não são afetados. |
| *Outra execução em curso no projeto.* | No passo 5, o sistema rejeita a execução (PROJECT_BUSY, REQ-F3-COM-021). |
| *Espaço em disco insuficiente.* | No passo 5, o sistema rejeita a execução sem debitar operações (INSUFFICIENT_STORAGE). Se o espaço acabar nos passos 6 a 8, trata o caso como falha com o mesmo código. |
| *Vídeo final inválido.* | No passo 8, o sistema descarta o vídeo final e trata o caso como falha (OUTPUT_CHECK_FAILED). |
| *Execução expirada.* | Nos passos 6 a 8, a execução fica sem atividade até ao prazo. O sistema termina-a sem vídeo final e devolve as operações dos vídeos da lista, da junção e das ferramentas do vídeo final. Os vídeos retirados e as imagens já prontos ficam (PROCESSING_TIMEOUT, REQ-F3-COM-036). |

## Pós-condições

| Tipo | Resultado |
| --- | --- |
| *Garantia de Sucesso* | Existe um vídeo final com todos os vídeos da lista, pela ordem definida. Os vídeos retirados e as imagens têm os seus resultados normais. Os originais ficam iguais. As operações ficam debitadas (só Free). |
| *Garantia Mínima* | Em falha ou cancelamento não existe vídeo final, nem parcial, o utilizador é avisado e os originais ficam iguais. Num cancelamento, são devolvidas todas as operações. Numa falha da junção, são devolvidas as dos vídeos da lista e do vídeo final; os vídeos retirados já prontos ficam e são pagos. |

## Regras de negócio e restrições

| ID | Regra |
| --- | --- |
| *RN1* | Só utilizadores Free e Premium com permissão de edição podem juntar vídeos. |
| *RN2* | Por omissão, a lista tem todos os vídeos do projeto, pela ordem apresentada. As imagens nunca entram na lista. |
| *RN3* | A lista tem no mínimo dois vídeos e não tem máximo. Cada vídeo aparece uma só vez. |
| *RN4* | A soma das durações e a soma dos tamanhos respeitam os limites do perfil de quem executa: Free 60 s e 100 MB, Premium 600 s e 1 GB. A duração conta depois do recorte temporal e da velocidade, também quando o vídeo é abrandado: 20 s a 0,5× contam 40 s. A soma tem uma tolerância de 0,1 s, porque a duração lida num ficheiro raramente é exata. O tamanho é o dos originais. |
| *RN5* | O vídeo final tem a resolução e os fps do primeiro vídeo da lista, depois dos efeitos. A resolução é a que se vê, já com a rotação guardada no ficheiro: um vídeo 1920×1080 com rotação de 90° conta como 1080×1920 (REQ-F3-COM-051). Se os fps variarem ao longo do vídeo, usa-se a média, como na base, e o vídeo final sai com fps constantes. Um vídeo com outra proporção leva barras pretas. |
| *RN6* | Um vídeo sem som ocupa o seu tempo com silêncio. |
| *RN7* | A passagem entre vídeos é um corte seco, sem transições. |
| *RN8* | Ordem: efeitos de cada vídeo, áudio de cada vídeo, juntar, áudio do vídeo final, converter. Cada passo é opcional. |
| *RN9* | A junção conta 1 operação, seja qual for o número de vídeos. Os efeitos contam 1 por vídeo e as ferramentas seguintes contam 1 no vídeo final. Converter o vídeo final conta sempre 1. Num vídeo retirado, a conversão é grátis só se o resultado for igual ao original (UC-F3-03, RN8). |
| *RN10* | Os originais nunca são alterados. |
| *RN11* | A pré-visualização mostra cada vídeo separado, sem a junção. |
| *RN12* | A junção é tudo ou nada: se um vídeo da lista falhar, não há vídeo final. Voltam as operações dos vídeos da lista, da junção, do áudio do vídeo final e da sua conversão. |
| *RN13* | Combinações das ferramentas F3. Permitidas: qualquer efeito de vídeo, incluindo legendas, recorte temporal e velocidade, com qualquer ferramenta F3; juntar com remover ou substituir áudio; juntar com converter; remover ou substituir áudio com converter. Não permitidas: extrair áudio com juntar, com converter ou com extrair fotogramas; extrair fotogramas com juntar, com remover ou substituir áudio ou com converter. |
| *RN14* | Projetos: com um só vídeo, a junção é rejeitada; com vários vídeos, juntam-se os da lista e os retirados saem separados; em projetos com imagens e vídeos, a junção só afeta os vídeos. |
| *RN15* | O vídeo final chama-se `<nome do projeto>-final`, com a extensão do formato. Os nomes repetidos seguem a regra comum (REQ-F3-COM-019). |
| *RN16* | O som do vídeo final é estéreo a 48 kHz, seja qual for o som de cada vídeo. Se nenhum vídeo da lista tem som, depois do áudio de cada vídeo, o vídeo final também não tem. |

## Assunções

| ID | Assunção |
| --- | --- |
| *A1* | Os vídeos do projeto já respeitam, um a um, os limites e os formatos verificados no carregamento. |
| *A2* | A quota diária é reposta às 00:00 UTC, como na base. |
| *A3* | As legendas são gravadas na imagem de cada vídeo antes da junção, por isso acompanham o vídeo sem tratamento adicional. |

## Questões em aberto e resolução

| ID | Questão | Resolução / Decisão |
| --- | --- | --- |
| *Q1* | Pode juntar-se vídeos e extrair fotogramas na mesma execução? | Decidido: não. A extração dá até 100 imagens por vídeo e é o passo final único. Quem precisar pode descarregar o vídeo final e carregá-lo noutro projeto (REQ-F3-MERGE-023). |
| *Q2* | O mesmo vídeo pode entrar duas vezes na lista, como na fase 1? | Decidido: não. Cada vídeo do projeto entra uma vez, a partir da lista (REQ-F3-MERGE-001). |
| *Q3* | A duração total conta-se antes ou depois do recorte temporal e da velocidade? | Decidido: depois, também quando o vídeo é abrandado, porque é essa a duração do vídeo final (RN4). |
| *Q4* | Quantas operações conta a junção? | Decidido: 1. A regra da base conta por vídeo e a junção produz um só vídeo (REQ-F3-MERGE-021). |
| *Q5* | Que nome tem o vídeo final? | Decidido: `<nome do projeto>-final`, com a extensão do formato (RN15, REQ-F3-MERGE-030). |
| *Q6* | Que som tem o vídeo final quando os vídeos têm som diferente? | Decidido: sempre estéreo a 48 kHz (RN16, REQ-F3-MERGE-029). |
| *Q7* | Como se calcula o espaço em disco necessário? | Decidido: os ficheiros produzidos contam pela duração, resolução e fps, e as cópias dos originais contam pelo seu tamanho. Os ficheiros intermédios quase sem perda (DA-04) podem ser muito maiores do que os originais. O vídeo final conta com a resolução e os fps do primeiro vídeo. Os vídeos retirados e a cópia para o leitor também contam (REQ-F3-MERGE-026). |

## Requisitos funcionais

A coluna "Novo/Alt" compara com a base: NOVO não existe lá, ALT muda algo que já existe. A coluna "Refinamento" compara com a fase 1.

| ID | Requisito | Prioridade | Novo/Alt | Origem | Justificação | Critério de aceitação (teste de validade) | Refinamento |
| --- | --- | --- | --- | --- | --- | --- | --- |
| REQ-F3-MERGE-001 | O sistema deve preencher a lista com todos os vídeos do projeto, pela ordem do projeto. | Deve ter | NOVO | UC-F3-01 (Passo 2, RN2); PL2-G4/REQ-VID-CONCAT-001, PL2-G4/REQ-VID-CONCAT-002 | O caso mais comum é juntar todos os vídeos. Cada vídeo do projeto entra uma só vez, porque a lista é preenchida a partir dos vídeos do projeto. | **TST-MERGE-01**: Dado um projeto com V1, V2 e V3, Quando o utilizador abre a ferramenta, Então a lista mostra V1, V2, V3, cada um uma só vez. | Refinado: face a PL2-G4/REQ-VID-CONCAT-001, a lista começa preenchida e deixa de aceitar vídeos repetidos (Q2). |
| REQ-F3-MERGE-002 | O sistema deve permitir mudar a ordem dos vídeos da lista. | Deve ter | NOVO | UC-F3-01 (Passo 3); PL2-G4/REQ-VID-CONCAT-013 | O utilizador controla a ordem do vídeo final. | **TST-MERGE-02**: Dado a lista V1, V2, V3, Quando o utilizador move V3 para a primeira posição, Então a lista passa a V3, V1, V2. | Inalterado |
| REQ-F3-MERGE-003 | O sistema deve permitir escolher os vídeos do projeto que entram na lista. | Deve ter | NOVO | UC-F3-01 (FA1); PL2-G4/REQ-VID-CONCAT-003 | Nem todos os vídeos do projeto têm de ser juntos. | **TST-MERGE-03**: Dado a lista V1, V2, V3, Quando o utilizador retira V2, Então a lista passa a V1, V3; Quando volta a incluir V2, Então a lista passa a V1, V3, V2. | Refinado: um vídeo retirado pode voltar; prioridade sobe para "Deve ter". |
| REQ-F3-MERGE-004 | O sistema deve atualizar a lista quando os vídeos do projeto mudam. | Deve ter | NOVO | UC-F3-01 (FA2); Fase 3: a junção fica guardada no projeto, que pode mudar antes da execução | Evita juntar um vídeo eliminado ou esquecer um vídeo novo. | **TST-MERGE-04**: Dado a lista guardada V2, V1, Quando V3 é carregado e V1 é eliminado, Então a lista passa a V2, V3. | Novo |
| REQ-F3-MERGE-005 | O sistema deve apresentar a duração total estimada do vídeo final. | Deveria ter | NOVO | UC-F3-01 (Passos 2-3, RN4); PL2-G4/REQ-VID-CONCAT-004 | Mostra a distância ao limite do perfil antes da execução. | **TST-MERGE-05**: Dado vídeos de 20 s, 30 s e 10 s, o segundo com velocidade 2×, Quando a lista é apresentada, Então a duração estimada é 45 s. | Refinado: conta o recorte temporal e a velocidade; retirado "em tempo real". |
| REQ-F3-MERGE-006 | O sistema deve apresentar os ajustes previstos para cada vídeo da lista. | Deveria ter | NOVO | UC-F3-01 (Passos 2-3, RN5, RN6); PL5-G4/UC-VID-003 (passo 5); PL2-G4/REQ-VID-CONCAT-012 | O utilizador sabe antes da execução o que muda em cada vídeo. | **TST-MERGE-06**: Dado V1 1920×1080 a 30 fps com som e V2 1080×1920 a 25 fps sem som, Quando a lista é apresentada, Então V2 tem os avisos "1920×1080 com barras", "30 fps" e "silêncio". Repetir com V2 gravado em 1920×1080 com rotação de 90°: o aviso "1920×1080 com barras" mantém-se. | Refinado: além das propriedades do vídeo final, mostra o efeito em cada vídeo. |
| REQ-F3-MERGE-007 | O sistema deve apresentar o vídeo final com os fps do primeiro vídeo da lista. | Deve ter | NOVO | UC-F3-01 (Passo 7, RN5); PL2-G4/REQ-VID-CONCAT-008 | Um vídeo contínuo precisa de uma taxa de fotogramas única. | **TST-MERGE-07**: Dado um primeiro vídeo a 30 fps e um segundo a 25 fps, Quando a junção termina, Então o vídeo final tem 30 fps; Dado um primeiro vídeo com fps variáveis, Então o vídeo final tem fps constantes, iguais à média do primeiro (± 0,1). | Refinado: separado da resolução e das barras. |
| REQ-F3-MERGE-008 | O sistema deve apresentar o vídeo final com a resolução do primeiro vídeo da lista. | Deve ter | NOVO | UC-F3-01 (Passo 7, RN5); PL2-G4/REQ-VID-CONCAT-008 | O utilizador controla a resolução ao escolher o primeiro vídeo. | **TST-MERGE-08**: Dado um primeiro vídeo 1920×1080 e um segundo 1280×720, Quando a junção termina, Então o resultado tem 1920×1080. | Refinado: separado dos fps e das barras. |
| REQ-F3-MERGE-009 | O sistema deve preencher com barras pretas a área não ocupada por um vídeo de proporção diferente. | Deve ter | NOVO | UC-F3-01 (Passo 7, RN5); PL2-G4/REQ-VID-CONCAT-008 | Evita deformar ou cortar a imagem. | **TST-MERGE-09**: Dado um primeiro vídeo 1920×1080 e um segundo 1080×1920, Quando a junção termina, Então o segundo surge centrado, com cerca de 608×1080 e barras pretas dos dois lados. | Refinado: separado da resolução e dos fps. |
| REQ-F3-MERGE-010 | O sistema deve preencher com silêncio o tempo de cada vídeo sem som, quando outro vídeo da lista tem som. | Deve ter | NOVO | UC-F3-01 (Passo 7, RN6); PL2-G4/REQ-VID-CONCAT-009 | Mantém o som dos vídeos seguintes no instante certo. | **TST-MERGE-10**: Dado um vídeo sem som de 10 s entre dois vídeos de 10 s com som, Quando a junção termina, Então o vídeo final tem silêncio entre os 10 s e os 20 s e som no resto. | Refinado: retirada a referência técnica à faixa; se nenhum vídeo tem som, o vídeo final também não tem (UC-F3-02, A2). |
| REQ-F3-MERGE-011 | O sistema deve colocar os vídeos no vídeo final pela ordem da lista. | Deve ter | NOVO | UC-F3-01 (Passo 7); PL2-G4/REQ-VID-CONCAT-010 | É o objetivo do caso de uso. | **TST-MERGE-11**: Dado a lista com um vídeo vermelho de 20 s, um verde de 35 s e um azul de 5 s, Quando a junção termina, Então aos 10 s a imagem é vermelha, aos 40 s é verde e aos 58 s é azul. | Refinado: separado do corte seco; o formato passa para o UC-F3-03. |
| REQ-F3-MERGE-012 | O sistema deve passar de um vídeo para o seguinte com corte seco. | Deve ter | NOVO | UC-F3-01 (Passo 7, RN7); PL2-G4/REQ-VID-CONCAT-010 | As transições ficam fora do âmbito. | **TST-MERGE-12**: Dado um vídeo vermelho de 10 s seguido de um azul, ambos a 30 fps, Quando a junção termina, Então nenhum fotograma mistura as duas cores. | Refinado: separado da ordem. |
| REQ-F3-MERGE-013 | O sistema deve juntar os vídeos depois de aplicar os efeitos de cada um. | Deve ter | NOVO | UC-F3-01 (Passo 6, RN8); PL2-G4/UC-VID-012 (FA6) | O recorte e a velocidade são definidos para um vídeo concreto. | **TST-MERGE-13**: Dado V1 de 20 s recortado para 5 s e V2 de 10 s, Quando a junção termina, Então o vídeo final tem 15 s, com ± 0,1 s mais 1 fotograma por vídeo da lista (± 0,17 s a 30 fps), e V2 começa aos 5 s. | Refinado: na fase 1 era um fluxo alternativo; passa a requisito. |
| REQ-F3-MERGE-014 | O sistema deve rejeitar uma junção com menos de dois vídeos na lista. | Deve ter | NOVO | UC-F3-01 (Passo 1, Exceção 1, RN3, RN14); PL2-G4/REQ-VID-CONCAT-005 | Juntar um só vídeo não tem efeito. | **TST-MERGE-14**: Dado um projeto com 1 vídeo e 3 imagens, Quando o utilizador tenta configurar a junção, Então recebe INSUFFICIENT_INPUTS. | Refinado: retirado o código HTTP, que depende da implementação. |
| REQ-F3-MERGE-015 | O sistema deve rejeitar uma junção com duração total superior ao limite do perfil. | Deve ter | NOVO | UC-F3-01 (Passo 5, Exceção 2, RN4); PL2-G4/REQ-VID-CONCAT-007 | O vídeo final fica dentro do limite de qualquer vídeo do perfil. | **TST-MERGE-15**: Dado um utilizador Free com vídeos de 40 s e 25 s, Quando inicia a execução, Então recebe LIMIT_EXCEEDED com "65 s" e "60 s"; com 40 s e 20 s, a execução é aceite; com dois vídeos de 20 s, ambos a 0,5×, recebe LIMIT_EXCEEDED com "80 s". | Refinado: limites de 5 e 60 min passam para 60 s e 600 s; a duração conta depois da velocidade. |
| REQ-F3-MERGE-016 | O sistema deve rejeitar uma junção com tamanho total superior ao limite do perfil. | Deve ter | NOVO | UC-F3-01 (Passo 5, Exceção 3, RN4); PL5-G4/REQ-VID-CONCAT-007 | Sem número máximo de vídeos, o tamanho total protege o disco e a memória. | **TST-MERGE-16**: Dado um utilizador Free com vídeos de 60 MB e 50 MB, com 40 s no total, Quando inicia a execução, Então recebe LIMIT_EXCEEDED com "110 MB" e "100 MB". | Novo |
| REQ-F3-MERGE-017 | O sistema deve apresentar os vídeos retirados da lista como resultados separados. | Deve ter | NOVO | UC-F3-01 (Passo 9, FA1, RN14); Fase 3: no lote, todos os vídeos do projeto têm um resultado | O utilizador não perde a edição feita nesses vídeos. | **TST-MERGE-17**: Dado V1, V2 e V3 com brilho e V3 fora da lista, Quando a execução termina, Então os resultados são o vídeo final (V1, V2) e V3 com brilho. | Novo |
| REQ-F3-MERGE-018 | O sistema deve processar as imagens do projeto sem as incluir no vídeo final. | Deve ter | NOVO | UC-F3-01 (FA3, RN2, RN14); Fase 3: um projeto pode ter imagens e vídeos | Mantém o comportamento atual das imagens no lote. | **TST-MERGE-18**: Dado 2 vídeos de 10 s, 1 imagem, brilho e juntar, Quando a execução termina, Então os resultados são um vídeo de 20 s e a imagem com brilho; Dado o mesmo projeto só com juntar, Então a imagem do resultado é igual à original e a execução conta 1 operação. | Novo |
| REQ-F3-MERGE-019 | O sistema deve descartar o vídeo final quando o processamento de um vídeo da lista falha. | Deve ter | NOVO | UC-F3-01 (Exceções 6 e 8, RN12); PL2-G4/REQ-VID-CONCAT-011 | Evita um vídeo final em que falta conteúdo sem o utilizador saber. | **TST-MERGE-19**: Dado 4 vídeos na lista, Quando o terceiro falha, Então nenhum vídeo final aparece nos resultados e o utilizador recebe PROCESSING_FAILED com o nome do terceiro vídeo. | Refinado: o cancelamento passa para o REQ-F3-COM-013. |
| REQ-F3-MERGE-020 | O sistema deve devolver as operações de todos os vídeos da lista e do vídeo final quando a junção falha. | Deve ter | ALT | UC-F3-01 (Exceção 6, RN12); PL2-G4/REQ-VID-QUOTA-004 | Nenhum vídeo da lista deu resultado, mesmo que os seus efeitos tenham sido aplicados. As operações do vídeo final são a junção, o seu áudio e a sua conversão. | **TST-MERGE-20**: Dado um utilizador Free com 5 operações, 2 vídeos com brilho e juntar (3 operações), Quando a junção falha, Então volta a ter 5 operações disponíveis. Repetir com substituir o áudio do vídeo final e converter para WebM (5 operações): volta também a ter 5. | Refinado: concretizado para a junção. |
| REQ-F3-MERGE-021 | O sistema deve contar cada junção como 1 operação. | Deve ter | NOVO | UC-F3-01 (Passo 5, RN9); PL2-G4/UC-VID-012 (RN8) | A junção produz um só vídeo. | **TST-MERGE-21**: Dado um utilizador Free com 5 operações e 6 vídeos de 5 s sem efeitos, Quando inicia uma junção, Então fica com 4 operações disponíveis. | Refinado: passa de regra de negócio a requisito. |
| REQ-F3-MERGE-022 | O sistema deve verificar a duração do vídeo final antes de o disponibilizar. | Deve ter | NOVO | UC-F3-01 (Passo 8, Exceção 9); PL5-G4/UC-VID-003 (passo 9) | Deteta um vídeo final truncado que não causou erro. A tolerância é ± 0,1 s mais 1 fotograma por vídeo da lista, aos fps do vídeo final, porque cada vídeo é arredondado ao fotograma. | **TST-MERGE-22**: Dado uma junção de 30 s cujo ficheiro produzido tem só 20 s, Quando o sistema o verifica, Então o vídeo não aparece nos resultados e o utilizador recebe OUTPUT_CHECK_FAILED; Dado uma junção de 2 vídeos a 30 fps, com 30 s esperados (tolerância de 0,17 s), Então 29,9 s são aceites e 29,8 s não. | Novo |
| REQ-F3-MERGE-023 | O sistema deve rejeitar a junção numa execução com extração de fotogramas. | Deve ter | NOVO | UC-F3-01 (Exceção 5, RN13, Q1); Fase 3: a extração de fotogramas não existia na base da fase 1 | A extração é o passo final único e dá imagens, não um vídeo (Q1). | **TST-MERGE-23**: Dado um projeto com extrair fotogramas, Quando o utilizador acrescenta juntar, Então recebe INVALID_CHAIN e as ferramentas do projeto ficam iguais. | Novo |
| REQ-F3-MERGE-029 | O sistema deve produzir o som do vídeo final em estéreo a 48 kHz. | Deve ter | NOVO | UC-F3-01 (Passo 7, RN16, Q6); Fase 3: vídeos com som diferente não se podem juntar sem um formato comum | Sem um formato comum, o som pode falhar ou mudar de velocidade na passagem entre vídeos. | **TST-MERGE-29**: Dado um vídeo com som mono a 44,1 kHz e outro com som estéreo a 48 kHz, Quando a junção termina, Então o vídeo final tem 2 canais e 48 000 Hz. Repetir com um vídeo com 2 faixas de som: o vídeo final tem uma só faixa, com o som da primeira. | Novo |
| REQ-F3-MERGE-030 | O sistema deve dar ao vídeo final o nome do projeto seguido de "-final". | Deveria ter | NOVO | UC-F3-01 (Passo 8, RN15, Q5); Fase 3: o vídeo final não corresponde a nenhum original | O utilizador distingue o vídeo final dos outros resultados. | **TST-MERGE-30**: Dado o projeto "Férias" com a conversão para WebM, Quando a junção termina, Então o resultado chama-se "Férias-final.webm". | Novo |

## Requisitos não funcionais

| ID | Requisito | Qualidade | Prioridade | Novo/Alt | Origem | Critério (teste de validade) |
| --- | --- | --- | --- | --- | --- | --- |
| REQ-F3-MERGE-024 | O sistema deve concluir uma junção com 60 s de duração total em ≤ 4 min. | Eficiência de desempenho / Desempenho | Deveria ter | NOVO | UC-F3-01 (Passos 6-8); PL1-G1/REQ-VID-CONV-006 (valor de partida) | **TST-MERGE-24**: Dado 3 vídeos de 20 s 1920×1080, Quando são feitas 20 junções seguidas, Então pelo menos 19 terminam em ≤ 4 min. |
| REQ-F3-MERGE-025 | O sistema deve juntar 30 vídeos numa execução com ≤ 2 GB de memória. | Eficiência de desempenho / Desempenho | Deveria ter | NOVO | UC-F3-01 (RN3); PL2-G4/REQ-VID-NFR-018 | **TST-MERGE-25**: Dado 30 vídeos de 2 s 1920×1080, Quando um utilizador Premium os junta, Então a execução termina com um vídeo de 60 s (± 1,1 s) e o pico de memória é ≤ 2 GB. |
| REQ-F3-MERGE-026 | O sistema deve aceitar uma junção só com espaço livre em disco ≥ ao espaço estimado para os ficheiros temporários. | Fiabilidade / Operacional | Deveria ter | NOVO | UC-F3-01 (Passo 5, Exceção 8); PL5-G4/REQ-VID-QUAL-013 | **TST-MERGE-26**: Dado 2 vídeos de 10 s 1280×720 a 30 fps e 4 059 755 bytes cada (espaço estimado: 206,6 MiB), Quando o espaço livre é 206 MiB, Então a execução é rejeitada com INSUFFICIENT_STORAGE e a quota fica igual; com 207 MiB, é aceite. |
| REQ-F3-MERGE-027 | O sistema deve manter a diferença entre som e imagem do vídeo final em ≤ 100 ms. | Adequação funcional / Desempenho | Deve ter | NOVO | UC-F3-01 (RN6); PL2-G4/UC-VID-012 (RN6) | **TST-MERGE-27**: Dado 6 vídeos de 10 s, a 25 e a 30 fps, com um clarão e um apito simultâneos aos 5 s, Quando a junção termina, Então a diferença entre clarão e apito é ≤ 100 ms nos 6 pontos. |
| REQ-F3-MERGE-028 | O sistema deve permitir ordenar a lista só com o teclado. | Usabilidade / Usabilidade | Deveria ter | NOVO | UC-F3-01 (Passo 3); PL2-G4/UC-VID-012 (passo 3) | **TST-MERGE-28**: Dado uma lista com 5 vídeos, Quando o utilizador move o último para o início sem usar o rato, Então a nova ordem fica guardada. |

### Alvos MVP e valores alvo

| ID | Alvo MVP | Valor alvo (produção) | Condições de verificação |
| --- | --- | --- | --- |
| REQ-F3-MERGE-024 | ≤ 4 min em 95% das junções (a confirmar por medição). É o dobro do alvo do PL1-G1 para converter 60 s, porque há efeitos e junção. | ≤ 2 min em 95% das junções (a confirmar por medição). | 3 vídeos de 20 s 1920×1080 a 30 fps com som e brilho, perfil Free, 1 execução de cada vez. Medir do início do processamento ao resultado, sem tempo de espera. Registar a máquina. Com `FREE_DAILY_OP` a 1000 (`F3-testes.md`, secção 5.1). |
| REQ-F3-MERGE-025 | 30 vídeos com pico ≤ 2 GB (a confirmar por medição). 30 é o máximo Premium do PL5-G4; 2 GB é proposta própria. | 100 vídeos com pico ≤ 2 GB (a confirmar por medição). 100 é o número ensaiado pelo PL2-G4 na fase 1. | Vídeos de 2 s 1920×1080 a 30 fps, perfil Premium, 1 execução. Medir a memória máxima do serviço de vídeo durante a execução. |
| REQ-F3-MERGE-026 | Fórmula do espaço estimado em `F3-contratos.md`, limite L15 (a confirmar por medição). A verificação vem do PL5-G4; a fórmula é proposta própria. | Igual ao MVP, com 0 falhas por falta de espaço em 50 junções aceites. | Área de trabalho com espaço limitado, 2 vídeos de 10 s 1280×720 a 30 fps, perfil Free. Testar abaixo, no limite e acima. Repetir com 600 s em Premium (2 vídeos de 600 s, cada um recortado para 300 s) e medir o espaço máximo usado. |
| REQ-F3-MERGE-027 | ≤ 100 ms (a confirmar por medição). Proposta própria. | ≤ 40 ms, um fotograma a 25 fps (a confirmar por medição). | 6 vídeos sintéticos de 10 s, 3 a 25 fps e 3 a 30 fps, perfil Free. Medir no ficheiro produzido o instante do clarão e do apito. |
| REQ-F3-MERGE-028 | Sim: todas as posições se alcançam com o teclado. | Sim: igual ao MVP, com a nova posição anunciada por um leitor de ecrã. | Lista com 5 vídeos, perfil Free, versão estável atual do Chrome e do Firefox. |

## Ideias de outras equipas

| Origem | Ideia | Decisão | Requisito ou motivo |
| --- | --- | --- | --- |
| PL5-G4/REQ-VID-CONCAT-007 | Limitar o tamanho total dos vídeos a juntar | Aceite, com os limites oficiais | REQ-F3-MERGE-016 |
| PL5-G4/REQ-VID-QUAL-013 | Verificar o espaço em disco antes de juntar | Aceite, com outra fórmula (Q7) | REQ-F3-MERGE-026 |
| PL5-G4/UC-VID-003 (passo 9) | Validar o ficheiro produzido | Aceite | REQ-F3-MERGE-022 |
| PL5-G4/UC-VID-003 (passo 5) | Avisar dos ajustes feitos | Aceite, por vídeo e antes da execução | REQ-F3-MERGE-006 |
| PL5-G4/REQ-VID-CONCAT-009, PL5-G4/REQ-VID-CONCAT-010 | Usar a menor resolução e os menores fps dos vídeos | Rejeitada | Decidido usar os do primeiro vídeo, como no PL2-G4. |
| PL5-G4/REQ-VID-CONCAT-003 | Limitar o número de vídeos por perfil | Rejeitada | Contam a duração e o tamanho totais (RN4). |
| PL5-G4/REQ-VID-CONCAT-022 | Copiar as legendas editáveis para o vídeo final | Rejeitada | Na base, as legendas já estão gravadas na imagem (A3). |
