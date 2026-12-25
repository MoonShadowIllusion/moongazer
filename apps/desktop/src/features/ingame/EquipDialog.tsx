// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { AlertDialog, Button } from "@heroui/react"
import { useEffect, useState } from "react"
import { Notice } from "@/components/Notice"
import { wielderKey } from "@/domain/builds"
import type { EquipJob } from "@/domain/ingameEquip"
import { characterData, lookup } from "@/domain/names"
import { text } from "@/i18n"
import { onEquipDone, onEquipFinished } from "@/lib/backend/ingame"
import { readStored, writeStored } from "@/lib/storage"
import { useCurrentAccount } from "@/stores/accountStore"
import { useElevationStore } from "@/stores/elevationStore"
import { useEquipStore } from "@/stores/equipStore"
import { TOLD_KEY } from "./IngameDialog"

const t = text.ingame.equip
const shared = text.ingame.lock

/** The piece or weapon `guid`, to name it to the user. */
function useGearName(guid: string | null) {
  const { account } = useCurrentAccount()
  if (guid === null || !account) return null
  const piece = account.artifacts.find(artifact => artifact.guid === guid)
  if (piece)
    return `${lookup("artifactSets", piece.setKey).name} · ${text.game.slots[piece.slotKey]}`
  const weapon = account.weapons.find(each => each.guid === guid)
  return weapon ? lookup("weapons", weapon.key).name : null
}

/** An estimate from runs in the game: some 10 s to find a character, 8 s a piece. */
function minutes(jobs: readonly EquipJob[], pieces: number) {
  return Math.max(1, Math.round((jobs.length * 10 + pieces * 8) / 60))
}

/** The job at work once `done` pieces are on, counting from 0. */
function at(jobs: readonly EquipJob[], done: number) {
  let left = done
  let index = 0
  while (index < jobs.length - 1 && left >= (jobs[index]?.pieces.length ?? 0)) {
    left -= jobs[index]?.pieces.length ?? 0
    index += 1
  }
  return index
}

/** Asks before putting characters' artifacts on in the game; then its progress and end. */
export function EquipDialog() {
  const asked = useEquipStore(s => s.asked)
  const running = useEquipStore(s => s.running)
  const done = useEquipStore(s => s.done)
  const finished = useEquipStore(s => s.finished)
  const startError = useEquipStore(s => s.startError)
  const elevation = useElevationStore(s => s.status)
  const elevationBusy = useElevationStore(s => s.busy)
  const elevationError = useElevationStore(s => s.error)
  const changed = useGearName(finished?.changed ?? null)
  const [told, setTold] = useState(() => readStored(TOLD_KEY) !== null)
  useEffect(() => {
    const done = onEquipDone(() => useEquipStore.getState().noteDone())
    const finished = onEquipFinished(result => useEquipStore.getState().noteFinished(result))
    return () => {
      void done.then(stop => stop())
      void finished.then(stop => stop())
    }
  }, [])
  const first = asked?.[0]
  if (!asked || !first) return null
  const total = asked.reduce((sum, job) => sum + job.pieces.length, 0)
  const many = asked.length > 1
  const names = asked.map(job => characterData(job.key).name)
  const batch = new Set(asked.map(job => wielderKey(job.key)))
  const from = [...new Set(asked.flatMap(job => job.from))].filter(key => !batch.has(key))
  const now = at(asked, done)
  const elevated = elevation?.elevated === true
  const store = useEquipStore.getState()
  let outcome: { tone: "ok" | "err"; title: string; detail?: string } | null = null
  if (finished) {
    outcome =
      finished.failure === null
        ? { tone: "ok", title: t.doneAll(total) }
        : {
            tone: "err",
            title: t.failures[finished.failure] ?? finished.failure,
            detail: many
              ? `${t.partial(done, total)}${t.stoppedAt(names[now] ?? "")}`
              : t.partial(done, total),
          }
  } else if (startError) {
    const known = shared.startErrors[startError.kind]
    outcome = {
      tone: "err",
      title: known ?? text.withReason(shared.startFailed, startError.message),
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
                {many ? t.titleMany(asked.length, total) : t.title(names[0] ?? "", total)}
              </AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body className="flex flex-col gap-3 text-[13px]">
              {running ? (
                <div className="flex flex-col gap-1">
                  <span className="tabular">{t.running(done, total)}</span>
                  {many && (
                    <span className="tabular">
                      {t.now(names[now] ?? "", now + 1, asked.length)}
                    </span>
                  )}
                  <span className="text-muted">{shared.runningHint}</span>
                </div>
              ) : outcome ? (
                <>
                  <Notice tone={outcome.tone} title={outcome.title} detail={outcome.detail} />
                  {finished?.unsure && (
                    <Notice
                      tone="warn"
                      detail={
                        changed
                          ? (finished.star ? shared.changedStar : shared.changed)(changed)
                          : t.changedUnknown
                      }
                    />
                  )}
                </>
              ) : (
                <div className="flex flex-col gap-2">
                  {!told && (
                    <div className="mb-2">
                      <Notice tone="warn" detail={shared.risk} />
                    </div>
                  )}
                  {many && (
                    <>
                      <p>{t.order(names.join(t.separator))}</p>
                      <p>{t.estimate(minutes(asked, total))}</p>
                    </>
                  )}
                  {from.length > 0 && (
                    <p>{t.from(from.map(key => characterData(key).name).join(t.separator))}</p>
                  )}
                  <span>{shared.before}</span>
                  <ol className="list-decimal space-y-1 pl-4 text-muted">
                    {t.steps.map(step => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                  {!elevated && <p className="text-(--warn)">{shared.needElevation}</p>}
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
                  {shared.stop}
                </Button>
              ) : outcome ? (
                <Button variant="primary" onPress={store.close}>
                  {shared.close}
                </Button>
              ) : (
                <>
                  <Button variant="tertiary" onPress={store.close}>
                    {shared.cancel}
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
                    {!told ? shared.acknowledge : elevated ? shared.start : shared.restart}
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
