// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button } from "@heroui/react"
import { PencilLine } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { CheckboxField } from "@/components/CheckboxField"
import { ConfirmDelete } from "@/components/ConfirmDelete"
import { EmptyState } from "@/components/EmptyState"
import { Fold } from "@/components/Fold"
import { Panel } from "@/components/Panel"
import { Tag } from "@/components/Tag"
import { Tip } from "@/components/Tip"
import type { Account } from "@/domain/account"
import { CURRENT, PARTY_SIZE } from "@/domain/gear"
import { gearInParty, partiesOf, type ShownParty } from "@/domain/gearParties"
import { travelerGains } from "@/domain/travelerGains"
import { text } from "@/i18n"
import { useGearPartyStore } from "@/stores/gearPartyStore"
import { useGearViewStore } from "@/stores/gearViewStore"
import { useGearKeys } from "./CharacterTab"
import { EquipAllButton } from "./EquipButton"
import { AddCard, PartyCard } from "./PartyCard"
import { PartyList } from "./PartyList"
import { PartySummary } from "./PartySummary"
import { changeParty, DRAFT, deleteParty, partyName, pickInParty } from "./parties"
import { pickedBy } from "./picking"
import { MemberDetails } from "./TeamDetails"
import { advisedChanges, listedOf } from "./teamGroups"
import type { GearProps } from "./useSolo"
import { useWorking } from "./useWorking"

const t = text.gear.party
/** Fewer have no one to share pieces with. */
const LEAST_MEMBERS = 2

/** The game's parties of the latest snapshot: `account` stays the same for a change of these. */
type Props = GearProps & Pick<Account, "parties" | "currentParty">

/** The parties of the player and of the game, and the one picked with its members' best pieces. */
export function PartyView({ parties, currentParty, ...props }: Props) {
  const { account, gear } = props
  const { saved, game } = useMemo(
    () => partiesOf({ ...account, parties, currentParty }, gear),
    [account, parties, currentParty, gear],
  )
  const picked = useGearViewStore(s => s.party)
  const { setParty } = useGearViewStore.getState()
  const [opened, setOpened] = useState<string | null>(null)
  // The party asked about is the one deleted, whichever is shown when the answer comes.
  const [asking, setAsking] = useState<ShownParty | null>(null)
  const all = [...saved, ...game]
  const party =
    picked === DRAFT.id
      ? DRAFT
      : (all.find(({ id }) => id === picked) ?? all.find(({ current }) => current) ?? all[0])
  // Rendered with or without a party left: deleting the last one must not cut its fade short.
  const confirm = (
    <ConfirmDelete
      open={asking !== null}
      title={t.deleteTitle}
      onAnswer={yes => {
        setAsking(null)
        if (yes && asking) deleteParty(asking)
      }}
    >
      {t.deleteBody}
    </ConfirmDelete>
  )
  if (!party) {
    return (
      <>
        <EmptyState action={<Button onPress={() => setParty(DRAFT.id)}>{t.create}</Button>}>
          {t.none}
        </EmptyState>
        {confirm}
      </>
    )
  }
  return (
    <>
      <div className="grid items-start gap-4 min-[900px]:grid-cols-[180px_minmax(0,1fr)] min-[1180px]:grid-cols-[200px_minmax(0,1fr)]">
        <PartyList
          saved={saved}
          game={game}
          shown={party.id}
          onPick={id => {
            setOpened(null)
            setParty(id)
          }}
        />
        <Panel className="min-w-0">
          <Members
            {...props}
            party={party}
            opened={opened}
            onOpen={setOpened}
            onDelete={() => setAsking(party)}
          />
        </Panel>
      </div>
      {confirm}
    </>
  )
}

/** What the party's members pick: the last worked out for them, while the next is. */
function useParty({ account, owner }: GearProps, gear: GearProps["gear"], party: ShownParty) {
  const expected = useGearViewStore(s => s.expected)
  const result = useGearPartyStore(s => s.result)
  const working = useGearPartyStore(s => s.working)
  const error = useGearPartyStore(s => s.error)
  const { members, main } = party
  useEffect(() => {
    const { work, stop } = useGearPartyStore.getState()
    if (members.length < LEAST_MEMBERS) return stop()
    const source = { ...account, travelerGains: travelerGains(account) }
    const question = { account: source, gear, party: { members, main }, options: { expected } }
    work([owner, ...members.toSorted()].join(" "), question)
  }, [account, owner, gear, members, main, expected])
  useEffect(() => () => useGearPartyStore.getState().stop(), [])
  useWorking(working, error)
  // Until the first question of another party is asked, the answer is still the last one's.
  const isOurs =
    members.length === result?.members.length && members.every(key => result.members.includes(key))
  return { result: isOurs ? result : null, stale: working || error !== null }
}

type MembersProps = GearProps & {
  party: ShownParty
  opened: string | null
  onOpen: (characterKey: string | null) => void
  onDelete: () => void
}

function Members({ party, opened, onOpen, onDelete, ...props }: MembersProps) {
  const { account, gear } = props
  const { members, main } = party
  const own = useMemo(() => gearInParty(gear, party), [gear, party])
  const { result, stale } = useParty(props, own, party)
  const wanted = useMemo(() => (result ? advisedChanges(result.team) : []), [result])
  const expected = useGearViewStore(s => s.expected)
  const others = useGearKeys(account, gear).filter(key => !members.includes(key))
  const shown = members.flatMap(key => {
    const character = account.characters.find(each => each.key === key)
    if (!character) return []
    const member = result?.team.members.find(each => each.character.key === key)
    const loss = result?.losses[key]
    const found = result && member && loss && { ...listedOf(member, result.team), loss }
    return [{ key, character, found }]
  })
  return (
    <>
      <div className="flex min-h-9 flex-wrap items-center gap-2">
        <Title key={party.id} party={party} onDelete={onDelete} />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Tip content={text.gear.team.expectedHint} className="contents">
            <CheckboxField
              checked={expected}
              label={text.gear.team.expected}
              onChange={useGearViewStore.getState().setExpected}
            />
          </Tip>
          <EquipAllButton isDisabled={stale} wanted={wanted} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 min-[1180px]:grid-cols-4">
        {shown.map(({ key, character, found }) => (
          <PartyCard
            key={key}
            character={character}
            gear={gear}
            by={pickedBy(own, key)}
            isMain={key === main}
            result={found ?? undefined}
            stale={stale}
            others={others}
            open={opened === key && !!found}
            panel={`gear-party-${key}`}
            onToggle={() => onOpen(opened === key ? null : key)}
            onBuild={by => pickInParty(gear, party, key, by)}
            onMain={() => changeParty(party, { main: key })}
            onReplace={other =>
              changeParty(party, { members: members.map(each => (each === key ? other : each)) })
            }
            onRemove={
              members.length > 1
                ? () => changeParty(party, { members: members.filter(each => each !== key) })
                : undefined
            }
          />
        ))}
        {Array.from({ length: PARTY_SIZE - members.length }, (_, place) => (
          <AddCard
            // biome-ignore lint/suspicious/noArrayIndexKey: empty places are all alike
            key={place}
            characterKeys={others}
            onPick={key => changeParty(party, { members: [...members, key] })}
          />
        ))}
      </div>
      {members.length < LEAST_MEMBERS && <p className="text-[13px] text-muted">{t.few}</p>}
      {result && (
        <>
          <PartySummary result={result} main={main} />
          <div className="flex flex-col">
            {shown.map(
              ({ key, found }) =>
                found && (
                  <Fold key={key} open={opened === key} id={`gear-party-${key}`}>
                    <MemberDetails
                      account={account}
                      gear={own}
                      listed={found.listed}
                      group={found.group}
                      givenTo={result.team.givenTo}
                      stale={stale}
                      keptLine={text.gear.solo.keptLine}
                      onKeepSets={() => pickInParty(gear, party, key, CURRENT)}
                    />
                  </Fold>
                ),
            )}
          </div>
        </>
      )}
    </>
  )
}

/** The party's name, which can be changed, and whose party it is. */
function Title({ party, onDelete }: { party: ShownParty; onDelete: () => void }) {
  const [name, setName] = useState<string | null>(null)
  /** Whether the field was left by a key, for the button in its place to take the focus. */
  const [byKey, setByKey] = useState(false)
  const isSaved = party.slot === undefined && party !== DRAFT
  const finish = () => {
    setName(null)
    if (name !== null && name.trim() !== party.name) changeParty(party, { name: name.trim() })
  }
  if (name !== null) {
    return (
      <input
        // biome-ignore lint/a11y/noAutofocus: it takes the place of the button just pressed
        autoFocus
        aria-label={t.name}
        value={name}
        placeholder={partyName({ ...party, name: "" })}
        maxLength={40}
        onChange={e => setName(e.currentTarget.value)}
        onBlur={finish}
        onKeyDown={e => {
          if (e.nativeEvent.isComposing) return
          if (e.key !== "Enter" && e.key !== "Escape") return
          setByKey(true)
          if (e.key === "Enter") finish()
          else setName(null)
        }}
        className="mg-field h-8 w-[220px] rounded-[8px] border bg-(--field-background) px-2.5 text-[14px] text-foreground outline-none placeholder:text-muted"
      />
    )
  }
  return (
    <>
      <h2 className="min-w-0 truncate font-semibold text-[16px]">{partyName(party)}</h2>
      {party !== DRAFT && (
        <Button
          variant="ghost"
          isIconOnly
          aria-label={t.rename}
          autoFocus={byKey}
          onPress={() => {
            setByKey(false)
            setName(party.name)
          }}
          className="btn-s min-w-0 text-muted hover:text-foreground"
        >
          <PencilLine aria-hidden className="size-3.5" />
        </Button>
      )}
      {party !== DRAFT && <Tag>{isSaved ? t.saved : t.inGame}</Tag>}
      {isSaved && (
        <Button variant="tertiary" className="btn-s" onPress={onDelete}>
          {t.delete}
        </Button>
      )}
    </>
  )
}
