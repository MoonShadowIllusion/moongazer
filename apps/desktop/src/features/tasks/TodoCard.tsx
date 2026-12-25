// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button } from "@heroui/react"
import { Plus } from "lucide-react"
import { type ReactNode, useId, useState } from "react"
import { CardHeader } from "@/components/CardHeader"
import { CheckboxField } from "@/components/CheckboxField"
import { EmptyLine } from "@/components/EmptyState"
import { Panel } from "@/components/Panel"
import { Segmented } from "@/components/Segmented"
import { TabFrame } from "@/components/TabFrame"
import { Tip } from "@/components/Tip"
import { gameDay, serverZone, type Zone } from "@/domain/gameTime"
import { onTodo, type TaskRow } from "@/domain/tasks"
import { text } from "@/i18n"
import { useTodoPrefs } from "@/stores/todoPrefsStore"
import { CustomTaskDialog, type Editing } from "./CustomTaskDialog"
import { NoticeDialog } from "./NoticeDialog"
import { ShownTasks } from "./ShownTasks"
import { TaskItem } from "./TaskItem"
import { inTab, isShown, TABS, type Tab, tabCounts } from "./taskFilter"
import type { TaskBoard } from "./useTaskBoard"

const t = text.tasks

type Props = {
  board: TaskBoard
  uid: number | null
  now: number
  /** The overview's reminder bell for the to-do. */
  bell: ReactNode
}

/**
 * The tasks to tick off: the events running (the Stygian Onslaught's is on
 * the challenge card), the standing tasks and the player's own, by tab. Done
 * ones fade where they are, unless hidden. Two columns from the default window up.
 */
export function TodoCard({ board, uid, now, bell }: Props) {
  const [prefs, setPrefs] = useTodoPrefs()
  const [tab, setTab] = useState<Tab>("all")
  // Rows done here while done ones are hidden stay till another tab's panel is in or the switch
  // changes, so the tick just pressed keeps the keyboard's focus (and the leaving panel its rows).
  const [stay, setStay] = useState<ReadonlySet<string>>(new Set())
  const [editing, setEditing] = useState<Editing | null>(null)
  const [opened, setOpened] = useState<number | null>(null)
  const openedRows = board.rows.filter(r => r.kind === "event" && r.notice?.id === opened)
  const openedNotice = openedRows.flatMap(r =>
    r.kind === "event" && r.notice ? [r.notice] : [],
  )[0]
  // The dialog saves to the account read, so another account shown closes it.
  const [editingUid, setEditingUid] = useState(uid)
  if (editingUid !== uid) {
    setEditingUid(uid)
    setEditing(null)
    setStay(new Set())
  }
  const { doc, editable, problem } = board
  const shown = board.rows.filter(row => onTodo(row) && isShown(row, prefs))
  const listed = (of: Tab) =>
    shown.filter(row => inTab(row, of) && !(prefs.hideDone && row.done && !stay.has(row.id)))
  const tabs = useId()
  const keep = (row: TaskRow) => setStay(new Set(stay).add(row.id))
  return (
    <Panel aria-label={t.todo} className="min-w-0 flex-[2_1_560px] gap-0 px-4 pt-3 pb-2">
      <CardHeader
        title={t.todo}
        lead={<Tabs idBase={tabs} tab={tab} counts={tabCounts(shown)} onChange={setTab} />}
      >
        <CheckboxField
          size="s"
          checked={prefs.hideDone}
          label={t.hideDone}
          onChange={hideDone => {
            setPrefs({ ...prefs, hideDone })
            setStay(new Set())
          }}
        />
        <ShownTasks
          prefs={prefs}
          onChange={setPrefs}
          custom={doc.custom}
          editable={editable}
          onEdit={task => setEditing({ task, isNew: false })}
        />
        {bell}
        <Tip content={t.newTask} className="flex">
          <Button
            variant="ghost"
            isIconOnly
            aria-label={t.newTask}
            isDisabled={!editable}
            onPress={() => setEditing({ task: newTask(now, serverZone(uid)), isNew: true })}
            className="btn-s min-w-0 flex-none text-muted hover:text-foreground"
          >
            <Plus aria-hidden size={16} />
          </Button>
        </Tip>
      </CardHeader>
      {problem && <p className="pb-2 text-[12px] text-muted">{problem}</p>}
      <TabFrame
        value={tab}
        order={TABS}
        idBase={tabs}
        onShown={() => setStay(rows => (rows.size === 0 ? rows : new Set()))}
        render={of => {
          const rows = listed(of)
          return rows.length === 0 ? (
            <EmptyLine className="px-0">{emptyText(shown, of, prefs.hideDone)}</EmptyLine>
          ) : (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] gap-x-4">
              {rows.map(row => (
                <TaskItem
                  key={row.id}
                  row={row}
                  now={now}
                  editable={editable}
                  onToggle={() => {
                    keep(row)
                    board.toggle(row)
                  }}
                  onToggleJudging={() => {
                    keep(row)
                    board.toggleJudging(row)
                  }}
                  onOpenNotice={
                    row.kind === "event" && row.notice
                      ? () => setOpened(row.notice?.id ?? null)
                      : undefined
                  }
                />
              ))}
            </ul>
          )
        }}
      />
      <CustomTaskDialog editing={editing} zone={serverZone(uid)} onClose={() => setEditing(null)} />
      <NoticeDialog
        notice={openedNotice ?? null}
        rows={openedRows}
        now={now}
        editable={editable}
        onToggle={row => {
          keep(row)
          board.toggle(row)
        }}
        onToggleJudging={row => {
          keep(row)
          board.toggleJudging(row)
        }}
        onClose={() => setOpened(null)}
      />
    </Panel>
  )
}

function newTask(now: number, zone: Zone): Editing["task"] {
  return {
    id: crypto.randomUUID(),
    name: "",
    repeat: "daily",
    days: 1,
    startDay: gameDay(now, zone),
    anchor: "start",
    note: "",
  }
}

/** Why a tab lists nothing: all of it done and hidden, or nothing in it. */
function emptyText(shown: readonly TaskRow[], tab: Tab, hideDone: boolean) {
  if (hideDone && shown.some(row => inTab(row, tab))) return t.allDone
  return tab === "custom" ? t.customEmpty : t.empty
}

type TabsProps = {
  idBase: string
  tab: Tab
  counts: Record<Tab, number>
  onChange: (tab: Tab) => void
}

/** The tabs, each with how many of its tasks are still to do. */
function Tabs({ idBase, tab, counts, onChange }: TabsProps) {
  return (
    <Segmented
      mode="tab"
      idBase={idBase}
      label={t.tabsLabel}
      value={tab}
      options={TABS.map(option => ({
        value: option,
        label: (
          <>
            {t.tabs[option]}
            <span className="tabular ml-1.5 font-normal text-[12px] text-muted">
              {counts[option]}
            </span>
          </>
        ),
      }))}
      onPick={onChange}
    />
  )
}
