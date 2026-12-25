// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/** One question to a worker that answers `{ answer }` or `{ error }`. */
export type Asked<T> = { answer: Promise<T>; stop: () => void }

/**
 * Asks a worker of its own, which ends with the answer or once stopped; a stopped one never
 * answers. A worker busy working something out hears nothing, so ending it is the way to stop it.
 */
export function askWorker<T>(make: () => Worker, question: unknown): Asked<T> {
  const worker = make()
  const answer = new Promise<T>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<{ answer: T } | { error: string }>) => {
      worker.terminate()
      if ("error" in data) reject(new Error(data.error))
      else resolve(data.answer)
    }
    worker.onerror = event => {
      worker.terminate()
      reject(new Error(event.message || "the worker did not start"))
    }
    worker.postMessage(question)
  })
  return { answer, stop: () => worker.terminate() }
}

/**
 * A worker that stays for the next question, so only the first waits for it to load. One question
 * at a time: stopping one that is not answered yet ends the worker, and the next gets a new one.
 */
export function lastingWorker(make: () => Worker) {
  let worker: Worker | undefined
  const end = () => {
    worker?.terminate()
    worker = undefined
  }
  function ask<T>(question: unknown): Asked<T> {
    worker ??= make()
    const own = worker
    const answer = new Promise<T>((resolve, reject) => {
      own.onmessage = ({ data }: MessageEvent<{ answer: T } | { error: string }>) => {
        if ("error" in data) reject(new Error(data.error))
        else resolve(data.answer)
      }
      own.onerror = event => {
        end()
        reject(new Error(event.message || "the worker did not start"))
      }
      own.postMessage(question)
    })
    return { answer, stop: end }
  }
  return { ask, end }
}
