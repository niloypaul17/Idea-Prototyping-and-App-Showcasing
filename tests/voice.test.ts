import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  pickMime,
  listenStep,
  startListen,
  typedLength,
  SPEECH_LEVEL,
  QUIET_MS,
  NO_SPEECH_MS,
  MAX_MS,
} from '../src/lib/voice.ts'

test('pickMime: first format the browser can record, or none', () => {
  assert.equal(
    pickMime((m) => m === 'audio/webm;codecs=opus'),
    'audio/webm;codecs=opus',
  )
  assert.equal(
    pickMime((m) => m.startsWith('audio/mp4')),
    'audio/mp4',
  ) // iPhone Safari
  assert.equal(
    pickMime(() => true),
    'audio/webm;codecs=opus',
  ) // webm first when all work
  assert.equal(
    pickMime(() => false),
    '',
  ) // let the browser choose
})

test('listenStep: keeps listening while someone speaks', () => {
  let s = startListen(0)
  s = listenStep(s, SPEECH_LEVEL + 0.01, 300).state
  const r = listenStep(s, SPEECH_LEVEL + 0.01, 2000)
  assert.equal(r.stop, null)
  assert.equal(r.state.heard, true)
})

test('listenStep: stops after a pause once words were heard', () => {
  let s = startListen(0)
  s = listenStep(s, 0.2, 500).state // speaking
  s = listenStep(s, 0.001, 600).state // quiet (the pause counts from the last word, at 500)
  assert.equal(listenStep(s, 0.001, 500 + QUIET_MS - 50).stop, null)
  assert.equal(listenStep(s, 0.001, 500 + QUIET_MS + 10).stop, 'done')
})

test('listenStep: a short dip between words does not stop it', () => {
  let s = startListen(0)
  s = listenStep(s, 0.2, 500).state
  s = listenStep(s, 0.001, 700).state
  s = listenStep(s, 0.2, 900).state // speaking again: quiet timer resets
  assert.equal(listenStep(s, 0.001, 900 + QUIET_MS - 50).stop, null)
})

test('listenStep: gives up if nobody speaks', () => {
  const s = startListen(0)
  assert.equal(listenStep(s, 0.001, NO_SPEECH_MS - 10).stop, null)
  assert.equal(listenStep(s, 0.001, NO_SPEECH_MS + 10).stop, 'silent')
})

test('listenStep: never runs past the time limit', () => {
  let s = startListen(0)
  s = listenStep(s, 0.2, 100).state
  assert.equal(listenStep(s, 0.2, MAX_MS + 1).stop, 'done')
})

test('typedLength: types the reply out, then shows all of it', () => {
  assert.equal(typedLength(0, 100), 0)
  const mid = typedLength(400, 100)
  assert.ok(mid > 0 && mid < 100)
  assert.equal(typedLength(10_000, 100), 100)
})

test('typedLength: long replies still finish in about two seconds', () => {
  assert.equal(typedLength(2100, 1000), 1000)
  assert.ok(typedLength(1000, 1000) < 1000)
})
