// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { useMemo, useState } from "react"
import type { Account } from "@/domain/account"

const contentOf = ({ characters, weapons, artifacts }: Account) =>
  JSON.stringify([characters, weapons, artifacts])

/**
 * The account, the same object for as long as its characters, weapons and artifacts are the same:
 * auto sync brings a new snapshot every few seconds, and the pieces shown are told apart as objects.
 */
export function useSteadyAccount(account: Account | undefined) {
  const [steady, setSteady] = useState(account)
  const isSame = useMemo(
    () =>
      steady === account ||
      (steady && account && contentOf(steady) === contentOf(account)) === true,
    [steady, account],
  )
  if (!isSame) setSteady(account)
  return isSame ? steady : account
}
