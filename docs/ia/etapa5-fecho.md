# Etapa 5: fecho

Ferramenta: Claude Code, com o modelo Claude Opus 5.6. Data: 2026-12-29.

## Prompt

````
O main está em 61e344f e a revisão geral não encontrou erros no código. Cria o ramo f3/5-fecho a partir do main e faz o fecho, em commits próprios:

1. Segredos. No docker-compose.yaml, JWT_SECRET_KEY (users, api_gateway e ws_gateway), FIELD_ENCRYPTION_KEY (users) e SECRET_KEY (subscriptions) passam a vir do .env, como já acontece com o S3. O JWT_SECRET_KEY é uma só variável para os três serviços. Mantém os valores atuais como omissão de desenvolvimento, para as contas e os dados existentes continuarem a funcionar. Para o SECRET_KEY usa no .env um nome claro, por exemplo CARD_SECRET_KEY. Junta as três ao .env.example, com o aviso de que têm de mudar em produção e de que mudar as chaves de cifra torna ilegíveis os dados já guardados. Atualiza o README e o AGENTS.md. A palavra-passe do RabbitMQ e os certificados de localhost ficam como limitações da base, escritas em F3-arquitetura.md.
   Testa: docker compose config com e sem .env, e login, WebSocket e uma execução com um JWT_SECRET_KEY diferente, numa instância de teste. Repõe tudo no fim.

2. F3-arquitetura.md. A introdução diz "o que se vai fazer" e que áudio e converter ainda não existem: atualiza. Retira a secção "Por fazer na implementação"; o que ainda faltar passa para as limitações ou para mim. Na DA-07, o tempo até "unhealthy" é 32 a 47 s, e não 40 a 50 s, e o cancelamento durante a fala já foi medido (3,5 s no pior caso).

3. "a confirmar por medição". Percorre todos os documentos em docs/, exceto docs/fase1 e docs/ia. Onde já há medição, retira a expressão. Onde não há (por exemplo L22, L24, valores de qualidade e fatores da estimativa), escreve claramente que é uma proposta não medida. Não mudes nenhum alvo.

4. Tempos verbais. Onde os documentos dizem "Hoje ..." ou "passa a ..." sobre a base, deixa claro o que era na base e o que é agora.

5. README. O clone passa a apontar para https://github.com/MiguelSantos29/picturas-27_3F. Mantém a indicação do repositório oficial e do commit de partida 0523102, e acrescenta uma secção curta sobre a fase 3 com ligações para os documentos de docs/.

Não mudes o comportamento das ferramentas. Não mexas em docs/fase1 nem em docs/Teo. Não apagues contas, projetos, volumes nem contentores. Corre no fim os testes afetados e confirma que as ligações entre documentos funcionam. Acrescenta o registo de IA. Não faças push nem merge.
Não pares a meio. No fim, dá-me o resumo e todas as dúvidas numa só lista numerada.
````

## O que foi feito

| Pedido | Commit |
| --- | --- |
| 1. Chaves no `.env` | `99d7f51` |
| 2. `F3-arquitetura.md` | `f60e6da` |
| 3. "a confirmar por medição" | `5808682` |
| 4. Tempos verbais | `fe2181b` |
| 5. README | `a52298a` |

## Como foi verificado

| O quê | Resultado |
| --- | --- |
| `docker compose config` sem `.env` e com o `.env.example` | Igual ao de antes da mudança |
| O mesmo com outras três chaves | Só mudam os cinco valores esperados |
| Instância de teste com outro `JWT_SECRET_KEY` | A sessão antiga dá 401; o login funciona; uma execução com um vídeo termina e o browser recebe o progresso e o fim |
| Instância reposta | A sessão antiga volta a ser aceite e a conta lê-se bem |
| Testes | `users` 26, `apiGateway` 36, browser (`access` e `runs`) 10; 0 falhas |
| Ligações entre documentos | Nenhuma errada, sem contar `docs/fase1` e `docs/Teo` |
| Alvos dos requisitos | Comparados com o `main`: nenhum mudou |

Só com `docker compose config`: as chaves de cifra diferentes (`FIELD_ENCRYPTION_KEY` e `CARD_SECRET_KEY`). O serviço `subscriptions` não estava a correr na instância de teste. Que os dados guardados deixam de se ler foi concluído pelo código, não experimentado.

## Decisões da IA

- "A base" ficou definida no início dos documentos como a aplicação no commit `0523102`. Nos requisitos e casos de uso, a coluna da origem continua a descrever a base no presente.
- A secção "Por fazer na implementação" saiu inteira. O que era do repositório está feito; o que é do relatório ficou para o autor.
- A indicação "(proposta)" saiu dos exemplos de mensagens dos contratos, porque já estão implementados.
