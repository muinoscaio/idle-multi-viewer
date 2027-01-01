# Perfis, Modo Híbrido e Extensões

Este guia explica como funcionam as sessões isoladas, como rodar jogos com Login Google ou Ronin Wallet no Modo Híbrido e como instalar extensões do Chrome nos perfis.

---

## 1. Perfis isolados (`P1` a `P8`)

Cada perfil do Idle Multi-Viewer usa uma partição isolada do Chromium (`persist:profile-1`, `persist:profile-2`, … até **8 perfis**):

- Cookies, LocalStorage, IndexedDB, sessões Google e saves ficam completamente separados.
- Você pode renomear, adicionar ou remover perfis em **⚙ Configurar → Perfis**.
- **Limpar sessão de um perfil:** apaga cookies e armazenamento apenas daquele perfil sem afetar os demais.
- **Detector de e-mails salvos:** em **⚙ Configurar → Perfis → `↻ Verificar e-mails salvos`**, o hub inspeciona localmente os dados salvos nos perfis para te lembrar qual e-mail está logado em cada conta (nem todo jogo salva o e-mail localmente, mas onde existir ele aparece ali).

> **Respeito às regras de cada jogo:** jogos do Catálogo vêm configurados com o limite oficial de contas (`maxProfiles`) conferido nos Termos de Serviço. Se um jogo permite no máximo 1 conta (como *Farm RPG*, *Arrakiss* ou *Factoridle*), o hub limita os botões de perfil a 1 por padrão para evitar banimentos acidentais.

---

## 2. Modo Híbrido (Chrome / Edge oficial em grade)

Alguns jogos exigem **Login Google** (que bloqueia WebViews embutidas em apps Electron) ou **carteiras Web3** (como **Ronin Wallet** e **MetaMask**). Para esses casos — como *Farm Ricochet*, *Pixels* e *Sunflower Land* — o hub oferece o **Modo Híbrido**:

### Como funciona
- Em vez de abrir dentro do Electron, o jogo abre em janelas limpas (`--app`) do **Google Chrome** ou **Microsoft Edge** oficial instalado no seu computador.
- As janelas são posicionadas automaticamente em grade (`1×1`, `2×2`, `2+1`) e respeitam mudo e limites de tela.

### Duas opções de perfil no Chrome/Edge
Em **⚙ Configurar → Perfis**, você escolhe para cada perfil:
1. **Pasta isolada do hub (padrão):** cada perfil (`P1–P4`) ganha seu próprio diretório limpo de usuário do Chrome/Edge gerenciado pelo hub.
2. **Vincular a um perfil existente do seu Chrome/Edge:** usa a flag oficial `--profile-directory` apontando para o perfil que você já usa no navegador (sem copiar nem ler cookies — abre direto com seu Google e Ronin Wallet já logados).

### Ativando ou desativando em qualquer jogo
- Em **⚙ Configurar → Jogos**, altere **Modo de abertura** entre **Embutido no app** (`embedded`) e **Chrome/Edge oficial** (`external`).
- O botão **🌐 Janela normal (extensões)** abre o navegador com barra de endereços completa para você instalar extensões da Chrome Web Store naquele perfil.

---

## 3. Gerenciador de Extensões do Chrome (para jogos embutidos)

Se você quiser carregar extensões diretamente dentro das sessões embutidas do Electron (`P1–P8`):

1. Abra **⚙ Configurar → Extensões**.
2. Instale uma extensão em formato **`.crx`**, **`.zip`** ou **pasta descompactada** (contendo `manifest.json`).
3. A extensão é validada (com proteção contra Zip-Slip e detecção de APIs não suportadas pelo Electron) e carregada automaticamente em cada perfil isolado.
4. Use os botões por perfil para abrir o **popup** da extensão diretamente na sessão de `P1`, `P2`, `P3` ou `P4`.

> **Dica:** algumas extensões Manifest V3 complexas usam APIs exclusivas do Chrome completo. Se alguma extensão exibir aviso de compatibilidade, use o **Modo Híbrido (Chrome/Edge oficial)** para aquele jogo.
