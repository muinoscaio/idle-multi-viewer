# Alertas, Discord Webhook e Lembretes

O **Idle Multi-Viewer** avisa você quando algo importante acontece nos seus jogos — tanto por **notificações nativas do Windows/Linux** quanto por **Discord Webhook** opcional.

---

## 1. Configurando o Discord Webhook (100% local e seguro)

1. No seu servidor privado do Discord, vá em **Configurações do Canal → Integrações → Webhooks → Novo Webhook** e copie a URL (`https://discord.com/api/webhooks/...`).
2. No Idle Multi-Viewer, abra **⚙ Configurar → Alertas** (ou o painel de alertas do Huntera), cole a URL do webhook e ative o envio.
3. Clique em **Testar** para confirmar que a mensagem chegou no canal.

### Segurança e privacidade do webhook
- O app aceita apenas URLs oficiais `https://discord.com/api/webhooks/...` (ou `discordapp.com`).
- A URL fica salva **somente no `config.json` local** do seu computador.
- Ao usar **Exportar configuração** para fazer backup ou compartilhar suas abas com amigos, a URL do Discord Webhook é **removida automaticamente** (`sanitizeConfigForExport`) para nunca vazar por acidente.

---

## 2. Tipos de alertas suportados

### Alertas universais (todos os jogos do hub)
- **Crash / queda de aba (`universalCrashDiscord`):** avisa imediatamente no sistema operacional e no Discord caso algum painel Chromium trave (com recuperação automática opcional em **⚙ Configurar → Auto-recuperar abas com crash**).
- **Notificações de jogos (`universalNotificationsDiscord`):** observa notificações emitidas pelos jogos abertos com janela de cooldown anti-spam por chave, evitando inundar o seu canal do Discord.

### Alertas detalhados do Huntera (Modo Eco)
Quando o Huntera está rodando no **Modo Eco (`⚡ Eco`)**, você recebe alertas deduplicados para:
- Morte do personagem
- Volta para a cidade / caçada encerrada (com motivo provável)
- Conexão perdida
- Stamina abaixo do limite configurável (em minutos)
- Prey ou Imbuement acabando
- Supply baixo / mochila quase no limite de peso (Cap)
- **Level Up** e **Loot raro**
- Resumo periódico (digest) configurável em minutos

### Alertas do MisterFC (Modo Eco)
- Treino concluído no CT
- Obra concluída na sede
- Novo atleta revelado / proposta na várzea
- Manutenção da sede vencida / suspensa

---

## 3. Lembretes e Timers Globais

Clique no ícone de **sino** na barra inferior para gerenciar lembretes independentes dos jogos (ex.: checar boss global, coletar colheita, renovar buff, resgatar diária):

- **Timer único (one-shot):** dispara uma vez após X minutos.
- **Lembrete recorrente:** repete automaticamente a cada X minutos até você pausar ou remover.
- Os lembretes ficam salvos no seu `config.json` e disparam notificação nativa mesmo com o hub minimizado na bandeja.
