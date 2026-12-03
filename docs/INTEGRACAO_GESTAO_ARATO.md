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
