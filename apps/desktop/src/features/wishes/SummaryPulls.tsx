// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { AlertDialog, Button } from "@heroui/react"
import { useState } from "react"
import { HEADER_CELL } from "@/components/ColumnHeader"
import { GameIcon } from "@/components/GameIcon"
import { iconTone } from "@/components/RarityChip"
import { bannerOf, type Pull } from "@/domain/wishes"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { formatDate, formatTimeWithSeconds } from "@/lib/format"
import { itemView } from "./items"

const t = text.wishes

type Props = {
  /** The item's pulls, newest first; null while closed. */
  pulls: readonly Pull[] | null
  onClose: () => void
}

/** Every pull of one character or weapon: when, on which banner, and at which pity. */
export function SummaryPulls({ pulls, onClose }: Props) {
  // The last one stays rendered while the dialog fades out.
  const [shown, setShown] = useState(pulls)
  if (pulls && pulls !== shown) setShown(pulls)
  return (
    <AlertDialog isOpen={pulls !== null} onOpenChange={open => open || onClose()}>
      <AlertDialog.Backdrop isDismissable isKeyboardDismissDisabled={false}>
        <AlertDialog.Container>
          <AlertDialog.Dialog className="max-w-[560px]">
            {shown && <Content pulls={shown} />}
            <AlertDialog.Footer>
              <Button slot="close" variant="tertiary">
                {t.full.close}
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </AlertDialog>
  )
}

function Content({ pulls }: { pulls: readonly Pull[] }) {
  const first = pulls[0]
  if (!first) return null
  const { name, icon } = itemView(first.itemId, first.name)
  // Only four- and five-stars have a pity count.
  const columns =
    first.rank >= 4 ? (["time", "banner", "pity"] as const) : (["time", "banner"] as const)
  return (
    <>
      <AlertDialog.Header>
        <div className="flex items-center gap-3">
          <GameIcon
            icon={icon}
            label={name}
            className={cn("size-11 rounded-[8px] text-[13px]", iconTone(first.rank))}
          />
          <div className="flex min-w-0 flex-col">
            <AlertDialog.Heading>{name}</AlertDialog.Heading>
            <span className="text-[12px] text-muted tabular">{t.summary.total(pulls.length)}</span>
          </div>
        </div>
      </AlertDialog.Header>
      <AlertDialog.Body>
        <div className="max-h-[min(470px,50vh)] overflow-y-auto rounded-[12px] border border-(--separator)">
          <table className="w-full border-collapse text-[13px] tabular">
            <thead>
              <tr>
                {columns.map(column => (
                  <th
                    key={column}
                    scope="col"
                    className={cn(HEADER_CELL, "sticky top-0 z-1 bg-overlay")}
                  >
                    {t.full.columns[column]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pulls.map(pull => (
                <tr key={pull.id} className="border-(--separator) border-t">
                  <td className="whitespace-nowrap px-3 py-1.5 text-muted">
                    {formatDate(pull.time)} {formatTimeWithSeconds(pull.time)}
                  </td>
                  <td className="px-3 py-1.5">{bannerOf(pull)?.name || t.pools[pull.pool]}</td>
                  {pull.rank >= 4 && (
                    <td className="whitespace-nowrap px-3 py-1.5">{t.summary.pity(pull.pity)}</td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </AlertDialog.Body>
    </>
  )
}
