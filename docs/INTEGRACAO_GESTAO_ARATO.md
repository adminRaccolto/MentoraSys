# Integração do CRM da Gestão Arato

O painel fica em `/arato` e o CRM em `/arato/crm`. O acesso exige login e empresa ativa correspondente à AGB (CNPJ 49.578.526/0001-42), com vínculo ativo. Os dados ficam na tabela própria `arato_oportunidades`.

## Configuração da integração

| Projeto | Configuração |
| --- | --- |
| MentoraSys | Aplicar a migração `20261203000001_gestao_arato_crm` e configurar `ARATO_CRM_WEBHOOK_TOKEN` no servidor. |
| AgroField | Aplicar a seção 469 de `supabase_migrations.sql`. Configurar `ARATO_CRM_WEBHOOK_URL` com a URL HTTPS do endpoint `/api/webhooks/arato` do MentoraSys e `ARATO_CRM_WEBHOOK_TOKEN` com o mesmo segredo. O reenvio de pendências usa `CRON_SECRET`. |
| Site Arato | Configurar `CRM_WEBHOOK_URL` com o mesmo endpoint HTTPS e `CRM_WEBHOOK_TOKEN` com o mesmo segredo. |

Use um segredo aleatório de pelo menos 32 caracteres. Cada projeto envia o segredo no cabeçalho de autorização do servidor. Nenhum desses valores pertence ao ambiente público do navegador.

Depois de configurar, confira se o cadastro cria a conta de teste e uma oportunidade **Quer testar**, e se o formulário do site cria uma oportunidade **Quer agendar uma demonstração**. A repetição do mesmo evento não cria uma nova oportunidade. O cadastro confirmará o acesso ao Arato mesmo quando o CRM estiver temporariamente indisponível, e a integração tentará enviar a oportunidade novamente. O site oferece WhatsApp se o pedido de demonstração não puder ser registrado.

## Fases comerciais do Arato

A migração `20261204000001_gestao_arato_fases_crm` pertence ao MentoraSys e altera as oportunidades do Arato. A migração de sincronização do AgroField continua sendo a seção 469.

1. **Lead recebido.** Solicitações de demonstração e cadastros de teste entram nessa fase. Nos links para o site, marque Instagram com `?utm_source=instagram` e TikTok com `?utm_source=tiktok`.
2. **Demonstração.** A equipe muda a fase quando registrar o agendamento com o lead. O pedido do vídeo registra a entrada.
3. **Proposta.** A criação de uma proposta avança a oportunidade. O envio é feito em Propostas.
4. **Contrato.** O envio pelo Autentique em produção ou o registro de assinatura avança a oportunidade. A equipe também pode registrar uma fase atingida por outro canal.
5. **Kick-off.** A equipe registra a fase no CRM e usa **Encaminhar à implantação** para abrir o checklist da conta.
6. **Implantação.** Ao salvar o primeiro checklist, o sistema avança as oportunidades ligadas àquela conta.

A migração usa os registros existentes de proposta, envio de contrato, assinatura e implantação para posicionar as oportunidades já cadastradas.

Em **CRM → Leads por origem**, a equipe pode comparar a quantidade e a participação de cada canal por período, fase e interesse. Selecione um canal para filtrar a lista. A etiqueta abaixo do nome do lead mostra a origem registrada na entrada.

Use o seletor **Fase** para filtrar o quadro ou a lista. Para remover um cadastro do CRM, escolha **Excluir lead** e confirme. A exclusão remove a oportunidade, a agenda e os acessos ao vídeo da demonstração vinculados. O CRM impede a exclusão de oportunidades associadas a propostas.

## Contato e demonstrações

O pedido de demonstração em vídeo solicita um e-mail para enviar o link individual reutilizável em `www.arato.agr.br/demonstracao/…`. Links anteriores em `app.raccolto.com.br/arato-assistir/…` redirecionam para o mesmo acesso no domínio do Arato. A equipe encontra o percentual e a última reprodução em **CRM → Demonstração → Visualização da apresentação**. O player registra trechos reproduzidos, acumulados por e-mail entre sessões, sem contar trechos pulados. Um link encaminhado mantém a atribuição ao e-mail original. O envio usa o remetente do Arato e, enquanto ele não for configurado, usa a integração Resend da Raccolto. A migração `20261209000002_gestao_arato_acessos_video` cria os registros de acesso.

No formulário do site, o lead pode assistir ao vídeo ou solicitar uma demonstração com um consultor. O CRM exibe a preferência no quadro e na lista, mantém o lead em **Lead recebido** e sugere o tipo de atendimento ao abrir **Demonstração**. Um novo pedido com o mesmo WhatsApp atualiza a preferência na oportunidade existente e preserva a fase e o agendamento. A equipe combina o horário pelo WhatsApp. A migração `20261209000001_gestao_arato_preferencia_demonstracao` deve ser aplicada ao publicar o CRM.

A migração `20261204000002_gestao_arato_demonstracoes` cria a agenda e o catálogo próprios. No quadro ou na lista do CRM, abra **Demonstração** no lead. Abra a mensagem de primeiro contato no WhatsApp e registre o contato após conversar com o lead.

- Em **Apresentação em vídeo**, salve a data e o horário. O convite pelo WhatsApp inclui o vídeo geral quando o link estiver cadastrado e indica o catálogo por assunto.
- Em **Reunião com implantador**, informe o responsável, o WhatsApp e o link da reunião. O painel prepara os dois convites. Em ambas as modalidades, o arquivo de agenda pode ser baixado para importar no calendário.
- Use **Agenda de demonstrações** para consultar os próximos horários em Cuiabá. Salvar o horário avança o lead para Demonstração quando ele ainda está em Lead recebido. Reagendar ou cancelar mantém o contato registrado.
- Em **Catálogo de vídeos**, cadastre cada link depois da gravação. `/arato-demonstracao` lista os vídeos disponíveis para os leads. A consulta `GET /api/arato/publico/videos` retorna somente os vídeos publicados, com os campos `id`, `nome` e `url` para a futura integração da Olívia.

A equipe controla o envio das mensagens e fornece a sala da reunião nesta etapa. O envio automático, a agenda externa e a Olívia de pré-venda devem ser homologados com o número comercial e as contas de agenda aprovados para o Arato.

Em 04/12/2026, a homologação executou as rotas e o CRM no navegador, com PostgreSQL isolado e sessão de teste. O lead entrou uma vez após dois envios, passou para Demonstração ao salvar o horário e ficou visível na agenda. O teste verificou os dois convites preparados, o arquivo de calendário e o bloqueio de acesso por outra empresa. Também confirmou que o convite em vídeo fica pendente até o cadastro da apresentação geral. As URLs e os telefones usados foram sintéticos.

## Catálogo e carteira comercial

Configure `GESTAO_ARATO_API_KEY` no MentoraSys com a mesma chave da API de gestão do Arato. O MentoraSys consulta o catálogo em `GET /api/gestao/v1/catalogo` e a carteira em `GET /api/gestao/v1/contas/comercial` no domínio do Arato. A rota da carteira precisa estar disponível antes da homologação de Clientes e da abertura de novas implantações. Em um ambiente de homologação, defina `ARATO_GESTAO_API_URL` com o endereço HTTPS da API desse ambiente e use sua chave de gestão correspondente. Sem a variável, o padrão é a API pública do Arato.

As migrações `20261203000002_gestao_arato_propostas`, `20261203000003_gestao_arato_implantacao` e `20261203000004_gestao_arato_financeiro` criam as tabelas próprias da AGB. Depois de aplicá-las, confira a criação de um rascunho pelo CRM, a abertura da implantação pela carteira e um lançamento com baixa manual no financeiro.


## Aceite e contratos

A migração `20261203000005_gestao_arato_contratos` acrescenta o registro de aceite em Propostas e a área de Contratos. Na homologação, use uma oportunidade de teste para criar uma proposta, registrar a referência de um aceite simulado e salvar a minuta. Confira que um novo envio da mesma operação abre o rascunho existente, com os valores originais da proposta.


## Assinatura registrada e faturamento manual

A migração `20261203000006_gestao_arato_faturamento` acrescenta o registro da assinatura já concluída e vincula as mensalidades do Faturamento aos títulos de Contas a Receber. Na homologação, registre uma assinatura simulada, lance a mensalidade correspondente e confira sua baixa pelo Financeiro. Repita o lançamento com o mesmo contrato e mês para conferir a proteção contra duplicidade. A emissão de cobrança e a assinatura eletrônica permanecem etapas separadas.


## Vínculo do contrato com o Arato

A migração `20261203000007_gestao_arato_vinculo_conta` adiciona o vínculo entre um contrato assinado e uma conta da carteira comercial. O sistema sugere a conta de teste quando ela veio da mesma oportunidade. A equipe confirma ou ajusta o vínculo em Contratos e pode abrir a implantação da conta vinculada. Pacote, adicionais e situação são consultados no Arato para conferência. O vínculo guarda o ID da conta e a autoria da última vinculação.


## Aplicação do pacote contratado

A migração `20261203000008_gestao_arato_aplicacao_pacote` guarda a última aplicação confirmada no MentoraSys. No AgroField, a seção 470 de `supabase_migrations.sql` cria a operação atômica usada por `PUT /api/gestao/v1/contas/{id}/pacote-contratado`. A mesma chave de gestão do catálogo autentica a integração entre servidores.

Para homologar, vincule um contrato assinado a uma conta de teste, abra **Revisar vínculo** e confirme **Aplicar pacote contratado**. Confira a atualização de pacote e adicionais no Arato e a confirmação exibida no contrato. A operação atua sobre o pacote e os adicionais solicitados pela proposta aceita.

## Aceite externo, assinatura, ativação e cobrança

A migração `20261203000009_gestao_arato_fluxo_cliente` acrescenta publicação e aceite, assinatura, ativação, recorrência e repasse BPO. As seções 471 e 472 do AgroField criam o vínculo técnico da conta ao contrato, a operação de acesso e a proteção contra alterações por eventos da cobrança legada. Aplique as migrações antes de subir as versões que usam essas colunas. A rotina antiga de cobrança do Arato reconhece a conta gerida pela Gestão Arato por esse vínculo.

| Configuração no MentoraSys | Uso |
| --- | --- |
| `ARATO_PROPOSTA_TOKEN_SECRET` | Segredo aleatório de pelo menos 32 caracteres para validar links de proposta. A troca invalida links anteriores. |
| `ARATO_GESTAO_PUBLIC_URL` | Origem HTTPS dos links enviados. Padrão `https://app.raccolto.com.br`. |
| `ARATO_RESEND_API_KEY` e `ARATO_RESEND_FROM` | Envio de proposta e aviso de cobrança. O link da proposta também pode ser copiado pela equipe. |
| `ARATO_PROPOSTAS_AUTOMATICAS=true` | Habilita a oferta Gestão para testes ainda sem proposta. |
| `AUTHENTIQUE_API_KEY`, `ARATO_SIGNATARIO_AGB_NOME` e `ARATO_SIGNATARIO_AGB_EMAIL` | Solicitação de assinatura eletrônica. |
| `ARATO_AUTHENTIQUE_WEBHOOK_SECRET` | Segredo da Autentique para `/api/webhooks/arato/autentique`. A consulta diária também sincroniza as assinaturas. |
| `ARATO_AUTHENTIQUE_PRODUCAO=true` | Seleciona a assinatura definitiva. O padrão usa sandbox. |
| `ARATO_ASAAS_API_KEY` e `ARATO_ASAAS_WEBHOOK_TOKEN` | Consulta e autenticação de avisos das cobranças já emitidas pelo fluxo legado do Arato. |
| `ARATO_ASAAS_PRODUCAO=true` | Seleciona o ambiente de consulta das cobranças legadas. O padrão usa sandbox. |
| `CRON_SECRET` | Autenticação da rotina diária de Gestão Arato, agendada para 08h em Cuiabá. |

A Gestão Arato gera os títulos por competência e recebe a baixa manual no Financeiro. A emissão de novas cobranças pelo Asaas foi retirada da Gestão Arato. Os links já emitidos continuam consultáveis e os avisos legados continuam conciliando esses títulos. O faturamento do MentoraSys usa sua própria integração.

Use um banco de homologação, e-mails controlados e credenciais de sandbox. Para revisar a operação, cadastre um lead sintético, publique a proposta, registre o aceite e teste a assinatura. Uma assinatura de sandbox gera confirmação de teste. Em seguida, para testar ativação e cobrança em banco isolado, use um contrato de teste com assinatura registrada manualmente. Confira a vinculação da conta, a mensalidade única da competência, a baixa antes do repasse e o registro de um valor zero sem recebível.

## Plano de integração Stripe

1. **Payments e Billing.** Use um sandbox do Arato e um contrato assinado de teste. Vincule um cliente e uma assinatura Stripe ao contrato, em BRL, com os preços e adicionais aceitos. Use o Checkout hospedado para autorizar a cobrança recorrente. Alinhe o início ao vencimento pactuado. O teste gratuito do Arato continua antes da contratação. Confirme a disponibilidade de Pix e Pix Automático na conta e na superfície selecionada. [Stripe Billing](https://docs.stripe.com/billing/subscriptions/design-an-integration) · [Pix](https://docs.stripe.com/payments/pix)
2. **Invoicing.** Use as faturas geradas pelo Billing nas mensalidades e faturas avulsas hospedadas para cobranças pontuais. A Gestão Arato mantém um título por contrato e competência e guarda o identificador da fatura. Antes de migrar uma competência, confira se existe uma cobrança anterior em aberto. [Stripe Invoicing](https://docs.stripe.com/invoicing/overview)
3. **Conciliação.** Valide a assinatura do webhook, vincule a fatura ao contrato e confira moeda e valor. Aplique cada evento uma vez. Homologue baixa, falhas, reenvios, eventos fora de ordem e estornos. O repasse BPO nasce após o recebimento confirmado. A liberação ou suspensão do acesso deve seguir as regras do contrato e ser ativada depois do piloto de conciliação. [Webhooks de assinaturas](https://docs.stripe.com/billing/subscriptions/webhooks)
4. **Tax e NFS-e.** Mantenha a emissão fiscal no fluxo brasileiro validado pela contabilidade. A documentação consultada limita a cobrança doméstica do Stripe Tax na América Latina ao México. Confirme a cobertura aplicável ao Arato antes de habilitar cálculo automático para qualquer venda. [Stripe Tax na América Latina](https://docs.stripe.com/tax/supported-countries/latin-america-and-caribbean) · [Portal nacional da NFS-e](https://www.gov.br/nfse/pt-br)
5. **Homologação.** Cadastre no ambiente de teste uma chave Stripe restrita e o segredo do webhook como variáveis sensíveis. Use um contrato fictício e confira a primeira fatura, a renovação, a falha, o reenvio e o estorno. Só habilite cobrança automática após validar a conciliação e confirmar as cobranças legadas que ainda estiverem em aberto. [Chaves da Stripe](https://docs.stripe.com/keys)

## Checagem antes da homologação

Na pasta MentoraSys, use Node.js 22 ou superior e o arquivo de ambiente que corresponde às URLs conferidas.

```sh
node --env-file=.env.local scripts/homologacao-arato.mjs \
  --env-agrofield="$HOME/agrofield/.env.local" --banco-mentora
```

Use `--site` e `--mentora` para apontar a consulta aos domínios de homologação e `--env-site` para conferir o arquivo de ambiente do site, quando disponível. `ARATO_GESTAO_API_URL` aponta o catálogo, a carteira e a ativação para o Arato do mesmo ambiente. As consultas de estrutura são de leitura. O relatório mostra cada verificação por status e retorna código 1 quando há pendências.

### Planos de contratação e piloto de faturamento

| Plano | Mensalidade | Usuários | Recursos |
| --- | ---: | --- | --- |
| Essencial | R$ 1.190,00 | 3 | Módulos operacionais |
| Gestão 360 | R$ 1.590,00 | 5 | Módulos operacionais e Arato Campo |
| Performance | R$ 1.890,00 | Ilimitados | Módulos operacionais, Arato Campo e agente de IA no WhatsApp |

Usuários adicionais custam R$ 50 por vaga no Essencial e no Gestão 360. Agentes de IA adicionais do catálogo custam R$ 50 por agente. O Arato Campo pode ser contratado no Essencial por R$ 360 por mês. Algodão e Pecuária custam R$ 340 cada por mês. A Pecuária ainda está em desenvolvimento e aparece como **Em breve**. O contrato registra os preços e as quantidades aceitos, que servem de base para cada mensalidade.

O piloto usa **Stripe Invoicing**. Em **Gestão Arato → Faturamento**, emita uma fatura de teste a partir de uma mensalidade em aberto. A fatura em BRL detalha cada item do contrato. O link hospedado é exibido na linha do título. O webhook registra o pagamento ou a falha de teste na mesma linha. O registro de teste fica separado da baixa financeira.

Aplique a seção 482 no banco do Arato antes de liberar os serviços do novo catálogo. O MentoraSys aplica a migração Prisma da fatura de teste antes de subir a nova versão. Configure `ARATO_STRIPE_TEST_KEY`, `ARATO_STRIPE_TEST_WEBHOOK_SECRET` e `ARATO_STRIPE_TEST_EMAIL` no ambiente de homologação. Inscreva o endpoint `/api/webhooks/arato/stripe` nos eventos `invoice.paid` e `invoice.payment_failed`. A conta Stripe de teste e o e-mail de homologação devem ser dedicados ao piloto.

A etapa seguinte do piloto é homologar boleto, cartão, falha e repetição de eventos no sandbox. O fluxo de produção usa a configuração própria descrita abaixo.

### Edição dos pacotes e dos agentes de IA

Em **Gestão Arato → Pacotes**, marque os módulos e os agentes de IA de cada plano e confirme a edição. O Arato aplica as regras às contas atuais e futuras daquele pacote. Os adicionais adquiridos em contrato e os ajustes específicos por conta têm prioridade. O preço da proposta e do contrato continua sendo tratado pelo fluxo comercial.

Em **Gestão Arato → Clientes → Agentes de IA**, consulte o estado e altere o acesso de um cliente. O horário da última mudança individual é exibido na própria linha. A alteração de acesso é independente dos valores da proposta, do contrato e da cobrança.

Aplique a seção 483 no banco do Arato antes de publicar os serviços e as interfaces que usam a composição editável. O Gestão Arato envia as alterações pela API autenticada, e o Arato persiste a nova composição e seu histórico na mesma transação.

### Cobrança por boleto ou cartão

Em **Gestão Arato → Faturamento**, a opção **Emitir e enviar cobrança Stripe** cria uma fatura em BRL com os valores do contrato e envia por e-mail o link de pagamento. O cliente escolhe boleto ou cartão na página hospedada pela Stripe. A fatura tem o vencimento da mensalidade. A validade do boleto segue as condições exibidas pela Stripe ao cliente. O cartão é usado para pagar a fatura enviada em cada competência.

O envio automático usa a rotina diária existente. Ela considera somente contratos assinados e ativos com cobrança recorrente habilitada e respeita a primeira competência configurada. A confirmação assinada da Stripe dá baixa no título correspondente. Em caso de estorno ou contestação de cartão, o título fica sinalizado para revisão financeira. Faturas de homologação e cobranças legadas seguem seus fluxos próprios.

Antes da publicação, aplique a migração Prisma da cobrança Stripe e prepare a conta brasileira do Arato:

1. Habilite boleto e cartão nas opções da [fatura Stripe](https://dashboard.stripe.com/settings/billing/invoice). Habilite o envio de e-mails de cobrança.
2. Configure `ARATO_STRIPE_LIVE_KEY` com uma chave restrita para clientes, faturas, itens de fatura e pagamentos de fatura. Configure `ARATO_STRIPE_LIVE_WEBHOOK_SECRET` com o segredo do endpoint de produção, como variáveis sensíveis.
3. Configure `/api/webhooks/arato/stripe-cobrancas` para `invoice.sent`, `invoice.payment_succeeded`, `invoice.payment_failed`, `invoice.voided`, `charge.refunded` e `charge.dispute.created`.
4. Homologue os meios de pagamento e a baixa. Para automatizar o envio, configure `ARATO_STRIPE_PRIMEIRA_COMPETENCIA` em `AAAA-MM`, após conferir cobranças em aberto emitidas por outros meios. Sem esse valor, a emissão fica disponível sob demanda.

### Assinaturas Stripe Billing no sandbox

Em **Gestão Arato → Contratos → Configurar**, abra um contrato assinado e use **Conferir preços** antes de criar o **Checkout de teste**. A conferência compara os itens do contrato com os preços mensais em BRL do sandbox e bloqueia divergências. A assinatura de teste usa o e-mail de homologação e o resultado fica separado do financeiro, do acesso ao Arato e da emissão fiscal.

Configure no ambiente de homologação:

- `ARATO_STRIPE_TEST_KEY` com chave restrita de teste e `ARATO_STRIPE_TEST_EMAIL` com o e-mail da equipe.
- `ARATO_STRIPE_BILLING_SANDBOX_ACCOUNT` com a conta de sandbox e `ARATO_STRIPE_BILLING_SANDBOX_PRICES` com um objeto JSON que mapeia IDs internos a preços Stripe. Use `essencial`, `gestao`, `performance`, `usuarios_adicionais`, `app_campo` e os IDs dos agentes. Mapeie outros adicionais quando os preços existirem no mesmo sandbox.
- `ARATO_STRIPE_BILLING_SANDBOX_CARD_CONFIGURATION` com a configuração de métodos de pagamento do cartão no sandbox.
- `ARATO_STRIPE_BILLING_SANDBOX_WEBHOOK_SECRET` com o segredo específico de `/api/webhooks/arato/stripe-billing-sandbox`. Inscreva o endpoint em `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid` e `invoice.payment_failed`.

Credenciais devem ficar em variáveis sensíveis. A migração Prisma adiciona campos exclusivos de homologação. A virada para Stripe Billing em produção exige uma escolha explícita de cobrança por contrato, de modo que o faturamento anterior pare de enviar faturas para esses contratos. Boleto recorrente, vínculo com o acesso, aditivos, portal do cliente e NFS-e serão tratados no fluxo de produção.
