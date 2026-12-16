import test from 'node:test'
import assert from 'node:assert/strict'
import { addDays, duplicateWeek, parseBackup, roomConflict, sessionsInWeek, weekMonday } from '../src/operations.ts'

const sample = { id: 'a', date: '2026-12-16', start: '08:00', end: '10:15', subject: 'Estadística I', professor: 'Katherine Castillo', room: 'Auditorio', note: 'Probar equipo', checks: { air: true, pencil: true, projector: false, welcome: false } }

test('las semanas empiezan lunes, incluso entre años', () => {
  assert.equal(weekMonday('2026-12-16'), '2026-12-14')
  assert.equal(weekMonday('2027-01-03'), '2026-12-28')
  assert.equal(addDays('2026-12-28', 7), '2027-01-04')
  assert.equal(sessionsInWeek([sample], '2026-12-17').length, 1)
})

test('copiar semana reinicia tareas y no duplica clases existentes', () => {
  const copied = duplicateWeek([sample], '2026-12-16', '2026-12-23', () => 'new')
  assert.equal(copied[0].date, '2026-12-23')
  assert.equal(copied[0].checks.air, false)
  assert.equal(copied[0].note, 'Probar equipo')
  assert.equal(sample.checks.air, true)
  assert.equal(duplicateWeek([sample, ...copied], '2026-12-16', '2026-12-23', () => 'other').length, 0)
  assert.equal(duplicateWeek([sample, { ...copied[0], id: 'occupied', start: '09:00', end: '11:00', subject: 'Otra clase' }], '2026-12-16', '2026-12-23', () => 'other').length, 0)
  assert.equal(duplicateWeek([sample], '2026-12-16', '2026-12-16', () => 'other').length, 0)
  const makeup = { ...sample, id: 'makeup', kind: 'makeup', relatedId: 'a', start: '11:00', end: '12:00' }
  const event = { ...sample, id: 'event', kind: 'event', relatedId: '', start: '13:00', end: '14:00' }
  assert.equal(duplicateWeek([sample, makeup, event], '2026-12-16', '2026-12-23', () => 'new').length, 1)
})

test('los cruces de salón respetan límites de horario y edición', () => {
  assert.equal(roomConflict([sample], { date: sample.date, start: '09:00', end: '10:30', room: 'auditorio' })?.id, 'a')
  assert.equal(roomConflict([sample], { date: sample.date, start: '10:15', end: '11:30', room: 'Auditorio' }), undefined)
  assert.equal(roomConflict([sample], sample, 'a'), undefined)
})

test('solo se restauran respaldos con esquema válido y referencias existentes', () => {
  const legacy = parseBackup({ version: 1, sessions: [sample], incidents: [] })
  assert.equal(legacy?.sessions[0].subject, 'Estadística I')
  assert.equal(legacy?.sessions[0].kind, 'class')
  assert.deepEqual(legacy?.tickets, [])
  const event = { ...sample, id: 'event', kind: 'event', relatedId: '', professor: '' }
  const ticket = { id: 'ticket', title: 'Revisar proyector', detail: '', dueDate: '2026-12-16', dueTime: '', priority: 'alta', resolved: false, sessionId: 'event' }
  assert.equal(parseBackup({ version: 2, sessions: [event], incidents: [], tickets: [ticket] })?.tickets[0].title, 'Revisar proyector')
  assert.equal(parseBackup({ version: 2, sessions: [event], incidents: [], tickets: [{ ...ticket, sessionId: 'missing' }] }), null)
  assert.equal(parseBackup({ version: 1, sessions: [{ ...sample, checks: { air: 'yes' } }], incidents: [] }), null)
  assert.equal(parseBackup({ version: 1, sessions: [sample], incidents: [{ id: 'x', date: sample.date, time: '09:00', detail: 'Problema', resolved: false, sessionId: 'missing' }] }), null)
  assert.equal(parseBackup({ version: 2, sessions: [], incidents: [] }), null)
})
