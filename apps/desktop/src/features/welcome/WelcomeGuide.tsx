// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { AlertDialog, Button } from "@heroui/react"
import { RefreshCw } from "lucide-react"
import { useEffect, useState } from "react"
import { AnimatedLogo } from "@/components/brand/AnimatedLogo"
import { StatusDot } from "@/components/StatusDot"
import { TabFrame } from "@/components/TabFrame"
import { ImportButton } from "@/features/overview/ImportButton"
import {
  AutoStartRow,
  CloseWindowRow,
  IconPrefetchRow,
  LanguageRow,
  NotifyRow,
  StartupRows,
  WishAutoReadRow,
} from "@/features/settings/rows"
import { UpdateRouteRow } from "@/features/settings/updateRows"
import { useSyncSide } from "@/features/sync/SyncCard"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { WINDOWS } from "@/lib/platform"
import { useCaptureStore } from "@/stores/captureStore"
import { useSnapshotStore } from "@/stores/snapshotStore"
import { useWelcomeStore, welcomeSeen } from "@/stores/welcomeStore"

const t = text.welcome
const STEPS = [Welcome, General, Sync, Wishes, Done]
/** The steps as the tab frame keys them. */
const KEYS = STEPS.map((_, i) => String(i))

/**
 * On the first run, once the snapshot list is read and empty, a few steps
 * through the settings that matter first; About opens it again. Each setting
 * takes effect as it changes, the settings page's own rows, so skipping keeps
 * the defaults. Skip, Esc and the last step's button all count as seen.
 */
export function WelcomeGuide() {
  const open = useWelcomeStore(s => s.open)
  const snapshots = useSnapshotStore(s => s.snapshots)
  const [step, setStep] = useState(0)
  // Each opening starts at the first step, in a frame of its own, so the last one seen never leaves first.
  const [wasOpen, setWasOpen] = useState(open)
  const [opening, setOpening] = useState(0)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setStep(0)
      setOpening(opening + 1)
    }
  }
  useEffect(() => {
    if (snapshots?.length === 0 && !welcomeSeen()) useWelcomeStore.getState().show()
  }, [snapshots])

  const finish = () => useWelcomeStore.getState().finish()
  const last = step === STEPS.length - 1
  return (
    <AlertDialog
      isOpen={open}
      onOpenChange={next => {
        if (!next) finish()
      }}
    >
      <AlertDialog.Backdrop isKeyboardDismissDisabled={false}>
        <AlertDialog.Container>
          <AlertDialog.Dialog aria-label={t.label} className="w-[580px] max-w-[calc(100vw-32px)]">
            <AlertDialog.Header className="flex-col items-start gap-2">
              <Dots step={step} />
              <AlertDialog.Heading>{step === 0 ? t.title : t.steps[step]}</AlertDialog.Heading>
            </AlertDialog.Header>
            {/* Clipped sideways, so a step sliding in shows no scroll bar. */}
            <AlertDialog.Body className="h-[440px] max-h-[calc(100vh-220px)] flex-none overflow-x-clip overflow-y-auto">
              <TabFrame
                key={opening}
                value={String(step)}
                order={KEYS}
                panelClassName="flex flex-col"
                render={key => {
                  const Step = STEPS[Number(key)] ?? Welcome
                  return <Step />
                }}
              />
            </AlertDialog.Body>
            <AlertDialog.Footer>
              {!last && (
                <Button variant="tertiary" onPress={finish}>
                  {t.skip}
                </Button>
              )}
              {step > 0 && (
                <Button variant="tertiary" onPress={() => setStep(step - 1)}>
                  {t.back}
                </Button>
              )}
              <Button
                key={step}
                autoFocus
                variant="primary"
                onPress={() => (last ? finish() : setStep(step + 1))}
              >
                {last ? t.finish : t.next}
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </AlertDialog>
  )
}

function Dots({ step }: { step: number }) {
  return (
    <div role="img" aria-label={t.progress(step + 1, STEPS.length)} className="flex gap-1">
      {STEPS.map((_, i) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: the steps never move.
          key={i}
          className={cn(
            "welcome-dot h-1.5 w-4 rounded-full",
            i === step ? "bg-accent" : "scale-x-[0.375] bg-default",
          )}
        />
      ))}
    </div>
  )
}

function Lead({ children }: { children: string }) {
  return <p className="pb-3 text-[13px] text-muted leading-[1.7]">{children}</p>
}

function Welcome() {
  return (
    <>
      <AnimatedLogo className="mx-auto mt-2 mb-6 size-28 flex-none" />
      <Lead>{t.intro}</Lead>
      <LanguageRow />
    </>
  )
}

function General() {
  return (
    <>
      {WINDOWS && <StartupRows />}
      <CloseWindowRow />
      <NotifyRow />
      <IconPrefetchRow />
      {WINDOWS && <UpdateRouteRow />}
    </>
  )
}

function Sync() {
  const phase = useCaptureStore(s => s.status?.phase ?? null)
  const busy = useCaptureStore(s => s.busy)
  const { side } = useSyncSide(null)
  // This step has the auto start switch, so the question after the first start is not asked.
  useEffect(() => {
    useCaptureStore.getState().skipAutoStartQuestion()
  }, [])
  return (
    <>
      <Lead>{t.sync.body}</Lead>
      <div className="flex min-h-[52px] items-center gap-3 pb-3">
        {phase === "off" || phase === null ? (
          <>
            <Button
              variant="primary"
              isDisabled={phase === null || busy}
              onPress={() => void useCaptureStore.getState().start()}
              className="flex-none gap-2 px-3 font-normal text-[13px]"
            >
              <RefreshCw aria-hidden className="m-0 size-4" />
              {t.sync.start}
            </Button>
            <span className="text-[12px] text-muted">{t.sync.later}</span>
          </>
        ) : (
          side && (
            <div className="flex min-w-0 flex-col gap-0.5">
              <StatusDot tone={side.tone} halo className="font-normal text-sm">
                {side.label}
              </StatusDot>
              <span className="text-[12px] text-muted">{side.line}</span>
            </div>
          )
        )}
      </div>
      <AutoStartRow />
    </>
  )
}

function Wishes() {
  const syncOff = useCaptureStore(s => (s.status?.phase ?? "off") === "off")
  return (
    <>
      <Lead>{t.wishes.body}</Lead>
      <WishAutoReadRow />
      {syncOff && <p className="pt-1 text-[12px] text-muted">{t.wishes.needsSync}</p>}
    </>
  )
}

function Done() {
  const finish = () => useWelcomeStore.getState().finish()
  return (
    <>
      <ul className="flex list-disc flex-col gap-2 pb-4 pl-5 text-[13px] leading-[1.7]">
        {t.done.tips.map(tip => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>
      <div>
        <ImportButton label={text.home.importFile} quiet onChosen={finish} />
      </div>
    </>
  )
}
