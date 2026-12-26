# Changelog

All notable changes to this project will be documented in this file. The
Chinese version is [CHANGELOG.md](CHANGELOG.md).

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- A new Tools group in the sidebar opens the official Teyvat Interactive Map in its own window, which can stay on top.
- The Interactive Map page can export or directly install a Tampermonkey script that shows live map data on the official map in a browser; the local connection address and port can be changed, and the map can be opened in the browser with one click.
- With auto sync on, the map shows your live position and nearby chests, ores, and other entities, with display and calibration settings.
- The Characters map filter separates players and teammates so either can be shown or hidden; teammates appear as differently colored arrows labeled with their player nickname in corner brackets followed by their character name.

### Fixed

- Fixed the player arrow on the map sometimes stopping in place.
- Fixed Compatible capture reading only one direction behind an accelerator's process mode, which stopped the player arrow from moving on the map.

## [0.8.4] - 2026-12-24

### Added

- The wish share screenshot can be copied to the clipboard.
- The Optimizer (beta) has Party and Tidy up tabs; right-click an artifact to lock, star or find it in the game.

### Changed

- A build in the Optimizer (beta) can list several artifact sets, and the Potential tab now lists the artifacts worth leveling.
- Reworked the default builds of every character in the Optimizer; if you had picked another of the default builds, please pick it again.

### Removed

- Removed importing from a third-party tool's database, restoring wishes from the cloud, and the challenge history on the overview; wish records and planner goals already imported stay.

### Fixed

- On some PCs where the default reading method does not work, auto sync kept asking to enter the game again; it now suggests Npcap.
- Finding, locking and equipping artifacts in the game could remove their stars, and stopped at artifacts made with a Sanctifying Elixir.
- Fixed several display and calculation problems in the Optimizer.

## [0.8.3] - 2026-12-23

### Added

- Character details now link to guides on Miyoushe and HoYoLAB.

### Changed

- Some data now updates online, without waiting for a new Moongazer version.
- Reworked the Optimizer (beta).

### Fixed

- In the Optimizer, artifacts worn by a character that is not changed along with the others could go to someone else.

## [0.8.2] - 2026-12-22

### Fixed

- If you have equipped gear in the game through Moongazer, check whether your weapons have been unlocked!
- If you have equipped gear in the game through Moongazer, check whether your weapons have been unlocked!
- If you have equipped gear in the game through Moongazer, check whether your weapons have been unlocked!
- If you have locked or unlocked artifacts in the game through Moongazer, or used "Find in the Inventory", check their locks too. This version does not restore locks that were already changed.
- Fixed a lock possibly being left changed when equipping or locating artifacts in the game was interrupted.
- Fixed equipping and locking artifacts in the game stopping on some PCs because no answer from the game was read in time.
- The Luckin Coffee collab dish now says how to get it.

## [0.8.1] - 2026-12-21

### Changed

- Improved the Optimizer (beta): it now picks artifacts by the character's actual damage.
- Moongazer comes back to the front after in-game actions.
- Hovering over a name that is cut short shows it in full.

### Fixed

- Fixed the Inventory opening and closing over and over during artifact actions in the game.
- Fixed auto sync not updating when artifacts are only taken off.
- Fixed wrapped and covered text in many places, and some English wording.

## [0.8.0] - 2026-12-21

### Added

- New Optimizer page (beta): it picks artifacts for all your characters and can equip them in the game automatically.
- Artifacts can be locked or unlocked in bulk in the game, and artifacts worth leveling can be located in the in-game Inventory. Moongazer has to run as administrator for this.
- New setting "Always run as administrator".
- The Characters page shows Friendship progress and the estimated days to the max level.
- The Inventory page shows item trends and can pin items.
- Capturing Radiance can be changed by hand in the wish history.
- Spincrystals can open their spots on the Kongying Tavern map; guide searches can use a chosen source.
- The Quests page shows the Friendship level needed; the Artifacts page can be sorted by time obtained.

### Changed

- Redesigned the interface.
- Furnishing Sets and the Furnishing Archive are now one page.
- A new installation keeps its data in the app-data folder inside the install folder.
- When auto sync needs administrator rights, the whole of Moongazer restarts as administrator.

### Removed

- Removed "Ask for administrator permission only once"; where it was on, "Always run as administrator" is turned on instead.

### Fixed

- Fixed planner characters above level 90 disappearing.
- Fixed some drop sources, anecdote triggers, the Furnishing Archive filters and misaligned layouts.

## [0.7.1] - 2026-12-18

### Added

- The Characters page can sort by artifact score.
- The Characters page can filter by artifact set.
- Launching the game from Moongazer can ask for administrator permission only once. Off by default; turn it on under Settings › Game launch.
- The Quests page can show only the chosen quest of a choice and only quests whose characters you have, and can show all summaries at once. Sandrone's tea parties are grouped together.
- More filter and sort options on the Weapons and Artifacts pages.

### Changed

- Column filters can take several options at once.
- Auto sync no longer needs administrator permission when it reads through Npcap.
- When other programs can change the Program Files folder (for example after it was moved to another drive), turning sync on asks each time again, and Settings says why.
- Reworded some interface text to be more formal.

### Fixed

- Fixed automatic updates installing Moongazer on drive C when the portable version's `portable` file was missing. If yours is missing, update by hand this time: download the zip and replace only `Moongazer.exe`.
- Fixed some wish archives that could not be deleted.
- Fixed the Cryo icon not showing on some networks, and redrew the element icons.
- Fixed the administrator prompt sometimes opening behind other windows when sync turns on with Moongazer.
- Fixed auto sync not saying Moongazer needs an update when its data is older than the game.
- Fixed data that seemed lost after a move to another drive was interrupted.
- Fixed auto sync sometimes saving a half-read snapshot, saving one under the previous account when switching accounts, and reporting a lost connection too early.
- Fixed some plans, to-dos and wishes of a deleted account coming back, and past challenge records not being deleted with it.
- Fixed the wish forecast counting the same character twice when added twice.
- Fixed the second of two lost 50/50s in a row being tagged as guaranteed when records have a gap.
- Fixed a failed restart to update needing a new download and not responding to clicks.
- Fixed icons of a new game version not being downloaded again until the next Moongazer version.
- Fixed the scroll position after switching characters and sub-pages, and some other small interface issues.
- Fixed daily, weekly and monthly resets, and Spiral Abyss, Imaginarium Theater and Stygian Onslaught times, of America and Europe accounts following the China servers' time.
- Fixed installing or updating stopping again and again because Moongazer could not be closed, while another program such as an antivirus was reading its file.

## [0.7.0] - 2026-12-17

### Added

- Account data can be exported as a GOOD file.
- Wish records can be saved as a screenshot to share.
- The About page links to the QQ channel (in Chinese).

### Changed

- Simpler page headers.
- In the wish records, UP is now gold and Radiance pink and blue.
- Completed goals in the planner have a section of their own.
- Artifact scores on character cards are now on the weapon line.

### Fixed

- Fixed some quests that can't be accepted counting as not completed on the Quests page.
- The Quests page no longer lists the weekly repeats of the Selenic Chronicles.
- Fixed weekly boss discounts showing as 4.

## [0.6.9] - 2026-12-17

### Added

- Entries on the Quests page open to show which quests are missing, with a video search, related achievements and more.
- A new Fishing Exchange page under Collection.
- The planner estimates the resin and days your goals still take.
- With "Read the wish history" on, wishes show as soon as they are made, and can turn into official records by themselves.
- Stygian Onslaught shows the enemies of this season and the next.

### Changed

- The Quests page groups more world quests by their series.
- 5-stars on the wish cards are now only marked UP or Radiance.
- The wish history link is kept until it expires.
- Auto sync now links Teyvat.me Capture v1.18.13.

### Fixed

- Fixed "The Moon Adorning the Night" counting as not completed.
- Fixed furnishing blueprints learned in game not showing at once.
- Fixed the days left and the best record of Stygian Onslaught.
- Fixed two weekly boss materials missing from custom characters.
- Fixed Statues, waypoints and bosses in other players' worlds being recorded as yours after many co-op visits.

## [0.6.8] - 2026-12-16

### Added

- Event wishes for the first half of version 7.3.
- A version filter on the achievements page.
- Reading the wish history now says when the official service is slow, and can be cancelled.

### Fixed

- Data no longer stops updating after auto sync misses something mid-game.
- Fixed planned weapons still showing as not owned after you get them.
- Fixed odes without records not being hidden.
- Fixed the notification coming back after you close it while the wish history is read.

## [0.6.7] - 2026-12-16

### Added

- Game content for version 7.3.
- Launch Genshin Impact from Moongazer, with playtime tracked by Starward if you use it.
- A new Furnishing Archive page under Collection.
- Artifact scores and wish records on the characters page, and adding a character to the planner from there.
- Goal editing, export and import, batch actions and a compact view in the planner.

### Changed

- Parts of the characters page are reworked.
- Characters' stats match the game's own panel.
- A goal joins the plan only after you click Add.
- The planner shows all Domains open during Overflowing Abundance.
- The Quests page hides the summaries of quests you have not done.
- The Lunar Arcana exchange site has a new address.
- The interface responds more smoothly, with some style improvements.
- Auto sync now links Teyvat.me Capture v1.18.11.

### Fixed

- Fixed the start times of announced events and overlapping text on the home page's timeline.
- Fixed some quests and the progress counts on the Quests page.
- Fixed how some furnishings on the Furnishing Sets page are obtained.
- Fixed Settings not saying why administrator permission could not be set up.
- Fixed overlapping text on a character's page in English.

## [0.6.6] - 2026-12-15

### Added

- A new Quests page under Collection.

### Changed

- The collection overview's cards are in a new order.
- Parts of the collection pages are reworked.
- Parts of the wishes page are improved.
- The interface's visual style is unified.

### Fixed

- Fixed some animations.

## [0.6.5] - 2026-12-14

### Changed

- The planner's Ready to level list adds the talents the materials cover after the level, each to the highest level it reaches, instead of waiting for the level goal.
- The collection pages' tables share one look, the furnishing set list gets column headers, and the headers sort the list, some also filtering it; the cooking type and status filters and the spincrystal status filter move into the headers.

### Fixed

- Learning a recipe, cooking, or placing a Radiant Spincrystal in the Serenitea Pot now updates the Cooking and Radiant Spincrystals pages right away, without logging in again.
- The overview's Stygian Onslaught time left follows the season's real end the game gives, matching the to-do list.
- In the banner history, each version's two halves also run newest on the left, matching the version order.
- The Lunar Arcana cards are centered in each row, so a short last row no longer sits on the left.

## [0.6.4] - 2026-12-12

### Added

- Can be built from source and run on Linux (community contribution).
- The cooking page can hide recipes past their deadline or not given on the account's server, leaving them out of the counts.

### Changed

- When adding a character to the plan, owned characters show their talent levels.
- On the cooking page, special dishes show within their recipe's row along with the character who makes them; long sources show in full on hover.
- The planner's Ready to level list shows the highest level the materials reach, ascensions included, rather than stopping at the next level cap.

### Fixed

- Mora in the overview is written down to the ten thousand from a million (or 100 million) on, so it no longer stays at the same rounded number.
- Event counters with no reward no longer count towards to-do progress, so events such as The Grand Defense no longer stop one short (39/40) once every reward is claimed.

## [0.6.3] - 2026-12-12

### Added

- A Wish summary page lists every character and weapon the wishes brought and how many times; hover or open one to see when each came.
- The Lunar Arcana page can copy a Box code, or open the Lunar Arcana exchange site and import it there.
- While you view an older snapshot, a notice tells you when the account has newer data and can switch to it.
- Settings and the welcome guide have a new "Start with Windows" option, off by default, with a choice of starting minimized to the tray.

### Changed

- The update source, connection test and automatic update check settings moved from the About page to Settings.
- Settings are regrouped, with shorter descriptions.
- Some wording on the wish and planner pages is clearer.
- Artifact piece and weapon type filters show the game's icons.
- The furnishing sets filter (All, Blueprint not learned, Primogems to claim) now works in every view.
- Restoring wish backups from Hutao Passport now signs in through the browser; Moongazer no longer handles the password.

### Fixed

- Auto sync works on PCs that dial the broadband connection (PPPoE) themselves, with Npcap as the reading method.
- The furnishing sets page shows the Realm Currency in your inventory, not the amount waiting in the Serenitea Pot.
- Wishes imported from other tools (such as paimon.moe converters) are no longer duplicated when wishes are read from the game.
- Wish forecast: multiple targets can include a custom weapon.
- A hidden UID keeps its first and last three digits; the eye icon switches it everywhere, wish imports follow the setting too, and the UID in the bottom-left account card is no longer cut off.
- Downloading all icons ahead no longer stops at the same count every time.

## [0.6.2] - 2026-12-10

### Added

- Finished achievements show the count the game keeps on the achievements page (such as 213 / 60).
- Wish records: the current account's local wish archive can be deleted.
- A Lunar Arcana collection page.

### Changed

- Wish records have a new layout.

### Fixed

- The Stygian Onslaught hint now says to open Battle Records Review; opening the menu alone sends no records.
- Auto sync is upgraded.
- Wish predictions model Capturing Radiance better.
- Miliastra Wonderland no longer has the "Pity estimated" tag.

## [0.6.1] - 2026-12-08

### Added

- The Characters page gets a rarity filter (5★, 4★) that works together with the element filter.
- Adding a character or weapon to the planner offers "Below max level only"; adding a weapon offers "Equipped only", and adding a character adds the weapon they wield too unless unticked.
- Furnishing sets: shows what Tubby sells blueprints, set blueprints and furnishings for in Realm
  Currency, and the total Realm Currency buying what is lacking costs.
- Home: the event calendar is now "Current events", the wishes and events of the official in-game
  notices on a timeline; click one for its notice. Events are tied to the to-do, which also lists
  those only the notices show.
- Planner: a material's tip shows the monsters that drop it, and the goals that need it and the
  monsters show as rows of icons.
- Planner: in a custom character's or weapon's material lists, local specialties and talent books
  are grouped by region, and hovering an option shows a larger icon and its name.
- Wish history: importing a UIGF file keeps its Miliastra Wonderland records too, and exporting
  writes them back; "Update records" reads Miliastra Wonderland's ode history too, and the reading
  notice shows which page it is on; the wish history page shows both odes' wishes and pity.

### Fixed

- Planner: the dialog that opens after adding a goal can be cancelled, which takes the goal out
  again, and clicking outside it no longer closes it as done.
- Planner: with Mora short, goals further down count what can be combined too; the Mora
  combining costs is counted in the Mora still needed.
- Planner: EXP books now sit in the Ascension row, and Mora is split between the Ascension and
  Talents rows by what it is spent on.
- When Windows keeps Program Files elsewhere (such as on D:) and Moongazer sits in its Moongazer
  folder, authorizing the sync helper once no longer makes that folder read-only, which kept the
  app from opening, reinstalling or uninstalling; a portable build whose data folder cannot be
  written says so on start.

## [0.6.0] - 2026-12-07

### Added

- Weapons, cooking, spincrystals and banner history can now be searched.

### Changed

- A more consistent look and smoother motion across the app.
- Unfinished hidden achievements are hidden by default; tick "Hidden achievements" to show them.
- Challenge history follows the current account; accounts only imported from Snap Hutao, with no snapshot, no longer show past seasons.
- Some cooking type and furnishing set names were adjusted.
- WebView2 113 or later is now required; older versions get an update prompt at startup.
- The To-do card's "Shown tasks" popover now has a title and a short explanation.

### Fixed

- The installer no longer asks for a language.
- The notice for a failed update download is now red.

## [0.5.7] - 2026-12-05

### Changed

- Game icons now come first from Snap Hutao's icon host, quicker from mainland China; the ones it lacks still come from Enka.Network and Project Amber.

### Fixed

- Banner history counts the Chronicled Wish's five-stars in "Since" and the counts.
- Old wishes another tool filled in at one made-up time no longer mark limited five-stars as lost 50/50s.
- With auto sync on, the Artifacts page no longer jumps back to page 1, and Inventory and Achievements no longer cut back to the first 60.
- Achievements: the counts on the state filters follow the search and "Exclude hidden" too, as the list does.
- Travelers' Tales: an empty list with an area or character picked now says "No matching anecdotes", not "All completed".
- Searching the full wish records and the wish prediction targets ignores letter case.

## [0.5.6] - 2026-12-03

### Changed

- Wish records: before any records are there, the page also offers Update records.

## [0.5.5] - 2026-12-03

### Added

- Wish records: the menu of "Update records" can update all records to fill in gaps, read with a
  wish history link from another tool, or copy the link for other tools.

### Changed

- The wish history is no longer read by itself: open it in the game once, then click Update records
  on Moongazer's wishes page; click it again any time later in the same login (within 24 hours).
- With glass on, the shade behind dialogs is lighter, so their glass shows.
- Importing and exporting wish records moved into the wishes page's settings button, and the Wishes
  section of Settings.

### Fixed

- Wish forecast: after the pity was edited by hand, newly read wish records now update it instead
  of the edited values staying.
- With an outdated WebView2 Runtime, the window is no longer blank: the app says so at start and
  can download and install the latest one.

## [0.5.4] - 2026-12-02

### Added

- Travelers' Tales: a "How it works" note on how anecdotes refresh and how many Stamps there
  are.
- Overview to-do: hovering a task's name says what it is (such as Paimon's Bargains).

### Changed

- The wishes page drops its account picker and follows the account picked at the lower left.
- Wish predictions: Genesis Crystals and the wish refund are counted in with a switch.
- Icon prefetch downloads 8 at a time and no longer slows down while the game runs.
- The planner drops its account picker and follows the account picked at the lower left.
- Wishes: older UIGF files that name items without IDs are also read in Traditional Chinese,
  Japanese and Korean; skipped records now say whether they were other banners or unreadable;
  exports are UIGF v4.2.

### Fixed

- Wishes: a UIGF v4 file without a time zone is read in its server's time zone by UID (it
  was always UTC+8).

## [0.5.3] - 2026-12-02

### Added

- Npcap as a way to read for auto sync. If sync still fails, try switching to Npcap in
  Settings → Auto sync → Reading method.

### Fixed

- Auto sync now links Teyvat.me Capture v1.18.8 (its new chest data is for uploads only;
  Moongazer does not keep it).

## [0.5.2] - 2026-12-02

### Changed

- Furnishing sets: the by-set view filters all sets, sets not obtained, or those with Primogems
  to claim (the default); the first two show every companion, styled as to claim, claimed or not
  owned.
- The overview's current challenge bars now fill as the period goes by, nearly full on its last
  day.

### Fixed

- Wish records: importing a UIGF file no longer does nothing at all on some PCs; Moongazer now
  reads the chosen file itself, and says why and logs it when the file cannot be read.

## [0.5.1] - 2026-12-02

### Fixed

- Auto sync: on some PCs that merge network packets, it no longer stays at "Waiting to enter
  Teyvat" after switching to the compatible way of reading; it switches once more, and entering
  again from the title screen is enough.

## [0.5.0] - 2026-12-02

### Added

- Settings → Data: import wish records, cultivation projects and past Spiral Abyss,
  Imaginarium Theater and Stygian Onslaught records from Snap Hutao, or restore wish records
  from a Hutao Passport (thanks to Masterain98).
- Challenge history on the overview; the wishes and planner pages can switch to accounts that
  only have imported data.

### Changed

- Uses less memory while minimized or in the tray, and keeps only the last 3 pages visited
  open in the background.
- Wish records keep only what UIGF requires; ranks and names are looked up by item id when
  shown.

### Fixed

- Updates: when a newer version comes out after one has been downloaded, restarting installs
  the newest at once, rather than updating twice.

## [0.4.8] - 2026-12-01

### Fixed

- Expeditions: after collecting rewards, or sending characters while others are still out, the
  overview updates at once, without opening the expedition screen again.
- Auto sync: on some networks, it no longer stays at "Waiting to enter Teyvat" after you return
  to the title screen and enter again.
- Wish records: UIGF files from Snap Hutao, whose records give only the item id, now import.
- Achievements: an account that still carries a removed achievement no longer says "1 entry from a
  newer game version".

## [0.4.7] - 2026-12-01

### Changed

- Performance improvements.
- While minimized or in the tray the window is no longer drawn, pages you have left no longer redraw
  as new data comes in, and auto sync takes less of the computer during play.

### Fixed

- Achievements: a hidden achievement that is in the game's data but cannot be got is no longer
  listed, so there are 1,909 in all.
- Auto sync: on some PCs it kept reading the account and never finished; it now changes how it
  reads, and entering the game once more from the title screen, as it asks, finishes the sync.

## [0.4.6] - 2026-11-30

### Added

- A FAQ, opened from the About page or the sync panel, including what to do when auto sync cannot
  read the game with an accelerator on.

### Fixed

- Wish records: when a file from another tool wrote both character event wishes as one, the other
  banner's featured character is no longer tagged Lost, and the guarantees and Radiance count after
  it are right again; importing such a file offers a fix, which moves the wish that gave that
  character back to that banner, in Past banners too.

## [0.4.5] - 2026-11-30

### Added

- Wish records: older UIGF v2 and v3 files can be imported, and records named only in Chinese,
  without item ids, are matched to their characters and weapons.
- Update source: new versions can come from GitHub or the China mirror (CNB). By default both are
  checked at once, one that cannot be reached is passed over, and when both have the new version it
  downloads from the faster one; the About page can test both and show their download speed.

## [0.4.4] - 2026-11-30

### Fixed

- On a PC without Windows' packet monitor (pktmon), auto sync no longer keeps saying it cannot
  read network data; it reads another way instead.

## [0.4.3] - 2026-11-30

### Added

- Furnishing sets: click a furnishing's name to copy it for pasting in the game;
  Furnishings needed also lists the materials for crafting the missing ones, against the
  inventory.
- Reminders: the bell on the overview's daily, current challenges and to-do cards sets, per
  account, when each reminder comes, such as Original Resin reaching an amount, Daily Commissions
  a while before reset or the Spiral Abyss before it ends. They go to the message center, and out
  as Windows notifications while Moongazer runs in the background.

### Changed

- Stygian Onslaught counts as done with every fight won at difficulty 5 or higher (was 6).
- In the first week of each wish phase, the planner and resin plan count every talent and weapon
  Domain as open all day.
- Banner history's table stays fixed in the window and scrolls on its own; drag it with the left
  mouse button to look around.
- The QQ group number on About is now a link; click it to copy the number.

### Fixed

- Past banners: Chronicled Wish cards no longer lay their character and weapon icons outside the
  card.
- Auto sync no longer misses every login when it starts after the game has been running for about
  8 hours or more, such as when Moongazer restarts to update.
- Cards and text no longer shift by a pixel as a page finishes rising in, and the element icon on
  character avatars sits centered.

## [0.4.2] - 2026-11-30

### Added

- Welcome guide: on the first run it walks through the language, auto sync and other common
  settings; it can be opened again from About.
- Turning on auto sync asks for administrator permission only once (and once more after Moongazer
  updates); this can be turned off in Settings.
- Every game icon is downloaded ahead in the background, so pages do not wait for icons to load;
  this can be turned off in Settings.

### Changed

- Dialogs now share the glass look of menus and panels; with Glass effect off in Settings they are
  solid.
- The installer's Chinese pages use Microsoft YaHei UI and show the app's Chinese name.

### Fixed

- Auto sync now links Teyvat.me Capture v1.18.7: after you open the namecard picker in the game,
  the namecards you own are saved too (not shown in the app yet).
- Wishes now know the banners of 7.2 phase II, so wishes on them are no longer all counted as lost
  50/50s. In English, the 6.5 phase II Chronicled Wish is no longer missing, and banner names no
  longer start with "Event Wish" or show one in Chinese.
- Travelers' Tales: without Lauma, the tags and note on "Time to Say Farewell" are no longer faded
  and are easy to read.

## [0.4.1] - 2026-11-29

### Added

- Auto sync now keeps, for 30 days, the game messages that caused each recorded change, to help
  track down problems.
- Collection has a new Cooking page: learned recipes, Proficiency, which special dishes are in the
  Archive, and where to obtain the recipes not learned yet.

### Fixed

- After auto sync reads several other players' profile cards, the overview no longer loses your
  profile picture, name card, birthday and signature.
- When expeditions end, the overview's expeditions no longer drop to one character.

## [0.4.0] - 2026-11-28

### Added

- English interface: switch between Simplified Chinese and English in Settings (the first run
  follows the system language). Game content such as characters, items, achievements and
  anecdotes uses the official English names, and the tray menu and update notes follow too.
- The account list in the side panel can delete an account, with its snapshots, sync
  timelines, wish records, planner and to-do settings; the one auto sync is reading cannot be
  deleted.
- A wishes page: records by banner with pity and past banners, and what your wishes are likely
  to bring. Records import from and export to UIGF v4. Automatic reading, off by default and
  turned on in Settings, reads the game's wish history online when you open it in the game.
- Settings can make closing the window quit Moongazer (by default it still goes to the tray).

### Fixed

- Text in the auto sync panel no longer jumps when the pointer moves over it.
- Auto sync now links Teyvat.me Capture v1.18.5: Bilibili server accounts are expected to be read
  too (not yet tested); the UID comes from the game's login reply first; in another player's
  world, the host's boss data is no longer taken as your own.

## [0.3.5] - 2026-11-26

### Added

- The collection has furnishing sets (the companions' primogems left to claim, and a list of the
  furnishings those sets need with what the bag lacks and how to get it) and spincrystals by
  area. Auto sync now reads the furnishings in the bag.

## [0.3.4] - 2026-11-25

### Added

- Home turns to the game: time to the resets and the next version, the newest snapshot with the
  tasks left, time played as auto sync saw it, and a calendar of the version.
- The overview has a to-do card (battle pass, reputation, shop, Adventure Rank rewards, events and
  custom tasks, ticked by themselves where the snapshot tells) and where to spend resin, a place a
  row in order of priority with what is short there.
- The planner lists up to five goals whose next step has its materials, with what to combine or
  convert first.

### Changed

- Hovering a material in the planner's summary or today list also shows each combining or
  converting step with icons, added up over all goals, and no longer what the bag holds.
- Section titles on the overview sit inside their cards, each card's title on one line at one
  size.
- The achievements page drops the title over the list; in a wide enough window the goals and the
  achievements scroll each on their own.

### Fixed

- Weekly boss discounts in Leyline files from Teyvat.me Capture 1.13.2 and earlier are no longer
  read the wrong way round.
- With auto sync, the list of running events no longer drops to one when a single event moves on
  (spending resin on the weekly training event, trying a trial character).
- Paimon's Bargains carry over from the last time the shop was read, so a new login no longer shows
  them as not read.

## [0.3.3] - 2026-11-24

### Changed

- Hovering a planner material shows what there is for that goal of what it needs, then each
  combining or converting step with icons and what is still needed after them.
- The planner's summary keeps what converting makes up, and what it costs, when showing only what
  is short; weekly boss materials come before world boss ones.

### Fixed

- The planner's note on the event that opens every domain uses the event's name in the Chinese
  client.

## [0.3.2] - 2026-11-23

### Added

- The achievements page can sort by finish time, the latest first.
- Auto sync notes which twin the Traveler is, and the pages show the Traveler with that portrait.

### Changed

- The daily card estimates when Realm Currency will be full from the Adeptal Energy, and counts it
  up over time.
- The planner's material cells say what is short, or once there is enough, what is needed, in grey,
  and fade.
- Right-clicking in the app no longer opens the browser's menu, except in text fields.
- The UI font is now Sarasa Gothic, with Segoe UI for digits; semibold titles and names no longer
  show as bold.
- Status colors are one set across the app: green for done and gains, amber for warnings, red for
  errors, shortages and losses. Errors and shortages read better in the dark theme, green and amber
  text in the light theme.

## [0.3.1] - 2026-11-23

### Added

- After auto sync is first started by hand, Moongazer asks whether to start it with the app.
- About can show the changelog, and the first start after an update shows what changed.
- The planner can count on converting spare element gems and weekly boss materials, each with its
  own switch in the planner's settings; it shows what is converted and the Dust of Azoth or Dream
  Solvent spent.
- The overview's challenges are marked done at full stars, or for Stygian Onslaught a full clear.
- Each anecdote's tips have a "Video guide" link that searches Bilibili for the guide author's
  video.
- Hovering a planner material also shows how many the bag holds in all, before the goals share it.

### Changed

- On wide screens the character, weapon, artifact, bag and planner pages fill the window's width.
- The weapon page opens with cards, and its view buttons are in the same order as the character page's.
- The planner's material icons are larger and closer together.
- Adding a goal leaves out what is already planned, and owned weapons show their refinement.
- Adding a goal lists owned characters and weapons by level, highest first.
- On the daily card, the notes for resin, the realm currency and the transformer sit under their
  values, leaving just the bar in the middle.

### Fixed

- Dropdown menus are translucent like the other popups, and the planner's priority switch looks like
  the ones in Settings.
- Picking an area on the anecdotes page lists only the characters with anecdotes there, with that
  area's counts.
- The add goal dialog and the achievements page's category column keep their size while searching
  or filtering.
- The overview's progress bars are one thickness and the daily card's line up; bar tracks show
  clearly in the light theme.
- In the light theme, borders, boxes inside cards, toggle groups, tags and element icons show
  clearly, and green and amber text is easier to read.
- The artifact and weapon icons on a character's page are colored by rarity, as on their own pages.

## [0.3.0] - 2026-11-22

### Added

- A Planner page under a new Growth group: goals for characters and weapons, what they still need
  from the bag in card order, and what can be raised now; ones not out yet can be planned too.

### Changed

- Hidden achievements show their description too, finished or not.
- Settings can write large numbers in K, M and B instead of the Chinese units.
- Hover tips use the app's own popup instead of the system's.
- Icons sit on the game's rarity colors, easier to tell apart.

### Fixed

- The overview's daily card no longer says "not read" for full resin, reads finished commissions
  on more days, with or without a fixed commission region, and follows them as they are done;
  when it still cannot, hovering the row says what to do.
- Auto sync now links Teyvat.me Capture v1.18.4: spending all resin no longer leaves the old count,
  and the UID, weekly boss discounts and the Aranara list are no longer lost in some cases.

## [0.2.0] - 2026-11-21

### Added

- A Collection page in the side menu, also opened from the overview's anecdotes card.
- Achievements: by category and series, with the game's category icons, counts, primogems and
  versions, and a Bilibili video search for each; unfinished hidden ones keep their description
  covered and can be left out.
- Anecdotes: by character and area, with places, how hidden ones come and what comes first,
  seals, the fewest days the rest take, and a note when the seal reward waits to be claimed.

### Changed

- The account and auto sync share one block at the bottom of the side menu; the theme is set
  in Settings.

### Fixed

- The overview counts 156 anecdotes (155 without Lauma) instead of 161, and says new ones wait
  until the seal reward is claimed.
- Before the first snapshot, the home page shows auto sync's stage once it is on, and the pages
  no longer suggest turning it on again.

## [0.1.1] - 2026-11-21

### Added

- The installed build can move its data to another folder in Settings, and back.
- Restarting while auto sync is connected asks first: syncing resumes after you
  return to the title screen and enter again.
- About and the READMEs link to the QQ group (90376195).

### Changed

- The ascension star no longer shows on a character at level 90/90.
- The home page opens with three lines from the letter under the welcome, and
  without data puts "Start sync" first, with importing a file below.

### Fixed

- Icons with transparent parts no longer show a letter behind them.
- Waiting long at the title screen no longer reads as an outdated Moongazer.

## [0.1.0] - 2026-11-20

### Added

- Account overview, characters, weapons, artifacts and inventory pages; the
  lists have filters.
- Importing Leyline files as snapshots, with what changed since the previous
  one; a file that looks wrong is saved only after you confirm.
- Auto sync while you play: a snapshot at each login and a timeline of what
  changed.
- Several accounts, switched in the side menu, or by auto sync at login.
- A message center for updates and auto sync's messages, Windows
  notifications when auto sync has a problem, and a tray icon.
- An installer and a portable zip; updates download in the background and
  go in when you restart from the app.
- Settings page, light and dark themes, animations, and game icons that
  download when first shown.
- About page with help and feedback, acknowledgments and third-party
  licenses.

[unreleased]: https://github.com/Moongazer-Project/Moongazer/compare/v0.8.4...HEAD
[0.8.4]: https://github.com/Moongazer-Project/Moongazer/compare/v0.8.3...v0.8.4
[0.8.3]: https://github.com/Moongazer-Project/Moongazer/compare/v0.8.2...v0.8.3
[0.8.2]: https://github.com/Moongazer-Project/Moongazer/compare/v0.8.1...v0.8.2
[0.8.1]: https://github.com/Moongazer-Project/Moongazer/compare/v0.8.0...v0.8.1
[0.8.0]: https://github.com/Moongazer-Project/Moongazer/compare/v0.7.1...v0.8.0
[0.7.1]: https://github.com/Moongazer-Project/Moongazer/compare/v0.7.0...v0.7.1
[0.7.0]: https://github.com/Moongazer-Project/Moongazer/compare/v0.6.9...v0.7.0
[0.6.9]: https://github.com/Moongazer-Project/Moongazer/compare/v0.6.8...v0.6.9
[0.6.8]: https://github.com/Moongazer-Project/Moongazer/compare/v0.6.7...v0.6.8
[0.6.7]: https://github.com/Moongazer-Project/Moongazer/compare/v0.6.6...v0.6.7
[0.6.6]: https://github.com/Moongazer-Project/Moongazer/compare/v0.6.5...v0.6.6
[0.6.5]: https://github.com/Moongazer-Project/Moongazer/compare/v0.6.4...v0.6.5
[0.6.4]: https://github.com/Moongazer-Project/Moongazer/compare/v0.6.3...v0.6.4
[0.6.3]: https://github.com/Moongazer-Project/Moongazer/compare/v0.6.2...v0.6.3
[0.6.2]: https://github.com/Moongazer-Project/Moongazer/compare/v0.6.1...v0.6.2
[0.6.1]: https://github.com/Moongazer-Project/Moongazer/compare/v0.6.0...v0.6.1
[0.6.0]: https://github.com/Moongazer-Project/Moongazer/compare/v0.5.7...v0.6.0
[0.5.7]: https://github.com/Moongazer-Project/Moongazer/compare/v0.5.6...v0.5.7
[0.5.6]: https://github.com/Moongazer-Project/Moongazer/compare/v0.5.5...v0.5.6
[0.5.5]: https://github.com/Moongazer-Project/Moongazer/compare/v0.5.4...v0.5.5
[0.5.4]: https://github.com/Moongazer-Project/Moongazer/compare/v0.5.3...v0.5.4
[0.5.3]: https://github.com/Moongazer-Project/Moongazer/compare/v0.5.2...v0.5.3
[0.5.2]: https://github.com/Moongazer-Project/Moongazer/compare/v0.5.1...v0.5.2
[0.5.1]: https://github.com/Moongazer-Project/Moongazer/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/Moongazer-Project/Moongazer/compare/v0.4.8...v0.5.0
[0.4.8]: https://github.com/Moongazer-Project/Moongazer/compare/v0.4.7...v0.4.8
[0.4.7]: https://github.com/Moongazer-Project/Moongazer/compare/v0.4.6...v0.4.7
[0.4.6]: https://github.com/Moongazer-Project/Moongazer/compare/v0.4.5...v0.4.6
[0.4.5]: https://github.com/Moongazer-Project/Moongazer/compare/v0.4.4...v0.4.5
[0.4.4]: https://github.com/Moongazer-Project/Moongazer/compare/v0.4.3...v0.4.4
[0.4.3]: https://github.com/Moongazer-Project/Moongazer/compare/v0.4.2...v0.4.3
[0.4.2]: https://github.com/Moongazer-Project/Moongazer/compare/v0.4.1...v0.4.2
[0.4.1]: https://github.com/Moongazer-Project/Moongazer/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/Moongazer-Project/Moongazer/compare/v0.3.5...v0.4.0
[0.3.5]: https://github.com/Moongazer-Project/Moongazer/compare/v0.3.4...v0.3.5
[0.3.4]: https://github.com/Moongazer-Project/Moongazer/compare/v0.3.3...v0.3.4
[0.3.3]: https://github.com/Moongazer-Project/Moongazer/compare/v0.3.2...v0.3.3
[0.3.2]: https://github.com/Moongazer-Project/Moongazer/compare/v0.3.1...v0.3.2
[0.3.1]: https://github.com/Moongazer-Project/Moongazer/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/Moongazer-Project/Moongazer/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/Moongazer-Project/Moongazer/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/Moongazer-Project/Moongazer/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/Moongazer-Project/Moongazer/releases/tag/v0.1.0
