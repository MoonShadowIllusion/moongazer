// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { text } from "@/i18n"
import type { GuideSite } from "@/lib/backend"
import type { Guides } from "@/lib/backend/publicData"
import { usePublicIndex } from "@/stores/publicDataStore"
import { GuideLinks } from "./GuideLinks"

let sites: readonly GuideSite[]
let guides: Guides
vi.mock("@/domain/wishes", () => ({ itemIdOf: () => 1 }))
vi.mock("@/stores/guideStore", () => ({
  useGuideStore: <T,>(pick: (state: { sites: readonly GuideSite[] }) => T) => pick({ sites }),
}))
vi.mock("@/stores/publicDataStore", () => ({
  usePublicDataStore: <T,>(pick: (state: { guides: Guides }) => T) => pick({ guides }),
  usePublicIndex: vi.fn(),
}))

const render = () => renderToStaticMarkup(<GuideLinks characterKey="FakeCharacter" />)
const label = (site: GuideSite) => text.characterDetail.openGuide(text.settings.guideNames[site])

describe("character guides", () => {
  beforeEach(() => {
    sites = ["miyoushe", "hoyolab"]
    guides = { 1: { miyoushe_id: "100", hoyolab_id: "abc" } }
  })

  it("shows the enabled source when both guides are available", () => {
    sites = ["bilibili", "miyoushe"]
    let html = render()
    expect(html).toContain(label("miyoushe"))
    expect(html).not.toContain(label("hoyolab"))

    sites = ["youtube", "hoyolab"]
    html = render()
    expect(html).toContain(label("hoyolab"))
    expect(html).not.toContain(label("miyoushe"))
  })

  it("only offers available guides", () => {
    guides = { 1: { miyoushe_id: "100", hoyolab_id: null } }
    const html = render()
    expect(html).toContain(label("miyoushe"))
    expect(html).not.toContain(label("hoyolab"))
    sites = ["hoyolab"]
    expect(render()).toBe("")
  })

  it("shows both guides when both sources are enabled", () => {
    expect(render().match(/<button/g)).toHaveLength(2)
  })

  it("skips the index when both character guide sources are disabled", () => {
    sites = ["bilibili", "youtube"]
    expect(render()).toBe("")
    expect(usePublicIndex).toHaveBeenLastCalledWith("characters", false)
  })
})
