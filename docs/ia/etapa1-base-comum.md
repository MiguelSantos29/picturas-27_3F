# Registo de IA — Etapa 1 da fase 3: base comum

Ferramenta: Claude Code (Claude Opus 5.6). Data: 27 e 28 de dezembro de 2026. A IA escreveu o código, os testes e as alterações aos documentos, no ramo `f3/1-base`, com um commit por bloco. Não fez push nem merge.

## Prompt

````markdown
Etapa 1 da fase 3: a base comum das três ferramentas. Agora é para implementar.

Os documentos em docs/ (commit 1cb9efc) são a especificação. Lê primeiro AGENTS.md, F3-modelos.md, F3-contratos.md, F3-arquitetura.md, F3-testes.md e REQ-F3-COM-comuns.md por inteiro.

ANTES DE MEXER
- git status limpo e main em 1cb9efc. Se não estiver, para e diz-me.
- Cria o ramo f3/1-base a partir de main.
- Corre os testes que já existem (projects e Tools/video) e guarda o resultado: é o ponto de partida do TST-COM-30.
- Vê o ramo f3/01-execucoes só para leitura. Foi escrito antes das decisões finais: aproveita apenas o que cumprir os documentos atuais e diz-me o que aproveitaste. Não faças merge dele.

ÂMBITO, por esta ordem, com um commit por bloco
1. Segurança: sessão e owner no api_gateway, GET /share/:shareId/project, portos em 127.0.0.1, /s3-console/ fora do nginx, proxy_read_timeout, endereço certo ao apagar a conta.
2. Quota no users: débito e devolução por runId, no dia certo, sem repetições.
3. Coleção runs e gestor de execuções: estados, arranque (L22), versão, PROJECT_BUSY, expiração (L13), guardar com 3 tentativas (L24), devolução pendente, reinício, GET .../process/run.
4. Falhas: resultados parciais, códigos de erro, process-finished, fim do process-error nas execuções, erros das ferramentas de imagem em tool_msg.py, nomes únicos.
5. Worker de vídeo: mensagens novas, sinal de cancelamento, 2 tentativas, sinal de atividade, sinal de vida e health check, init: true, limite de memória, réplicas, consumer_timeout, rotação (REQ-F3-COM-051).
6. Frontend: só o necessário para isto funcionar: aviso final único, estado ao recarregar, textos dos erros em português num só ficheiro.

Deixa o estado "A juntar" previsto no gestor, mas a junção em si é da etapa 2.
FORA DESTA ETAPA: juntar, áudio, converter, estimativa, conjuntos de ferramentas e os três ecrãs.

REGRAS
- Escreve os testes de cada bloco com os identificadores TST do plano e corre-os antes do commit. Nunca alteres um teste existente só para passar.
- Segue o estilo do repositório. Não faças refatorações fora do âmbito nem acrescentes dependências sem necessidade.
- Testes com Docker numa instância separada (outro nome de projeto, outros portos e outros volumes). Não toques nos meus contentores nem nos meus dados: nada de down -v, prune ou rm. Para temporários, usa mktemp -d.
- Nenhum segredo no código. Variáveis novas em .env.example.
- Se a implementação mostrar que um documento está errado, escolhe a solução mais simples que cumpra o requisito, corrige o documento no mesmo commit e regista isso na lista final.
- Não pares a meio para perguntar. Só paras se for preciso apagar dados ou mexer fora do repositório.
- Commits locais no ramo f3/1-base. Não faças push nem merge.

NO FIM
- Corre todos os testes. Preenche a coluna "Resultado" da matriz só nos testes que correste mesmo, com a data. Os outros ficam "por executar".
- Sobe a aplicação na instância separada e experimenta: brilho em 2 vídeos, uma falha, um cancelamento, recarregar a página a meio e um projeto só com imagens.
- Atualiza o registo de IA.
- Devolve: o que ficou feito por bloco, requisitos cumpridos e por cumprir, resultado real dos testes (os que falham também), o que mudou nos documentos, o que não conseguiste verificar e uma só lista numerada de dúvidas.
````

## O que foi feito

| Bloco | Commit |
| --- | --- |
| 1. Segurança | `5c44783` |
| 2. Quota por execução | `bc4202b` |
| 3. Coleção `runs` e gestor de execuções | `3b64989` |
| 4. Falhas com código e um só aviso | `6d9c382` |
| 5. Worker de vídeo | `ad8a6f3` |
| 6. Frontend | `ef2fcee` |

Do ramo `f3/01-execucoes` foram aproveitados `projects/utils/uniqueNames.js`, `Tools/utils/tool_msg.py` e o seu teste. A estrutura do gestor, com as dependências recebidas de fora, também veio de lá. O resto foi reescrito, porque não cumpria os documentos: devoluções parciais no cancelamento, textos em inglês no evento de fim e um arranque que subia a versão do projeto.

## O que foi corrigido pelo caminho

| Problema | Correção |
| --- | --- |
| Os contratos guardavam o valor anterior de `chargedAdvancedTools`, para o repor ao cancelar | O campo só é escrito quando a execução acaba bem, por isso não há nada a repor |
| Os contratos não diziam o que o ecrã recebe durante o progresso das imagens | `process-update` leva projeto, execução e percentagem |
| Só com os eventos, o ecrã ficava preso se um se perdesse | Enquanto há execução, o ecrã repete a consulta de 5 em 5 s |
| A tolerância de 0,1 s na verificação falhava em vídeos com menos de 10 fps | Passa a ser 1 fotograma, quando este dura mais |
| O endereço da ligação em tempo real estava fixo em `https://localhost:8080` | Usa o endereço da página; em `localhost:8080` fica igual |
| O primeiro teste de matar o worker deu "concluída" porque o comando `pkill` não existe na imagem, e o worker nunca foi morto | A IA reparou e repetiu com um sinal que chega ao processo |
| Um guião de teste enviou parâmetros errados à moldura e a execução ficou presa | O erro era do guião. Mostrou que, na base, um parâmetro em falta derruba a ferramenta de imagem |
| Os 6 testes de legendas falham no Mac, antes e depois | Falta o filtro `subtitles` no ffmpeg do Homebrew. No contentor passam |

Os guiões que experimentaram a aplicação num browser sem janela são temporários e ficaram fora do repositório.
