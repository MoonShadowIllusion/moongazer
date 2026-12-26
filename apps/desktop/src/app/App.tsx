// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { ToastProvider } from "@heroui/react"
import { LogoWarmUp } from "@/components/brand/AnimatedLogo"
import { AboutPage } from "@/features/about/AboutPage"
import { UpdateToasts } from "@/features/about/UpdateToasts"
import { WhatsNewDialog } from "@/features/about/WhatsNewDialog"
import { NewerStateToast } from "@/features/accounts/NewerStateToast"
import { ArtifactsPage } from "@/features/artifacts/ArtifactsPage"
import { CharactersPage } from "@/features/characters/CharactersPage"
import { CollectionPage } from "@/features/collection/CollectionPage"
import { GearPage } from "@/features/gear/GearPage"
import { HomePage } from "@/features/home/HomePage"
import { ElevationResume } from "@/features/ingame/ElevationResume"
import { EquipDialog } from "@/features/ingame/EquipDialog"
import { IngameDialog } from "@/features/ingame/IngameDialog"
import { LauncherEvents } from "@/features/launcher/LauncherEvents"
import { TeyvatMapPane } from "@/features/map/TeyvatMapPane"
import { MaterialsPage } from "@/features/materials/MaterialsPage"
import { BackgroundEvents } from "@/features/messages/BackgroundEvents"
import { OverviewPage } from "@/features/overview/OverviewPage"
import { PlannerPage } from "@/features/planner/PlannerPage"
import { ReminderTimer } from "@/features/reminders/ReminderTimer"
import { IconPrefetch } from "@/features/settings/IconPrefetch"
import { SettingsPage } from "@/features/settings/SettingsPage"
import { AutoStartDialog } from "@/features/sync/AutoStartDialog"
import { SyncEvents } from "@/features/sync/SyncEvents"
import { WeaponsPage } from "@/features/weapons/WeaponsPage"
import { WelcomeGuide } from "@/features/welcome/WelcomeGuide"
import { WishEvents } from "@/features/wishes/WishEvents"
import { WishesPage } from "@/features/wishes/WishesPage"
import { WINDOWS } from "@/lib/platform"
import { useAppearanceStore } from "@/stores/appearanceStore"
import { AppShell } from "./AppShell"
import { RestartDialog } from "./RestartDialog"

export function App() {
  // Pages stay mounted once visited, so they start over when how numbers are written changes.
  const numbers = useAppearanceStore(s => s.numbers)
  return (
    <>
      <AppShell
        pages={{
          home: <HomePage key={numbers} />,
          overview: <OverviewPage key={numbers} />,
          characters: <CharactersPage key={numbers} />,
          weapons: <WeaponsPage key={numbers} />,
          artifacts: <ArtifactsPage key={numbers} />,
          materials: <MaterialsPage key={numbers} />,
          collection: <CollectionPage key={numbers} />,
          wishes: <WishesPage key={numbers} />,
          planner: <PlannerPage key={numbers} />,
          gear: <GearPage key={numbers} />,
          observatory: <TeyvatMapPane />,
          settings: <SettingsPage />,
          about: <AboutPage />,
        }}
      />
      <ToastProvider placement="bottom end" width={360} gap={8} maxVisibleToasts={3} isExpanded />
      <UpdateToasts />
      <NewerStateToast />
      <RestartDialog />
      <AutoStartDialog />
      <WhatsNewDialog />
      <WelcomeGuide />
      {WINDOWS && <LauncherEvents />}
      {WINDOWS && <ElevationResume />}
      {WINDOWS && <IngameDialog />}
      {WINDOWS && <EquipDialog />}
      <ReminderTimer />
      <BackgroundEvents />
      <SyncEvents />
      <WishEvents />
      <IconPrefetch />
      <LogoWarmUp />
    </>
  )
}
