// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Tag } from "@/components/Tag"
import type { Tag as PullTagKey } from "@/domain/wishes"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { useWishViewsStore } from "@/stores/wishViewsStore"
import type { CardPull } from "./poolCards"

const t = text.wishes.tags
const EDIT_LABELS = {
  mark: text.wishes.full.markRadiance,
  unmark: text.wishes.full.markWon,
  restore: text.wishes.full.restoreRadiance,
} as const
/** A mark the user changed; the corner badge's is outside it, in the text color, to read on any picture. */
const CHANGED = "outline-1 outline-current outline-dashed"
const BADGE_CHANGED = "outline-1 outline-(--foreground) outline-dashed outline-offset-1"
const PRESSABLE =
  "cursor-pointer transition-[filter] duration-200 hover:brightness-125 focus-visible:outline-2 focus-visible:outline-(--focus) focus-visible:outline-solid motion-reduce:transition-none"

/** How every wish view marks a five-star: Radiance, or UP for any other featured one; a lost 50/50 not at all. */
export function markOf(tag: PullTagKey | undefined): "radiance" | "up" | undefined {
  if (!tag || tag === "lost") return undefined
  return tag === "radiance" ? "radiance" : "up"
}

const changed = (pull: CardPull) => pull.radiance === "marked" || pull.radiance === "unmarked"

/**
 * A five-star's mark in words, for its tip: who gave Capturing Radiance or
 * that the user changed it, and what pressing the mark does.
 */
export function markText(pull: CardPull) {
  const said = markSource(pull)
  return said && pull.edit ? `${said} · ${EDIT_LABELS[pull.edit]}` : said
}

function markSource(pull: CardPull) {
  const mark = markOf(pull.tag)
  if (!mark) return undefined
  const notes = text.wishes.tagNotes
  if (changed(pull)) return `${t[mark]} · ${notes.manual}`
  const said =
    mark !== "radiance"
      ? t[mark]
      : `${t[mark]} · ${pull.radiance === "game" ? notes.radianceGame : notes.radiance}`
  return pull.lock ? `${said} · ${notes.locks[pull.lock]}` : said
}

type TagProps = { tag?: PullTagKey; manual?: boolean; small?: boolean; className?: string }

export function PullTag({ tag, manual = false, small = true, className }: TagProps) {
  const mark = markOf(tag)
  if (!mark) return null
  return (
    <Tag
      small={small}
      tone={mark === "radiance" ? "fate" : "gold"}
      className={cn(manual && CHANGED, className)}
    >
      {t[mark]}
    </Tag>
  )
}

/** The mark on the corner of a grid icon, solid so it reads on any picture; only inside .pool-deck, for its gold. */
export function PullBadge({ tag, className }: { tag?: PullTagKey; className?: string }) {
  const mark = markOf(tag)
  if (!mark) return null
  return (
    <b
      className={cn(
        "absolute top-0 right-0 rounded-tr-[8px] rounded-bl-[6px] px-1 font-semibold text-[10px] leading-[15px]",
        mark === "radiance"
          ? "bg-linear-to-br from-(--fate-from) to-(--fate-to) text-(--fate-ink)"
          : "bg-(--deck-gold) text-black/85",
        className,
      )}
    >
      {mark === "radiance" ? t.radianceShort : t.up}
    </b>
  )
}

/**
 * A pool card pull's mark, as a tag or a grid icon's corner badge. One whose
 * Capturing Radiance the user may change is a button that asks first; one
 * they changed has a dashed outline.
 */
export function PullMark({ pull, badge = false }: { pull: CardPull; badge?: boolean }) {
  const manual = changed(pull)
  const { edit } = pull
  if (!markOf(pull.tag)) return null
  if (!edit) {
    return badge ? (
      <PullBadge tag={pull.tag} className={cn(manual && BADGE_CHANGED)} />
    ) : (
      <PullTag tag={pull.tag} manual={manual} />
    )
  }
  return (
    <button
      type="button"
      aria-label={markText(pull)}
      onClick={() =>
        useWishViewsStore
          .getState()
          .askRadiance({ id: pull.id, name: pull.name, time: pull.time, edit })
      }
      className={cn(
        "inline-flex rounded-[6px]",
        PRESSABLE,
        badge && "absolute top-0 right-0 rounded-tr-[8px] rounded-bl-[6px]",
      )}
    >
      {badge ? (
        <PullBadge tag={pull.tag} className={cn("static block", manual && BADGE_CHANGED)} />
      ) : (
        <PullTag tag={pull.tag} manual={manual} />
      )}
    </button>
  )
}
