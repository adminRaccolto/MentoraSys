# Tarefas pendentes da Gestão Arato

## Prioridades da auditoria de 11/12/2026

O [diagnóstico do Gestão Arato](AUDITORIA_GESTAO_ARATO.md) detalha os processos, os campos e os critérios de aceitação por área.

- [ ] **Cobrança, contratos e acesso.** Fechar o ciclo pagamento → acesso, com recuperação de falhas, controle de inadimplência, cancelamento e um único emissor por competência.
- [ ] **Financeiro e BPO.** Reter repasses com recebimentos contestados ou estornados e tratar ajustes de repasses pagos.
- [ ] **Acessos e auditoria.** Aplicar papéis e permissões nas ações críticas e registrar alterações por usuário.
- [ ] **Clientes e operação.** Criar ficha única com contatos, contrato, cobrança, acessos, implantação, suporte e histórico.
- [ ] **Fiscal.** Vincular a NFS-e ao título Arato e homologar a emissão com os dados fiscais.
- [ ] **Comercial, implantação e indicadores.** Adotar responsáveis, prazos, histórico e indicadores reconciliados com os registros de origem.

## Evolução inicial de CRM e Financeiro

- [x] Acompanhamento do lead com responsável da empresa, próxima ação, data e notas comerciais. Busca no quadro e na lista e filtros de acompanhamento.
- [x] Busca de títulos por descrição e contraparte, filtros por situação e intervalo de vencimento ou liquidação, com totais e contagens por situação.
- [x] Impedir a geração e a baixa de novos repasses ligados a recebimentos já sinalizados para revisão pela Stripe.
- [ ] Evoluir o CRM com histórico de atividades, qualificação, ganho/perda e carteira de clientes com dados consolidados.
- [ ] Evoluir o Financeiro com liquidação parcial, taxas e líquido, conciliação, ajuste de repasses já pagos e integração fiscal.

## Financeiro operacional com referência no AgroField

- [x] Cadastros próprios de fornecedores, contas financeiras e cartões. Contas mostram o saldo inicial somado aos movimentos baixados registrados no Gestão Arato.
- [x] Lançamento de contas a pagar em parcelas mensais, com valor total preservado e vencimento ajustado ao último dia de meses mais curtos.
- [x] Ações separadas para pagar, receber e estornar uma baixa manual. Conta, forma de pagamento e data da baixa aparecem no grid.
- [x] Livro de compras por fatura de cartão, com fechamento e geração de um único título a pagar. As compras do cartão ficam fora dos títulos que movimentam o banco.
- [ ] Homologar o ciclo compra → fechamento → pagamento → estorno no ambiente próprio do Gestão Arato.
- [ ] Acrescentar baixa parcial, conciliação de extrato e cartão, estorno de compra com crédito em fatura futura e vinculação fiscal.

## Entregas para revisão

- [x] Ambiente próprio da Gestão Arato em `/arato`, com login do MentoraSys e acesso limitado à AGB (CNPJ 49.578.526/0001-42).
- [x] Cadastro direto para teste e CRM independente com entradas de teste e demonstração.
- [x] Funil próprio do Arato com seis fases, origem de campanhas do Instagram e TikTok e encaminhamento do kick-off para Implantação.
- [x] Vídeo de demonstração com narração e legendas, entregue na confirmação do pedido no site.
- [x] Propostas próprias com catálogo oficial, link privado, envio por e-mail, aceite do cliente e criação da minuta.
- [x] Envio de minuta pelo Autentique e confirmação por consulta ou webhook.
- [x] Vínculo e conferência da conta do Arato, aplicação do pacote e ativação por contrato assinado. Para cliente sem conta, provisionamento pelo Arato.
- [x] Checklist inicial editável na implantação.
- [x] Financeiro próprio, mensalidade manual e recorrente, baixa no Financeiro e conciliação das cobranças legadas.
- [x] Regra inicial para contratos sem mensalidade e repasse BPO após recebimento.

## Regras iniciais para avaliação

- O teste dura 14 dias e libera o plano Gestão, sem seleção de plano no cadastro. A automação de proposta, quando ligada, usa o valor oficial do Gestão e envia do 11º ao 14º dia para testes sem proposta.
- O vídeo aparece logo após o pedido. A pessoa pode começar o teste e conversar com a Olívia dentro do Arato.
- O link de aceite vale por sete dias. A equipe pode encerrar o link ou registrar um aceite recebido por outro canal.
- O aceite gera minuta. A equipe pode preencher o modelo inicial, revisar o texto e solicitar a assinatura. O Autentique usa cliente e representante da AGB como signatários; a assinatura de sandbox fica identificada como teste.
- A ativação é manual ou automática por contrato assinado. O valor zero entra como pro bono. A cobrança recorrente começa após a ativação e é configurada por contrato, com vencimento inicial no dia 10, ajustável. A regra inicial gera a competência corrente, sem lançar meses anteriores.
- As cobranças já emitidas pelo Asaas permanecem no histórico e continuam sendo conciliadas. As mensalidades novas podem ser registradas e baixadas no Financeiro até a ativação da Stripe.
- O repasse BPO é percentual por contrato e vira Conta a Pagar apenas após o recebimento da mensalidade correspondente.

## Homologação e publicação

### Site

- [ ] Revisar a demonstração com a AGB e disponibilizar a página e o vídeo. As duas URLs públicas retornaram HTTP 404 em 04/12/2026.
- [ ] Publicar o formulário de demonstração com identificação de origem e configurar os links nas contas do Instagram e do TikTok. Em 04/12/2026, o site público ainda servia o formulário anterior e `/api/contato` retornava HTTP 404.
  - Instagram · [Solicitar demonstração](https://www.arato.agr.br/?utm_source=instagram#cta-final)
  - TikTok · [Solicitar demonstração](https://www.arato.agr.br/?utm_source=tiktok#cta-final)

### CRM e automação comercial

- [x] Preparar no CRM o primeiro contato, a agenda própria, os convites pelo WhatsApp e o cadastro de vídeos geral e por assunto.
- [x] Homologar o fluxo de demonstração em instância local do MentoraSys com banco PostgreSQL isolado. Validar entrada e reenvio do lead, avanço para Demonstração, convite do lead e do implantador, calendário em Cuiabá, liberação pelo catálogo e cancelamento.
- [ ] Aplicar a migração da agenda e do catálogo no ambiente escolhido para o piloto e publicar o CRM correspondente.
- [x] Gravar o primeiro vídeo de demonstração.
- [x] Receber o arquivo da Apresentação geral (`Apresentação Arato_Vr01.mp4`).
- [ ] Hospedar o vídeo da Apresentação geral e cadastrar o link no catálogo após confirmação para disponibilizá-lo aos leads.
- [ ] Gravar e cadastrar os vídeos de Automações, App Campo, Custos e resultados, Auditoria, Classificação automática e Financeiro e fiscal.
- [ ] Confirmar o novo número comercial do WhatsApp da Gestão Arato. A operação está gerando o número.
- [ ] Conectar o número comercial à automação do primeiro contato.
- [ ] Confirmar qual calendário os implantadores usam e integrar a disponibilidade, a geração da sala e o envio dos convites.
- [ ] Conectar a Olívia de pré-venda ao catálogo público de vídeos para responder ao lead com o vídeo correspondente ao assunto. Validar sugerir apenas vídeos com link cadastrado.
- [x] Cadastrar a configuração do webhook no MentoraSys, no AgroField e no site Arato na Vercel. Em 04/12/2026, as duas origens foram conferidas com dados sintéticos em um banco isolado, incluindo o reenvio sem duplicação de oportunidades.
- [ ] Aplicar a migração de sincronização no AgroField. Validar as duas entradas e o encaminhamento à Implantação nas versões públicas. Na checagem de 04/12/2026, as colunas do funil estavam disponíveis no banco do MentoraSys e o webhook retornou HTTP 401 para uma chamada sem credencial.
- [ ] Configurar o envio de teste pelo Resend e validar proposta, link privado e aceite. Revisar com a AGB o preço dos adicionais e a regra de envio automático.

### Contratos, acesso e implantação

- [ ] Aplicar as migrações do Arato no ambiente de homologação e verificar o envio de cadastros ao CRM, o provisionamento e o vínculo da conta com o contrato. As colunas do MentoraSys conferidas em 04/12/2026 estavam disponíveis. As três colunas conferidas no banco do Arato estavam ausentes.
- [ ] Revisar o modelo de contrato com a AGB, configurar signatários e webhook do Autentique e validar assinatura e liberação do acesso.

### Financeiro

- [x] Retirar a emissão de novas cobranças Asaas da Gestão Arato e do fluxo legado do Arato. Preservar a conciliação das cobranças previamente emitidas e a integração independente do MentoraSys.
- [ ] Configurar a credencial restrita da Stripe e o segredo do webhook no ambiente de homologação.
- [x] Implementar emissão avulsa e mensal de faturas Stripe e baixa por evento de pagamento no código.
- [ ] Homologar a emissão mensal com fila de exceções. Integrar assinatura nativa Stripe Billing, baixa, inadimplência e acesso antes da migração de contratos. O Checkout de cartão já existe como piloto isolado.
- [ ] Homologar cartão, Pix conforme a elegibilidade da conta e regularização de acesso. Validar estorno, repasse BPO e contratos sem mensalidade.
- [ ] Confirmar com o responsável fiscal o fluxo de NFS-e no Brasil e a aplicabilidade do Stripe Tax antes de habilitar cálculo automático.

### Publicação

- [ ] Validar o fluxo conectado do site ao Financeiro em homologação. O roteiro de checagem está no [guia de integração](INTEGRACAO_GESTAO_ARATO.md).
- [ ] Publicar as versões revisadas e configurar as integrações externas nos ambientes de produção.
