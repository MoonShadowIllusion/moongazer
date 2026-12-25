// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/** The frequently asked questions inside About. An answer's array is a list. */

import type { Text } from "@/i18n"

export const faq: Text["faq"] = {
  title: "FAQ",
  items: [
    {
      question: 'Auto sync stays at "Waiting to enter Teyvat" with an accelerator on?',
      answer: [
        "Auto sync reads the network data between the game and its server. Some accelerators send the game's data along another path, where Moongazer cannot read it. Try these in turn:",
        [
          "Switch the accelerator to another mode (such as routing, process or network adapter mode), then quit the game completely, start it again and log in.",
          "In Settings → Auto sync → Reading method, pick Npcap and install Npcap as prompted, then return to the title screen and enter again.",
          "Turn the accelerator off for one login, and turn it back on once the account has been read. Changes in the game after that are synced the next time you log in with the accelerator off.",
        ],
        'If it still cannot be read, click "Open log folder" on the About page and send the newest log file to the developer, together with the accelerator and mode you use.',
      ],
    },
    {
      question:
        'Auto sync stays at "Waiting to enter Teyvat" when the PC dials the broadband connection (PPPoE) itself?',
      answer: [
        "In Settings → Auto sync → Reading method, pick Npcap and install Npcap as prompted, then return to the title screen and enter again. The other methods do not support dial-up connections.",
        "You can also let the router dial instead, or use a phone hotspot.",
      ],
    },
    {
      question: 'Auto sync shows "This login was not read"?',
      answer: [
        "Auto sync was turned on while you were already in the game, or this login's data could not be read. Return to the game's title screen and enter again.",
        'If it still shows after that, quit the game completely, turn on auto sync in Moongazer, and start the game and log in once it shows "Waiting for the game".',
      ],
    },
    {
      question: "Why do some cards show no data?",
      answer: [
        "Auto sync can only read what the game sends. Stygian Onslaught records, for example, are only available after you open its Battle Records Review in the game.",
      ],
    },
    {
      question: "Where is the data stored? How do I back it up or move it to a new PC?",
      answer: [
        'Go to Settings → Data and click "Open folder". Quit Moongazer and copy the whole folder to make a backup.',
        "To move to a new PC, install Moongazer there, open its data folder the same way, quit Moongazer and replace that folder with your backup. The installed version can also change its data location here.",
      ],
    },
    {
      question: "What if my antivirus warns about it or blocks it?",
      answer: [
        "Moongazer has no digital signature, and its sync helper usually reads network data with administrator rights, so some antivirus programs may warn about it. Whether to allow it is your decision; the project page describes how to verify the downloaded file.",
      ],
    },
    {
      question: "Is locking and unlocking artifacts in the game risky?",
      answer: [
        "This feature operates the game by simulating mouse clicks. Genshin Impact's terms of service list third-party tools and simulated input as violations, handled with anything from a warning to an account ban. Moongazer only captures the game's screen and reads network data that is already there, and does not change the game's files or memory, but that does not mean it cannot be detected or punished. Whether to use it is your decision, and the risk is yours.",
      ],
    },
  ],
}
