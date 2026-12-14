# Idle Multi-Viewer

Hub desktop multi-perfil em **Electron + TypeScript** para rodar, organizar e alternar vários jogos idle de navegador (**Windows, Linux e macOS**) com sessões 100% isoladas, baixo consumo em segundo plano e zero configuração complicada.

---

## Principais recursos

- **Perfis isolados (`persist:profile-1` a `persist:profile-4`):** cookies, contas Google e saves separados por perfil, sem conflito entre abas.
- **Ligar / desligar perfis em 1 clique:** botões **`P1` `P2` `P3` `P4`** na barra superior (e botão **`✕`** no cabeçalho de cada painel) para ativar ou desativar rapidamente só as contas que você realmente joga naquele jogo — desligar um perfil já libera a memória dele na hora.
- **Economia real de RAM e CPU sem pausar o idle:**
  - Abas ocultas e janela minimizada reduzem automaticamente a renderização para **2 FPS** mantendo os timers JS e WebSockets ativos (`backgroundThrottling: false`), evitando que jogos em segundo plano travem a CPU.
  - Botão **`⏾ Economizar RAM`** na barra superior para hibernar abas de outros jogos e limpar cache HTTP com 1 clique (sem perder logins nem saves).
  - Limite de heap V8 por painel (`--max-old-space-size=256`) para evitar vazamento de memória em sessões longas.
- **Troca de conta Google corrigida:** User-Agent limpo de Chrome, permissão `storage-access` e recuperação automática de `Error 400` limpando apenas cookies do Google (preservando seus saves locais).
- **Botões de copiar funcionando:** permissão de área de transferência habilitada para copiar links de convite/código dentro dos jogos.
- **Layouts flexíveis:** `Tela Cheia`, `Grid 2×2`, `2 + 1 Largo`, `3 Centro`, zoom individual/global, mudo individual/global, atalhos `Ctrl+1..9` e `Esc` para sair do modo foco.

---

## Download pronto (sem precisar instalar Node.js)

Baixe o executável pronto na aba **[Releases](https://github.com/muinoscaio/idle-multi-viewer/releases)**:

- **Windows (64-bit):**
  - `Idle-Multi-Viewer-x.x.x-Portable-Win64.exe` (só baixar e abrir) ou instalador `.exe` (NSIS).
- **Linux (x86_64):**
  - `Idle-Multi-Viewer-x.x.x-Linux-x86_64.AppImage` (`chmod +x` e executar).

> **Segurança e transparência:** todos os executáveis da aba *Releases* são compilados automaticamente pelo [GitHub Actions](.github/workflows/release.yml) direto a partir deste código-fonte aberto. Como o app é gratuito e não usa certificado pago de assinatura de código, o Windows SmartScreen pode exibir um aviso na primeira execução (*Mais informações → Executar assim mesmo*). Se preferir, você pode inspecionar todo o código e rodar localmente com `npm start` abaixo.

---

## Rodar a partir do código-fonte (Windows / Linux / macOS)

Pré-requisito: **Node.js 20+**

```bash
git clone https://github.com/muinoscaio/idle-multi-viewer.git
cd idle-multi-viewer
npm install
npm start
```

Para gerar instaladores localmente:

```bash
npm run dist:win    # Windows (.exe instalador + portátil)
npm run dist:linux  # Linux (.AppImage)
npm run dist:mac    # macOS (.dmg)
```

---

## Jogos pré-configurados e aviso de transparência (links de indicação)

O hub já vem pronto com 5 jogos idle populares pré-cadastrados para você testar na hora (você pode **editar qualquer URL, adicionar novos jogos ou remover os que não joga** no botão **⚙ Configurar**):

- **PokeIdle** (`https://pokeidle.io/?ref=NYXRQ2F`)
- **UOIdle** (`https://uoidle.com/?r=maerm`)
- **Farm Ricochet** (`https://farmricochet.com/?ref=3mpxqi34`)
- **PokeAFK** (`https://pokeafk.io/r/fdd542672b`)
- **PokeHunt** (`https://pokehunt.com.br/?r=Muinos`)

> **Transparência:** os links pré-configurados acima utilizam o código de indicação (referral) do autor do projeto. Se você criar uma conta nova através deles, ajuda a apoiar o desenvolvimento gratuito e open source do hub sem nenhum custo extra — e, se preferir, basta editar a URL em **Configurar → Jogos** a qualquer momento.

---

## Privacidade e dados locais

Todos os seus logins, cookies, saves e configurações (`config.json`) ficam salvos **exclusivamente no seu computador** dentro do diretório padrão do sistema operacional (`%APPDATA%/idle-multi-viewer` no Windows ou `~/.config/idle-multi-viewer` no Linux). Nenhuma telemetria ou credencial é enviada para fora.

---

## Licença

[MIT](./LICENSE)
