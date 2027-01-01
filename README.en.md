# Idle Multi-Viewer

[Português](./README.md) · **English** · [Wiki](https://github.com/muinoscaio/idle-multi-viewer/wiki) · [Changelog](./CHANGELOG.md)

[![Latest release](https://img.shields.io/github/v/release/muinoscaio/idle-multi-viewer?label=Download&color=22c55e&style=for-the-badge)](https://github.com/muinoscaio/idle-multi-viewer/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/muinoscaio/idle-multi-viewer/total?label=Downloads&color=6366f1&style=for-the-badge)](https://github.com/muinoscaio/idle-multi-viewer/releases/latest)
[![MIT License](https://img.shields.io/badge/License-MIT-blue?style=for-the-badge)](./LICENSE)

A free, open-source desktop hub for browser idle games. Run several games and several accounts side by side, each in its own isolated profile, with low CPU and RAM use in the background. Built with **Electron + TypeScript** for **Windows, Linux and macOS**. The interface is available in **English, Portuguese and Spanish**.

> ### ⬇️ Download (Windows and Linux, free, no Node.js needed)
>
> **[👉 Get the latest version (`Releases / Latest`)](https://github.com/muinoscaio/idle-multi-viewer/releases/latest)**
>
> - **Windows:** installer (`Setup-Win64.exe`) or portable (`Portable-Win64.exe`, just download and run)
> - **Linux:** `Linux-x86_64.AppImage` (`chmod +x` and run)
> - **Already using it?** Update in **1 click** with the green button in the bottom-right corner.

<p align="center">
  <img src="./docs/preview-lives.png" alt="Idle Multi-Viewer: two-bar layout, games and the Streams Hub" width="49%" />
  <img src="./docs/preview-metrics.png" alt="Idle Multi-Viewer: CPU, RAM and disk monitor per tab and profile" width="49%" />
  <img src="./docs/preview-catalog.png" alt="Idle Multi-Viewer: game catalog with each game's account limit and official RMT" width="98%" />
</p>

---

## Features

### Games and accounts

- **Game catalog:** cover art, search and filters (Idle, Global MMO, Web3). Pick the profiles and the game becomes a tab. The hub starts empty, so you only add what you play.
- **Account limits shown and respected:** each game shows how many accounts its own rules allow, and the hub won't add more than that.
- **Official RMT label:** the catalog marks games that officially let players sell for real money, and how they pay (Pix, USDT, USDC or the game's own token). It only covers sales inside the game itself.
- **Isolated profiles (up to 8):** cookies, Google accounts and saves are kept apart per profile, so accounts never mix.
- **Profiles on and off in 1 click:** the `P1`, `P2`… buttons in the bottom bar turn each account on or off for the current game, and turning one off frees its memory right away.
- **Layouts:** full screen, 2×2 grid, 2 + 1 wide and 3 centered, with zoom and mute per screen or for the whole game. Zoom is saved and comes back when you reopen the hub.
- **Only the games you want in the top bar:** at the top of the Catalog, under **My games**, the pin takes a game off the bar without closing it. It keeps running and opens in 1 click from there or with its shortcut.
- **Keyboard shortcuts for every tab:** by default `Ctrl+1` to `Ctrl+9` open the first nine games and `Ctrl+0` opens the Streams Hub. You can set any shortcut you like for each tab, the Catalog included, in **⚙ Settings → Shortcuts**, and it shows next to the tab's name.
- **Chrome/Edge mode for Google or Ronin Wallet sign-in:** games that need it (such as Farm Ricochet) open in clean windows of your installed Chrome or Edge, tiled automatically. A profile can also use one of your existing Chrome/Edge profiles.
- **Chrome extensions per profile:** install `.crx`, `.zip` or unpacked extensions, such as wallets, and they load in each isolated profile.

### Saving RAM, CPU and GPU

- **Eco mode (`⚡ Eco`) for Huntera and MisterFC:** closes the game's heavy browser tab and keeps a single **read-only** connection with a live panel (XP/h, profit/h, loot, skills, stamina and more). Saves roughly 400–800 MB of RAM per account, with no automation of any kind.
- **Idle games keep running in the background:** timers and connections stay alive while hidden tabs stop drawing.
- **About 60 FPS on high refresh rate monitors**, so the games don't burn GPU for nothing.
- **Clear Cache** in 1 click, without pausing games or streams and without losing logins.
- **CPU, RAM and disk monitor** for the whole hub, each tab and each profile.

### Summaries and alerts

- **`📊 Summary` for Huntera and PokeIdle:** every account on one screen, with status, XP/h, earnings and alerts.
- **System notifications and optional Discord webhook:** death, hunt ended or back to town, low stamina, low supplies, level up, rare loot and more. Duplicates are filtered out.
- **Reminders** with notifications.

### Streams Hub (Twitch and Kick)

- Finds partner streams of the games you play and opens them inside the hub, muted, in 160p to save bandwidth and RAM.
- Up to 12 streams at once, in hidden, mini or grid mode.
- Clicking a stream link inside a game opens it in the Streams Hub without interrupting the game.

### App

- **System tray:** close the window and the games keep running. The tray menu shows or hides the hub, mutes everything, frees RAM, checks for updates or quits.
- **Reopens the way you left it:** maximized, or at the same size and place.
- **1-click updates from GitHub**, keeping every profile and login.
- **Start with the system**, export and import your settings, dark and light themes.

---

## Single-game installer

Each catalog game has its own installer, with the game's id in the file name. A hub installed from it starts with just that game in Profile 1. The link always gives the newest version:

- Windows: `https://github.com/muinoscaio/idle-multi-viewer/releases/latest/download/Idle-Multi-Viewer-<game>-Setup-Win64.exe`
- Linux: `https://github.com/muinoscaio/idle-multi-viewer/releases/latest/download/Idle-Multi-Viewer-<game>-Linux-x86_64.AppImage`

Replace `<game>` with the game's id, for example `huntera`, `pokeidle` or `mineidle`. The regular installer, with no game in its name, opens an empty hub on the Catalog.

---

## Download

Get the ready-made files from **[Releases](https://github.com/muinoscaio/idle-multi-viewer/releases)**:

- **Windows (64-bit):** `Idle-Multi-Viewer-x.x.x-Setup-Win64.exe` (installer) or `Idle-Multi-Viewer-x.x.x-Portable-Win64.exe` (just run it).
- **Linux (x86_64):** `Idle-Multi-Viewer-x.x.x-Linux-x86_64.AppImage` (`chmod +x` and run).

> **Security and transparency:** every file in *Releases* is built automatically by [GitHub Actions](.github/workflows/release.yml) straight from this open source code. The app is free and has no paid code-signing certificate, so Windows SmartScreen may warn you on first run (*More info → Run anyway*). You can also read all the code and run it yourself with `npm start`.

---

## Run from source (Windows / Linux / macOS)

Requires **Node.js 20+**.

```bash
git clone https://github.com/muinoscaio/idle-multi-viewer.git
cd idle-multi-viewer
npm install
npm start
```

To build installers locally:

```bash
npm run dist:win    # Windows (installer + portable)
npm run dist:linux  # Linux (.AppImage)
npm run dist:mac    # macOS (.dmg)
```

---

## Games and referral links

The hub starts empty and you pick the games in the **Catalog**. You can **edit any URL, add your own games or remove the ones you don't play** in **⚙ Settings** or with the tab's `×`. These games use a referral link:

- **PokeIdle** (`https://pokeidle.io/?ref=NYXRQ2F`)
- **UOIdle** (`https://uoidle.com/?r=maerm`)
- **Farm Ricochet** (`https://farmricochet.com/play?ref=muinos`)
- **PokeAFK** (`https://pokeafk.io/r/fdd542672b`)
- **PokeHunt** (`https://pokehunt.com.br/?r=Muinos`)
- **Poke Away** (`https://pokeaway.online/game?ref=3MXdloCto08nR5ND`)
- **MisterFC** (`https://misterfc.io/?ref=MFC2K`)
- **MineIdle** (`https://mineidle.com.br/?ref=muinos`)
- **ValorIdle** (`https://valoridle.com.br/?ref=YX7FNM9`)
- **Huntera** (`https://huntera.com.br/?r=Muinos`)
- **Sunflower Land** (`https://sunflower-land.com/play/?ref=2227165626335136`)
- **Elemental Idle** (`https://elementalidle.com/?convite=ELEM-FG63B`)
- **Milky Way Idle** (`https://www.milkywayidle.com/?ref=684226`)
- **CraftIdle** (`https://craftidle.io/i/SCUD5T`)
- **IdleMMO** (`https://web.idle-mmo.com/?source=referral&code=IMMO813976`)
- **Torn City** (`https://www.torn.com/4673650`)
- **PokeMoon Idle** (`https://idlepokemoon.com.br/login?ref=3SUWUMY`)
- **Digital Frontier Idle** (`https://play.digitalfrontieridle.com/?mode=signup&ref=33443627`)
- **Naruto Idle Online** (`https://narutoidleonline.com/?ref=muinos`)
- **Legends Idle** (`https://legendsidle.lol/?ref=C8226151`)
- **MultiPoke Idle** (`https://multipoke.io/?ref=snemexfr`)
- **RO Classic Idle** (`https://roclassicidle.com.br/?ref=BLTM22`)
- **Leveling Idle 2D** (`https://levelingidle2d.com.br/jogar?ref=WHV7JS`)
- **Blood Idle** (`https://bloodidle.com.br/?ref=HLG5F8`)
- **Sigma Project** (`https://poke.sigmaproject.online/?ref=PSPI-DB2L8J`)
- **Farm RPG** (`https://farmrpg.com/index.php?invite=FR-047DE0C28C27`)
- **Arrakiss** (`https://arrakiss.com/c/muinos`)
- **Factoridle** (`https://factoridle.com/?ref=multiidleviewer`)

The catalog covers are each game's official promotional art and belong to their owners.

> **Transparency:** the links above carry the project author's referral code. Creating a new account through them supports the free, open source development of the hub at no extra cost to you. If you prefer, edit the URL in **Settings → Games** at any time.

---

## Privacy and local data

Your logins, cookies, saves and settings (`config.json`) are stored **only on your computer**, in the operating system's standard folder (`%APPDATA%/idle-multi-viewer` on Windows or `~/.config/idle-multi-viewer` on Linux). No telemetry and no credentials are sent anywhere.

- **How partner streams are found (read-only, 100% local):**
  - **Farm Ricochet:** asks the game's official partner endpoints, using only the cookies of your own logged-in game session.
  - **UOIdle:** asks Kick's public endpoint and, if the UOIdle tab is open and logged in, the official Twitch status from inside the game's own page. The token never leaves the browser and is never logged.
  - **PokeIdle:** passively reads the official channel list the open game tab receives, without changing anything.
  - **Poke Away:** passively reads the official partner list (`Twitch` and `Kick`) the open game tab receives, without reading tokens.
  - **PokeAFK:** passively reads the partner list (`Twitch` and `Kick`) the game itself refreshes every 2 minutes, without reading tokens.
  - **MisterFC:** reads `live.state` (read-only) inside the open game tab to list its official Twitch partners.
  - **MineIdle:** checks the public status of the official partner channel (`OiEuSouDG`) on Twitch and Kick.
  - Nothing is sent to third-party servers other than the games' own official APIs.

---

## License

[MIT](./LICENSE)
