import test from 'node:test'
import assert from 'node:assert/strict'
import { File } from 'node:buffer'
import 'fake-indexeddb/auto'
import { clearAttachments, getAttachment, listAttachments, removeAttachment, removeSessionAttachments, saveAttachment } from '../src/attachments.ts'

globalThis.window = globalThis
const pdf = (name = 'Guía.pdf') => new File(['%PDF-1.7\ncontenido de prueba'], name, { type: 'application/pdf' })

test('los PDF se vinculan a una clase y se pueden descargar y eliminar', async () => {
  await clearAttachments()
  await saveAttachment('clase-1', pdf())
  await saveAttachment('clase-2', pdf('Otra.pdf'))
  const first = await listAttachments('clase-1')
  assert.equal(first.length, 1)
  assert.equal(first[0].name, 'Guía.pdf')
  assert.equal('file' in first[0], false)
  const stored = await getAttachment(first[0].id)
  assert.equal((await stored.file.text()).startsWith('%PDF-'), true)
  await removeAttachment(first[0].id)
  assert.equal((await listAttachments('clase-1')).length, 0)
  await removeSessionAttachments('clase-2')
  assert.equal((await listAttachments('clase-2')).length, 0)
  await saveAttachment('clase-3', pdf())
  await clearAttachments()
  assert.equal((await listAttachments('clase-3')).length, 0)
})

test('rechaza archivos que no son PDF o que superan el límite', async () => {
  await assert.rejects(saveAttachment('clase-1', new File(['texto'], 'texto.pdf', { type: 'application/pdf' })), /PDF válido/)
  await assert.rejects(saveAttachment('clase-1', new File(['%PDF-1.7'], 'texto.txt', { type: 'text/plain' })), /PDF válido/)
  await assert.rejects(saveAttachment('clase-1', new File([new Uint8Array(15 * 1024 * 1024 + 1)], 'grande.pdf', { type: 'application/pdf' })), /15 MB/)
  assert.equal((await listAttachments('clase-1')).length, 0)
})
