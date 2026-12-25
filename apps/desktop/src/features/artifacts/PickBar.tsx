// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button } from "@heroui/react"
import { Lock, LockOpen } from "lucide-react"
import { useState } from "react"
import { bagOrder, lockable, lockTargets } from "@/domain/ingame"
import { text } from "@/i18n"
import { formatNumber } from "@/lib/format"
import { useIngameStore } from "@/stores/ingameStore"
import { ArtifactCard } from "./ArtifactCard"
import type { ArtifactRow } from "./order"

const t = text.ingame.picker

type Props = {
  rows: readonly ArtifactRow[]
  shown: readonly ArtifactRow[]
  uid: number | null
}

/** Picks pieces to lock or unlock in the game; stays in view as the cards scroll. */
export function PickBar({ rows, shown, uid }: Props) {
  const picked = useIngameStore(s => s.picked)
  const store = useIngameStore.getState()
  const [message, setMessage] = useState<string | null>(null)
  const shownGuids = shown.flatMap(({ artifact }) => (lockable(artifact) ? [artifact.guid] : []))
  const ask = (lock: boolean) => {
    setMessage(null)
    if (uid === null) {
      setMessage(t.noUid)
      return
    }
    const artifacts = rows.map(row => row.artifact)
    const targets = lockTargets(artifacts, picked, lock)
    if (targets.length === 0) {
      setMessage(t.nothing)
      return
    }
    store.ask({ uid, lock, order: bagOrder(artifacts), total: artifacts.length, targets })
  }
  return (
    <section
      aria-label={t.bar}
      className="glass sticky top-3 z-10 flex flex-wrap items-center gap-2 rounded-[12px] border border-border bg-(--overlay-glass,var(--overlay)) p-2 pl-3 text-[13px] shadow-(--pop-shadow)"
    >
      <span role="status" className="tabular">
        {t.picked(picked.size)}
      </span>
      <Button
        size="sm"
        variant="ghost"
        isDisabled={shownGuids.length === 0}
        onPress={() => store.pick(shownGuids)}
        className="text-(--accent-text)"
      >
        {t.pickShown(shownGuids.length)}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        isDisabled={picked.size === 0}
        onPress={store.clearPicked}
        className="text-(--accent-text)"
      >
        {t.clear}
      </Button>
      <span className="flex-1" />
      <Button size="sm" variant="tertiary" isDisabled={picked.size === 0} onPress={() => ask(true)}>
        <Lock aria-hidden className="size-4" />
        {t.lock}
      </Button>
      <Button
        size="sm"
        variant="tertiary"
        isDisabled={picked.size === 0}
        onPress={() => ask(false)}
      >
        <LockOpen aria-hidden className="size-4" />
        {t.unlock}
      </Button>
      <Button size="sm" variant="primary" onPress={() => store.setPicking(false)}>
        {t.done}
      </Button>
      <span className="basis-full text-[12px] text-muted">{message ?? t.hint}</span>
    </section>
  )
}

/** A card the user can pick; pieces the game cannot place are faded. */
export function Pickable({ row }: { row: ArtifactRow }) {
  const { artifact, setName } = row
  const guid = lockable(artifact) ? artifact.guid : null
  const picked = useIngameStore(s => guid !== null && s.picked.has(guid))
  if (guid === null) return <ArtifactCard row={row} faded />
  const label = t.toggle(
    `${setName} · ${text.game.slots[artifact.slotKey]} · ${formatNumber(artifact.level)}`,
  )
  const onToggle = () => useIngameStore.getState().toggle(guid)
  return <ArtifactCard row={row} pick={{ picked, label, onToggle }} />
}
