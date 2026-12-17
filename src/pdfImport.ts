import type { Session } from './types'
import { roomConflict } from './operations.ts'

export type PdfToken = { str: string; x: number; y: number }
export type PdfPage = { tokens: PdfToken[] }
export type DetectedClass = Pick<Session, 'date' | 'start' | 'end' | 'subject' | 'room' | 'professor'>
export type Detection = { classes: DetectedClass[]; assumedYear: boolean }

const months: Record<string, number> = { ENERO: 1, FEBRERO: 2, MARZO: 3, ABRIL: 4, MAYO: 5, JUNIO: 6, JULIO: 7, AGOSTO: 8, SEPTIEMBRE: 9, OCTUBRE: 10, NOVIEMBRE: 11, DICIEMBRE: 12 }
const days = 'LUNES MARTES MIERCOLES JUEVES VIERNES SABADO DOMINGO'.split(' ')
const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
const title = (text: string) => text.toLocaleLowerCase('es').replace(/(^|[\s-])\p{L}/gu, match => match.toLocaleUpperCase('es')).replace(/\b(?:Ii|Iii|Iv|Vi|Vii|Viii|Ix)\b/g, match => match.toUpperCase())
const timePattern = /\b(\d{1,2}):(\d{2})\s*([AP])\.?M\.?\b/i
const timeFrom = (text: string): string | null => {
  const match = text.match(timePattern)
  if (!match) return null
  let hour = Number(match[1]); const minute = Number(match[2])
  if (hour < 1 || hour > 12 || minute > 59) return null
  if (match[3].toUpperCase() === 'P' && hour !== 12) hour += 12
  if (match[3].toUpperCase() === 'A' && hour === 12) hour = 0
  return `${String(hour).padStart(2, '0')}:${match[2]}`
}

const fullName = (raw: string) => {
  const parts = raw.replace(/[^\p{L}\s'-]/gu, ' ').trim().split(/\s+/).filter(Boolean)
  if (parts.length < 2) return ''
  // The attendance template has given names followed by family names. Keep first name + first surname.
  let surname = parts.length >= 3 ? 2 : 1
  const second = parts[1]?.toUpperCase()
  if (second === 'DEL' && parts[2]?.toUpperCase() === 'CARMEN') surname = 3
  else if (parts.length === 3 && !['ANTONIO','MARIA','MICHEL','NAYARETH','TATIANA','JUDITH','ELAINE','ELANIES','AYLIN','NICOLLE','CESAR','AGUSTIN','HERNANDO','MAGELA','PABLO','ENRIQUE'].includes(second)) surname = 1
  else if (parts.length >= 4 && parts[2]?.toUpperCase() === 'DE' && second !== 'DEL') surname = 1
  const family = ['DE', 'DEL', 'DELA', 'DELLA'].includes(parts[surname]?.toUpperCase()) && parts[surname + 1] ? `${parts[surname]} ${parts[surname + 1]}` : parts[surname]
  return title(`${parts[0]} ${family ?? ''}`.trim())
}

const linesOf = (tokens: PdfToken[]) => {
  const lines: { y: number; tokens: PdfToken[] }[] = []
  for (const token of [...tokens].filter(t => t.str.trim()).sort((a, b) => b.y - a.y || a.x - b.x)) {
    const line = lines.find(l => Math.abs(l.y - token.y) <= 2)
    if (line) line.tokens.push(token)
    else lines.push({ y: token.y, tokens: [token] })
  }
  return lines.map(line => ({ ...line, text: line.tokens.sort((a, b) => a.x - b.x).map(t => t.str.trim()).join(' ').replace(/\s+/g, ' ').replace(/\b(20\d) (\d)\b/g, '$1$2').replace(/\b(\d) (\d)\b/g, '$1$2').trim() }))
}

export const detectClasses = (pages: PdfPage[], fallbackYear: number): Detection => {
  const classes: DetectedClass[] = []
  let year = fallbackYear, month = 0, date = '', assumedYear = false
  let columns: { time: number; professor: number } | null = null
  for (const page of pages) {
    const lines = linesOf(page.tokens)
    const heading = lines.map(l => l.text).join(' ')
    const yearMatch = heading.match(/(?:ASISTENCIA|DOCENTE|CONTROL)[^\d]{0,50}(20\d{2})/i)
    if (yearMatch) year = Number(yearMatch[1])
    else if (!classes.length) assumedYear = true
    const weekLine = lines.find(l => /SEMANA/i.test(l.text))
    const monthMatch = Object.entries(months).find(([name]) => new RegExp(name.split('').join('\\s*')).test(normalize(weekLine?.text ?? '')))
    if (monthMatch) month = monthMatch[1]
    const dayLine = lines.find(l => /JORNADA/i.test(l.text) && days.some(day => new RegExp(`\\b${day}\\b`).test(normalize(l.text))))
    if (dayLine && month) {
      const match = normalize(dayLine.text).match(/(?:LUNES|MARTES|MIERCOLES|JUEVES|VIERNES|SABADO|DOMINGO)\s+(\d{1,2})\b/)
      if (match) {
        const day = Number(match[1])
        const candidate = new Date(year, month - 1, day)
        if (candidate.getFullYear() === year && candidate.getMonth() === month - 1) date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
      }
    }
    const columnLine = lines.find(l => /MATERIA/i.test(l.text) && /NOM.PROFESOR/i.test(l.text))
    if (columnLine) {
      const time = columnLine.tokens.find(t => /^HORA$/i.test(t.str.trim()))
      const professor = columnLine.tokens.find(t => /NOM.PROFESOR/i.test(t.str))
      if (time && professor) columns = { time: time.x, professor: professor.x }
    }
    if (!date || !columns) continue
    const { time, professor } = columns
    const anchors = page.tokens.filter(t => Math.abs(t.x - time) < 35 && timeFrom(t.str)).sort((a, b) => b.y - a.y)
    // One time at the top of each row and another immediately below it.
    const starts = anchors.filter(t => page.tokens.some(dash => dash.str.trim() === '-' && Math.abs(dash.y - t.y) <= 2 && dash.x > t.x && dash.x < t.x + 75))
    for (let index = 0; index < starts.length; index++) {
      const anchor = starts[index]
      const next = starts[index + 1]
      const upper = index ? (starts[index - 1].y + anchor.y) / 2 : anchor.y + 19
      const lower = next ? (anchor.y + next.y) / 2 : anchor.y - 50
      const row = page.tokens.filter(t => t.str.trim() && t.y <= upper && t.y > lower)
      const times = row.filter(t => Math.abs(t.x - time) < 35 && timeFrom(t.str)).sort((a, b) => b.y - a.y)
      const start = timeFrom(times[0]?.str ?? ''), end = timeFrom(times[1]?.str ?? '')
      const subject = row.filter(t => t.x < time - 3 && !timeFrom(t.str)).sort((a, b) => b.y - a.y || a.x - b.x).map(t => t.str.trim()).join(' ').replace(/\s+/g, ' ').trim()
      const room = row.filter(t => t.x >= time + 38 && t.x < professor - 35 && !timeFrom(t.str) && t.str.trim() !== 'A' && t.str.trim() !== '-').sort((a, b) => b.y - a.y || a.x - b.x).map(t => t.str.trim()).join(' ').replace(/\s+/g, ' ').replace(/\*/g, '').trim()
      const names = row.filter(t => t.x >= professor - 35 && !timeFrom(t.str)).sort((a, b) => b.y - a.y || a.x - b.x).map(t => t.str.trim()).join(' ')
      const name = fullName(names)
      if (start && end && start < end && subject && room && name) classes.push({ date, start, end, subject: title(subject), room: title(room), professor: name })
    }
  }
  return { classes, assumedYear }
}

export const isDuplicate = (existing: Session[], candidate: DetectedClass) => existing.some(s => s.date === candidate.date && s.start === candidate.start && s.end === candidate.end && s.subject.toLocaleLowerCase('es') === candidate.subject.toLocaleLowerCase('es') && s.room.toLocaleLowerCase('es') === candidate.room.toLocaleLowerCase('es'))
export const hasConflict = (existing: Session[], candidate: DetectedClass) => !!roomConflict(existing, candidate)
export const isValidClass = (candidate: DetectedClass) => {
  const [y, m, d] = candidate.date.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  return /^\d{4}-\d{2}-\d{2}$/.test(candidate.date) && date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d && /^([01]\d|2[0-3]):[0-5]\d$/.test(candidate.start) && /^([01]\d|2[0-3]):[0-5]\d$/.test(candidate.end) && candidate.end > candidate.start && candidate.subject.trim().length > 0 && candidate.subject.length <= 100 && candidate.room.trim().length > 0 && candidate.room.length <= 60 && candidate.professor.trim().length > 0 && candidate.professor.length <= 100
}
