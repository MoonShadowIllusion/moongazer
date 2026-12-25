// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button } from "@heroui/react"
import { Plus } from "lucide-react"
import { Panel } from "@/components/Panel"
import { Tag } from "@/components/Tag"
import { Tip } from "@/components/Tip"
import type { ShownParty } from "@/domain/gearParties"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { Face } from "./Face"
import { DRAFT, partyName } from "./parties"

const t = text.gear.party

type Props = {
  saved: readonly ShownParty[]
  game: readonly ShownParty[]
  /** The id of the one shown beside the list. */
  shown: string
  onPick: (id: string) => void
}

/** The parties beside the one shown: the player's, then those of the game's. */
export function PartyList({ saved, game, shown, onPick }: Props) {
  const groups = [
    { label: t.saved, parties: saved },
    { label: t.game, parties: game },
  ]
  return (
    <Panel className="gap-2 px-2 py-2 min-[900px]:sticky min-[900px]:top-4">
      <Button variant="tertiary" className="w-full" onPress={() => onPick(DRAFT.id)}>
        <Plus aria-hidden className="size-4" />
        {t.create}
      </Button>
      <div className="flex max-h-[240px] flex-col gap-2 overflow-y-auto min-[900px]:max-h-[calc(100vh-240px)]">
        {groups.map(
          ({ label, parties }) =>
            parties.length > 0 && (
              <section key={label} aria-label={label} className="flex flex-col">
                <p className="px-1.5 pb-0.5 text-[12px] text-muted">{label}</p>
                <ul className="flex flex-col">
                  {parties.map(party => (
                    <li key={party.id}>
                      <Row
                        party={party}
                        isShown={party.id === shown}
                        onPick={() => onPick(party.id)}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            ),
        )}
      </div>
    </Panel>
  )
}

type RowProps = { party: ShownParty; isShown: boolean; onPick: () => void }

function Row({ party, isShown, onPick }: RowProps) {
  const name = partyName(party)
  return (
    <button
      type="button"
      aria-current={isShown || undefined}
      onClick={onPick}
      className={cn(
        "flex w-full cursor-pointer flex-col gap-1 rounded-[8px] px-1.5 py-1.5 text-left transition-colors duration-150 hover:bg-default focus-visible:outline-2 focus-visible:outline-(--focus) focus-visible:-outline-offset-2 motion-reduce:transition-none",
        isShown && "bg-(--accent-soft) hover:bg-(--accent-soft)",
      )}
    >
      <span className="flex gap-1.5">
        {party.members.map(key => (
          <Face
            key={key}
            characterKey={key}
            className={cn(
              "size-7 text-[11px]",
              key === party.main && "outline-2 outline-(--accent) outline-offset-1",
            )}
          />
        ))}
      </span>
      <span className="flex w-full min-w-0 items-center gap-1.5 text-[12px]">
        <Tip whenCut content={name} className="min-w-0 truncate">
          {name}
        </Tip>
        {party.current && <Tag tone="accent">{t.current}</Tag>}
      </span>
    </button>
  )
}
