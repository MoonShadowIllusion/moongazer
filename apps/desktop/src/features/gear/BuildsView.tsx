// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button } from "@heroui/react"
import { PencilLine } from "lucide-react"
import { useMemo, useState } from "react"
import { ConfirmDelete } from "@/components/ConfirmDelete"
import { Tip } from "@/components/Tip"
import { wielderKey } from "@/domain/builds"
import { buildsOf, presetBuilds } from "@/domain/gear"
import { suggestedFive } from "@/domain/gearTeam"
import { type Artifact, type Character, SLOTS } from "@/domain/good"
import { statShort } from "@/domain/names"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { useGearStore } from "@/stores/gearStore"
import { useGearViewStore } from "@/stores/gearViewStore"
import { BuildCards } from "./BuildCards"
import { BuildEditor } from "./BuildEditor"
import { CharacterTab } from "./CharacterTab"
import { PieceIcon } from "./Face"
import { byName, setName } from "./names"
import { changeBuild, isCustom, pickBuild, pickedBy, withBuilds } from "./picking"
import type { RailMark } from "./Rail"
import { MatchNotes } from "./Readings"
import { SoloVerdict } from "./SoloVerdict"
import { StatsCompare } from "./StatsCompare"
import { useBuildGoals } from "./useBuildGoals"
import { type GearProps, useSolo } from "./useSolo"
import { tableOf } from "./values"

const t = text.gear.builds
const CUSTOM = text.gear.rail.statuses.own
const STATUSES = [{ id: "own", label: CUSTOM, icon: <PencilLine size={14} /> }]
const OWN: RailMark = {
  status: "own",
  by: 0,
  // `relative` keeps the hidden text in its row: placed by the panel, it would not scroll with the
  // list, and would make the page as tall as the list is long.
  mark: (
    <span className="relative flex-none text-muted">
      <PencilLine aria-hidden size={14} />
      <span className="sr-only">{CUSTOM}</span>
    </span>
  ),
}

/**
 * The builds characters are geared by, one character at a time: they are picked, added, changed and
 * removed here, beside what the character comes to by the one in use.
 */
export function BuildsView(props: GearProps) {
  const { account, gear } = props
  // Every Traveler: each element has its own builds and weights.
  const keys = useMemo(
    () => tableOf(account, gear).wearers.map(({ character }) => character.key),
    [account, gear],
  )
  const marks = useMemo(
    () => new Map(keys.filter(key => isCustom(gear, key)).map(key => [key, OWN])),
    [keys, gear],
  )
  return (
    <CharacterTab
      tab="builds"
      line={t.line}
      account={account}
      characterKeys={keys}
      statuses={STATUSES}
      marks={marks}
      render={character => (
        // One per account's character: a confirmation left open is never answered for another's.
        <Builds key={`${props.owner} ${character.key}`} {...props} character={character} />
      )}
    />
  )
}

function Builds(props: GearProps & { character: Character }) {
  const { account, gear, character } = props
  const { key } = character
  const goals = useBuildGoals(account, gear, key)
  const { solo } = useSolo(props, key)
  const { change } = useGearStore.getState()
  // The build asked about is the one deleted, whichever is in use when the answer comes; what
  // kind it is stays in the dialog while that fades out.
  const [asking, setAsking] = useState({ open: false, id: "", restorable: false })
  const [restoring, setRestoring] = useState(false)
  const builds = buildsOf(gear, key)
  const by = pickedBy(gear, key)
  const used = builds.find(({ id }) => id === by)
  const worn = account.artifacts.filter(({ location }) => location === wielderKey(key))
  const member = solo?.member
  const kept = gear.kept.includes(key)
  const five = member && !kept ? suggestedFive(member) : worn
  const swaps = five.filter(piece => !worn.includes(piece)).length
  const add = () => {
    const id = crypto.randomUUID()
    const mains = { sands: [], goblet: [], circlet: [] }
    change(data => ({
      ...withBuilds(data, key, list => [...list, { id, name: "", sets: [], mains }]),
      picked: { ...data.picked, [key]: id },
    }))
  }
  const restore = () =>
    change(data => {
      const { [key]: _, ...rest } = data.builds
      return { ...data, builds: rest }
    })
  return (
    <>
      <div className="border-(--separator) border-t pt-3">
        <BuildCards builds={builds} used={by} onPick={id => pickBuild(key, id)} onAdd={add} />
      </div>
      <div className="flex min-h-9 flex-wrap items-center gap-x-4 gap-y-2">
        {solo && member && (
          <>
            <SoloVerdict solo={{ ...solo, tried: undefined }} swaps={swaps} />
            <Five five={five} worn={worn} />
            {swaps > 0 && (
              <Button
                variant="tertiary"
                size="sm"
                onPress={() => useGearViewStore.getState().showSolo(key)}
              >
                {t.seeSwaps}
              </Button>
            )}
          </>
        )}
      </div>
      {member && <MatchNotes member={member} builds={builds} />}
      <div className="grid items-start gap-3 min-[1180px]:grid-cols-[minmax(0,1fr)_264px]">
        <BuildEditor
          key={used?.id}
          account={account}
          gear={gear}
          character={character}
          build={used}
          unused={builds.length === 0 ? t.none : t.fixed(byName(by, builds))}
          goals={goals}
          worn={worn}
          found={member && five}
          onChange={next => changeBuild(key, next)}
          onDelete={() => {
            const restorable = presetBuilds(key).some(({ id }) => id === by)
            setAsking({ open: true, id: by, restorable })
          }}
          onRestore={Object.hasOwn(gear.builds, key) ? () => setRestoring(true) : undefined}
        />
        {member && (
          <StatsCompare
            characterKey={key}
            now={member.now}
            next={swaps === 0 ? undefined : member.next}
            useful={member.useful}
            erFloor={member.erFloor}
          />
        )}
      </div>
      <ConfirmDelete
        open={asking.open}
        title={t.deleteTitle}
        onAnswer={yes => {
          setAsking({ ...asking, open: false })
          if (!yes || !asking.open) return
          change(data => withBuilds(data, key, list => list.filter(({ id }) => id !== asking.id)))
        }}
      >
        {asking.restorable ? t.deleteRestorable : t.deleteBody}
      </ConfirmDelete>
      <ConfirmDelete
        open={restoring}
        title={t.restoreTitle}
        action={t.restore}
        onAnswer={yes => {
          setRestoring(false)
          if (yes && restoring) restore()
        }}
      >
        {t.restoreBody}
      </ConfirmDelete>
    </>
  )
}

/** The five pieces suggested as icons, those to be put on ringed. */
function Five({ five, worn }: { five: readonly Artifact[]; worn: readonly Artifact[] }) {
  return (
    <ul aria-label={t.five} className="flex gap-1.5">
      {SLOTS.map(slot => {
        const piece = five.find(({ slotKey }) => slotKey === slot)
        if (!piece) return null
        const isNew = !worn.includes(piece)
        const says = `${text.game.slots[slot]} \u00b7 ${statShort(piece.mainStatKey)} \u00b7 ${setName(piece.setKey)}`
        return (
          <li key={slot}>
            <Tip
              content={isNew ? `${says} \u00b7 ${text.gear.pieces.swap}` : says}
              className={cn("flex rounded-[8px]", isNew && "ring-2 ring-(--ok)")}
            >
              <PieceIcon artifact={piece} className="size-7 rounded-[8px] text-[11px]" />
              <span className="sr-only">{says}</span>
            </Tip>
          </li>
        )
      })}
    </ul>
  )
}
