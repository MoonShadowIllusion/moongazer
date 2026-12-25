// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { ChevronRight, TriangleAlert } from "lucide-react"
import { Fragment } from "react"
import { GameIcon } from "@/components/GameIcon"
import type { PartyGear } from "@/domain/gearParty"
import { lookup } from "@/domain/names"
import { text } from "@/i18n"
import { Face } from "./Face"
import { setName } from "./names"
import { TOLD } from "./parties"

const t = text.gear.party
/** A loss this small, in percent, rounds to nothing. */
const SOME = 0.05

/** Under the members: the sets that do not add up, the order they pick in and what it costs. */
export function PartySummary({ result, main }: { result: PartyGear; main: string }) {
  const { team, losses, rest, restBehindMain, doubled } = result
  // Energy Recharge and builds missed are not in the total: the members' cards tell of them.
  const isMore = Object.entries(losses).some(
    ([key, { broken, recharge }]) => key !== main && (broken || recharge >= TOLD),
  )
  return (
    <>
      {doubled.map(({ set, characterKeys }) => (
        <p
          key={set}
          className="flex flex-wrap items-center gap-2 rounded-[12px] bg-[color-mix(in_srgb,var(--warn)_14%,transparent)] px-3 py-1.5 text-[13px]"
        >
          <TriangleAlert aria-hidden size={14} className="flex-none text-(--warn)" />
          <span aria-hidden className="contents">
            <GameIcon
              icon={lookup("artifactSets", set).icon}
              label={setName(set)}
              className="size-6 flex-none rounded-[6px] bg-(--gold-bg) text-(--gold-fg) text-[11px]"
            />
          </span>
          {text.gear.four(setName(set))}
          <Faces characterKeys={characterKeys} />
          {t.once}
        </p>
      ))}
      <div className="tabular flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted">
        <span className="flex items-center gap-2">
          {t.order}
          <Faces characterKeys={team.members.map(({ character }) => character.key)} inOrder />
        </span>
        {(rest >= SOME || !isMore) && (
          <span>
            {t.rest}{" "}
            <span className={rest < SOME ? undefined : "font-semibold text-(--warn)"}>
              {rest < SOME ? t.noLoss : amountOf(rest)}
            </span>
            {restBehindMain - rest > SOME && t.behindMain(amountOf(restBehindMain))}
          </span>
        )}
      </div>
    </>
  )
}

const amountOf = (loss: number) => `\u2212${loss.toFixed(1)}%`

type FacesProps = { characterKeys: readonly string[]; inOrder?: boolean }

const Faces = ({ characterKeys, inOrder = false }: FacesProps) => (
  <span className="flex items-center gap-1">
    {characterKeys.map((key, index) => (
      <Fragment key={key}>
        {inOrder && index > 0 && <ChevronRight aria-hidden size={12} />}
        <Face characterKey={key} className="size-6 text-[10px]" />
      </Fragment>
    ))}
  </span>
)
