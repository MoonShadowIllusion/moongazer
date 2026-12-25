// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { AlertDialog, Button } from "@heroui/react"
import { useEffect, useState } from "react"
import { Notice } from "@/components/Notice"
import type { Artifact } from "@/domain/good"
import { starsLost } from "@/domain/ingame"
import { lookup } from "@/domain/names"
import { text } from "@/i18n"
import { onIngameDone, onIngameFinished } from "@/lib/backend/ingame"
import { readStored, writeStored } from "@/lib/storage"
import { useCurrentAccount } from "@/stores/accountStore"
import { useElevationStore } from "@/stores/elevationStore"
import { useIngameStore } from "@/stores/ingameStore"

const t = text.ingame.lock
const tl = text.ingame.locate
const ts = text.ingame.star
/** Written once the user has gone on past the risk, which then is not shown again. */
export const TOLD_KEY = "moongazer:ingame:toldRisk"

/** A piece's set and slot, to name it to the user. */
function pieceName(piece: Artifact) {
  return `${lookup("artifactSets", piece.setKey).name} · ${text.game.slots[piece.slotKey]}`
}

/** The name of the piece `guid`. */
function usePieceName(guid: string | null) {
  const { account } = useCurrentAccount()
  if (guid === null) return null
  const piece = account?.artifacts.find(artifact => artifact.guid === guid)
  return piece ? pieceName(piece) : null
}

/** Asks before a job, the first time with its risk; then shows its progress and how it ended. */
export function IngameDialog() {
  const asked = useIngameStore(s => s.asked)
  const running = useIngameStore(s => s.running)
  const done = useIngameStore(s => s.done)
  const finished = useIngameStore(s => s.finished)
  const startError = useIngameStore(s => s.startError)
  const elevation = useElevationStore(s => s.status)
  const elevationBusy = useElevationStore(s => s.busy)
  const elevationError = useElevationStore(s => s.error)
  const changed = usePieceName(finished?.changed ?? null)
  const { account } = useCurrentAccount()
  const star = asked?.targets[0]?.star
  const named = usePieceName(asked?.targets.length === 1 ? (asked.targets[0]?.guid ?? null) : null)
  const [told, setTold] = useState(() => readStored(TOLD_KEY) !== null)
  useEffect(() => {
    const done = onIngameDone(() => useIngameStore.getState().noteDone())
    const finished = onIngameFinished(result => useIngameStore.getState().noteFinished(result))
    return () => {
      void done.then(stop => stop())
      void finished.then(stop => stop())
    }
  }, [])
  if (!asked) return null
  const total = asked.targets.length
  const starred = starsLost(account?.artifacts ?? [], asked.targets)
  const locate = asked.locate === true
  const elevated = elevation?.elevated === true
  const store = useIngameStore.getState()
  const starText =
    star === undefined
      ? null
      : star
        ? {
            title: ts.addTitle,
            button: ts.add,
            note: ts.addNote,
            check: ts.addCheck,
            done: ts.added,
          }
        : {
            title: ts.removeTitle,
            button: ts.remove,
            note: ts.removeNote,
            check: ts.removeCheck,
            done: ts.removed,
          }
  const one = starText ?? (locate ? tl : null)
  let outcome: { tone: "ok" | "err"; title: string; detail?: string } | null = null
  if (finished) {
    outcome =
      finished.failure === null
        ? { tone: "ok", title: one ? one.done : t.doneAll(total) }
        : {
            tone: "err",
            title: t.failures[finished.failure] ?? finished.failure,
            detail: one ? undefined : t.partial(done, total),
          }
  } else if (startError) {
    const known = t.startErrors[startError.kind]
    outcome = {
      tone: "err",
      title: known ?? text.withReason(t.startFailed, startError.message),
    }
  }
  return (
    <AlertDialog
      isOpen
      onOpenChange={next => {
        if (!next) store.close()
      }}
    >
      <AlertDialog.Backdrop isKeyboardDismissDisabled={running}>
        <AlertDialog.Container>
          <AlertDialog.Dialog aria-busy={running || undefined}>
            <AlertDialog.Header>
              <AlertDialog.Icon status="warning" />
              <AlertDialog.Heading>
                {one
                  ? named
                    ? one.title(named)
                    : one.button
                  : named
                    ? t.titleOne(asked.lock, named)
                    : t.title(asked.lock, total)}
              </AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body className="flex flex-col gap-3 text-[13px]">
              {running ? (
                <div className="flex flex-col gap-1">
                  <span className="tabular">{locate ? tl.running : t.running(done, total)}</span>
                  <span className="text-muted">{t.runningHint}</span>
                </div>
              ) : outcome ? (
                <>
                  <Notice tone={outcome.tone} title={outcome.title} detail={outcome.detail} />
                  {finished?.unsure && (
                    <Notice
                      tone="warn"
                      detail={
                        changed
                          ? (starText && finished.changed === asked.targets[0]?.guid
                              ? ts.changed
                              : finished.star
                                ? t.changedStar
                                : t.changed)(changed)
                          : t.changedUnknown
                      }
                    />
                  )}
                </>
              ) : (
                <div className="flex flex-col gap-2">
                  {!told && (
                    <div className="mb-2">
                      <Notice tone="warn" detail={t.risk} />
                    </div>
                  )}
                  {starred.length > 0 && (
                    <p className="max-h-32 overflow-y-auto text-(--warn)">
                      {t.starsLost(starred.length, starred.map(pieceName).join(t.separator))}
                    </p>
                  )}
                  <span>{t.before}</span>
                  <ol className="list-decimal space-y-1 pl-4 text-muted">
                    {t.steps.map(step => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                  {locate && <p className="text-muted">{tl.check}</p>}
                  {starText && (
                    <>
                      <p className="text-muted">{starText.note}</p>
                      <p className="text-muted">{starText.check}</p>
                    </>
                  )}
                  {!elevated && <p className="text-(--warn)">{t.needElevation}</p>}
                  {!elevated && elevationError?.on === null && (
                    <p className="select-text text-(--err)">
                      {elevationError.kind === "declined"
                        ? text.ingame.settings.restartDeclined
                        : text.withReason(
                            text.ingame.settings.restartFailed,
                            elevationError.message,
                          )}
                    </p>
                  )}
                </div>
              )}
            </AlertDialog.Body>
            <AlertDialog.Footer>
              {running ? (
                <Button variant="danger" onPress={() => void store.stop()}>
                  {t.stop}
                </Button>
              ) : outcome ? (
                <Button variant="primary" onPress={store.close}>
                  {t.close}
                </Button>
              ) : (
                <>
                  <Button variant="tertiary" onPress={store.close}>
                    {t.cancel}
                  </Button>
                  <Button
                    variant="primary"
                    isDisabled={!elevated && (elevationBusy || elevation?.available === false)}
                    onPress={() => {
                      if (!told) {
                        writeStored(TOLD_KEY, "yes")
                        setTold(true)
                      }
                      if (elevated) void store.start()
                      else void useElevationStore.getState().restart()
                    }}
                  >
                    {!told ? t.acknowledge : elevated ? t.start : t.restart}
                  </Button>
                </>
              )}
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </AlertDialog>
  )
}
