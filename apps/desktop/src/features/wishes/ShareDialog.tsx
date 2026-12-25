// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { AlertDialog, Button, toast } from "@heroui/react"
import { Check, CircleCheck, Copy, Share2 } from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"
import { CheckboxField } from "@/components/CheckboxField"
import { notice } from "@/components/noticeToast"
import { Segmented } from "@/components/Segmented"
import { Switch } from "@/components/Switch"
import { ViewToggle } from "@/components/ViewToggle"
import type { UgcRecord } from "@/domain/ugcWishes"
import type { WishRecord } from "@/domain/wishes"
import { text } from "@/i18n"
import { toBackendError } from "@/lib/backend"
import { revealFile, saveShareImage } from "@/lib/backend/wishes"
import { cn } from "@/lib/cn"
import { formatDate } from "@/lib/format"
import { useDragScroll } from "@/lib/useDragScroll"
import { useAccountStore } from "@/stores/accountStore"
import { looksOf, useAppearanceStore } from "@/stores/appearanceStore"
import { type CardView, usePoolCardStore } from "@/stores/poolCardStore"
import { useWishStore } from "@/stores/wishStore"
import { CARD_VIEWS } from "./PoolCard"
import { type CardKey, recordedCards } from "./poolCards"
import { drawShare, loadShareImages, type ShareImages } from "./shareImage"
import { RECENT } from "./shareList"

const t = text.wishes.share

const COPIED_MS = 1500

let savedToast: string | undefined

/** Closes the last save's toast, as the dialog opens again (it would cover the save button) and before the next one. */
function closeSavedToast() {
  if (savedToast) toast.close(savedToast)
  savedToast = undefined
}

type Records = {
  uid: number
  records: readonly WishRecord[]
  ugc: readonly UgcRecord[]
}
type Props = Records & { open: boolean; onClose: () => void }

/** The page's button that opens the dialog. */
export function ShareButton(props: Records) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        variant="tertiary"
        aria-label={t.button}
        onPress={() => setOpen(true)}
        className="gap-1.5 max-[620px]:w-9 max-[620px]:min-w-0 max-[620px]:px-0"
      >
        <Share2 aria-hidden size={16} />
        <span className="max-[620px]:hidden">{t.button}</span>
      </Button>
      <ShareDialog {...props} open={open} onClose={() => setOpen(false)} />
    </>
  )
}

/** Makes a picture of the pools picked and saves it; every opening starts from the pools the page shows. */
function ShareDialog({ open, uid, records, ugc, onClose }: Props) {
  return (
    <AlertDialog
      isOpen={open}
      onOpenChange={next => {
        if (!next) onClose()
      }}
    >
      <AlertDialog.Backdrop isDismissable isKeyboardDismissDisabled={false}>
        <AlertDialog.Container>
          <AlertDialog.Dialog className="w-[960px] max-w-full">
            <AlertDialog.Header>
              <AlertDialog.Heading>{t.title}</AlertDialog.Heading>
            </AlertDialog.Header>
            <ShareForm uid={uid} records={records} ugc={ugc} onClose={onClose} />
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </AlertDialog>
  )
}

function ShareForm({ uid, records, ugc, onClose }: Omit<Props, "open">) {
  const cards = useMemo(() => recordedCards(records, ugc), [records, ugc])
  const [picked, setPicked] = useState<ReadonlySet<CardKey>>(() => {
    const { hideNovice } = useWishStore.getState()
    return new Set(cards.flatMap(card => (hideNovice && card.novice ? [] : [card.key])))
  })
  // Only a nickname that was read, not the stand-in the account list numbers the others with.
  const nickname = useAccountStore(s => {
    const group = s.accounts.find(g => g.uid === uid)
    return group && s.names[group.token]
  })
  const [showName, setShowName] = useState(true)
  const [showUid, setShowUid] = useState(false)
  const [logo, setLogo] = useState(true)
  const [recent, setRecent] = useState(true)
  const pageViews = usePoolCardStore(s => s.views)
  const [views, setViews] = useState<Record<string, CardView>>(pageViews)
  const [theme, setTheme] = useState(() => looksOf(useAppearanceStore.getState().theme))
  const [images, setImages] = useState<ShareImages | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const { handlers, dragging } = useDragScroll<HTMLDivElement>()
  const shown = useMemo(
    () =>
      cards
        .filter(card => picked.has(card.key))
        .map(card => ({ card, view: views[card.key] ?? "list" })),
    [cards, picked, views],
  )
  useEffect(() => {
    let gone = false
    void loadShareImages(cards).then(loaded => {
      if (!gone) setImages(loaded)
    })
    return () => {
      gone = true
    }
  }, [cards])
  useEffect(closeSavedToast, [])
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), COPIED_MS)
    return () => clearTimeout(timer)
  }, [copied])
  const ready = images !== null && shown.length > 0
  useEffect(() => {
    if (!canvas.current || !images || shown.length === 0) return
    const options = {
      theme,
      nickname: showName ? nickname : undefined,
      // In full even where UIDs are masked: it was asked for here.
      uid: showUid ? uid : undefined,
      logo,
      recent,
    }
    const { width } = drawShare(canvas.current, shown, options, images)
    canvas.current.style.width = `${width}px`
    // A wide picture scrolls sideways rather than shrink past reading.
    canvas.current.style.minWidth = `${width / 2}px`
  }, [shown, theme, showName, nickname, showUid, uid, logo, recent, images])
  const switches = [
    ...(nickname ? [{ label: t.nickname, on: showName, set: setShowName }] : []),
    { label: t.uid, on: showUid, set: setShowUid },
    { label: t.logo, on: logo, set: setLogo },
    { label: t.recent(RECENT), on: recent, set: setRecent },
  ]

  const save = async () => {
    if (!canvas.current) return
    setBusy(true)
    setError(null)
    try {
      const date = formatDate(Date.now()).replaceAll("-", "")
      const path = await saveShareImage(
        await base64Of(await pngOf(canvas.current)),
        t.fileName(date),
      )
      if (path === null) return
      closeSavedToast()
      savedToast = notice(CircleCheck, "success", t.saved, path.split(/[\\/]/).at(-1) ?? path, [
        {
          label: text.wishes.notice.reveal,
          onPress: () => void revealFile(path).catch(() => {}),
        },
      ])
      onClose()
    } catch (e) {
      setError(text.withReason(t.failed, toBackendError(e).message))
    } finally {
      setBusy(false)
    }
  }

  const copy = async () => {
    if (!canvas.current || busy) return
    setBusy(true)
    setError(null)
    try {
      // The promise, not its result: a long picture could outlast the press the browser asks for.
      const item = new ClipboardItem({ "image/png": pngOf(canvas.current) })
      await navigator.clipboard.write([item])
      setCopied(true)
    } catch (e) {
      setError(text.withReason(t.copyFailed, toBackendError(e).message))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <AlertDialog.Body className="flex gap-4 text-[13px] max-[760px]:flex-col">
        <div
          {...handlers}
          className={cn(
            "flex h-[min(560px,60vh)] min-w-0 flex-1 select-none overflow-auto rounded-[12px] border border-(--separator) bg-surface-secondary p-3 [scrollbar-width:thin]",
            ready && (dragging ? "cursor-grabbing" : "cursor-grab"),
          )}
        >
          {ready ? (
            <canvas
              ref={canvas}
              role="img"
              aria-label={t.preview}
              className="m-auto block h-auto max-w-full rounded-[8px]"
            />
          ) : (
            <p role="status" className="m-auto text-muted">
              {shown.length === 0 ? t.none : t.loading}
            </p>
          )}
        </div>
        <div className="flex w-[310px] flex-none flex-col gap-2 max-[760px]:w-full">
          <span className="text-[11px] text-muted">{t.pools}</span>
          {cards.map(card => (
            <div key={card.key} className="flex items-center gap-2 *:first:flex-1">
              <CheckboxField
                checked={picked.has(card.key)}
                label={card.name}
                onChange={on => {
                  setPicked(before => {
                    const next = new Set(before)
                    if (on) next.add(card.key)
                    else next.delete(card.key)
                    return next
                  })
                }}
              />
              <ViewToggle
                label={text.wishes.card.viewLabel(card.name)}
                value={views[card.key] ?? "list"}
                options={CARD_VIEWS}
                onChange={view => setViews(before => ({ ...before, [card.key]: view }))}
              />
            </div>
          ))}
          <span aria-hidden className="my-1 h-px flex-none bg-(--separator)" />
          {switches.map(({ label, on, set }) => (
            <div key={label} className="flex items-center gap-3">
              <span className="min-w-0 flex-1">{label}</span>
              <Switch checked={on} label={label} onChange={set} />
            </div>
          ))}
          <div className="flex items-center gap-3">
            <span className="min-w-0 flex-1">{t.theme}</span>
            <Segmented
              label={t.theme}
              value={theme}
              onPick={setTheme}
              options={[
                { value: "light", label: t.light },
                { value: "dark", label: t.dark },
              ]}
            />
          </div>
          {error && (
            <p role="alert" className="wrap-anywhere text-(--err)">
              {error}
            </p>
          )}
        </div>
      </AlertDialog.Body>
      <AlertDialog.Footer>
        <Button slot="close" variant="tertiary">
          {t.cancel}
        </Button>
        {/* Not disabled while busy: that would drop the focus out of the dialog, and Esc with it. */}
        <Button variant="outline" isDisabled={!ready} onPress={() => void copy()}>
          <span className="mg-swap size-[15px]">
            <Copy aria-hidden className={cn("size-full", !copied && "is-shown")} />
            <Check aria-hidden className={cn("size-full text-(--ok)", copied && "is-shown")} />
          </span>
          {t.copy}
        </Button>
        <span aria-live="polite" className="sr-only">
          {copied ? t.copied : ""}
        </span>
        <Button isDisabled={!ready || busy} onPress={() => void save()}>
          {t.save}
        </Button>
      </AlertDialog.Footer>
    </>
  )
}

/** The canvas as a PNG. */
async function pngOf(canvas: HTMLCanvasElement) {
  const blob = await new Promise<Blob | null>(resolve => {
    canvas.toBlob(resolve, "image/png")
  })
  if (!blob) throw new Error(t.notDrawn)
  return blob
}

function base64Of(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).replace(/^[^,]*,/, ""))
    reader.onerror = () => reject(reader.error ?? new Error(t.notDrawn))
    reader.readAsDataURL(blob)
  })
}
