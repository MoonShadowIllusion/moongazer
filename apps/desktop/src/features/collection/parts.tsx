// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button, Popover } from "@heroui/react"
import type { ReactNode } from "react"
import { Notice } from "@/components/Notice"
import { PageHeader } from "@/components/PageHeader"
import { SnapshotLine } from "@/components/SnapshotLine"
import { useEmptyBody } from "@/features/overview/emptyBody"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { formatNumber } from "@/lib/format"
import { navigate } from "@/lib/route"
import { useCurrentAccount } from "@/stores/accountStore"
import { useSnapshotStore } from "@/stores/snapshotStore"

/**
 * The collection's parts, by their name in #/collection/<part>, in the overview's order. The
 * furnishings' two tabs each have their own.
 */
export const PARTS = {
  achievements: "achievements",
  furnishings: "furnishings",
  furnishingCodex: "furnishing-codex",
  anecdotes: "anecdotes",
  quests: "quests",
  arcana: "arcana",
  spincrystals: "spincrystals",
  cooking: "cooking",
  fishing: "fishing",
} as const

type HeadProps = {
  title: string
  /** Beside the title. */
  extra?: ReactNode
  /** Said before the snapshot's time under the title. */
  line?: ReactNode[] | undefined
  /** A breadcrumb back to the collection. */
  back?: boolean
  /** On the right: the page's tabs or StatTiles. */
  children?: ReactNode
}

/** A collection page's header, its line ending in the snapshot's time. */
export function PageHead({ title, extra, line, back, children }: HeadProps) {
  const { snapshot } = useCurrentAccount()
  return (
    <PageHeader
      title={title}
      extra={extra}
      sub={snapshot && <SnapshotLine snapshot={snapshot} parts={line} />}
      slot={children}
      parent={
        back ? { label: text.collection.back, onPress: () => navigate("collection") } : undefined
      }
    />
  )
}

/** Collection progress as "done / total". */
export function progressText(done: number, total: number) {
  return `${formatNumber(done)} / ${formatNumber(total)}`
}

/** A filter chip's "done / total", green when all are done. */
export function ChipCount({
  done,
  total,
  pressed,
}: {
  done: number
  total: number
  pressed: boolean
}) {
  return (
    <span
      className={cn(
        "font-normal text-[12px] tabular",
        pressed
          ? "text-accent-foreground/92"
          : done === total && total > 0
            ? "text-(--ok)"
            : "text-muted",
      )}
    >
      {progressText(done, total)}
    </span>
  )
}

/**
 * Why the collection pages have nothing to show, as the other account pages
 * say it: the list failed, there are no snapshots, only a summary is kept or
 * the export failed to read.
 */
export function AccountNotices() {
  const snapshots = useSnapshotStore(s => s.snapshots)
  const loadError = useSnapshotStore(s => s.loadError)
  const emptyBody = useEmptyBody()
  const { snapshot, entry } = useCurrentAccount()
  return (
    <>
      {loadError && !snapshots && (
        <Notice tone="err" title={text.overview.loadFailed} detail={loadError} />
      )}
      {snapshots?.length === 0 && <Notice title={text.overview.emptyTitle} detail={emptyBody} />}
      {snapshot && (!snapshot.hasRaw || entry?.status === "summaryOnly") && (
        <Notice title={text.snapshot.summaryOnly} />
      )}
      {entry?.status === "failed" && (
        <Notice tone="err" title={text.snapshot.loadFailed} detail={entry.message} />
      )}
    </>
  )
}

type InfoProps = {
  /** The trigger's content and its look. */
  trigger: ReactNode
  triggerClassName?: string
  /** An outlined pill beside a page title, rather than a bare ghost button. */
  pill?: boolean
  /** Read out for the trigger where it shows no text, and the dialog's name. */
  label: string
  children: ReactNode
}

/** A button that opens a short explanation under it. */
export function InfoPopover({ trigger, triggerClassName, pill, label, children }: InfoProps) {
  return (
    <Popover>
      <Button
        variant={pill ? "outline" : "ghost"}
        aria-label={label}
        className={cn(pill && "btn-s btn-pill min-w-0 gap-1.5", triggerClassName)}
      >
        {trigger}
      </Button>
      <Popover.Content
        placement="bottom start"
        offset={6}
        className="pop w-[400px] max-w-[calc(100vw-32px)]"
      >
        <Popover.Dialog
          aria-label={label}
          className="pop-pad gap-2 p-4 text-[13px] leading-[1.6] outline-none"
        >
          {children}
        </Popover.Dialog>
      </Popover.Content>
    </Popover>
  )
}
