# Etapa 6: correções da inspeção

Ferramenta: Claude Code, com o modelo Claude Opus 5.6. Data: 2026-12-29.

"W" é o número em `inspecao-fase3.md` e "C" é um problema da outra inspeção.

## Prompt

````
Correções da inspeção da fase 3. Trabalha até ao fim sem parar. Junta todas as dúvidas numa lista numerada no fim.

REGRAS
- Cria o ramo f3/6-correcoes a partir de origin/main (d16f93e). Commits pequenos, em inglês. Sem push nem merge.
- Não uses rm, docker compose down -v nem prune. Não toques nos meus contentores nem nos meus dados. Usa a tua instância de teste.
- Não toques em docs/fase1/ nem copies texto de lá. Não ponhas inspecao-fase3.md nos commits.
- Código, comentários, README e AGENTS em inglês. Documentos avaliados e textos novos do ecrã em português.
- Cada correção de código leva um teste que falha antes e passa depois. Se um problema afinal não existir, não o corrijas: diz porquê.
- "W" é o número em inspecao-fase3.md. "C" é um problema novo, da outra inspeção.

DECISÕES SOBRE AS TUAS DÚVIDAS
1. Corrige os defeitos da base W1, W2, W3, W6 e W7. O W8 só se documenta.
2. W15, W16 e W17 ficam em média.
3. Completa os testes. O que não conseguires provocar mesmo passa a "parcial", com o motivo.
4. Sim, mas só na etapa do relatório. Agora não.
5. A coluna de origem fica no presente.
6. Sim, chega o docker compose config.

A. CÓDIGO: GRAVES E MÉDIOS
- W1 e W2. (a) No projects, user, owner, project, img, tool e x-caller-id têm de ser ObjectId de 24 hexadecimais; senão, 400 "Invalid identifier". shareId mantém a regra atual. (b) No gateway e no projects, share e owner, se vierem no endereço, têm de ser um só texto válido; objeto ou lista dá 400. (c) Todas as rotas e middlewares assíncronos do projects passam por um invólucro comum que entrega o erro ao tratamento final: 500 com texto genérico, sem dados internos, e a causa no registo. Nada pode ficar sem resposta. Não resolvas só com process.on("unhandledRejection"). Testa também uma falha da base de dados dentro de um middleware.
- C1. DELETE /:user/:project (projects/routes/projects.js, linha 1639): se algo falhar antes de apagar, 5xx. Se falhar depois de o projeto já estar apagado, regista a causa e responde 204. Um passo de limpeza que falhe não impede os seguintes.
- W3. O ZIP não pode usar uma pasta partilhada. Faz tudo em memória, como já acaba por acontecer, ou usa uma pasta única por pedido, apagada também em caso de erro. Teste com dois pedidos em simultâneo.
- W4. Na página de partilha, um M4A aparece com leitor de áudio.
- W5. No PDF, converte o WebP para PNG no browser antes de o incluir. Mostra um aviso se o PDF ou o ZIP falharem.
- W6. A chave da pré-visualização guardada passa a incluir o projeto.
- W7. O registo de conta não escreve o corpo do pedido nem o utilizador na consola. Confirma que o ramo de erro também não mostra a palavra-passe. Procura casos iguais nos outros serviços.
- C2. Conflito de versão (409 com serverVersion e sem code): merge-tool, audio-tool, convert-tool, conjuntos, assistente e applied-tools-list (reordenar, remover, desfazer) mostram hoje um erro genérico e não recarregam. O contrato, secção 5.3, promete "Conflito de edição" e recarregar. Passa handleProjectConflict de toolbar-button.tsx para um sítio comum e usa-o em todos.

B. CÓDIGO: BAIXOS
- C3. Mudar o nome do projeto, apagar o projeto e "Clear Tools" não avisam quando falham. Acrescenta o aviso.
- W25, W27, W29, W33. No W33 junta também startedByMe, que falta no comentário de process/run.
- W26: "O projeto não tem ficheiros para processar."
- W28: "Meus conjuntos".
- C4. Conjuntos cheios: o ecrã diz "Elimina um para poderes criar outro"; usa o texto do catálogo.
- C5. Apaga countByProjectAndToken (projects/controllers/process.js:44), se confirmares que nada o usa.
- W30, W31 e W32: não mexas.
- W50: não mexas no código; escreve como limitação conhecida.

C. TESTES
- W15. TST-COM-29 com o limite do áudio em Free e Premium e o tamanho em Premium.
- W16. TST-COM-28: provoca mesmo as 5 falhas do requisito. Para "sem espaço" usa um volume pequeno na instância de teste, para "serviço terminado" mata o processo do worker, e para "saída inválida" altera só o worker de teste.
- W17. TST-CONVERT-27 com D02, 30 s e brilho.
- W57. L22 aos 9, 10 e 11 min com relógio simulado.
- W43 e C6. Estão marcados como automáticos, mas nada no repositório os corre: MERGE-24, AUDIO-24, CONVERT-22, CONVERT-23, COM-18, COM-24, COM-25, COM-29, COM-46 e COM-48. Escreve um teste para COM-18, incluindo juntar e converter. Para as medições, se ainda tiveres os guiões, limpa-os e põe-nos em e2e/measurements/ com uma linha de instruções. Se já não os tiveres, não os inventes: muda o modo para "medido com guião fora do repositório".
- W44, W45 e W46.

D. DIAGRAMAS (muda o .puml e gera de novo o .svg)
- W14. O disco é verificado depois de "Outra execução em curso?" e antes do débito.
- C7. O projects descarrega originais, áudio e resultados diretamente do SeaweedFS, com o endereço que o img_storage lhe dá. Falta a seta em componentes.puml e deployment.puml, e seq-substituir-audio.puml deve mostrar os dois passos.
- C8. seq-juntar-falha.puml: a devolução vem antes de apagar os temporários (runManager.js, afterClose).
- C9. ecra-converter.puml: Qualidade é uma lista, não botões de opção.

E. DOCUMENTOS
- W8 a W13, W18 a W24, W35 a W42, W47 a W49. No W19 escreve o que foi mesmo medido; não faças a medição de 3 h. No W37 atualiza também a secção 2 de F3-testes.md, que diz que os ficheiros "ainda não estão no repositório": são gerados.
- C10. Contratos 6.2: os exemplos usam caminhos e identificadores que o código não produz. O real é out/<imgId>/<passo>/<nome>, jobId = messageId = <runId>-<imgId>-<passo> ou <runId>-final, e preview: false. Copia mensagens reais.
- C11. Arquitetura, "O que mudou no comportamento da base": faltam (a) vídeo com som de duração diferente da imagem: 4 s de imagem com 2 s de som e brilho dava 50 fotogramas na base e agora dá 100, o que contradiz a tabela da secção 7; (b) o ficheiro único descarregado tem extensão; (c) um 5xx sem código mostra texto em português; (d) marcar o projeto como alterado já não exige nem sobe a versão; (e) há confirmação antes de cada Aplicar; (f) "Preset" passou a "conjunto". Junta também o que mudar agora com W1 a W7.
- C12. SOURCE_UNAVAILABLE também sai na estimativa e na pré-visualização; os contratos só dizem "no arranque".
- C13. UNSAVED_CHANGES traz code e serverVersion; a secção 5.3 não prevê esse caso.
- C14. F3-modelos.md:105: apagar ou mudar ferramentas e apagar ficheiros também retira resultados. A regra é só sobre execuções.
- C15. "etapa 2" em F3-contratos.md:30 e :83 e em F3-testes.md:358 não está definida: põe a data. Na secção 1 de F3-testes.md faltam os testes do frontend, do apiGateway e de Tools/utils. Em UC-F3-02, Q4 diz "Cada vídeo", mas o ecrã diz "Todos os vídeos".
- Atualiza a matriz, os totais e docs/ia com o que mudou.

F. FECHO
- Enquanto corriges, corre só os testes afetados. No fim corre todas as suites uma vez, mais tsc, next build e os testes no browser.
- Experimenta na aplicação: identificador "abc" e share em objeto sem o projects cair, dois ZIP ao mesmo tempo, PDF com WebP, partilha com M4A, e conflito entre dois separadores.
- Relê o diff completo à procura de erros novos e de documentos que tenham ficado desatualizados.

ENTREGA: tabela com cada W e C e o estado (corrigido, documentado, não mexido, não existe), com o commit; resultado de cada suite; testes que passaram a parcial e porquê; o que não conseguiste verificar; dúvidas numeradas.
````

## O que foi feito

| Pedido | Commit |
| --- | --- |
| W1, W2 | `b38ad74` |
| W7 | `9192384` |
| W25, W26, W33, W46, W57, C5 | `9f49eeb` |
| W3, W6, C1 | `b2615d1` |
| C2, C3 (Clear Tools) | `58922df` |
| W27, W28, W29, C4 | `dd85532` |
| W5 | `c26978f` |
| C3 (mudar o nome) | `87002d7` |
| W4 | `911648c` |
| W15, W16, C6 | `66acc56`, com um defeito encontrado: `4f33074` |
| W17, W43, W44, W45 | `b41ed60` |
| W14, C7, C8, C9 | `e74c7b8` |
| W8 a W13, W18 a W24, W35 a W42, W47 a W50, C10 a C15 | `ca0b833` |
| C2, segunda parte | `b2c0dce` |
| Dois testes no browser | `4afadef` |

W30, W31 e W32 não foram mexidos, como pedido.

## Como foi verificado

| O quê | Resultado |
| --- | --- |
| `projects`, `users`, `apiGateway`, `frontend` | 233, 27, 35 e 39 testes; 0 falhas |
| Worker de vídeo, em contentor | 362 testes; 0 falhas |
| `convert` e `utils` | 43 testes; 0 falhas |
| `tsc` e `next build` | Sem erros |
| Browser | 65 testes. Na passagem completa falharam 2 dos 48 casos principais, por erro dos testes. Corrigidos, os dois ficheiros foram repetidos e passaram |
| Identificador "abc", e `share` ou `owner` em objeto ou lista | 400 sempre; o `projects` não reiniciou |
| 5 pedidos de ZIP em simultâneo, de 2 contas | Todos completos |
| Dois separadores, o segundo sem WebSocket | "Conflito de edição" e o projeto recarregado |
| Guiões de `e2e/measurements/` | Todos experimentados numa versão curta, exceto `progress.js 600`. Não são medições novas |

## O que se encontrou pelo caminho

- Com o disco cheio enquanto o worker escreve, o erro era PROCESSING_FAILED. Só se viu ao provocar mesmo a falha (W16).
- Mudar o nome de um projeto falhava depois de mexer nas ferramentas. Os avisos de que o C3 fala, para mudar o nome e apagar, já existiam.
- Num separador antigo, juntar outra vez dava um erro sobre a combinação de ferramentas, e não o conflito, porque as regras vinham antes da versão. Só se viu com dois separadores verdadeiros.

## Decisões da IA

- Num identificador que não é um só texto, o gateway responde 400 antes de ver a sessão.
- O conflito de versão compara-se antes das regras só nas rotas das ferramentas. Carregar ficheiros e executar ficaram como estavam.
- O ZIP faz-se em memória, como a base já acabava por fazer.
- As medições de memória, cancelamento e reinício não têm guião no repositório; `F3-testes.md` diz isso.
