// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import iconUrl from "@logo/icon.svg?url"
import {
  Backpack,
  ClipboardList,
  Gem,
  House,
  Info,
  LayoutDashboard,
  Library,
  Map as MapIcon,
  Settings,
  Shirt,
  Sparkles,
  Sword,
  Users,
} from "lucide-react"
import {
  Activity,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import { RollReset } from "@/components/RollingNumber"
import { Tag } from "@/components/Tag"
import { GameLaunchButton } from "@/features/launcher/GameLaunchButton"
import { TeyvatMapPane } from "@/features/map/TeyvatMapPane"
import { MessageCenter } from "@/features/messages/MessageCenter"
import { SyncShade } from "@/features/sync/SyncCard"
import { StaleDot } from "@/features/wishes/StaleWishes"
import { text } from "@/i18n"
import { setWindowTitle } from "@/lib/backend"
import { cn } from "@/lib/cn"
import { motionAllowed } from "@/lib/motion"
import { WINDOWS } from "@/lib/platform"
import { navigate, type PageKey, usePage } from "@/lib/route"
import { useAccountStore } from "@/stores/accountStore"
import { useUpdateStore } from "@/stores/updateStore"
import { MENU, type MenuItem, OBSERVATORY_SITE, PAGES } from "./route"
import { SidePanel } from "./SidePanel"

const NAV_ICONS = {
  home: House,
  overview: LayoutDashboard,
  characters: Users,
  weapons: Sword,
  artifacts: Gem,
  materials: Backpack,
  collection: Library,
  wishes: Sparkles,
  planner: ClipboardList,
  gear: Shirt,
  observatory: MapIcon,
  settings: Settings,
  about: Info,
} as const

/** How many pages stay mounted: the current one and the last ones visited. */
const KEEP_PAGES = 3

/** How long the outgoing page stays on screen: its transition in index.css. */
const LEAVE_MS = 420

type Props = { pages: Record<PageKey, ReactNode> }

function pageIndex(page: PageKey) {
  return MENU.findIndex(p => p.key === page)
}

/**
 * Title bar on top, side menu on the left and the page on the right. The last
 * few pages visited stay mounted and are only hidden, so forms, progress and
 * scroll positions survive switching back; older ones are unmounted to free
 * their memory. A hidden page is frozen: its effects stop, so neither new data
 * nor its clocks redraw it, and it catches up when shown again.
 */
export function AppShell({ pages }: Props) {
  const page = usePage()
  const index = pageIndex(page)
  // Mounted during render, not in an effect, so a first visit shows in the
  // same frame as the switch.
  // Most recent last. The outgoing page is the one before the current, so it
  // stays mounted while it fades out.
  const [mounted, setMounted] = useState<PageKey[]>(() => [page])
  if (mounted.at(-1) !== page) {
    setMounted([...mounted.filter(k => k !== page), page].slice(-KEEP_PAGES))
  }
  // The incoming page rises when the user moves down the menu, sinks when up.
  // The outgoing one stays on screen behind it while it drops back. When the
  // user goes back before it is gone, the two keep their order: swapping them
  // while both are half transparent made the view jump.
  const [entered, setEntered] = useState({ page, up: true })
  const [leaving, setLeaving] = useState<PageKey | null>(null)
  const [front, setFront] = useState(page)
  // The page the map was opened from. Going to another page closes it, and
  // coming back later does not reopen it.
  const [mapPage, setMapPage] = useState<PageKey | null>(null)
  const mapOpen = mapPage === page
  const closeMap = useCallback(() => setMapPage(null), [])
  if (entered.page !== page) {
    setEntered({ page, up: index > pageIndex(entered.page) })
    setLeaving(motionAllowed() ? entered.page : null)
    if (page !== leaving) setFront(page)
  }
  // Numbers show another account's or snapshot's values at once rather than rolling to them.
  const rollReset = useAccountStore(s => `${s.shownAccount}:${s.shownSelected}`)
  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(() => setLeaving(null), LEAVE_MS)
    return () => clearTimeout(timer)
  }, [leaving])
  useEffect(() => {
    setMapPage(open => (open === page ? open : null))
  }, [page])

  function select(item: MenuItem) {
    if (item.key === "observatory") {
      setMapPage(page)
      return
    }
    setMapPage(null)
    navigate(item.key)
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        {/* Scrolls in a window too short for it, rather than squeezing the panel at the bottom. */}
        <nav
          aria-label={text.nav.label}
          className="glass flex w-44 flex-none flex-col overflow-y-auto border-border border-r bg-surface px-2 py-3 [--glass-shadow:none]"
        >
          <SideMenu active={mapOpen ? "observatory" : page} onSelect={select} />
          <span className="min-h-4 flex-1" />
          <SidePanel />
          {WINDOWS && <GameLaunchButton />}
        </nav>
        {/* Each page scrolls on its own and main clips, so a page sliding in
            never makes main overflow and flash a scrollbar. */}
        <main
          className={cn(
            "relative min-h-0 min-w-0 flex-1 overflow-clip",
            entered.up ? "[--page-shift:12px]" : "[--page-shift:-12px]",
          )}
        >
          <RollReset value={rollReset}>
            {PAGES.map(p =>
              mounted.includes(p.key) ? (
                <section
                  key={p.key}
                  data-page={p.key}
                  data-leaving={p.key === leaving || undefined}
                  hidden={mapOpen || (p.key !== page && p.key !== leaving)}
                  inert={mapOpen || p.key === leaving}
                  className={cn(
                    "h-full min-h-0 overflow-auto [scrollbar-gutter:stable]",
                    p.key === leaving ? "absolute inset-0" : "relative",
                    p.key === front ? "z-2" : "z-1",
                  )}
                >
                  <Activity
                    mode={!mapOpen && (p.key === page || p.key === leaving) ? "visible" : "hidden"}
                  >
                    {pages[p.key]}
                  </Activity>
                </section>
              ) : null,
            )}
          </RollReset>
          <SyncShade />
          {mapOpen && <TeyvatMapPane site={OBSERVATORY_SITE} onClose={closeMap} />}
        </main>
      </div>
    </div>
  )
}

/** The menu items, with one highlight that slides to the current page or map. */
function SideMenu({
  active,
  onSelect,
}: {
  active: MenuItem["key"]
  onSelect: (item: MenuItem) => void
}) {
  const items = useRef(new Map<MenuItem["key"], HTMLButtonElement>())
  // Measured, since group labels and dividers make the rows uneven. Before
  // paint, so the highlight never shows at the old place. Offsets are from
  // this menu's own box.
  const [highlight, setHighlight] = useState<{ top: number; height: number } | null>(null)
  useLayoutEffect(() => {
    const item = items.current.get(active)
    if (!item) return
    const measure = () => setHighlight({ top: item.offsetTop, height: item.offsetHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(item)
    return () => observer.disconnect()
  }, [active])

  return (
    <div className="relative flex flex-col gap-0.5">
      {highlight && (
        <span
          aria-hidden
          className="mg-selection pointer-events-none absolute inset-x-0 top-0 rounded-[6px] bg-(--accent-soft) before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-accent"
          style={{ height: highlight.height, translate: `0 ${highlight.top}px` }}
        />
      )}
      {MENU.map((p, i) => {
        const current = p.key === active
        const Icon = NAV_ICONS[p.key]
        return (
          <div key={p.key} className="contents">
            {p.group && p.group !== MENU[i - 1]?.group && (
              <span className="px-3 pt-3 pb-1 text-[11px] text-muted tracking-[0.08em]">
                {p.group}
              </span>
            )}
            {p.divider && <span aria-hidden className="mx-3 my-2 h-px bg-(--separator)" />}
            <button
              ref={element => {
                if (element) items.current.set(p.key, element)
                else items.current.delete(p.key)
              }}
              type="button"
              onClick={() => onSelect(p)}
              aria-current={current ? "page" : undefined}
              className={cn(
                "relative flex h-7 cursor-pointer items-center gap-2 whitespace-nowrap rounded-[6px] px-3 text-left text-sm transition-colors motion-reduce:transition-none [@media(min-height:650px)]:h-8 [@media(min-height:740px)]:h-9",
                current
                  ? "font-normal text-foreground"
                  : "text-muted hover:bg-default/60 hover:text-foreground",
              )}
            >
              <Icon size={17} aria-hidden />
              {p.label}
              {p.tag && (
                <Tag small tone="warn" className="ml-auto">
                  {p.tag}
                </Tag>
              )}
              {p.key === "wishes" && <StaleDot />}
            </button>
          </div>
        )
      })}
    </div>
  )
}

/**
 * The window is frameless; tauri-plugin-decorum finds this element by its
 * data attribute and appends the minimize, maximize and close buttons.
 * Only elements that carry data-tauri-drag-region themselves drag the window,
 * so the icon and the label ignore the pointer.
 *
 * decorum looks for this element at DOMContentLoaded, before React renders,
 * so it also adds its own fixed drag strip (z-index 100) across the top. The
 * z-[101] keeps this bar and its buttons above that strip.
 */
function TitleBar() {
  const testBuild = useUpdateStore(s => s.info?.testBuild ?? false)
  // The window's own title too, which the taskbar shows.
  useEffect(() => {
    if (!testBuild) return
    const title = `${text.appName} ${text.testBuild}`
    document.title = title
    void setWindowTitle(title)
  }, [testBuild])
  return (
    <header
      data-tauri-decorum-tb=""
      className="glass relative z-[101] box-content flex h-8 flex-none items-stretch border-border border-b bg-surface [--glass-shadow:none]"
    >
      <div data-tauri-drag-region="" className="flex flex-1 items-center gap-2 px-3">
        <img
          src={iconUrl}
          alt=""
          width={16}
          height={16}
          className="pointer-events-none size-4 rounded"
        />
        <span className="pointer-events-none font-semibold text-xs tracking-[0.04em]">
          {text.appName}
        </span>
        {/* Under the dev server, or in a test build, so neither is taken for a release. */}
        {(import.meta.env.DEV || testBuild) && (
          <span className="pointer-events-none rounded-[6px] border border-(--warn) px-1.5 text-(--warn) text-[10px] leading-4">
            {import.meta.env.DEV ? text.devBuild : text.testBuild}
          </span>
        )}
      </div>
      {/* The window controls are added after it, at the end of the bar. */}
      <MessageCenter />
    </header>
  )
}
