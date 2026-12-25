// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button } from "@heroui/react"
import type { ReactNode } from "react"
import { buildsOf } from "@/domain/gear"
import { markOf } from "@/domain/gearMarks"
import { pinnedPiece, withoutPin } from "@/domain/gearPins"
import { aheadAlone } from "@/domain/gearSolo"
import type { Group } from "@/domain/gearTeam"
import { placeInTier } from "@/domain/gearTiers"
import { type Artifact, SLOTS, type SlotKey } from "@/domain/good"
import { characterData } from "@/domain/names"
import { text } from "@/i18n"
import { useGearStore } from "@/stores/gearStore"
import { useGearViewStore } from "@/stores/gearViewStore"
import { ChoiceBox, KeepChoice } from "./ChoiceBox"
import { kindName, sizeText } from "./changes"
import { EquipButton } from "./EquipButton"
import { entryName } from "./names"
import { GearPieceMenu } from "./PieceTools"
import { IdlePins, OffMain, PinButton } from "./Pins"
import { MatchNotes } from "./Readings"
import { SlotRow, Unrated } from "./SlotRow"
import { StatsCompare } from "./StatsCompare"
import type { Listed } from "./teamGroups"
import { type GearProps, useAlone } from "./useSolo"

const t = text.gear.team

type Props = Pick<GearProps, "account" | "gear"> & {
  listed: Listed
  group: Group
  /** The character each piece picked goes to. */
  givenTo: ReadonlyMap<Artifact, string>
  /** Whether the suggestions are not of what is asked for now. */
  stale: boolean
}

/** A character of the list opened, with what it would do alone and a way out of the list. */
export function TeamDetails({ owner, ...props }: Props & Pick<GearProps, "owner">) {
  const { account, gear, listed, group } = props
  const { character, now, kept, worn } = listed.member
  const { key } = character
  const alone = useAlone({ account, gear, owner }, kept ? undefined : key)
  const ahead = alone && aheadAlone(listed.member, alone, group === "stay")
  return (
    <MemberDetails
      {...props}
      keptLine={t.keptLine}
      actions={
        worn.length === 0 && (
          <Button variant="tertiary" size="sm" onPress={() => leave(key)}>
            {t.remove}
          </Button>
        )
      }
      note={
        ahead !== undefined && (
          <p className="tabular text-[12px] text-muted">{t.alone(sizeText(now.kind, ahead))}</p>
        )
      }
    />
  )
}

type MemberProps = Props & {
  /** What keeping the pieces means here. */
  keptLine: string
  /** Gears the character by the sets it wears; none to have it so everywhere. */
  onKeepSets?: () => void
  /** Before the buttons every character has. */
  actions?: ReactNode
  note?: ReactNode
}

/** A character's five pieces and stats before and after, and what to do. */
export function MemberDetails(props: MemberProps) {
  const { account, gear, listed, group, givenTo, stale } = props
  const { member, by, ceded } = listed
  const { character, now, next, kept } = member
  const { key } = character
  const builds = buildsOf(gear, key)
  const stays = group === "stay"
  const worn = member.worn.map(({ artifact }) => artifact)
  const five = stays ? worn : (member.picks ?? member.worn).map(({ artifact }) => artifact)
  const changes = SLOTS.some(slot => at(worn, slot) !== at(five, slot))
  const reason =
    ceded && next && by !== undefined
      ? t.cededLine(kindName(next.kind), sizeText(next.kind, by))
      : undefined
  const boxed = kept || listed.lower
  return (
    <div className="mb-2 flex flex-col gap-3 rounded-[12px] border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center gap-2">
        <strong className="mr-1 font-semibold text-[14px]">
          {entryName((next ?? now).title ?? (next ?? now).entry)}
        </strong>
        {!boxed && <KeepChoice member={member} builds={builds} isBest={stays} />}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {props.actions}
          <Button
            variant="tertiary"
            size="sm"
            onPress={() => useGearViewStore.getState().showSolo(key)}
          >
            {t.toSolo}
          </Button>
          {five.some(piece => !worn.includes(piece)) && (
            <EquipButton characterKey={key} picks={five} isDisabled={stale} />
          )}
        </div>
      </div>
      <MatchNotes member={member} builds={builds} />
      <IdlePins account={account} gear={gear} characterKey={key} />
      {boxed && (
        <ChoiceBox
          member={member}
          builds={builds}
          keptLine={props.keptLine}
          reason={reason}
          onKeepSets={props.onKeepSets}
        />
      )}
      {props.note}
      <div className="grid items-start gap-3 min-[1180px]:grid-cols-[minmax(0,1fr)_264px]">
        <section
          aria-label={text.gear.pieces.list}
          className="glass-inset flex min-w-0 flex-col rounded-[12px] bg-surface-secondary px-3 py-1"
        >
          {SLOTS.map(slot => {
            const old = at(worn, slot)
            const best = at(five, slot)
            const isSame = old === best
            const piece = best ?? old
            const isPinned = best && best === pinnedPiece(gear.pins, key, slot, account.artifacts)
            return (
              <GearPieceMenu
                key={slot}
                artifact={piece}
                artifacts={account.artifacts}
                mark={piece && markOf(gear.marks, piece)}
                className="flex items-center gap-1 border-(--separator) border-t first:border-t-0"
              >
                <SlotRow
                  slot={slot}
                  characterKey={key}
                  old={old}
                  next={best}
                  note={!isSame && <GoesTo piece={old} from={key} givenTo={givenTo} />}
                  // One left to choose may go to a character after it.
                  nextNote={<GoesTo piece={best} from={key} givenTo={givenTo} />}
                >
                  <span className={isSame ? "text-muted" : "font-semibold"}>
                    {isSame ? text.gear.pieces.stays : text.gear.pieces.swap}
                  </span>
                  {slot === "goblet" && isSame && member.unrated && <Unrated />}
                  {isPinned && (
                    <OffMain build={builds.find(({ id }) => id === member.by)} piece={best} />
                  )}
                </SlotRow>
                {!kept && (
                  <PinButton account={account} gear={gear} characterKey={key} piece={best} />
                )}
              </GearPieceMenu>
            )
          })}
        </section>
        <StatsCompare
          characterKey={key}
          now={now}
          next={changes ? next : undefined}
          useful={member.useful}
          erFloor={member.erFloor}
        />
      </div>
    </div>
  )
}

const at = (pieces: readonly Artifact[], slot: SlotKey) =>
  pieces.find(({ slotKey }) => slotKey === slot)

/** Takes a character out of its tier and its pins off: wearing nothing, it is then left out. */
const leave = (key: string) =>
  useGearStore.getState().change(data => ({
    ...data,
    tiers: placeInTier(data.tiers, key, null),
    pins: withoutPin(data.pins, key),
  }))

type GoesToProps = { piece?: Artifact; from: string; givenTo: ReadonlyMap<Artifact, string> }

/** The character a piece goes to, when it is another. */
function GoesTo({ piece, from, givenTo }: GoesToProps) {
  const to = piece && givenTo.get(piece)
  if (to === undefined || to === from) return null
  return <span className="text-[12px] text-muted">{t.givenTo(characterData(to).name)}</span>
}
