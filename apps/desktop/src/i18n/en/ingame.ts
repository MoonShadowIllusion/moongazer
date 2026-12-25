// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/** Running as administrator, and applying gear, locking and starring artifacts in the game. */

import type { Text } from "@/i18n"

export const ingame: Text["ingame"] = {
  settings: {
    title: "Administrator rights",
    grant: "Always run as administrator",
    grantHint:
      "Auto sync through pktmon and in-game actions need Moongazer to run as administrator; with this off, it restarts as administrator and Windows asks first. Confirm once when turning this on; after that, neither starting Moongazer nor launching the game from it asks. While it runs as administrator, other programs on this PC may also use Moongazer to gain administrator rights.",
    elevated: "Running as administrator.",
    notElevated: "Running without administrator rights.",
    grantStates: {
      outdated: "Moongazer was updated; it asks once more at the next start.",
      ready: "Allowed.",
    },
    unprotected:
      "Cannot allow this: it keeps a copy of Moongazer in the Program Files folder, which other programs may be able to change.",
    unprotectedLeft:
      "Moongazer no longer starts as administrator: the Program Files folder may be changed by other programs. The copy and its tasks are still there; turn this off to delete them.",
    folder: (folder: string) =>
      `Cannot allow this: the folder "${folder}" holds other files. Move them away and try again.`,
    declinedOn: "Administrator permission was not granted, so this stays off.",
    declinedOff: "No administrator permission; the copy and its tasks were not deleted.",
    failedOn: "Setup failed, so this stays off",
    failedOff: "Failed to delete the copy and its tasks",
    restartDeclined: "Administrator permission was not granted; Moongazer keeps running as before.",
    restartFailed: "Restarting as administrator failed",
  },
  lock: {
    title: (lock: boolean, n: number) =>
      `${lock ? "Lock" : "Unlock"} ${n} ${n === 1 ? "artifact" : "artifacts"} in the game`,
    titleOne: (lock: boolean, piece: string) =>
      `${lock ? "Lock" : "Unlock"} "${piece}" in the game`,
    risk: "This feature operates the game by simulating mouse clicks and key presses. Moongazer does not change the game's files or memory, but that does not mean there is no risk. Whether to use it is your decision, and the risk is yours.",
    acknowledge: "I understand, continue",
    before: "Before you start:",
    steps: [
      "The game's window is 16:9, with HDR off.",
      "Auto sync is on and you are in the game world.",
      'Once started, Moongazer switches to the game, opens the Artifacts tab of the Inventory and turns on "Show 5-star artifacts in order of acquisition". If the game explains locks or stars in a dialog, it ticks the box not to show it again and closes it. Let go of the mouse and leave it alone. Right-click or press Esc to stop at any time.',
    ],
    needElevation: "Moongazer has to run as administrator to send clicks to the game.",
    restart: "Restart as administrator",
    start: "Start",
    cancel: "Cancel",
    stop: "Stop",
    close: "Close",
    running: (done: number, total: number) => `Working: ${done} / ${total}`,
    runningHint:
      "Working in the game; leave the mouse alone. Right-click or press Esc to stop at any time.",
    doneAll: (n: number) => `Done: ${n}.`,
    partial: (done: number, total: number) => `Done: ${done} / ${total}.`,
    failures: {
      user: "The mouse moved or a stop key was pressed, so it stopped.",
      window: "The game's window left the front, moved, or is not 16:9, so it stopped.",
      input: "Windows did not take the simulated clicks, so it stopped.",
      cancelled: "Stopped.",
      notBag:
        "Could not open the Artifacts tab of the Inventory, so nothing was done. Go back to the game world and try again.",
      unknownScreen:
        "Could not tell what the game is showing, so it stopped. Go back to the game world or open the Inventory and try again.",
      covered: "A dialog is open in the game, so nothing was done. Close it and try again.",
      notInOrder:
        'Could not turn on "Show 5-star artifacts in order of acquisition", so nothing was done.',
      noReply: "The game did not answer a click, so it stopped.",
      unexpected: "The game's answer was not the one expected, so it stopped.",
      unknown:
        "The inventory holds an artifact Moongazer has not read yet, so it stopped. Try again once auto sync has caught up.",
      notFound:
        "An artifact was not where it should be, so it stopped. Try again once auto sync has caught up.",
    } as Record<string, string>,
    changed: (piece: string) =>
      `The lock of "${piece}" may have been changed along the way; check it in the game.`,
    changedStar: (piece: string) =>
      `"${piece}" was starred; its star or lock may not have been put back. Check it in the game.`,
    changedUnknown:
      "The lock or star of the artifact selected at that moment may have changed; check it in the game.",
    starsLost: (n: number, names: string) =>
      `${n} of these ${n === 1 ? "is" : "are"} starred, and unlocking removes the star in the game: ${names}.`,
    separator: ", ",
    startErrors: {
      notReading: "Turn on auto sync and enter the game world first.",
      busy: "Another action is running.",
    } as Record<string, string>,
    startFailed: "Could not start",
  },
  locate: {
    button: "Find in the Inventory",
    label: (piece: string) => `Find "${piece}" in the Inventory`,
    title: (piece: string) => `Find "${piece}" in the Inventory`,
    check:
      "To make sure the right one is selected, Moongazer clicks its lock and clicks it back; the lock ends as it was. If the artifact is starred, it clicks the star back on too.",
    running: "Finding it in the game",
    done: "The artifact is selected in the Inventory.",
  },
  piece: { menu: "Artifact actions", ingame: "In the game" },
  star: {
    add: "Star in game",
    remove: "Unstar in game",
    addTitle: (piece: string) => `Star "${piece}" in the game`,
    removeTitle: (piece: string) => `Unstar "${piece}" in the game`,
    addNote: "Starring it locks it in the game too.",
    removeNote: "Unstarring it leaves its lock as it is.",
    addCheck: "To make sure the right one is selected, Moongazer first clicks its lock.",
    removeCheck:
      "To make sure the right one is selected, Moongazer first clicks its lock and clicks it back.",
    added: "The artifact is starred in the game.",
    removed: "The artifact is no longer starred in the game.",
    changed: (piece: string) =>
      `The lock or star of "${piece}" may have changed; check it in the game.`,
  },
  equip: {
    button: "Equip in the game",
    buttonAll: (n: string) => `Equip in the game (${n})`,
    title: (name: string, n: number) =>
      `Equip ${n} ${n === 1 ? "artifact" : "artifacts"} on ${name} in the game`,
    titleMany: (characters: number, n: number) =>
      `Equip ${n} ${n === 1 ? "artifact" : "artifacts"} on ${characters} characters in the game`,
    order: (names: string) => `Equips ${names} in turn, from the highest priority down.`,
    estimate: (minutes: number) =>
      `Takes about ${minutes} ${minutes === 1 ? "minute" : "minutes"} (estimate).`,
    now: (name: string, at: number, n: number) => `Equipping ${name} (character ${at} / ${n})`,
    from: (names: string) => `Takes artifacts from ${names}.`,
    separator: ", ",
    steps: [
      "The game's window is 16:9, with HDR off.",
      "Auto sync is on and you are in the game world.",
      "In the game, stand in the open world with no menu open, and not in a dialogue, a fight or a cutscene.",
      "Once started, Moongazer switches to the game, finds the character on the character screen by filtering for its element and weapon, turns off the artifact list's set filter and resets its sort to the default, then finds each artifact by its place and equips it. To tell which character or artifact it is looking at, it clicks the lock and clicks it back, then clicks the star back on if the artifact is starred. If the game explains locks or stars in a dialog, it ticks the box not to show it again and closes it. Let go of the mouse and leave it alone. Right-click or press Esc to stop at any time.",
    ],
    running: (done: number, total: number) => `Equipped: ${done} / ${total}`,
    doneAll: (n: number) => `Equipped: ${n}.`,
    partial: (done: number, total: number) => `Equipped: ${done} / ${total}.`,
    stoppedAt: (name: string) => ` Stopped at ${name}.`,
    failures: {
      user: "The mouse moved or a stop key was pressed, so it stopped.",
      window: "The game's window left the front, moved, or is not 16:9, so it stopped.",
      input: "Windows did not take the simulated clicks, so it stopped.",
      cancelled: "Stopped.",
      notCharacters:
        "Could not open the character screen, so it stopped. Go back to the game world and try again.",
      notGrid: "Could not open the character screen's filter, so it stopped.",
      filtered: "Could not turn off the artifact list's set filter, so it stopped.",
      notSorted: "Could not reset the artifact list's sort, so it stopped.",
      noReply: "The game did not answer a click, so it stopped.",
      unexpected: "The game's answer was not the one expected, so it stopped.",
      unknown:
        "The artifact list holds an artifact Moongazer has not read yet, so it stopped. Try again once auto sync has caught up.",
      characterNotFound: "The character was not found on the character screen, so it stopped.",
      notList: "Could not open the artifact list, so it stopped.",
      notFound:
        "An artifact to equip was not found in the artifact list, so it stopped. Try again once auto sync has caught up.",
      notPutOn: "The game did not confirm the artifact equipped, so it stopped.",
    } as Record<string, string>,
    changedUnknown:
      "The lock or star of the weapon or artifact selected at that moment may have changed; check it in the game.",
    noData:
      "This snapshot lacks the IDs auto sync writes, so nothing can be equipped in the game. Turn on auto sync and try again.",
  },
  picker: {
    bar: "Lock or unlock in the game",
    pick: "Select",
    done: "Done",
    picked: (n: number) => `${n} selected`,
    pickShown: (n: number) => `Select the ${n} shown`,
    clear: "Clear selection",
    lock: "Lock in game",
    unlock: "Unlock in game",
    hint: "Only 5-star artifacts can be locked and unlocked in the game.",
    nothing: "The selected artifacts are already set that way.",
    noUid: "This snapshot has no UID, so nothing can be done in the game.",
    toggle: (name: string) => `Select ${name}`,
  },
}
