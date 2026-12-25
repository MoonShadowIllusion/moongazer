// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { toast } from "@heroui/react"
import { guideLogos } from "@/components/GuideLogos"
import { Tip } from "@/components/Tip"
import { itemIdOf } from "@/domain/wishes"
import { text } from "@/i18n"
import { toBackendError } from "@/lib/backend"
import { openCharacterGuide } from "@/lib/backend/publicData"
import { useGuideStore } from "@/stores/guideStore"
import { usePublicDataStore, usePublicIndex } from "@/stores/publicDataStore"

const CHARACTER_GUIDE_SITES = ["miyoushe", "hoyolab"] as const

export function GuideLinks({ characterKey }: { characterKey: string }) {
  const id = itemIdOf("characters", characterKey)
  const enabled = useGuideStore(s => s.sites)
  const sites = CHARACTER_GUIDE_SITES.filter(site => enabled.includes(site))
  usePublicIndex("characters", id !== undefined && sites.length > 0)
  const guide = usePublicDataStore(s => (id === undefined ? undefined : s.guides[id]))
  const links = sites.flatMap(site => {
    const topic = guide?.[`${site}_id`]
    return topic ? [{ site, topic }] : []
  })
  if (links.length === 0) return null

  return (
    <span className="inline-flex shrink-0 items-center gap-0.5">
      {links.map(({ site, topic }) => {
        const label = text.characterDetail.openGuide(text.settings.guideNames[site])
        return (
          <Tip key={site} content={label} className="contents">
            <button
              type="button"
              aria-label={label}
              className="flex size-6 cursor-pointer items-center justify-center rounded-[6px] text-muted transition-colors duration-150 hover:bg-default/60 hover:text-foreground focus-visible:outline-2 focus-visible:outline-(--focus) motion-reduce:transition-none"
              onClick={() => {
                openCharacterGuide(site, topic).catch((error: unknown) => {
                  toast(text.collection.searchFailed, {
                    description: toBackendError(error).message,
                    variant: "danger",
                    timeout: 0,
                  })
                })
              }}
            >
              {guideLogos[site]}
            </button>
          </Tip>
        )
      })}
    </span>
  )
}
