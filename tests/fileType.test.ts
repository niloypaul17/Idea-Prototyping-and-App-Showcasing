import test from 'node:test'
import assert from 'node:assert/strict'
import { looksLike } from '../supabase/functions/_shared/fileType.ts'

const b = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0))
test('the first bytes tell what a file is', () => {
  const real: [string, Uint8Array][] = [
    ['jpg', b('\xff\xd8\xff\xe0')], ['jpeg', b('\xff\xd8\xff\xe1')], ['png', b('\x89PNG\r\n\x1a\n')], ['webp', b('RIFF\0\0\0\0WEBP')], ['heic', b('\0\0\0\x18ftypheic')],
    ['mp4', b('\0\0\0\x18ftypisom')], ['mov', b('\0\0\0\x14ftypqt  ')], ['mov', b('\0\0\0\x08wide')], ['webm', b('\x1a\x45\xdf\xa3')], ['pdf', b('%PDF-1.7')],
  ]
  for (const [ext, bytes] of real) assert.ok(looksLike(ext, bytes), ext)
})
test('a page or a program with another name is refused, and so is an empty or unknown file', () => {
  for (const ext of ['jpg', 'png', 'webp', 'heic', 'mp4', 'mov', 'webm', 'pdf'])
    for (const bad of ['<!doctype html><script>', 'MZ\x90\0', '<svg xmlns', '']) assert.ok(!looksLike(ext, b(bad)), `${ext}: ${bad}`)
  assert.ok(!looksLike('mp4', b('\xff\xd8\xff\xe0')))
  assert.ok(!looksLike('svg', b('<svg')) && !looksLike('constructor', b('x')))
})
