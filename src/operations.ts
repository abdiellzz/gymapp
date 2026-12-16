import type { Data, Incident, Session, SessionKind, Ticket } from './types'

export const localDate = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
export const dateFromString = (value: string) => new Date(`${value}T12:00:00`)
export const addDays = (value: string, days: number) => { const d = dateFromString(value); d.setDate(d.getDate() + days); return localDate(d) }
export const weekMonday = (value: string) => addDays(value, -((dateFromString(value).getDay() + 6) % 7))
export const sessionsInWeek = (sessions: Session[], value: string) => { const monday = weekMonday(value); const next = addDays(monday, 7); return sessions.filter(s => s.date >= monday && s.date < next) }

export const roomConflict = (sessions: Session[], candidate: Pick<Session, 'date' | 'start' | 'end' | 'room'>, excludedId?: string | null) =>
  sessions.find(s => s.id !== excludedId && s.date === candidate.date && s.room.trim().toLocaleLowerCase('es') === candidate.room.trim().toLocaleLowerCase('es') && s.start < candidate.end && candidate.start < s.end)

export const repeatableSessions = (sessions: Session[], date: string) => sessionsInWeek(sessions, date).filter(s => !s.kind || s.kind === 'class')

export const duplicateWeek = (sessions: Session[], sourceDate: string, targetDate: string, createId: () => string) => {
  const sourceMonday = weekMonday(sourceDate)
  const targetMonday = weekMonday(targetDate)
  if (sourceMonday === targetMonday) return []
  const existing = new Set(sessions.map(s => [s.date, s.start, s.end, s.room.trim().toLowerCase(), s.subject.trim().toLowerCase()].join('|')))
  const planned = [...sessions]
  return repeatableSessions(sessions, sourceMonday).flatMap(s => {
    const days = Math.round((dateFromString(s.date).getTime() - dateFromString(sourceMonday).getTime()) / 86400000)
    const date = addDays(targetMonday, days)
    const signature = [date, s.start, s.end, s.room.trim().toLowerCase(), s.subject.trim().toLowerCase()].join('|')
    if (existing.has(signature) || roomConflict(planned, { ...s, date })) return []
    existing.add(signature)
    const copy: Session = { ...s, id: createId(), date, kind: 'class', relatedId: '', checks: { air: false, pencil: false, projector: false, welcome: false } }
    planned.push(copy)
    return [copy]
  })
}

const validDate = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(dateFromString(value).getTime()) && localDate(dateFromString(value)) === value
const validTime = (value: unknown): value is string => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
const validText = (value: unknown, max: number, required = true): value is string => typeof value === 'string' && value.length <= max && (!required || value.trim().length > 0)

/** Accepts only AulaLista backup data. No scripts, markup or arbitrary PDF contents are imported. */
export const parseBackup = (value: unknown): Data | null => {
  if (!value || typeof value !== 'object') return null
  const backup = value as Record<string, unknown>
  if ((backup.version !== 1 && backup.version !== 2) || !Array.isArray(backup.sessions) || !Array.isArray(backup.incidents) || (backup.version === 2 && !Array.isArray(backup.tickets)) || backup.sessions.length > 5000 || backup.incidents.length > 5000 || (Array.isArray(backup.tickets) && backup.tickets.length > 5000)) return null
  const sessions: Session[] = []
  const ids = new Set<string>()
  for (const item of backup.sessions) {
    if (!item || typeof item !== 'object') return null
    const s = item as Record<string, unknown>
    if (backup.version === 2 && (s.kind !== 'class' && s.kind !== 'makeup' && s.kind !== 'event' || !validText(s.relatedId, 100, false))) return null
    if (!validText(s.id, 100) || ids.has(s.id) || !validDate(s.date) || !validTime(s.start) || !validTime(s.end) || s.start >= s.end || !validText(s.subject, 100) || !validText(s.professor, 100, s.kind !== 'event') || !validText(s.room, 60) || !validText(s.note, 300, false) || !s.checks || typeof s.checks !== 'object') return null
    const checks = s.checks as Record<string, unknown>
    if (['air', 'pencil', 'projector', 'welcome'].some(key => typeof checks[key] !== 'boolean')) return null
    ids.add(s.id)
    sessions.push({ id: s.id, date: s.date, start: s.start, end: s.end, subject: s.subject, professor: s.professor, room: s.room, note: s.note, kind: (s.kind as SessionKind | undefined) ?? 'class', relatedId: backup.version === 2 ? s.relatedId as string : '', checks: { air: checks.air as boolean, pencil: checks.pencil as boolean, projector: checks.projector as boolean, welcome: checks.welcome as boolean } })
  }
  if (sessions.some(s => s.relatedId && !ids.has(s.relatedId))) return null
  const incidents: Incident[] = []
  const incidentIds = new Set<string>()
  for (const item of backup.incidents) {
    if (!item || typeof item !== 'object') return null
    const i = item as Record<string, unknown>
    if (!validText(i.id, 100) || incidentIds.has(i.id) || !validDate(i.date) || !validTime(i.time) || !validText(i.sessionId, 100, false) || (i.sessionId !== '' && !ids.has(i.sessionId)) || !validText(i.detail, 500) || typeof i.resolved !== 'boolean') return null
    incidentIds.add(i.id)
    incidents.push({ id: i.id, date: i.date, time: i.time, sessionId: i.sessionId, detail: i.detail, resolved: i.resolved })
  }
  const tickets: Ticket[] = []
  const ticketIds = new Set<string>()
  for (const item of backup.version === 2 ? backup.tickets as unknown[] : []) {
    if (!item || typeof item !== 'object') return null
    const t = item as Record<string, unknown>
    if (!validText(t.id, 100) || ticketIds.has(t.id) || !validText(t.title, 120) || !validText(t.detail, 500, false) || !validDate(t.dueDate) || (t.dueTime !== '' && !validTime(t.dueTime)) || !['alta', 'media', 'baja'].includes(t.priority as string) || typeof t.resolved !== 'boolean' || !validText(t.sessionId, 100, false) || (t.sessionId !== '' && !ids.has(t.sessionId))) return null
    ticketIds.add(t.id)
    tickets.push({ id: t.id, title: t.title, detail: t.detail, dueDate: t.dueDate, dueTime: t.dueTime as string, priority: t.priority as Ticket['priority'], resolved: t.resolved, sessionId: t.sessionId })
  }
  return { sessions, incidents, tickets, demo: false }
}
