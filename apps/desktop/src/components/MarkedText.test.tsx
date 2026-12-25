// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { MarkedText, plainText } from "./MarkedText"

const html = (text: string) => renderToStaticMarkup(<MarkedText text={text} />)

describe("MarkedText", () => {
  it("leaves unmarked text alone", () => {
    expect(html("plain")).toBe("plain")
  })

  it("makes bold and colors apart or together", () => {
    expect(html("a **b** c")).toBe('a <span class="font-semibold">b</span> c')
    expect(html("a [warn]b[/] c")).toBe('a <span class="text-(--warn)">b</span> c')
    expect(html("a [err]b[/] c")).toBe('a <span class="text-(--err)">b</span> c')
    expect(html("**[warn]b[/]**")).toBe('<span class="font-semibold text-(--warn)">b</span>')
    expect(html("**a [ok]b[/]**")).toBe(
      '<span class="font-semibold">a </span><span class="font-semibold text-(--ok)">b</span>',
    )
  })

  it("keeps an unknown color name as text", () => {
    expect(html("[blue]b[/]")).toBe("[blue]b")
  })

  it("keeps text that only looks like a color name", () => {
    expect(html("a **(ok)** b")).toBe('a <span class="font-semibold">(ok)</span> b')
    expect(plainText("(warn)")).toBe("(warn)")
  })

  it("drops the marks from the plain text", () => {
    expect(plainText("a **[warn]b[/]** c")).toBe("a b c")
  })
})
