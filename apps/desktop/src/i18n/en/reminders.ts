// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import type { Text } from "@/i18n"

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many)

/** The overview cards' reminder bells, and the reminders they bring to the message center. */
export const reminders: Text["reminders"] = {
  titles: { daily: "Daily reminders", challenges: "Challenge reminders", todo: "To-do reminders" },
  hint: "Calculated from this account's newest snapshot. When due, they go to the message center, and also go out as Windows notifications while Moongazer runs in the background.",
  noUid: "This snapshot has no UID, so reminders cannot be set.",
  loading: "Loading…",
  loadFailed: (error: string) => `Could not read the reminder settings: ${error}`,
  saveFailed: (error: string) => `Could not save the reminder settings: ${error}`,
  events: "Events",
  custom: "Custom tasks",
  reach: "At",
  reachAfter: "",
  ready: { transformer: "When the cooldown is over" },
  expeditionModes: { all: "When all are complete", each: "As each completes" },
  expeditionModesLabel: "Expeditions: when to remind",
  before: {
    commissions: "",
    bosses: "",
    welkin: "",
    abyss: "",
    theater: "",
    stygian: "",
    battlePass: "",
    reputation: "",
    shop: "",
    events: "",
    custom: "",
  },
  after: {
    commissions: "before reset",
    bosses: "before reset",
    welkin: "before it ends",
    abyss: "before it ends",
    theater: "before it ends",
    stygian: "before it ends",
    battlePass: "before reset",
    reputation: "before reset",
    shop: "before reset",
    events: "before it ends",
    custom: "before it is due",
  },
  conditions: {
    resin: "",
    expeditions: "",
    transformer: "",
    welkin: "",
    realm: "Above the limit counts as full",
    commissions: "When not all done or the reward is not claimed",
    bosses: "When discounts are left",
    abyss: "When not all stars are won",
    theater: "When not all stars are won",
    stygian: "When not every fight is won at difficulty 5 or higher",
    battlePass: "When not done",
    reputation: "When not done",
    shop: "When not done",
    events: 'When not done; not for events turned off in "Shown tasks"',
    custom: "When not done; only tasks counted from the start date",
  },
  units: { hours: "hours", days: "days" },
  amountLabel: (name: string) => `${name}: amount to remind at`,
  leadLabel: (name: string) => `${name}: how long before`,
  unitLabel: (name: string) => `${name}: unit`,
  messages: {
    wishesWaiting: (n: number) =>
      `${n.toLocaleString("en-US")} ${n === 1 ? "wish has" : "wishes have"} no official record yet`,
    wishesLastCall: (n: number) =>
      `The official ${n === 1 ? "record of 1 wish" : `records of ${n.toLocaleString("en-US")} wishes`} will soon be gone`,
    wishesWaitingBody:
      'While auto sync runs, open "Wish → History" in the game once to update. The game keeps about 6 months of records.',
    resinReached: (n: number) => `Original Resin has reached ${n}`,
    resinReachedBody: (full: string) => `Full in about ${full}.`,
    resinFull: "Original Resin is full",
    resinFullBody: (cap: number) =>
      `${cap}\u00a0/\u00a0${cap}. It no longer regenerates once full.`,
    realmReached: (n: string) => `Realm Currency has reached ${n}`,
    realmFull: "Realm Currency is full",
    realmBody: (value: string, limit: string) =>
      `About ${value}\u00a0/\u00a0${limit}, estimated from Adeptal Energy.`,
    commissionsLeft: "Daily Commissions not done",
    commissionsUnclaimed: "Daily Commission reward not claimed",
    commissionsBody: (finished: number, total: number, reset: string) =>
      `${finished}\u00a0/\u00a0${total} done; resets at ${reset}.`,
    bossesLeft: (n: number) => `${n} weekly boss ${plural(n, "discount", "discounts")} left`,
    bossesBody: (reset: string) => `Resets ${reset}.`,
    expeditionsDone: "All expeditions complete",
    expeditionDone: "Expedition complete",
    expeditionDoneBody: (names: string) => `Rewards are ready: ${names}.`,
    nameSeparator: ", ",
    expeditionsDoneBody: (n: number) =>
      `Rewards are ready for ${n} ${plural(n, "expedition", "expeditions")}.`,
    transformerReady: "Parametric Transformer is ready",
    transformerReadyBody: "The cooldown is over.",
    welkinEnding: "Blessing of the Welkin Moon ends soon",
    welkinEndingBody: (days: number, date: string) =>
      `${days} ${plural(days, "day", "days")} left; ends ${date}.`,
    abyssEnding: "Spiral Abyss resets soon",
    theaterEnding: "Imaginarium Theater resets soon",
    stygianEnding: "Stygian Onslaught ends soon",
    notStartedBody: (at: string) => `Not attempted this season yet; resets ${at}.`,
    starsBody: (stars: number, max: number, at: string) =>
      `${stars}\u00a0/\u00a0${max} stars this season; resets ${at}.`,
    notReadBody: (at: string) => `No record read for this season yet; resets ${at}.`,
    stygianBody: (at: string) => `Not done yet; ends ${at}.`,
    standingEnding: (name: string) => `Resetting soon: ${name}`,
    standingBody: (at: string) => `Not done yet; resets ${at}.`,
    eventEnding: (name: string) => `"${name}" ends soon`,
    eventBody: (at: string) => `Not done yet; ends ${at}.`,
    customEnding: (name: string) => `"${name}" is due soon`,
    customBody: (at: string) => `Not done yet; due ${at}.`,
  },
}
