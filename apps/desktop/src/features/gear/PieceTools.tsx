// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Bookmark, Filter, Trash2 } from "lucide-react"
import type { ReactNode } from "react"
import { PieceMenu } from "@/components/PieceMenu"
import type { PieceAction } from "@/components/pieceActions"
import { Tip } from "@/components/Tip"
import { type Mark, toggleMark } from "@/domain/gearMarks"
import type { Artifact } from "@/domain/good"
import { lockable } from "@/domain/ingame"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { useGearStore } from "@/stores/gearStore"
import { useGearViewStore } from "@/stores/gearViewStore"

const t = text.gear.marks
/** The marks with their buttons. */
export const MARKS = [
  { mark: "keep", icon: Bookmark, label: t.keep, set: t.keepTip, unset: t.unkeep, says: t.kept },
  { mark: "drop", icon: Trash2, label: t.drop, set: t.dropTip, unset: t.undrop, says: t.dropped },
] as const

type MarkProps = {
  artifact: Artifact
  /** The account's. */
  artifacts: readonly Artifact[]
  mark: Mark | undefined
}

/** Marks a piece of these, the account's, or takes the same mark off. */
export const pressMark = (artifacts: readonly Artifact[], artifact: Artifact, mark: Mark) =>
  useGearStore
    .getState()
    .change(data => ({ ...data, marks: toggleMark(data.marks, artifacts, artifact, mark) }))

/** What the player marked an artifact as. */
export function MarkIcon({ mark }: { mark: Mark }) {
  const found = MARKS.find(each => each.mark === mark)
  if (!found) return null
  const Icon = found.icon
  return (
    <Tip
      content={found.says}
      className={cn("flex items-center", mark === "keep" ? "text-(--ok)" : "text-(--warn)")}
    >
      <Icon role="img" aria-label={found.says} size={14} />
    </Tip>
  )
}

type Props = MarkProps & { className?: string; children: ReactNode }

/** An artifact's row with its right-click menu here: its marks, those like it, and the game's. */
export function GearPieceMenu({
  artifact,
  artifacts,
  mark,
  ...box
}: Omit<Props, "artifact"> & { artifact: Artifact | undefined }) {
  return (
    <PieceMenu
      {...box}
      artifact={artifact}
      actions={artifact && gearActions({ artifact, artifacts, mark })}
    />
  )
}

/** What the gear page has for an artifact. */
export function gearActions({ artifact, artifacts, mark }: MarkProps): PieceAction[] {
  const marks = MARKS.map(({ mark: id, icon, set, unset }) => ({
    id,
    icon,
    label: mark === id ? unset : set,
    onAction: () => pressMark(artifacts, artifact, id),
  }))
  const similar = {
    id: "similar",
    icon: Filter,
    label: text.gear.value.similar,
    onAction: () => useGearViewStore.getState().showSimilar(artifact),
  }
  // The tab it shows them in lists only 5-star ones.
  return [...(lockable(artifact) ? marks : []), ...(artifact.rarity === 5 ? [similar] : [])]
}

/** The same with buttons to mark it over its top edge under the pointer or the focus. */
export function PieceTools({ className, children, ...props }: Props) {
  const { artifact, artifacts, mark } = props
  return (
    <GearPieceMenu {...props} className={cn("group/piece", className)}>
      {children}
      {lockable(artifact) && (
        <div
          role="toolbar"
          aria-label={t.tools}
          className="-top-3.5 absolute right-2 z-10 flex gap-0.5 rounded-[8px] border border-border bg-overlay pointer-events-none p-0.5 opacity-0 shadow-(--pop-shadow) transition-opacity duration-150 focus-within:opacity-100 group-hover/piece:pointer-events-auto group-hover/piece:opacity-100 group-has-[:focus-visible]/piece:opacity-100 motion-reduce:transition-none"
        >
          {MARKS.map(({ mark: each, icon: Icon, label, set, unset }) => (
            <Tip key={each} content={mark === each ? unset : set} className="flex">
              <button
                type="button"
                aria-label={label}
                aria-pressed={mark === each}
                // The marked piece may leave the list: a double-click's second is on the next one.
                onClick={({ detail }) => detail < 2 && pressMark(artifacts, artifact, each)}
                className={cn(
                  "flex h-6 w-7 cursor-pointer items-center justify-center rounded-[6px] transition-colors duration-150 hover:bg-default focus-visible:outline-2 focus-visible:outline-(--focus) motion-reduce:transition-none",
                  mark === each ? "bg-(--accent-soft) text-(--accent-text)" : "text-muted",
                )}
              >
                <Icon aria-hidden size={14} />
              </button>
            </Tip>
          ))}
        </div>
      )}
    </GearPieceMenu>
  )
}
