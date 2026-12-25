<div align="center">

**简体中文** · [English](README.en.md)

<a href="https://github.com/Moongazer-Project/Moongazer/releases/latest">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/zh/banner-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/zh/banner-light.webp">
  <img src="assets/screenshots/zh/banner-light.webp" alt="望月（Moongazer）：星海广阔无垠，我们并不孤单。同步你的原神账号，每一次变化都有记录。">
</picture>
</a>

<a href="https://github.com/Moongazer-Project/Moongazer/releases/latest">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/zh/download-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/zh/download-light.webp">
  <img src="assets/screenshots/zh/download-light.webp" width="200" alt="下载最新版">
</picture>
</a>

Windows 10/11（64 位）· 免费 · 简体中文 / English 界面 · 早期开发中

国内用户也可从[国内镜像（CNB）](https://cnb.cool/capybara_sea/moongazer/-/releases/latest)下载，安装包和便携版与 GitHub 发布页相同

</div>

## 使用方法

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/zh/steps-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/zh/steps-light.webp">
  <img src="assets/screenshots/zh/steps-light.webp" alt="三步：下载并安装；在左下角开启自动同步，再进入游戏；角色、背包、成就等随游戏实时更新。">
</picture>

## 功能

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/zh/features-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/zh/features-light.webp">
  <img src="assets/screenshots/zh/features-light.webp" alt="功能一览：自动同步、总览、变化记录、角色与背包、养成规划、祈愿记录、收集、提醒、多账号">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/zh/feature-sync-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/zh/feature-sync-light.webp">
  <img src="assets/screenshots/zh/feature-sync-light.webp" alt="自动同步与总览：实时同步、刚同步的变化、待办事项">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/zh/feature-wishes-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/zh/feature-wishes-light.webp">
  <img src="assets/screenshots/zh/feature-wishes-light.webp" alt="祈愿记录：保底与捕获明光、五星出货、祈愿预测">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/zh/feature-planner-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/zh/feature-planner-light.webp">
  <img src="assets/screenshots/zh/feature-planner-light.webp" alt="养成规划：培养目标、材料缺口、先合成">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/zh/feature-collection-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/zh/feature-collection-light.webp">
  <img src="assets/screenshots/zh/feature-collection-light.webp" alt="收集：成就进度、游逸旅闻、摆设套装">
</picture>

<details>
<summary>功能详细说明</summary>

- **总览**：每日任务（原粹树脂、每日委托、洞天宝钱等）、深境螺旋等挑战的进度、摩拉与原石的变化趋势，以及每次登录后的变化；可将账号数据导出为 GOOD 格式的文件，供 Genshin Optimizer 等工具导入。
- **角色、武器、圣遗物、背包**：自动同步，支持筛选。
- **收集**：成就、游逸旅闻、摆设套装、旋曜玉帛与料理。
- **祈愿**：按卡池查看祈愿记录、保底和往期卡池，导入导出 UIGF 文件，估算现有资源能抽到什么。
- **规划**：为角色和武器设定培养目标，计算所缺材料及需先合成的材料。
- **提醒**：在总览的卡片上按账号设置原粹树脂达到多少、委托刷新前多久、深境螺旋结束前多久等何时提醒；望月在后台运行时也会发送 Windows 通知。
- **多账号**：登录游戏时自动切换。
- 计划中：圣遗物优化。

</details>

## 使用前须知

- 需要 64 位 Windows 10 或 11，且原神电脑版须在同一台电脑上运行。手机、云原神和主机平台无法同步。自动同步目前仅在国服电脑版上测试过。
- 无需登录米游社或其他账号。账号数据仅保存在本机。望月会联网检查更新、下载游戏图标、读取官方游戏公告，从望月的服务器获取旋曜玉帛地图点位、角色攻略链接和默认配装方案（不发送账号信息），以及在开启“自动读取祈愿记录”后读取祈愿记录。
- 自动同步记录每次变化时，会一并保存引起该变化的游戏消息，便于排查问题，30 天后自动删除。
- 从望月启动原神时，Windows 会请求确认，因为原神需要管理员权限。望月以管理员身份运行时（见下条）不再询问：望月核对路径和米哈游的数字签名后直接启动原神。望月只核对游戏程序本身，不核对同一文件夹中的其他文件，若有程序改动了其中的 DLL 等文件，改动的内容会以管理员权限运行。核对签名时以当前账户信任的证书为准，因此这项核对只能避免误启动其他文件，不能阻止电脑上已有的恶意程序。
- 自动同步需要管理员权限（读取方式为 Npcap 时通常不需要）。望月不单独为同步提权，而是以管理员身份运行整个望月：开启同步时，如望月未以管理员身份运行，将以管理员身份重新启动，Windows 会请求确认。可在“设置 › 管理员权限”中开启“每次启动都以管理员身份运行”：确认一次后，望月将自身复制一份到 Program Files，并添加以最高权限启动望月的计划任务，之后启动望月、从望月启动原神都不再询问，通过望月更新后也不再询问。以管理员身份运行时，望月的整个界面都具有管理员权限，此电脑上以当前账户运行的其他程序也可能借望月获得管理员权限。关闭此项时将删除计划任务和副本。自动同步仅读取原神的网络数据，不向游戏发送任何数据，也不修改游戏文件。望月为非官方工具，使用风险由用户自行承担。
- 在游戏中加锁、解锁圣遗物（圣遗物页的“选择”）、处理单件圣遗物（右键菜单里的加锁、星标和定位）和换上配装（配装页的“在游戏中换上”）会模拟鼠标点击和按键来操作游戏。**《原神》用户协议将使用第三方工具和模拟操作列为违规行为，处理方式从警告到封禁账号不等。望月不修改游戏文件和内存，但这不代表没有风险。是否使用由你决定，风险由你自行承担。**这项操作需以管理员身份运行望月（见上条）。点击仅在原神窗口位于前台时发送，移动鼠标、按鼠标右键或 Esc 即停止。

## 下载与安装

1. 打开[下载页](https://github.com/Moongazer-Project/Moongazer/releases/latest)（无需注册 GitHub 账号）。国内下载缓慢时，可改用[国内镜像（CNB）](https://cnb.cool/capybara_sea/moongazer/-/releases/latest)，安装包和便携版相同，页面上 Assets 一栏名为“附件”。请勿点击仓库首页绿色的 **Code** 按钮，该按钮下载的是源代码，无法直接运行。
2. 在下载页向下滚动至 **Assets**，下载以下两个版本之一。两个版本功能相同，不确定时请选择安装版。

   | 对比项   | 安装版（推荐）                            | 便携版                                   |
   | -------- | ----------------------------------------- | ---------------------------------------- |
   | 下载文件 | 文件名以 `setup.exe` 结尾                 | 文件名以 `portable.zip` 结尾             |
   | 使用方式 | 运行安装程序，无需管理员权限              | 解压后运行其中的 `Moongazer.exe`         |
   | 数据位置 | 安装文件夹中的 `app-data`，可在设置中更改 | 程序所在文件夹中的 `app-data`            |
   | 更新方式 | 自动更新                                  | 自动更新（所在文件夹需可写入）           |
   | 卸载方式 | 在 Windows 设置的“应用”中卸载             | 删除整个文件夹，数据一并删除             |
   | 适用场景 | 大多数用户                                | 不希望安装，或需放在其他磁盘、U 盘中使用 |

   Assets 中的其他文件（`.sig`、`latest.json`、`SHA256SUMS.txt`、`THIRD_PARTY_NOTICES.txt`、Source code）均无需下载。如下载页无法打开或下载缓慢，请稍后重试或改用国内镜像。
3. 下载和运行时可能出现以下提示，原因均为望月没有数字签名：
   - 浏览器提示此文件不常被下载：在下载列表中选择“保留”（Edge 会再次询问，请点击“显示更多”→“仍然保留”）。
   - 运行 setup.exe 或解压后的 `Moongazer.exe` 时，Windows 显示蓝色的“Windows 已保护你的电脑”：确认文件来自上述下载页后，点击“更多信息”→“仍要运行”。

   开启了“智能应用控制”的 Windows 11 会直接阻止运行，且不提供“仍要运行”选项，此时无法使用望月。可在开始菜单中搜索“智能应用控制”查看是否已开启。
4. 安装版：运行 setup.exe，安装程序按 Windows 的显示语言显示中文或英文，按“下一步”完成安装。安装后开始菜单中的名称为 **Moongazer**。\
   便携版：右键单击 zip 文件，选择“全部解压缩”，然后运行解压出的 `Moongazer` 文件夹中的 `Moongazer.exe`。请勿直接在压缩包中运行，否则数据会保存在 AppData 或安装版的文件夹中；也不要将其放在 `C:\Program Files` 等需要管理员权限才能写入的文件夹中。同一文件夹中的 `portable` 文件使数据固定保存在程序所在文件夹中，建议保留；缺少此文件和 `app-data` 文件夹，而 AppData 或安装版的文件夹中已有望月的数据时，将继续使用那里的数据。

## 首次使用

望月按 Windows 的显示语言显示简体中文或英文，可在“设置 › 常规 › 语言”中切换。

在 Windows 上，望月首次检测到原神时会询问是否保存游戏路径。确认后，游戏退出时可从左下角直接启动，无需开启自动同步。也可在“设置 › 游戏启动”中分别选择国服（`YuanShen.exe`）和国际服（`GenshinImpact.exe`）的路径，或恢复询问。两个版本都已配置时，主按钮跟随当前查看的账号，旁边的箭头可选择另一版本。无法判断区服时，点击“启动”后自行选择。

检测到 [Starward](https://github.com/Scighost/Starward) 的协议后，望月默认会在启动原神时将客户端区服和游戏进程 ID 传给 Starward，供其统计游戏时长。可在“设置 › 游戏启动”中关闭此功能。望月会保留你的选择。通过其他方式启动游戏时，望月不会发起统计请求。

1. 打开望月，在首页点击“开始同步”。
2. Windows 将询问“你要允许来自未知发布者的此应用对你的设备进行更改吗？”，请点击“是”。读取网络数据需要管理员权限，望月会以管理员身份重新启动；读取方式为 Npcap 时通常不需要，Windows 不会询问。该窗口显示为黄色，同样是因为没有数字签名。开启“每次启动都以管理员身份运行”后不再询问。
3. 启动原神并进入提瓦特，望月将自动读取账号数据，并实时记录游戏中的变化。\
   如开启同步时已在游戏中，请返回标题界面并重新进入。
4. 之后每次游戏前，请打开望月并开启同步：点击左下角的“自动同步未开启”，再点击“开启自动同步”。首次开启同步后，望月会询问是否在打开望月时自动开启；选择“自动开启”后无需每次手动开启，之后也可在设置中更改。

关闭窗口默认不会退出望月，程序将保留在任务栏右下角的托盘中（如未显示，请点击该处的 ^ 箭头），提醒和同步均需望月保持运行。如需退出，请右键单击托盘图标，选择“退出望月”；如希望关闭窗口即退出，可在“设置 › 常规 › 关闭窗口时”中选择“退出望月”。望月默认不会开机自动启动，可在“设置 › 常规 › 开机时自动启动望月”中开启，开机后默认仅在托盘中运行，也可改为显示窗口。

如不使用自动同步，也可在“总览”中点击“导入文件”，选择 [Teyvat.me Capture](https://github.com/tawan475/teyvat.me-capture) 导出的 Leyline 文件（.json）。未使用过 Teyvat.me Capture 的用户可忽略此项。

## 更新

望月会自动检查新版本并在后台下载，出现“重启更新”时点击即可完成更新。也可在“关于”页点击“检查更新”。更新线路默认为自动：同时检测 GitHub 和国内镜像，跳过不可用的一条，两条均有新版本时从下载较快的一条下载；也可在“设置 › 更新”中固定线路，并用“检查连接”比较两条线路的速度。游戏版本更新后，如望月提示需要更新，请先更新望月。

自动更新失败时，可手动更新：安装版运行新版 setup.exe，出现“已安装”页面时选择“请勿卸载”；便携版需先退出望月，再用新 zip 中的 `Moongazer.exe` 替换旧文件，保留 `app-data` 文件夹。两种方式均不会丢失数据。

## 卸载

- 安装版：先右键单击托盘图标并选择“退出望月”，再在 Windows 设置的“应用”中找到 **Moongazer** 并卸载。卸载时可选择“删除应用程序数据”，该选项默认不勾选，不勾选时账号数据将保留。如已授权自动同步、启动原神或以管理员身份运行，卸载时 Windows 会再请求一次确认，用于删除计划任务和 Program Files 中的副本。
- 便携版：如开启过“每次启动都以管理员身份运行”，先在设置中关闭（删除计划任务和 Program Files 中的副本）；然后退出望月，删除整个文件夹即可，数据将一并删除。旧版本的“仅确认一次管理员权限”留下的副本和计划任务，在望月以管理员身份运行时自动删除；一直未以管理员身份运行（例如只用 Npcap）时会留在 `C:\Program Files\Moongazer` 和 `Moongazer Launch` 中。

## 常见问题

望月的“关于”页也有常见问题，可在应用内查看。

<details>
<summary>开启加速器后，自动同步一直显示“等待进入提瓦特”？</summary>

自动同步读取的是游戏与服务器之间的网络数据。部分加速器会改变游戏数据的网络路径，望月因此无法读取。可依次尝试：

1. 在加速器中切换加速模式（如“路由模式”“进程模式”“网卡模式”），然后完全退出游戏，重新启动并登录。
2. 在“设置 › 自动同步 › 读取方式”中选择 Npcap，按提示安装 Npcap，然后返回标题界面并重新进入。
3. 暂时关闭加速器登录一次，读取到账号后再开启加速器。此后游戏中的变化，需在下次关闭加速器登录时才会同步。

如仍无法读取，请在“关于”页点击“打开日志文件夹”，将最新的日志文件发送给开发者（可在下方交流群或 QQ 频道中发送），并说明所用的加速器和加速模式。

</details>

<details>
<summary>电脑使用“宽带连接”拨号上网时，自动同步一直显示“等待进入提瓦特”？</summary>

在“设置 › 自动同步 › 读取方式”中选择 Npcap，按提示安装 Npcap，然后返回标题界面并重新进入。其他读取方式不支持拨号上网。也可改由路由器拨号，或使用手机热点。

</details>

<details>
<summary>数据存储在哪里？如何备份或迁移到新电脑？</summary>

在望月的“设置 › 数据”中点击“打开文件夹”。退出望月后复制整个文件夹即可完成备份。迁移到新电脑时，先在新电脑上安装望月，以同样方式打开数据文件夹，退出望月后用备份替换该文件夹。安装版也可在此处更改数据位置。

</details>

<details>
<summary>部分卡片没有数据？</summary>

自动同步只能读取游戏发送的数据。例如幽境危战的记录，需在游戏中打开幽境危战的「战绩回顾」后才能读取。

</details>

<details>
<summary>杀毒软件提示或拦截？</summary>

望月没有数字签名，且同步助手通常以管理员权限读取网络数据，部分杀毒软件可能因此发出提示。是否放行请自行判断，也可先按下一条的方法校验文件。

</details>

<details>
<summary>如何确认下载的文件未被修改？（进阶，可跳过）</summary>

在文件所在文件夹的空白处按住 Shift 并右键单击，选择“在终端中打开”（或“在此处打开 PowerShell 窗口”），然后运行：

```powershell
Get-FileHash .\Moongazer*
```

将显示的 Hash 与 GitHub 下载页上该文件旁以 sha256: 开头的值（可点击旁边的按钮复制）进行对照，两者一致（不区分大小写）即为发布时的原始文件（从国内镜像下载的文件也与 GitHub 下载页上的值对照）。如已安装并登录 [GitHub CLI](https://cli.github.com)，还可运行 `gh attestation verify 文件名 --repo Moongazer-Project/Moongazer`，确认文件由本仓库的 GitHub Actions 构建。

</details>

## 交流与反馈

如遇问题或有建议，欢迎加入 QQ 群 90376195（[点击加入](https://qm.qq.com/q/knbjLmXja0)）或 QQ 频道“望月”（频道号 pd68494360，[点击进入](https://pd.qq.com/s/0ed4duqwl5)）。也可使用 GitHub 账号在 [Issues](https://github.com/Moongazer-Project/Moongazer/issues) 中反馈。

## 从源码构建（面向开发者）

需要：Windows 10/11 x64、Rust stable（1.100 以上）、Node.js 24、pnpm（会自动用 `package.json` 里写的版本）、cargo-deny 和 7-Zip（在 PATH 上或装在默认位置）。

```sh
pnpm install --frozen-lockfile   # 同时装好 Git 钩子
cargo xtask gen-data             # 生成前端要用的游戏数据和界面字体（不在 git 里）
cargo xtask pack                 # 生成编译时嵌入的自动同步数据包，更新游戏数据或同步依赖后需重新生成
cargo xtask check                # CI 运行的全部检查
pnpm --filter @moongazer/desktop tauri dev
```

## 致谢

- [Teyvat.me Capture](https://github.com/tawan475/teyvat.me-capture)：Leyline 格式，以及自动同步背后的解码。
- [DimbreathBot/AnimeGameData](https://github.com/DimbreathBot/AnimeGameData)：游戏数据。
- [Snap.Metadata](https://github.com/wangdage12/Snap.Metadata)：游戏数据。
- [Genshin Optimizer](https://github.com/frzyc/genshin-optimizer)：GOOD 格式，Leyline 在它的基础上扩展。生成数据时用它核对物品键名，程序里不带它的数据。
- [喵喵 miao-plugin](https://github.com/yoimiya-kokomi/miao-plugin)：圣遗物评分的算法和权重，配装的伤害算法。
- [Snap Hutao](https://github.com/DGP-Studio/Snap.Hutao)、[Enka.Network](https://enka.network) 和 [Project Amber](https://gi.yatta.moe)：游戏图标。
- [更纱黑体 Sarasa Gothic](https://github.com/be5invis/Sarasa-Gothic)：界面字体，SIL Open Font License 1.1 许可。
- B 站 UP 主栖霆杨的[「原神游逸旅闻」](https://www.bilibili.com/toy/genshin-travelers-tales)：游逸旅闻的地点和前置、隐藏逸闻的触发方式，经作者同意参考。
- [Genshin Impact Wiki](https://genshin-impact.fandom.com/wiki/Genshin_Impact_Wiki)：料理页中游戏数据没有的食谱获取途径，参考其内容重新编写。

## 许可证

代码以 [MIT](LICENSE) 许可证发布。logo 和应用图标不在 MIT 范围内，保留所有权利。这包括 `assets/logo/`、由它生成的 `apps/desktop/src-tauri/icons/`、程序里显示的 logo，以及 README 图片里的 logo。fork 如需发布程序，须换用自己的 logo 和图标。

本仓库改编了一些第三方代码，发布的程序里带有界面字体（SIL Open Font License 1.1 许可，不在 MIT 范围内）、游戏密钥和游戏数据，它们的来源和许可见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。程序里带的第三方组件，完整清单在程序的“关于”页里。游戏密钥和游戏数据不在 MIT 范围内。

## 声明

望月是非官方的爱好者工具，与米哈游、COGNOSPHERE PTE. LTD.（HoYoverse）均无关联，也没有得到它们的认可或赞助。《原神》以及游戏里的名称、图片和数据，商标和著作权归米哈游和 COGNOSPHERE PTE. LTD. 所有。本仓库不含游戏图片（README 截图里的游戏图标除外）、字体或游戏数据表；发布的程序里有取自游戏数据的文字和数值。
