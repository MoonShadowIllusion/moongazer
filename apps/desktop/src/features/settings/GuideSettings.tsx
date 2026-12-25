// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { guideLogos } from "@/components/GuideLogos"
import { Row } from "@/components/SettingRow"
import { Switch } from "@/components/Switch"
import { text } from "@/i18n"
import { GUIDE_SITES } from "@/lib/backend"
import { GUIDE_SETTINGS, useGuideStore } from "@/stores/guideStore"
import { Section } from "./parts"

export function GuideSettings() {
  const sites = useGuideStore(s => s.sites)
  const t = text.settings
  return (
    <Section title={t.guideSources} link={GUIDE_SETTINGS}>
      {GUIDE_SITES.map(site => (
        <Row key={site} title={t.guideNames[site]} icon={guideLogos[site]}>
          <Switch
            label={t.guideNames[site]}
            checked={sites.includes(site)}
            onChange={on => useGuideStore.getState().setEnabled(site, on)}
          />
        </Row>
      ))}
    </Section>
  )
}
