// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button } from "@heroui/react"
import { TrendingUp, TriangleAlert } from "lucide-react"
import { useMemo, useState } from "react"
import { CheckboxField } from "@/components/CheckboxField"
import { LabeledSelect } from "@/components/LabeledSelect"
import { Tip } from "@/components/Tip"
import { wielderKey } from "@/domain/builds"
import { buildsOf, currentPresets, type GearData } from "@/domain/gear"
import { heldPins } from "@/domain/gearPins"
import type { SoloMark } from "@/domain/gearSolo"
import { suggestedFive, withPiece } from "@/domain/gearTeam"
import { type Artifact, type Character, SLOTS } from "@/domain/good"
import { text } from "@/i18n"
import { useGearViewStore } from "@/stores/gearViewStore"
import { CharacterTab, useGearKeys } from "./CharacterTab"
import { ChoiceBox } from "./ChoiceBox"
import { changeText } from "./changes"
import { EquipButton } from "./EquipButton"
import { IdlePins } from "./Pins"
import { buildOptions, pickBuild, pickedBy } from "./picking"
import type { RailMark } from "./Rail"
import { MatchNotes } from "./Readings"
import { SoloSlots } from "./SoloSlots"
import { SoloVerdict } from "./SoloVerdict"
import { StatsCompare } from "./StatsCompare"
import { type GearProps, NO_TRIES, useMarks, useSolo } from "./useSolo"

const t = text.gear.solo
const STATUSES = [
  { id: "change", label: text.gear.rail.statuses.change, icon: <TrendingUp size={14} /> },
  { id: "choose", label: text.gear.rail.statuses.choose, icon: <TriangleAlert size={14} /> },
]

/**
 * One character with its best pieces, whatever the others need: what they come to, each slot's
 * pieces with what else could go there, and the stats before and after.
 */
export function SoloView(props: GearProps) {
  const { account, gear } = props
  const keys = useGearKeys(account, gear)
  const lend = useGearViewStore(s => s.lend)
  const found = useMarks(props, keys, lend)
  const marks = useMemo(() => (found ? marksOf(found, gear) : undefined), [found, gear])
  return (
    <CharacterTab
      tab="solo"
      line={t.line}
      account={account}
      characterKeys={keys}
      statuses={STATUSES}
      marks={marks}
      render={character => <Solo key={character.key} {...props} character={character} />}
    />
  )
}

/** What the list says of each character; nothing of one that keeps its pieces. */
function marksOf(found: Readonly<Record<string, SoloMark>>, { kept }: GearData) {
  return new Map(
    Object.entries(found).flatMap(([key, each]): [string, RailMark][] => {
      const { group, by = 0 } = each
      // One geared by a build of the player's choice for less is left as chosen.
      const lost = group === "change" && !each.improves
      if (kept.includes(key) || group === "stay" || lost) return []
      return [[key, { status: group, by: group === "change" ? by : 0, mark: markIcon(each) }]]
    }),
  )
}

/** The mark at the end of a row: how much more, or that there is a choice to make. */
function markIcon({ group, by, next }: SoloMark) {
  if (group === "choose") {
    return <TriangleAlert aria-hidden size={14} className="flex-none text-(--warn)" />
  }
  return (
    <span className="tabular flex-none font-semibold text-(--ok) text-[12px]">
      {by === undefined || by <= 0 ? (
        <TrendingUp aria-hidden size={14} />
      ) : (
        changeText(next.kind, by)
      )}
    </span>
  )
}

/** Pieces tried, and what they were tried on: anything else drops them. */
type Tries = { pieces: readonly Artifact[]; for: readonly unknown[] }

function Solo(props: GearProps & { character: Character }) {
  const { account, gear, character } = props
  const { key } = character
  const lend = useGearViewStore(s => s.lend)
  const expected = useGearViewStore(s => s.expected)
  const [tried, setTried] = useState<Tries | null>(null)
  const { builds: saved, picked, weights, pins, kept: keeps } = gear
  const basis = [account, currentPresets(), saved, picked, weights, keeps, lend, expected]
  const kept = keeps.includes(key)
  const held = useMemo(
    () => (kept ? [] : (heldPins({ pins, kept: keeps }, account).get(wielderKey(key)) ?? [])),
    [account, pins, keeps, kept, key],
  )
  const isTried = tried?.for.every((each, index) => each === basis[index]) ?? false
  // One pinned after it was tried is no longer only tried.
  const tries = useMemo(() => {
    const left = isTried ? tried?.pieces.filter(piece => !held.includes(piece)) : undefined
    return left && left.length > 0 ? left : NO_TRIES
  }, [isTried, tried, held])
  const { solo, stale } = useSolo(props, key, tries)
  const worn = useMemo(
    () => account.artifacts.filter(({ location }) => location === wielderKey(key)),
    [account, key],
  )
  const member = solo?.member
  const suggested = member && !kept ? suggestedFive(member) : worn
  // Those just pinned are there at once, while the rest is worked out anew.
  const five = [...held, ...tries].reduce(withPiece, suggested)
  const at = (pieces: readonly Artifact[], slot: string) =>
    pieces.find(({ slotKey }) => slotKey === slot)
  const swaps = SLOTS.filter(slot => at(worn, slot) !== at(five, slot)).length
  const builds = buildsOf(gear, key)
  const next = solo?.tried?.next ?? member?.next
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 border-(--separator) border-t pt-3">
        <LabeledSelect
          label={text.gear.team.build}
          value={pickedBy(gear, key)}
          options={buildOptions(gear, key)}
          onChange={by => pickBuild(key, by)}
        />
        <Button variant="tertiary" onPress={() => useGearViewStore.getState().showBuilds(key)}>
          {text.gear.team.editBuilds}
        </Button>
        <Tip content={t.lendHint} className="contents">
          <CheckboxField
            checked={lend}
            label={t.lend}
            onChange={useGearViewStore.getState().setLend}
          />
        </Tip>
        <Tip content={text.gear.team.expectedHint} className="contents">
          <CheckboxField
            checked={expected}
            label={text.gear.team.expected}
            onChange={useGearViewStore.getState().setExpected}
          />
        </Tip>
        {member && !kept && five.some(piece => !worn.includes(piece)) && (
          <div className="ml-auto flex items-center gap-2">
            <EquipButton characterKey={key} picks={five} isDisabled={stale} look="main" />
          </div>
        )}
      </div>
      {solo && member && (
        <>
          <SoloVerdict
            solo={solo}
            swaps={swaps}
            own={tries.length}
            onRestore={() => setTried(null)}
          />
          <MatchNotes member={member} builds={builds} />
          <IdlePins account={account} gear={gear} characterKey={key} />
          {tries.length === 0 && (
            <ChoiceBox member={member} builds={builds} keptLine={t.keptLine} />
          )}
        </>
      )}
      <div className="grid items-start gap-3 min-[1180px]:grid-cols-[minmax(0,1fr)_264px]">
        <SoloSlots
          account={account}
          gear={gear}
          characterKey={key}
          solo={solo}
          worn={worn}
          five={five}
          tries={tries}
          isFixed={kept}
          onTry={(artifact, isSuggested) =>
            setTried({
              pieces: isSuggested
                ? tries.filter(each => each.slotKey !== artifact.slotKey)
                : withPiece(tries, artifact),
              for: basis,
            })
          }
        />
        {member && (
          <StatsCompare
            characterKey={key}
            now={member.now}
            next={swaps === 0 ? undefined : next}
            useful={member.useful}
            erFloor={member.erFloor}
          />
        )}
      </div>
    </>
  )
}
