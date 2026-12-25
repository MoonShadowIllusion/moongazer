// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Heart } from "lucide-react"
import { Tip } from "@/components/Tip"
import { MAX_FRIENDSHIP } from "@/domain/friendship"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { type Friendship, friendshipTip } from "./friendship"

/**
 * Where Lucide's heart, with its 2 px stroke, starts and ends down its 24 px box: the fill goes by
 * the heart's own height, so a little progress shows and a lot does not look full.
 */
const HEART_TOP = 3
const HEART_BOTTOM = 22

/**
 * A heart filled from the bottom as far into the level as the character is: full at 10, empty
 * when the export has no EXP.
 */
export function FriendshipIcon({
  friendship,
  className,
}: {
  friendship: Friendship
  className: string
}) {
  const filled = friendship.level >= MAX_FRIENDSHIP ? 100 : (friendship.progress?.percent ?? 0)
  const top = HEART_TOP + (HEART_BOTTOM - HEART_TOP) * (1 - filled / 100)
  return (
    <span aria-hidden className={cn("relative flex-none text-(--err)", className)}>
      <Heart className="absolute inset-0 size-full" />
      <Heart
        fill="currentColor"
        className="absolute inset-0 size-full"
        style={{ clipPath: `inset(${(top / 24) * 100}% 0 0 0)` }}
      />
    </span>
  )
}

/** The friendship's heart and level, small, beside a name or in a row; the tip says the rest. */
export function FriendshipHeart({ friendship }: { friendship: Friendship }) {
  return (
    <Tip
      content={friendshipTip(friendship)}
      className="flex flex-none items-center gap-1 font-semibold text-[12px] text-muted tabular"
    >
      <FriendshipIcon friendship={friendship} className="size-3.5" />
      <span className="sr-only">{`${text.characterDetail.friendship} `}</span>
      {friendship.level}
    </Tip>
  )
}
