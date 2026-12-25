# AGENTS.md

Guidance for coding agents (and people) working in this repository. The UI design rules are in
[DESIGN.md](DESIGN.md).

Moongazer is a Windows desktop app for Genshin Impact players, built with Tauri v2: a Rust
backend and a React frontend. It is unofficial and not affiliated with HoYoverse, miHoYo or
Teyvat.me. Call it Moongazer in any text (its Chinese name is in `README.md`); don't describe it as an "account tool".

## Repository layout

| Path                                  | What it holds                                                |
| ------------------------------------- | ------------------------------------------------------------ |
| `apps/desktop/src/`                   | Frontend: React 19, HeroUI 3, Tailwind 4, Zustand, Vite      |
| `apps/desktop/src-tauri/`             | The main program: Tauri commands and wiring only             |
| `apps/desktop/src-tauri/src/capture/` | Auto sync: decoding the game's traffic                       |
| `crates/account/`                     | Account model and import                                     |
| `crates/storage/`                     | SQLite storage                                               |
| `xtask/`                              | Development, check and release commands (`cargo xtask help`) |
| `tools/datagen/`                      | TypeScript script that generates the game data tables        |
| `assets/`                             | Logo source, README screenshots                              |

Frontend layers in `apps/desktop/src/`: `app`, `components`, `domain`, `stores`, `features`,
`lib`, `i18n`. Dependencies point one way: `lib` ← `domain` ← `stores` ← `features` ← `app`.
`lib` and `i18n` are leaves anyone may import; they import nothing else. Features never import
each other; move shared code up into `components/` or `domain/`. Import across directories with
`@/`, never `../` (Biome enforces this under `apps/**`; scripts in `tools/` use relative imports
with the `.ts` suffix).

## Setup and commands

Requirements: Windows 10/11 x64, Rust stable (1.100+), Node.js 24, pnpm (the version in
`package.json` is picked up automatically), cargo-deny.

Prefix every cargo command with `RUSTUP_TOOLCHAIN=stable RUSTUP_AUTO_INSTALL=0`, so that no
`rust-toolchain.toml` in a dependency can make rustup install another toolchain.

```sh
pnpm install --frozen-lockfile                  # also installs the Git hooks (lefthook)
cargo xtask gen-data                            # game data and the UI font (not in git)
cargo xtask check                               # everything CI runs
pnpm --filter @moongazer/desktop tauri dev      # run the app
```

- `cargo xtask check` runs every CI job: guard, fmt, clippy, test, frontend, deny, no-nightly.
  Run it before merging a branch. One job: `cargo xtask ci <job>`.
- The pre-commit hook runs only the fast subset: `guard --staged`, `cargo fmt --check` and Biome
  on staged files. The commit-msg hook checks the subject line.
- Frontend alone: `pnpm -C apps/desktop typecheck`, `pnpm -C apps/desktop test` (Vitest).
- Commands that resolve dependencies (`build`, `check`, `clippy`, `test`, `run`, `install`,
  `deny`, `metadata`) take `--locked`; `cargo fmt` does not.
- Never assume the target directory is at the repository root; read `target_directory` from
  `cargo metadata`.
- After changing the shared datagen code (`download.ts`, `tables.ts`), run `cargo xtask pack`
  as well: `captureTables.ts` only runs there.

## Hard rules

1. **Never commit** keys (`*.pem`, `*.key`, `.env*`, `gi.json`), databases, game data tables
   (`ExcelBinOutput`, `TextMap`, `game_data.gz`, `protos.proto`), packet captures (`*.pcap*`,
   `*.etl`), account exports (`leyline-*.json`), game images or fonts. `cargo xtask guard`
   blocks these; the only images allowed are original artwork in the allowlisted asset folders.
   The one exception: the small black and white text grids the in-game actions tell the game's
   screens by, in `apps/desktop/src-tauri/src/ingame/templates/`. The screenshots they are cut
   from stay out.
2. **No account data anywhere** in logs, test output, commits, CI output or release notes: no
   UIDs, nicknames, birthdays, export contents, keys or wish history links. Look at structure,
   counts and sizes only.
3. Ask before adding a dependency (Cargo or npm), installing a global tool, updating the Rust
   toolchain or installing the Tauri CLI.
4. The capture code is always compiled in; there is no Cargo feature for it.
5. Administrator rights:
   - The whole app is the only thing that gets an administrator's rights, and only when it needs
     them: auto sync through pktmon and the in-game actions. It restarts itself elevated, which
     Windows asks about; or, once the user allowed it, every start goes through a scheduled
     task with the highest privileges and fixed arguments that runs a copy of the exe, kept in a
     Program Files folder only administrators can change, and the exe the user starts only
     starts that task. An update the app installs while elevated refreshes the copy; any other
     change to the exe makes the next elevation ask again. A no to the prompt, or a standard
     account, keeps the app running without administrator rights.
   - Elevated, the app opens links and folders through the desktop's Explorer, so that no
     browser starts elevated. It starts the game itself, only after holding its exe and checking
     its signature, which keeps out a wrong file, not a program that can change the game's DLLs
     or this user's trusted certificates.
   - Simulated input is only for the in-game actions (applying gear, locking and starring
     artifacts): mouse clicks, the wheel and a few keys, only while the game's window is in front
     and only inside it. It stops as soon as the user moves the mouse, right-clicks or presses
     Esc, and every click waits for the server's reply that auto sync reads and stops when that
     does not match.
     One key may go elsewhere: when an action ends, Moongazer comes back to the front, and where
     Windows refuses that, the window library presses Alt once, whatever window is in front.
     Never change the game's traffic; never read or write its memory.
   - The capture mode and the elevated jobs of the same exe branch off on the first line of
     `main`, before logging, Tauri or the database start, and never decode, show UI, or read keys
     or the capture pack. They do these jobs and no others:
     - capture frames and send them through a pipe, with the app's rights;
     - allow the app to start elevated without a prompt, or take that back (also what earlier
       versions set up for the sync helper and the game's start): locked copies in Program
       Files and their scheduled tasks.
6. Nothing in any text says the app is "safe", "secure", "won't get banned" or "undetectable".
7. **Don't over-engineer.** Write only what the current task needs. Ask first before adding
   forward compatibility, extra hardening beyond these rules, generic abstractions, options or
   "might need it later" features. In reviews, fix real bugs; list the rest as questions.
8. Experiments, recordings, exports and scratch data go in `.temp/` (ignored by git and by
   Cargo). Delete recordings and exports when done.
9. Documents and comments describe the project as it is now: no change history, phases or
   replaced approaches. (CHANGELOG is the exception: it is the version history for users.)
10. Commit or push only when the maintainer asks.

## Language

- Everything in git is in English: comments, docs, `CHANGELOG.en.md`, log and error text for
  developers. `cargo xtask guard` rejects CJK text outside its allowlist (`CJK_ALLOWLIST` in
  `xtask/src/guard.rs`). Rust source writes any Chinese as `\u{...}` escapes.
- Exceptions: `README.md` (Chinese; `README.en.md` is the English one, same content),
  `CHANGELOG.md` (Chinese; `CHANGELOG.en.md` is English), UI text, the hand-written game
  names in `tools/datagen/src/manual.ts` and `damageEntries.ts`, the entry titles in
  `tools/datagen/gearPresets.json`, and the issue forms in
  `.github/ISSUE_TEMPLATE/` (Chinese and English side by side).
- UI text lives in two sets with the same shape: `apps/desktop/src/i18n/zh/` and `en/` for the
  web UI (import from `@/i18n`; change both sets together, a missing English key fails `tsc`),
  and `apps/desktop/src-tauri/src/text.rs` (`ZH`, `EN`) for text Rust shows itself.
- English UI text uses the game's official English names, sentence case, short and formal.
  Chinese UI text is formal too; reuse the wording already in `i18n/zh/`.
- Join a prefix and a reason ("Save failed: ...") with `text.withReason(prefix, reason)`, never a
  colon in a template string.
- Comments say why, what the trap is, or what the constraint is. They don't restate the code
  and don't hold TODOs (use an issue).
- Commit messages are the one exception to English: see [Commits](#commits).

## Formatting

UTF-8, LF, final newline, line width 100 for Rust and TypeScript. The formatters' output wins;
don't hand-tune it. Biome also formats Markdown: run `pnpm exec biome format --write` after
editing a table.

## Rust

- Edition 2024, `rust-version = "1.100"`; `rust-toolchain.toml` says only `channel = "stable"`.
- Lints come from `[workspace.lints]` (clippy `-D warnings` in CI): `unsafe_code` and
  `unsafe_op_in_unsafe_fn` deny; clippy `all` plus `undocumented_unsafe_blocks`, `unwrap_used`,
  `dbg_macro`, `todo`, `print_stdout`, `print_stderr`. Every member has
  `[lints] workspace = true`.
- Exemptions use `#[expect(lint, reason = "...")]`, never `#[allow]` (except in copied upstream
  files, which keep theirs).
- `unsafe` is allowed only in the Windows FFI module `win` and in `capture::backend`. The
  exemption sits on the nearest `mod` declaration of our own; every `unsafe` block has a
  `// SAFETY:` comment and stays small; no `unsafe fn` is exposed.
- Errors: `anyhow` with `.context()` inside the app; serializable enums across boundaries (Tauri
  commands, IPC). No `unwrap` in production code; `expect` only for invariants, with the reason.
  Poisoned mutexes: `lock().unwrap_or_else(|e| e.into_inner())`.
- Logging: full-path `tracing::` macros, structured fields, lowercase messages; log counts,
  sizes and durations only. The level is fixed at INFO (no `RUST_LOG`); the `teyvatme_*` crates
  are filtered to errors because they log UIDs. Never `{:?}` upstream account types (`Good`,
  `GiPlayer`, `CommandMatch`, `WishEvent`).
- Tests: inline `#[cfg(test)] mod tests` (split into `tests.rs` when long); synthetic data only,
  with fixtures under `fixtures/` whose values are obviously fake. Never `assert_eq!` or
  snapshot account structures; compare counts, hashes and key paths. Replay tests against real
  recordings are `#[ignore]` and read their path from an environment variable.
- Dependencies: commit `Cargo.lock`; shared dependencies go in `[workspace.dependencies]`, with
  at least a minor version. Write platforms as `cfg(windows)`, not `target_os`.
- Copied upstream files keep their header and comments untouched, then add
  `// Changes copyright (c) 2026 Capybara_sea` and
  `// Modified from <path> of https://github.com/tawan475/teyvat.me-capture at <tag>.`. Change
  only what must change, and list every intended change in `MODIFIED.md` next to them.

## TypeScript and React

- Biome (pinned) formats, lints and sorts imports; types are checked with `tsc --noEmit`
  (TypeScript 7). Biome settings: 2 spaces, no semicolons, double quotes, trailing commas.
  Errors on non-null assertions, default exports, enums, namespaces, `button` without `type`,
  and `../` imports.
- Named exports and `function` declarations; no default exports, `React.FC` or class
  components. `as` only at boundaries, with a runtime check.
- A `type Props` when a component takes more than two props; split files past about 300 lines.
- Effects always have a block body and return nothing.
- The backend is reached only through the named functions in `lib/backend.ts` and
  `lib/backend/`; stores don't know the transport. Empty `catch` blocks need a comment saying
  why. Network and IPC errors go into a store's error or onto the page.
- Zustand: one field per selector in components, `useShallow` for several; call actions through
  `getState()`; stores never import features. List filters live in stores, so they survive tab
  and page switches. localStorage keys are `moongazer:<module>:<key>` and go through
  `readStored` / `writeStored` in `lib/storage.ts`; when a key's meaning changes, use a new
  key.
- Game names come only from the name tables, through the shared lookup; a missing name shows
  "Not in Moongazer yet (key)".
- Icons: Lucide only, no emoji. Game icons (elements, weapon types, items) are downloaded and
  cached at run time, never from an icon library. The one exception is the guide sites' marks in
  `components/GuideLogos.tsx`, which name where a guide search or a character details guide button
  goes.

### Time

Two kinds of time, kept apart:

- **Server time**: the game's rules and dates (daily, weekly and monthly resets, the game day,
  Abyss and Theater seasons, event and version dates). Only `domain/gameTime.ts` computes these;
  the servers' time zones and reset hour are written only there. Each server resets at 04:00 on
  its own clock, all year: America UTC-5, Europe UTC+1, the rest UTC+8. Reset, game-day and
  server-date functions take the account's server (`serverZone(uid)`). The game data's times
  are on China's clock (`CHINA`); Abyss, Theater and Stygian Onslaught times come at the same
  clock time on every server, so they are moved to the account's server (`onServer`).
- **Local time**: moments (clock times, "N minutes ago", snapshot times, reminders) and dates the
  player recorded. Formatted only through `lib/format.ts`, in the computer's time zone.
- Deadlines and comparisons use millisecond timestamps. Don't call `Date#getDate`,
  `getHours` and the like outside those two files. Don't hard-code the reset hour in text;
  format `nextDailyReset(...)`.
- Tests write moments in UTC+8 (`Date.UTC(..., hour - 8)`). After touching time code, run the
  tests again under a few other time zones (PowerShell: `$env:TZ = 'America/Los_Angeles'`).

## Data storage

- Snapshots and settings live only in SQLite (`crates/storage`), accessed only from Rust. The
  frontend gets data through Tauri commands; it never runs SQL.
- Each import is one transaction; WAL is on. Every schema change is a migration
  (`user_version` + 1) with a test upgrading an empty and a sample database.
- The database, icon cache and logs live in the app data directory (`app-data/` next to the exe
  for the portable build and a new installation), never in the repository. Test databases go
  in a temp directory.
- localStorage holds only small UI preferences, never account data.

## Dependencies

- Ask first (hard rule 3). Versions name at least the minor version.
- `tauri`, `@tauri-apps/api` and `@tauri-apps/cli` share one minor version (`~2.12`); each
  plugin's Rust and npm packages share their own.
- pnpm settings live only in `pnpm-workspace.yaml`. `minimumReleaseAge` stays on: wait for a
  package to age, or exclude that one package, rather than turning it off.
- `deny.toml` allows only crates.io and the one upstream git URL, pinned by tag. Check that a new
  license is MIT-compatible before allowing it.

## Licensing

- Every source file of our own starts with `SPDX-License-Identifier: MIT` and
  `Copyright (c) 2026 Capybara_sea`, in the file type's comment syntax (guard checks `.rs`, `.ts`,
  `.tsx`, `.js`, `.mjs`, `.cjs`, `.css`, `.toml`, `.yml`, `.yaml`).
- The logo (`assets/logo/`) and the icons generated from it are not MIT. Regenerate icons with
  `cargo xtask icons <source>`; don't edit the generated files.

## Commits

- Commit messages are written in Chinese. The subject starts with a type: `feat`, `fix`,
  `perf`, `refactor`, `style`, `docs`, `test`, `build`, `ci`, `chore` or `revert` (a scope is
  allowed: `fix(sync):`), at most 72 characters. The body says why.
- Split a change that mixes types into several commits (a feature and a fix separately).
- No `Co-Authored-By` or "Generated with" trailers, in commits and pull requests alike.
- A user-visible change updates `[Unreleased]` in both `CHANGELOG.md` and `CHANGELOG.en.md` in
  the same commit. Changelog entries are for users: one plain sentence per change, saying what
  they will notice; no parameters, component names or implementation details (those go in the
  commit message). Sections: Added, Changed, Deprecated, Removed, Fixed, Security; the Chinese file uses
  the matching headings, which the guard checks.
- Large changes go on a short-lived branch and are merged back to `main` after a full
  `cargo xtask check`.

## Releases

Maintainers only. The version lives only in `[workspace.package] version` of the root
`Cargo.toml`. `cargo xtask release X.Y.Z` writes the release commit and the tag; `cargo xtask dist` builds the installer, portable zip, signatures, `latest.json` and
checksums. The signing key never enters the repository or the client.
