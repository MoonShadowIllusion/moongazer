// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { GameIcon } from "@/components/GameIcon"
import { iconTone } from "@/components/RarityChip"
import { Tip } from "@/components/Tip"
import type { Account } from "@/domain/account"
import { wielderKey } from "@/domain/builds"
import type { Character } from "@/domain/good"
import { characterData, weaponData } from "@/domain/names"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { Face } from "./Face"

const t = text.characters

type Props = { account: Account; character: Character }

/** The character a tab is for: its face, name, level and constellation, and its weapon. */
export function CharacterHead({ account, character }: Props) {
  const { key, level, constellation } = character
  const { name } = characterData(key)
  const weapon = account.weapons.find(({ location }) => location === wielderKey(key))
  const data = weapon && weaponData(weapon.key)
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
      <div className="flex min-w-0 items-center gap-3">
        <Face characterKey={key} className="size-11 text-[16px]" />
        <div className="flex min-w-0 flex-col">
          <h2 className="truncate font-semibold text-[16px]">{name}</h2>
          <span className="tabular text-[12px] text-muted">
            {text.gear.solo.level(level)} · {t.constellationValue(constellation)}
          </span>
        </div>
      </div>
      {weapon && data && (
        <div className="flex min-w-0 items-center gap-2">
          <span aria-hidden className="contents">
            <GameIcon
              icon={data.icon}
              label={data.name}
              className={cn("size-9 flex-none rounded-[8px] text-[12px]", iconTone(data.rarity))}
            />
          </span>
          <div className="flex min-w-0 flex-col">
            <Tip whenCut content={data.name} className="truncate text-[13px]">
              {data.name}
            </Tip>
            <span className="tabular text-[12px] text-muted">
              {text.gear.solo.level(weapon.level)} · {t.refinement(weapon.refinement)}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
