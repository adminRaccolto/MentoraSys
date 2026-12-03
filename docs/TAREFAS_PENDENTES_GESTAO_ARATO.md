# Tarefas pendentes da Gestão Arato

## Entregas para revisão

- [x] Ambiente próprio da Gestão Arato em `/arato`, com login do MentoraSys e acesso limitado à AGB (CNPJ 49.578.526/0001-42).
- [x] Cadastro direto para teste e CRM independente com entradas de teste e demonstração.
- [x] Vídeo de demonstração com narração e legendas, entregue na confirmação do pedido no site.
- [x] Propostas próprias com catálogo oficial, link privado, envio por e-mail, aceite do cliente e criação da minuta.
- [x] Envio de minuta pelo Autentique e confirmação por consulta ou webhook.
- [x] Vínculo e conferência da conta do Arato, aplicação do pacote e ativação por contrato assinado. Para cliente sem conta, provisionamento pelo Arato.
- [x] Checklist inicial editável na implantação.
- [x] Financeiro próprio, mensalidade manual e recorrente, emissão Pix pelo Asaas e baixa por confirmação do provedor.
- [x] Regra inicial para contratos sem mensalidade e repasse BPO após recebimento.

## Regras iniciais para avaliação

- O teste dura 14 dias e libera o plano Gestão, sem seleção de plano no cadastro. A automação de proposta, quando ligada, usa o valor oficial do Gestão e envia do 11º ao 14º dia para testes sem proposta.
- O vídeo aparece logo após o pedido. A pessoa pode começar o teste e conversar com a Olívia dentro do Arato.
- O link de aceite vale por sete dias. A equipe pode encerrar o link ou registrar um aceite recebido por outro canal.
- O aceite gera minuta. A equipe pode preencher o modelo inicial, revisar o texto e solicitar a assinatura. O Autentique usa cliente e representante da AGB como signatários; a assinatura de sandbox fica identificada como teste.
- A ativação é manual ou automática por contrato assinado. O valor zero entra como pro bono. A cobrança recorrente começa após a ativação e é configurada por contrato, com vencimento inicial no dia 10, ajustável. A regra inicial gera a competência corrente, sem lançar meses anteriores.
- O Asaas emite Pix. Após confirmação, o Financeiro registra o recebimento. Se o controle de acesso estiver ligado, cobranças Asaas em aberto há mais de três dias geram bloqueio. A regularização desfaz o bloqueio gerado pela cobrança.
- O repasse BPO é percentual por contrato e vira Conta a Pagar apenas após o recebimento da mensalidade correspondente.

## Homologação e publicação

- [ ] Aplicar as migrações em ambiente de homologação e configurar as credenciais de teste do Arato, Resend, Autentique e Asaas.
- [ ] Homologar em ambiente conectado o caminho completo do site ao CRM, aceite, assinatura, acesso, cobrança, baixa e repasse.
- [ ] Revisar vídeo, modelo de contrato, preço dos adicionais e regras iniciais com a AGB.
- [ ] Publicar as versões revisadas e configurar as integrações externas nos ambientes de produção.
