// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { ANY, buildsOf, CURRENT, type GearBuild, type GearData, weightsOf } from "@/domain/gear"
import { text } from "@/i18n"
import { useGearStore } from "@/stores/gearStore"
import { buildName } from "./names"

/** What a character is geared by: the player's pick while it is there, else its first build. */
export function pickedBy(gear: GearData, key: string) {
  const picked = Object.hasOwn(gear.picked, key) ? gear.picked[key] : undefined
  if (picked === CURRENT || picked === ANY) return picked
  const builds = buildsOf(gear, key)
  return builds.find(({ id }) => id === picked)?.id ?? builds[0]?.id ?? ANY
}

/** Whether the player changed how a character is geared: its builds, the one picked or its weights. */
export const isCustom = (gear: GearData, key: string) =>
  Object.hasOwn(gear.builds, key) ||
  pickedBy(gear, key) !== (buildsOf(gear, key)[0]?.id ?? ANY) ||
  weightsOf(gear, key) !== undefined

/** What a character can be geared by, for a select. */
export const buildOptions = (gear: GearData, key: string) => [
  ...buildsOf(gear, key).map((build, index) => ({
    value: build.id,
    label: buildName(build),
    hint: index === 0 ? text.gear.defaultBuild : undefined,
  })),
  { value: CURRENT, label: text.gear.by.current },
  { value: ANY, label: text.gear.by.any },
]

/** Gears a character by a build's id, CURRENT or ANY. */
export const pickBuild = (key: string, by: string) =>
  useGearStore.getState().change(data => {
    const { [key]: _, ...rest } = data.picked
    // The first build needs no choice kept: it stands for none.
    return {
      ...data,
      picked: by === buildsOf(data, key)[0]?.id ? rest : { ...rest, [key]: by },
    }
  })

/** Changes the character's builds; its first change makes the default ones the player's own. */
export const withBuilds = (
  data: GearData,
  key: string,
  next: (list: readonly GearBuild[]) => GearBuild[],
): GearData => ({ ...data, builds: { ...data.builds, [key]: next(buildsOf(data, key)) } })

/** Puts a changed build in the place of the one with its id. */
export const changeBuild = (key: string, build: GearBuild) =>
  useGearStore
    .getState()
    .change(data =>
      withBuilds(data, key, list => list.map(each => (each.id === build.id ? build : each))),
    )

/** Keeps a character's pieces as they are, or no longer. */
export const setKept = (key: string, on: boolean) =>
  useGearStore.getState().change(data => {
    const kept = data.kept.filter(each => each !== key)
    return { ...data, kept: on ? [...kept, key] : kept }
  })
