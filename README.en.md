<div align="center">

[简体中文](README.md) · **English**

<a href="https://github.com/Moongazer-Project/Moongazer/releases/latest">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/en/banner-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/en/banner-light.webp">
  <img src="assets/screenshots/en/banner-light.webp" alt="Moongazer: The sea of stars is vast and boundless, and we are not alone. Sync your Genshin Impact account, and every change is on record.">
</picture>
</a>

<a href="https://github.com/Moongazer-Project/Moongazer/releases/latest">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/en/download-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/en/download-light.webp">
  <img src="assets/screenshots/en/download-light.webp" width="200" alt="Download the latest version">
</picture>
</a>

Windows 10/11 (64-bit) · Free · English and Simplified Chinese interface · Early development

In mainland China, you can also download from the [China mirror (CNB)](https://cnb.cool/capybara_sea/moongazer/-/releases/latest); the installer and the portable zip are the same files as on GitHub

</div>

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/en/steps-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/en/steps-light.webp">
  <img src="assets/screenshots/en/steps-light.webp" alt="Three steps: download and install; turn on auto sync at the bottom left, then enter the game; characters, inventory, achievements and more update as you play.">
</picture>

## Features

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/en/features-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/en/features-light.webp">
  <img src="assets/screenshots/en/features-light.webp" alt="Features at a glance: auto sync, overview, change history, characters and inventory, planner, wish records, collection, reminders, multiple accounts">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/en/feature-sync-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/en/feature-sync-light.webp">
  <img src="assets/screenshots/en/feature-sync-light.webp" alt="Auto sync and overview: live sync, recent changes, to-do list">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/en/feature-wishes-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/en/feature-wishes-light.webp">
  <img src="assets/screenshots/en/feature-wishes-light.webp" alt="Wish records: pity and Radiance, 5-star pulls, wish forecast">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/en/feature-planner-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/en/feature-planner-light.webp">
  <img src="assets/screenshots/en/feature-planner-light.webp" alt="Planner: goals, missing materials, craft first">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/en/feature-collection-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/en/feature-collection-light.webp">
  <img src="assets/screenshots/en/feature-collection-light.webp" alt="Collection: achievement progress, Travelers' Tales, furnishing sets">
</picture>

<details>
<summary>All features in detail</summary>

- **Overview** (总览): daily tasks (Original Resin, Daily Commissions, Realm Currency and more), Spiral Abyss and other challenge progress, Mora and Primogem trends, and the changes from each login; exports account data as a GOOD file that Genshin Optimizer and other tools can import.
- **Characters, weapons, artifacts and inventory**: synced automatically, with filters.
- **Collection** (收集): achievements, Travelers' Tales, furnishing sets, spincrystals and cooking.
- **Wishes** (祈愿): wish history by banner with pity and past banners, UIGF import and export, and what the wishes you have are likely to bring.
- **Planner** (规划): set goals for characters and weapons, and see the missing materials and what to craft first.
- **Reminders**: set per account on the overview's cards when each comes, such as Original Resin reaching an amount, Daily Commissions a while before reset or the Spiral Abyss before it ends; also sent as Windows notifications while Moongazer runs in the background.
- **Multiple accounts**, switched automatically when you log in to the game.
- Planned: artifact optimizer.

</details>

## Before you start

- Requires 64-bit Windows 10 or 11, with the PC version of Genshin Impact running on the same computer. Mobile, cloud and console versions cannot be synced. Auto sync has so far been tested only with the Chinese (mainland) PC client.
- No HoYoLAB, miHoYo or other login is required. Account data stays on this computer. Moongazer goes online to check for updates, download game icons, read the official in-game notices, get Radiant Spincrystal map locations, character guide links and default Optimizer builds from Moongazer's server (no account data is sent) and, once "read wish history automatically" is on, read the wish history.
- When auto sync records a change, it also keeps the game messages that caused it, to help track
  down problems; they are deleted after 30 days.
- Launching the game from Moongazer makes Windows ask, because the game itself requires administrator rights. While Moongazer runs as administrator (see the next item), it does not ask: Moongazer checks the path and the publisher's digital signature, then starts the game itself. Only the game's executable is checked, not the other files in its folder: if a program changes those, such as a DLL, what it put there runs as administrator. The signature check goes by the certificates this account trusts, so it only keeps a wrong file from starting by mistake; it does not stop malware already on the PC.
- Auto sync requires administrator rights (reading through Npcap usually does not). Moongazer does not elevate sync alone; it runs as administrator as a whole: when sync starts and Moongazer is not running as administrator, it restarts as administrator, which Windows asks about. Turn on "Always run as administrator" under **Settings › Administrator rights**, and after one yes Moongazer copies itself into Program Files and adds scheduled tasks that start it with the highest privileges; after that, neither starting Moongazer nor launching the game from it asks, not even after Moongazer updates itself. Running as administrator, Moongazer's whole interface has administrator rights, and other programs running under the current account may use Moongazer to gain them too. Turning it off deletes the tasks and the copy. Auto sync only reads the game's network traffic; it never sends anything to the game and never modifies game files. Moongazer is an unofficial tool, used at your own risk.
- Locking and unlocking artifacts in the game (**Select** on the Artifacts page), acting on a single one (lock, star and find in its right-click menu) and equipping suggested artifacts (**Equip in the game** on the Optimizer page) operate the game by simulating mouse clicks and key presses. **Genshin Impact's terms of service list third-party tools and simulated input as violations, handled with anything from a warning to an account ban. Moongazer does not change the game's files or memory, but that does not mean there is no risk. Whether to use it is your decision, and the risk is yours.** It needs Moongazer to run as administrator (see the item above). Clicks go only to the game's window while it is in front, and stop when you move the mouse, right-click or press Esc.

## Download and installation

1. Open the [download page](https://github.com/Moongazer-Project/Moongazer/releases/latest) (no GitHub account required). In mainland China, where GitHub downloads are often slow, the [China mirror (CNB)](https://cnb.cool/capybara_sea/moongazer/-/releases/latest) has the same installer and portable zip; its "附件" list is the Assets. Do not use the green **Code** button on the repository's front page: it downloads the source code, which cannot be run directly.
2. Scroll down to **Assets** and download one of the two versions. Both have the same features; if unsure, choose the installer.

   |               | Installer (recommended)                                                 | Portable                                                       |
   | ------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------- |
   | File          | Name ends in `setup.exe`                                                | Name ends in `portable.zip`                                    |
   | How to start  | Run the installer; no administrator rights required                     | Extract, then run `Moongazer.exe`                              |
   | Data location | The `app-data` folder in the install folder; can be changed in Settings | The `app-data` folder next to the program                      |
   | Updates       | Automatic                                                               | Automatic (the folder must be writable)                        |
   | Uninstalling  | Through Apps in Windows Settings                                        | Delete the whole folder, data included                         |
   | Suitable for  | Most users                                                              | Using without installing, or from another drive or a USB stick |

   The other files under Assets (`.sig`, `latest.json`, `SHA256SUMS.txt`, `THIRD_PARTY_NOTICES.txt`, Source code) are not needed. If the page does not load or the download is slow, try again later or use the China mirror.
3. The following warnings may appear while downloading and running it, because Moongazer has no digital signature:
   - The browser reports that the file is not commonly downloaded: choose **Keep** in the downloads list (Edge asks again; click **Show more** → **Keep anyway**).
   - Running setup.exe or the extracted `Moongazer.exe` shows a blue "Windows protected your PC" box: after confirming the file came from the download page above, click **More info** → **Run anyway**.

   Windows 11 with Smart App Control turned on blocks it outright, without a **Run anyway** option, and Moongazer cannot be used. To check whether it is on, search the Start menu for "Smart App Control".
4. Installer: run setup.exe; it follows the Windows display language. Click **Next** to finish. In the Start menu it is named **Moongazer**.\
   Portable: right-click the zip file and choose **Extract All**, then run `Moongazer.exe` in the extracted `Moongazer` folder. Do not run it from inside the zip file, or the data is kept in AppData or in the installed build's folder; and do not place the folder where writing needs administrator rights, such as `C:\Program Files`. The `portable` file next to it always keeps the data in the program's folder, so it is best left there; without it and the `app-data` folder, Moongazer data already in AppData or in the installed build's folder stays in use.

## First use

Moongazer starts in English, or in Chinese when Windows is set to Chinese; change it under Settings › General › Language. The labels in brackets are the Chinese ones.

On Windows, Moongazer asks to save the game path when it first detects Genshin Impact. After the game exits, use **Launch** at the bottom left, even with auto sync off. Under **Settings › Game launch**, you can choose the China (`YuanShen.exe`) and Global (`GenshinImpact.exe`) clients separately or turn prompts back on. With both configured, the main button follows the account on screen. Use the arrow to launch the other client. If the region is unknown, **Launch** asks you to choose.

When the [Starward](https://github.com/Scighost/Starward) protocol is available, Moongazer sends the client region and game process ID to Starward to track playtime by default. Turn this off under **Settings › Game launch**. Moongazer remembers your choice and only requests tracking for games it launches.

1. Open Moongazer and click **Start sync** (开始同步) on the home page (首页).
2. Windows asks "Do you want to allow this app from an unknown publisher to make changes to your device?"; click **Yes**. Reading network data requires administrator rights, so Moongazer restarts as administrator; reading through Npcap usually needs none, and Windows does not ask. The prompt is yellow, again because there is no digital signature. With "Always run as administrator" on, it no longer asks.
3. Start Genshin Impact and enter Teyvat. Moongazer reads the account data automatically and records changes during play as they happen.\
   If you were already in the game when sync started, return to the title screen and enter again.
4. Before each later session, open Moongazer and start sync: click **Auto sync is off** (自动同步未开启) at the bottom left, then **Start auto sync** (开启自动同步). After sync is first started, Moongazer asks whether to start it whenever Moongazer opens; choose **Turn on** (自动开启) to skip this step. This can be changed later in Settings (设置).

By default, closing the window does not quit Moongazer: it stays in the tray at the bottom right of the taskbar (click the ^ arrow there if the icon is not shown), as reminders and sync need it running. To quit, right-click the tray icon and choose **Quit Moongazer** (退出望月). To have closing the window quit instead, choose Quit Moongazer under Settings › General › When the window is closed. Moongazer does not start with Windows by default; turn on Settings › General › Start with Windows to change that. It then starts in the tray, or with its window if you prefer.

As an alternative to auto sync, you can import a Leyline file (.json) exported by [Teyvat.me Capture](https://github.com/tawan475/teyvat.me-capture): click **Import file** (导入文件) on the Overview (总览) page. If you have not used Teyvat.me Capture, skip this.

## Updating

Moongazer checks for new versions and downloads them in the background. When **Restart to update** (重启更新) appears, click it to finish updating. You can also click **Check for updates** (检查更新) on the About (关于) page. **Update source** (更新线路) is Automatic by default: Moongazer checks GitHub and the China mirror at once, passes over one that cannot be reached, and downloads from the faster one when both have the new version. You can also fix the source under Settings (设置) › Updates (更新), where **Test connection** (检查连接) compares the two sources' speed. After a game update, if Moongazer reports that it needs updating, update Moongazer first.

If an automatic update fails, update manually. Installer: run the new setup.exe and, on the "already installed" page, choose **Do not uninstall**. Portable: quit Moongazer, then replace `Moongazer.exe` with the one from the new zip, keeping the `app-data` folder. Your data is kept either way.

## Uninstalling

- Installer: first right-click the tray icon and choose **Quit Moongazer** (退出望月), then find **Moongazer** under Apps in Windows Settings and uninstall it. The uninstaller offers a "Delete the application data" option, unticked by default; if it stays unticked, your account data is kept. If auto sync or the game was allowed to start without asking, Windows asks once more during uninstalling, to delete the scheduled tasks and the copies in Program Files.
- Portable: if "Always run as administrator" was turned on, first turn it off in Settings (this deletes the scheduled tasks and the copy in Program Files); then quit Moongazer and delete the whole folder; the data is deleted with it. The copies and scheduled tasks that the old "Ask for administrator permission only once" left are deleted when Moongazer runs as administrator; if it never does (for example with Npcap only), they stay in `C:\Program Files\Moongazer` and `Moongazer Launch`.

## FAQ

Moongazer's About (关于) page also has a FAQ inside the app.

<details>
<summary>Auto sync stays at “Waiting to enter Teyvat” (等待进入提瓦特) with an accelerator on?</summary>

Auto sync reads the network data between the game and its server. Some accelerators send the game's data along another path, where Moongazer cannot read it. Try these in turn:

1. Switch the accelerator to another mode (such as routing, process or network adapter mode), then quit the game completely, start it again and log in.
2. In **Settings → Auto sync → Reading method** (设置 → 自动同步 → 读取方式), pick Npcap and install Npcap as prompted, then return to the title screen and enter again.
3. Turn the accelerator off for one login, and turn it back on once the account has been read. Changes in the game after that are synced the next time you log in with the accelerator off.

If it still cannot be read, click **Open log folder** (打开日志文件夹) on the About page and send the newest log file to the developer (for example in the QQ group or channel below), together with the accelerator and mode you use.

</details>

<details>
<summary>Auto sync stays at “Waiting to enter Teyvat” (等待进入提瓦特) when the PC dials the broadband connection (PPPoE) itself?</summary>

In **Settings → Auto sync → Reading method** (设置 → 自动同步 → 读取方式), pick Npcap and install Npcap as prompted, then return to the title screen and enter again. The other methods do not support dial-up connections. You can also let the router dial instead, or use a phone hotspot.

</details>

<details>
<summary>Where is the data stored? How do I back it up or move it to a new PC?</summary>

In Moongazer, go to Settings (设置) → Data (数据) and click **Open folder** (打开文件夹). Quit Moongazer and copy the whole folder to make a backup. To move to a new PC, install Moongazer there, open its data folder the same way, quit Moongazer and replace that folder with your backup. The installed version can also change its data location here.

</details>

<details>
<summary>Why do some cards show no data?</summary>

Auto sync can only read what the game sends. Stygian Onslaught records, for example, are only available after you open its Battle Records Review in the game.

</details>

<details>
<summary>What if my antivirus warns about it or blocks it?</summary>

Moongazer has no digital signature, and its sync helper usually reads network data with administrator rights, so some antivirus programs may warn about it. Whether to allow it is your decision; you can verify the file first as described below.

</details>

<details>
<summary>How can I verify that the downloaded file has not been modified? (advanced, optional)</summary>

In the folder containing the file, hold Shift, right-click an empty area and choose **Open in Terminal** (or **Open PowerShell window here**), then run:

```powershell
Get-FileHash .\Moongazer*
```

Compare the Hash shown with the value starting with sha256: next to that file on the GitHub download page (the button beside it copies the value; letter case does not matter). If they match, the file is the one released; files from the China mirror are checked against the same GitHub values. With the [GitHub CLI](https://cli.github.com) installed and signed in, you can also run `gh attestation verify file-name --repo Moongazer-Project/Moongazer` to confirm it was built by this repository's GitHub Actions.

</details>

## Community and feedback

Questions and suggestions are welcome in the QQ group 90376195 ([join](https://qm.qq.com/q/knbjLmXja0)) or the QQ channel pd68494360 ([open](https://pd.qq.com/s/0ed4duqwl5)), both in Chinese, or in [Issues](https://github.com/Moongazer-Project/Moongazer/issues) with a GitHub account.

## Building from source (for developers)

Requirements: Windows 10/11 x64, Rust stable (1.100+), Node.js 24, pnpm (the version in `package.json` is picked up automatically), cargo-deny and 7-Zip (on PATH or in its default folder).

```sh
pnpm install --frozen-lockfile   # also installs the Git hooks
cargo xtask gen-data             # game data and the UI font the frontend imports (not in git)
cargo xtask pack                 # embed auto sync data on the next build. Rerun after game data or capture dependency updates.
cargo xtask check                # everything CI runs
pnpm --filter @moongazer/desktop tauri dev
```

## Acknowledgments

- [Teyvat.me Capture](https://github.com/tawan475/teyvat.me-capture): the Leyline format and the decoding behind auto sync.
- [DimbreathBot/AnimeGameData](https://github.com/DimbreathBot/AnimeGameData): game data.
- [Snap.Metadata](https://github.com/wangdage12/Snap.Metadata): game data.
- [Genshin Optimizer](https://github.com/frzyc/genshin-optimizer): the GOOD format, which Leyline builds on. Data generation checks item keys against it; the program includes none of its data.
- [miao-plugin](https://github.com/yoimiya-kokomi/miao-plugin): the artifact score's method and weights, and the damage calculation of the optimizer.
- [Snap Hutao](https://github.com/DGP-Studio/Snap.Hutao), [Enka.Network](https://enka.network) and [Project Amber](https://gi.yatta.moe): game icons.
- [Sarasa Gothic](https://github.com/be5invis/Sarasa-Gothic): the UI font, under the SIL Open Font License 1.1.
- [原神游逸旅闻](https://www.bilibili.com/toy/genshin-travelers-tales) by Bilibili creator 栖霆杨: where each anecdote is met, what brings the hidden ones on and what comes first; drawn on with the author's permission.
- [Genshin Impact Wiki](https://genshin-impact.fandom.com/wiki/Genshin_Impact_Wiki): where to obtain the recipes the game data says nothing of, on the cooking page; compiled with reference to it, in our own words.

## License

The code is released under the [MIT](LICENSE) license. The logo and app icons are not; all rights are reserved. That covers `assets/logo/`, the icons generated from it in `apps/desktop/src-tauri/icons/`, the logo shown inside the app and the logo in the README images. Forks that publish builds must replace them with their own.

[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) covers the third-party code adapted into this repository, and the font (SIL Open Font License 1.1, not MIT), game keys and game data the released program carries. The full list of what ships inside the program is on the app's About page. The game's keys and data are not covered by the MIT license.

## Disclaimer

Moongazer is an unofficial fan-made tool. It is not affiliated with, endorsed by or sponsored by COGNOSPHERE PTE. LTD. (HoYoverse) or miHoYo. Genshin Impact and the names, images and data from the game are trademarks or copyrights of COGNOSPHERE PTE. LTD. and miHoYo. This repository holds no game art (apart from the game icons in the README screenshots), fonts or game data tables; the released program contains text and numbers taken from the game's data.
