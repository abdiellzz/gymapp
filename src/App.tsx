import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { pdfSchedule } from './schedule'
import { clearAttachments, getAttachment, listAttachments, removeAttachment, removeSessionAttachments, saveAttachment } from './attachments'
import type { AttachmentInfo } from './attachments'
import { detectClasses, hasConflict, isDuplicate, isValidClass } from './pdfImport'
import type { DetectedClass, PdfPage } from './pdfImport'
import type { ChecklistKey, Session, SessionKind, Incident, Ticket, Data } from './types'
import { addDays, dateFromString, duplicateWeek, localDate, parseBackup, roomConflict, repeatableSessions, weekMonday } from './operations'
import {
  AirVent, ArrowRight, CalendarDays, Check, CheckCircle2, ChevronDown,
  ChevronLeft, ChevronRight, CircleAlert, ClipboardCheck, Clock3, Download,
  LayoutDashboard, Lightbulb, MapPin, Menu, MoreHorizontal, FileText,
  Pencil, Plus, Projector, Search, Settings2, ShieldCheck, Sparkles, Trash2,
  Copy, Upload, DatabaseBackup, Ticket as TicketIcon, RotateCcw, CalendarPlus, Flag,
  UserRound, X
} from 'lucide-react'

type Page = 'dashboard' | 'agenda' | 'incidents' | 'tickets'

const STORAGE_KEY = 'aulalista-v1'
const emptyChecks = (): Record<ChecklistKey, boolean> => ({ air: false, pencil: false, projector: false, welcome: false })
const dateLabel = (value: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('es-PA', options).format(dateFromString(value))
const uid = () => typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`
const importedSessions = (): Session[] => pdfSchedule.map(s => ({ ...s, note: '', kind: 'class', relatedId: '', checks: emptyChecks() }))
const initialData = (): Data => ({ demo: false, sessions: importedSessions(), incidents: [], tickets: [] })
const loadData = (): Data => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed.sessions) && Array.isArray(parsed.incidents)) {
        // Replace the old sample schedule, without touching real classes or incident logs.
        if (parsed.demo && parsed.sessions.every((s: Session) => s.id?.startsWith('sample-')) && parsed.incidents.length === 0) return initialData()
        return { ...parsed, sessions: parsed.sessions.map((s: Session) => ({ ...s, kind: s.kind ?? 'class', relatedId: s.relatedId ?? '' })), tickets: Array.isArray(parsed.tickets) ? parsed.tickets : [] }
      }
    }
  } catch { /* Fall back to sample data if storage is unavailable or corrupt. */ }
  return initialData()
}
const checklist: { key: ChecklistKey; label: string; detail: string; Icon: typeof AirVent }[] = [
  { key: 'air', label: 'Aire acondicionado', detail: 'Encendido y a temperatura cómoda', Icon: AirVent },
  { key: 'pencil', label: 'Lápiz o puntero', detail: 'Entregado al docente', Icon: Pencil },
  { key: 'projector', label: 'Proyector y equipo', detail: 'Encendido y funcionando', Icon: Projector },
  { key: 'welcome', label: 'Docente recibido', detail: 'Todo listo para comenzar', Icon: UserRound }
]
const doneCount = (session: Session) => Object.values(session.checks).filter(Boolean).length
const sorted = (sessions: Session[]) => [...sessions].sort((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`))
const emptyForm = (date: string, kind: SessionKind = 'class'): Omit<Session, 'id' | 'checks'> => ({ date, start: '08:00', end: '09:30', subject: '', professor: '', room: '', note: '', kind, relatedId: '' })
const emptyTicket = (date: string): Omit<Ticket, 'id' | 'resolved'> => ({ title: '', detail: '', dueDate: date, dueTime: '', priority: 'media', sessionId: '' })
const kindLabel = (kind: SessionKind) => kind === 'makeup' ? 'Reposición' : kind === 'event' ? 'Evento' : 'Clase'

function App() {
  const [data, setData] = useState<Data>(loadData)
  const [page, setPage] = useState<Page>('dashboard')
  const [selectedDate, setSelectedDate] = useState(localDate)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [modal, setModal] = useState<'session' | 'incident' | 'repeat' | 'ticket' | 'prep' | 'import' | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState(emptyForm(localDate()))
  const [incidentText, setIncidentText] = useState('')
  const [incidentSession, setIncidentSession] = useState('')
  const [incidentDate, setIncidentDate] = useState(localDate)
  const [ticketForm, setTicketForm] = useState(emptyTicket(localDate()))
  const [editingTicketId, setEditingTicketId] = useState<string | null>(null)
  const [ticketFilter, setTicketFilter] = useState<'pending' | 'all'>('pending')
  const [sourceWeek, setSourceWeek] = useState(weekMonday(localDate()))
  const [targetWeek, setTargetWeek] = useState(addDays(weekMonday(localDate()), 7))
  const backupInput = useRef<HTMLInputElement>(null)
  const pdfInput = useRef<HTMLInputElement>(null)
  const scheduleInput = useRef<HTMLInputElement>(null)
  const [importRows, setImportRows] = useState<{ row: DetectedClass; selected: boolean }[]>([])
  const [importName, setImportName] = useState('')
  const [importBusy, setImportBusy] = useState(false)
  const [importAssumedYear, setImportAssumedYear] = useState(false)
  const [pdfs, setPdfs] = useState<AttachmentInfo[]>([])
  const [pdfBusy, setPdfBusy] = useState(false)
  const [search, setSearch] = useState('')
  const [agendaView, setAgendaView] = useState<'week' | 'all'>('week')
  const [mobileNav, setMobileNav] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [toast, setToast] = useState('')

  useEffect(() => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)) } catch { /* Storage may be disabled. */ } }, [data])
  useEffect(() => { if (!toast) return; const timeout = setTimeout(() => setToast(''), 3500); return () => clearTimeout(timeout) }, [toast])
  useEffect(() => { if (modal !== 'prep' || !selectedId) return; let active = true; setPdfs([]); listAttachments(selectedId).then(items => { if (active) setPdfs(items) }).catch(() => { if (active) setToast('No se pudieron leer los PDF guardados en este navegador.') }); return () => { active = false } }, [modal, selectedId])
  useEffect(() => { if (!modal) return; const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setModal(null) }; window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey) }, [modal])

  const daySessions = useMemo(() => sorted(data.sessions.filter(s => s.date === selectedDate)), [data.sessions, selectedDate])
  const selected = daySessions.find(s => s.id === selectedId) ?? daySessions.find(s => doneCount(s) < 4) ?? daySessions[0]
  const completed = daySessions.filter(s => doneCount(s) === 4).length
  const pending = daySessions.length - completed
  const dayIncidents = data.incidents.filter(i => i.date === selectedDate)
  const conflict = form.room && form.end > form.start ? roomConflict(data.sessions, form, editingId) : undefined
  const sourceCount = repeatableSessions(data.sessions, sourceWeek).length
  const pendingTickets = data.tickets.filter(t => !t.resolved).sort((a, b) => `${a.dueDate} ${a.dueTime || '23:59'}`.localeCompare(`${b.dueDate} ${b.dueTime || '23:59'}`))
  const dueTickets = pendingTickets.filter(t => t.dueDate <= localDate())
  const visibleTickets = ticketFilter === 'pending' ? pendingTickets : [...data.tickets].sort((a, b) => Number(a.resolved) - Number(b.resolved) || a.dueDate.localeCompare(b.dueDate))
  const agendaSessions = sorted(data.sessions).filter(s => agendaView === 'all' || weekMonday(s.date) === weekMonday(selectedDate)).filter(s => `${s.subject} ${s.professor} ${s.room}`.toLowerCase().includes(search.toLowerCase()))

  const navigate = (target: Page) => { setPage(target); setMobileNav(false); setShowSettings(false) }
  const changeDate = (days: number) => { const d = dateFromString(selectedDate); d.setDate(d.getDate() + days); setSelectedDate(localDate(d)); setSelectedId(null) }
  const openNew = () => { setEditingId(null); setForm(emptyForm(selectedDate)); setModal('session') }
  const openKind = (kind: SessionKind, source?: Session) => { setEditingId(null); setForm({ ...emptyForm(selectedDate, kind), subject: source?.subject ?? '', professor: source?.professor ?? '', room: source?.room ?? '', relatedId: source?.id ?? '' }); setModal('session') }
  const openPrep = (session: Session) => { setSelectedDate(session.date); setSelectedId(session.id); setModal('prep') }
  const openEdit = (session: Session) => { setEditingId(session.id); setForm({ date: session.date, start: session.start, end: session.end, subject: session.subject, professor: session.professor, room: session.room, note: session.note, kind: session.kind ?? 'class', relatedId: session.relatedId ?? '' }); setModal('session') }
  const saveSession = (event: FormEvent) => {
    event.preventDefault()
    if (form.end <= form.start) { setToast('La hora de fin debe ser posterior al inicio.'); return }
    if (conflict && !window.confirm(`El salón ${form.room} ya está ocupado por “${conflict.subject}” (${conflict.start}–${conflict.end}). ¿Guardar esta clase de todos modos?`)) return
    if (form.kind !== 'event' && !form.professor.trim()) { setToast('Indica el docente.'); return }
    const record: Session = { ...form, subject: form.subject.trim(), professor: form.professor.trim(), room: form.room.trim(), note: form.note.trim(), id: editingId ?? uid(), checks: data.sessions.find(s => s.id === editingId)?.checks ?? emptyChecks() }
    setData(prev => ({ ...prev, sessions: editingId ? prev.sessions.map(s => s.id === editingId ? record : s) : [...prev.sessions, record] }))
    setSelectedDate(record.date); setSelectedId(record.id); setModal(null); setToast(editingId ? 'Clase actualizada.' : 'Clase agregada a tu agenda.')
  }
  const attachPdfs = async (files: FileList | null) => {
    if (!files || !selected || pdfBusy) return
    const sessionId = selected.id
    setPdfBusy(true)
    try {
      for (const file of Array.from(files)) await saveAttachment(sessionId, file)
      setPdfs(await listAttachments(sessionId)); setToast('PDF guardado en este navegador.')
    } catch (error) {
      setPdfs(await listAttachments(sessionId).catch(() => []))
      setToast(error instanceof Error ? error.message : 'No se pudo adjuntar el PDF. Revisa el espacio del navegador.')
    } finally { setPdfBusy(false); if (pdfInput.current) pdfInput.current.value = '' }
  }
  const downloadPdf = async (id: string) => {
    try {
      const attachment = await getAttachment(id)
      if (!attachment) { setToast('El PDF ya no está disponible.'); return }
      const url = URL.createObjectURL(attachment.file)
      const link = document.createElement('a'); link.href = url; link.download = attachment.name; link.click()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch { setToast('No se pudo abrir el PDF.') }
  }
  const deletePdf = async (id: string) => {
    if (!selected || !window.confirm('¿Eliminar este PDF de la clase?')) return
    try { await removeAttachment(id); setPdfs(await listAttachments(selected.id)); setToast('PDF eliminado.') }
    catch { setToast('No se pudo eliminar el PDF.') }
  }
  const removeSession = async (session: Session) => {
    if (!window.confirm(`¿Eliminar la clase “${session.subject}”? También se eliminarán sus incidencias y PDFs adjuntos.`)) return
    try { await removeSessionAttachments(session.id) } catch { setToast('No se pudo eliminar el PDF de esta clase.'); return }
    setData(prev => ({ ...prev, sessions: prev.sessions.filter(s => s.id !== session.id).map(s => s.relatedId === session.id ? { ...s, relatedId: '' } : s), incidents: prev.incidents.filter(i => i.sessionId !== session.id), tickets: prev.tickets.map(t => t.sessionId === session.id ? { ...t, sessionId: '' } : t) }))
    setSelectedId(null); setModal(null); setToast('Clase eliminada.')
  }
  const toggleCheck = (id: string, key: ChecklistKey) => setData(prev => ({ ...prev, sessions: prev.sessions.map(s => s.id === id ? { ...s, checks: { ...s.checks, [key]: !s.checks[key] } } : s) }))
  const addIncident = (event: FormEvent) => {
    event.preventDefault()
    const detail = incidentText.trim()
    if (!detail) return
    const incident: Incident = { id: uid(), date: incidentDate, time: new Date().toLocaleTimeString('es-PA', { hour: '2-digit', minute: '2-digit', hour12: false }), sessionId: incidentSession, detail, resolved: false }
    setData(prev => ({ ...prev, incidents: [incident, ...prev.incidents] })); setIncidentText(''); setModal(null); setToast('Incidencia registrada.')
  }
  const toggleIncident = (id: string) => setData(prev => ({ ...prev, incidents: prev.incidents.map(i => i.id === id ? { ...i, resolved: !i.resolved } : i) }))
  const exportCsv = () => {
    const columns = ['Fecha', 'Inicio', 'Fin', 'Materia', 'Docente', 'Salón', 'Aire', 'Lápiz/puntero', 'Proyector', 'Docente recibido', 'Notas']
    const rows = sorted(data.sessions).map(s => [s.date, s.start, s.end, s.subject, s.professor, s.room, ...checklist.map(c => s.checks[c.key] ? 'Sí' : 'No'), s.note])
    const csv = '\uFEFF' + [columns, ...rows].map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }))
    const link = document.createElement('a'); link.href = url; link.download = 'aulalista-clases.csv'; link.click(); URL.revokeObjectURL(url)
    setToast('Agenda exportada como CSV.')
  }
  const readSchedule = async (file?: File) => {
    if (!file) return
    setImportBusy(true)
    try {
      if (file.size > 15 * 1024 * 1024 || file.size < 5 || !file.name.toLowerCase().endsWith('.pdf') || await file.slice(0, 5).text() !== '%PDF-') throw new Error('Selecciona un PDF válido de máximo 15 MB.')
      const pdfjs = await import('pdfjs-dist')
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()
      const document = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
      if (document.numPages > 30) { await document.destroy(); throw new Error('El PDF debe tener 30 páginas o menos.') }
      const pages: PdfPage[] = []
      try {
        for (let page = 1; page <= document.numPages; page++) {
          const text = await (await document.getPage(page)).getTextContent()
          pages.push({ tokens: text.items.filter(item => 'str' in item).map(item => ({ str: item.str, x: item.transform[4], y: item.transform[5] })) })
        }
      } finally { await document.destroy() }
      const detected = detectClasses(pages, Number(selectedDate.slice(0, 4)))
      if (!detected.classes.length) throw new Error('No detecté clases en este PDF. Debe tener texto seleccionable y columnas de materia, hora, salón y profesor. Puedes crear la clase manualmente.')
      setImportRows(detected.classes.map(row => ({ row, selected: !isDuplicate(data.sessions, row) && !hasConflict(data.sessions, row) })))
      setImportName(file.name); setImportAssumedYear(detected.assumedYear); setModal('import')
    } catch (error) { setToast(error instanceof Error ? error.message : 'No se pudo leer el PDF.') }
    finally { setImportBusy(false); if (scheduleInput.current) scheduleInput.current.value = '' }
  }
  const updateImportRow = (index: number, changes: Partial<DetectedClass>) => setImportRows(rows => rows.map((item, i) => i === index ? { ...item, row: { ...item.row, ...changes } } : item))
  const confirmImport = () => {
    const selectedRows = importRows.filter(item => item.selected)
    if (!selectedRows.length) { setToast('Selecciona al menos una clase.'); return }
    if (selectedRows.some(item => !isValidClass(item.row))) { setToast('Corrige las fechas, horas y campos de las clases seleccionadas.'); return }
    const planned = [...data.sessions]
    const duplicates: string[] = [], conflicts: string[] = []
    const additions: Session[] = []
    for (const { row } of selectedRows) {
      if (isDuplicate(planned, row)) { duplicates.push(row.subject); continue }
      if (hasConflict(planned, row)) { conflicts.push(row.subject); continue }
      const session: Session = { ...row, subject: row.subject.trim(), professor: row.professor.trim(), room: row.room.trim(), id: uid(), kind: 'class', relatedId: '', note: '', checks: emptyChecks() }
      planned.push(session); additions.push(session)
    }
    if (duplicates.length || conflicts.length) { setToast(`${duplicates.length} duplicadas y ${conflicts.length} con cruce de salón: revisa la vista previa.`); return }
    setData(prev => ({ ...prev, demo: false, sessions: [...prev.sessions, ...additions] }))
    setSelectedDate(additions[0].date); setSelectedId(null); setPage('agenda'); setModal(null)
    setToast(`${additions.length} clases agregadas desde el PDF.`)
  }
  const openRepeat = () => { const monday = weekMonday(selectedDate); setSourceWeek(monday); setTargetWeek(addDays(monday, 7)); setModal('repeat') }
  const repeatWeek = (event: FormEvent) => {
    event.preventDefault()
    if (weekMonday(sourceWeek) === weekMonday(targetWeek)) { setToast('Elige una semana de destino diferente.'); return }
    const copied = duplicateWeek(data.sessions, sourceWeek, targetWeek, uid)
    if (!copied.length) { setToast(sourceCount ? 'Esa semana ya tiene esas clases o el salón está ocupado.' : 'No hay clases en la semana de origen.'); return }
    setData(prev => ({ ...prev, sessions: [...prev.sessions, ...copied] }))
    setSelectedDate(weekMonday(targetWeek)); setSelectedId(null); setModal(null)
    setToast(`${copied.length} clases copiadas; ${sourceCount - copied.length} omitidas por duplicado o cruce. Tareas reiniciadas.`)
  }
  const downloadBackup = () => {
    const content = JSON.stringify({ version: 2, exportedAt: new Date().toISOString(), sessions: data.sessions, incidents: data.incidents, tickets: data.tickets }, null, 2)
    const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }))
    const link = document.createElement('a'); link.href = url; link.download = `aulalista-respaldo-${localDate()}.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
    setShowSettings(false); setToast('Respaldo JSON descargado. Los PDFs no están incluidos.')
  }
  const restoreBackup = async (file?: File) => {
    if (!file) return
    try {
      if (file.size > 2_000_000) throw new Error('Archivo demasiado grande (máximo 2 MB).')
      const restored = parseBackup(JSON.parse(await file.text()))
      if (!restored) throw new Error('El archivo no es un respaldo válido de AulaLista.')
      if (!window.confirm(`¿Reemplazar tus datos actuales por ${restored.sessions.length} actividades, ${restored.incidents.length} incidencias y ${restored.tickets.length} tickets del respaldo? Los PDFs adjuntos se borrarán porque no están incluidos en el respaldo JSON. Esta acción no se puede deshacer.`)) return
      await clearAttachments()
      setData(restored); setSelectedId(null); setSelectedDate(restored.sessions[0]?.date ?? localDate()); setShowSettings(false)
      setToast('Copia de seguridad restaurada.')
    } catch (error) { setToast(error instanceof SyntaxError ? 'El archivo no contiene JSON válido.' : error instanceof Error ? error.message : 'No se pudo leer el archivo.') }
    finally { if (backupInput.current) backupInput.current.value = '' }
  }
  const clearDemo = async () => {
    try { await clearAttachments() } catch { setToast('No se pudieron eliminar los PDFs.'); return }
    setData({ sessions: [], incidents: [], tickets: [], demo: false }); setSelectedId(null); setToast('Lista vacía. Agrega tu primera clase.') }
  const clearAll = async () => {
    if (!window.confirm('¿Eliminar todas las clases, eventos, incidencias, tickets y PDFs guardados en este navegador? Esta acción no se puede deshacer.')) return
    try { await clearAttachments() } catch { setToast('No se pudieron eliminar los PDFs. No se borraron tus datos.'); return }
    setData({ sessions: [], incidents: [], tickets: [], demo: false }); setSelectedId(null); setShowSettings(false); setToast('Datos eliminados.')
  }
  const openTicket = (sessionId = '') => { setEditingTicketId(null); setTicketForm({ ...emptyTicket(sessionId ? selectedDate : localDate()), sessionId }); setPage('tickets'); setModal('ticket') }
  const editTicket = (ticket: Ticket) => { setEditingTicketId(ticket.id); setTicketForm({ title: ticket.title, detail: ticket.detail, dueDate: ticket.dueDate, dueTime: ticket.dueTime, priority: ticket.priority, sessionId: ticket.sessionId }); setModal('ticket') }
  const saveTicket = (event: FormEvent) => {
    event.preventDefault()
    if (!ticketForm.title.trim()) { setToast('Escribe un título para el ticket.'); return }
    const ticket: Ticket = { ...ticketForm, title: ticketForm.title.trim(), detail: ticketForm.detail.trim(), id: editingTicketId ?? uid(), resolved: data.tickets.find(t => t.id === editingTicketId)?.resolved ?? false }
    setData(prev => ({ ...prev, tickets: editingTicketId ? prev.tickets.map(t => t.id === editingTicketId ? ticket : t) : [...prev.tickets, ticket] }))
    setModal(null); setToast(editingTicketId ? 'Ticket actualizado.' : 'Ticket creado para recordarlo.')
  }
  const toggleTicket = (id: string) => setData(prev => ({ ...prev, tickets: prev.tickets.map(t => t.id === id ? { ...t, resolved: !t.resolved } : t) }))
  const deleteTicket = (id: string) => { if (window.confirm('¿Eliminar este ticket?')) setData(prev => ({ ...prev, tickets: prev.tickets.filter(t => t.id !== id) })) }
  const openIncident = (sessionId = '') => { setIncidentSession(sessionId); setIncidentDate(sessionId ? selectedDate : localDate()); setIncidentText(''); setModal('incident') }

  return <div className="app-shell">
    {mobileNav && <div className="nav-scrim" onClick={() => setMobileNav(false)} />}
    <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
      <div className="brand"><div className="brand-icon" aria-hidden="true"><span className="brand-glyph">a<span>·</span></span></div><div><strong>AulaLista<span>.</span></strong></div><button className="mobile-close icon-button" onClick={() => setMobileNav(false)} aria-label="Cerrar menú"><X size={20} /></button></div>
      <nav className="navigation" aria-label="Navegación principal">
        <button className={page === 'dashboard' ? 'nav-item active' : 'nav-item'} onClick={() => navigate('dashboard')}><LayoutDashboard size={19} /> Mi jornada</button>
        <button className={page === 'agenda' ? 'nav-item active' : 'nav-item'} onClick={() => navigate('agenda')}><CalendarDays size={19} /> Agenda de clases</button>
        <button className={page === 'incidents' ? 'nav-item active' : 'nav-item'} onClick={() => navigate('incidents')}><CircleAlert size={19} /> Incidencias {data.incidents.filter(i => !i.resolved).length > 0 && <span className="nav-count">{data.incidents.filter(i => !i.resolved).length}</span>}</button>
        <button className={page === 'tickets' ? 'nav-item active' : 'nav-item'} onClick={() => navigate('tickets')}><TicketIcon size={19} /> Tickets {pendingTickets.length > 0 && <span className="nav-count">{pendingTickets.length}</span>}</button>
      </nav>
      <div className="sidebar-bottom">
        <div className="tip-card"><strong>La clase empieza antes de que entre el docente.</strong><p>Un vistazo al horario. Un salón preparado. Todo en su lugar.</p><div className="tip-lines" aria-hidden="true"><span /><span /><span /></div></div>
        <div className="settings-wrap"><button className="settings-button" onClick={() => setShowSettings(!showSettings)}><Settings2 size={18} /> Datos y ajustes <ChevronDown size={15} className={showSettings ? 'rotate' : ''} /></button>{showSettings && <div className="settings-menu"><button onClick={exportCsv}><Download size={16} /> Exportar clases CSV</button><button onClick={downloadBackup}><DatabaseBackup size={16} /> Descargar respaldo JSON (sin PDFs)</button><button onClick={() => backupInput.current?.click()}><Upload size={16} /> Restaurar respaldo JSON</button><button className="danger-text" onClick={clearAll}><Trash2 size={16} /> Borrar todos los datos</button></div>}</div>
        <input ref={backupInput} type="file" accept=".json,application/json" className="visually-hidden" aria-label="Seleccionar copia de seguridad JSON" onChange={e => void restoreBackup(e.target.files?.[0])} />
        <div className="local-note"><ShieldCheck size={16} /> Guardado en este dispositivo</div>
      </div>
    </aside>

    <main className="main-content">
      <header className="topbar"><div className="topbar-left"><button className="menu-button icon-button" onClick={() => setMobileNav(true)} aria-label="Abrir menú"><Menu size={22} /></button><span className="breadcrumb-current">{page === 'dashboard' ? 'Mi jornada' : page === 'agenda' ? 'Agenda de clases' : page === 'tickets' ? 'Tickets' : 'Incidencias'}</span></div><div className="topbar-right"><span className="today-pill"><span className="green-dot" /> {dateLabel(localDate(), { day: 'numeric', month: 'long', year: 'numeric' })}</span><span className="avatar" title="Mi espacio">AL</span></div></header>
      <div className="content-wrap">
        {data.demo && <div className="demo-banner"><Sparkles size={17} /><span>Estás viendo clases de ejemplo. Puedes editarlas o empezar con tu propia agenda.</span><button onClick={clearDemo}>Empezar desde cero <ArrowRight size={15} /></button></div>}
        {data.sessions.some(s => s.id.startsWith('pdf-semana15-')) && <div className="source-banner"><ClipboardCheck size={17} /><span>Agenda basada en la lista de asistencia · Universidad del Istmo, sede David · 14–18 dic 2026. Solo nombres y apellidos, sin cédulas.</span></div>}
        {page === 'dashboard' && <>
          <section className="page-heading dashboard-hero"><div className="hero-copy"><h1>Todo listo <em>antes<br />de empezar.</em></h1><p>Horarios, salones y pendientes. Tu jornada en una sola vista.</p></div><div className="hero-aside"><div className="hero-dateplate" aria-hidden="true"><span>{dateLabel(selectedDate, { weekday: 'long' })}</span><strong>{dateLabel(selectedDate, { day: '2-digit' })}</strong><span>{dateLabel(selectedDate, { month: 'long', year: 'numeric' })}</span></div><div className="heading-actions"><button className="secondary-button" onClick={() => openKind('makeup')}><RotateCcw size={16} /> Reposición</button><button className="primary-button" onClick={openNew}><Plus size={19} strokeWidth={2.5} /> Nueva clase</button></div></div></section>
          <div className="date-controls"><div className="date-title"><CalendarDays size={19} /><strong>{dateLabel(selectedDate, { weekday: 'long', day: 'numeric', month: 'long' })}</strong>{selectedDate === localDate() && <span className="today-tag">Hoy</span>}</div><div className="date-actions"><button className="text-button" onClick={() => { setSelectedDate(localDate()); setSelectedId(null) }}>Ir a hoy</button><button className="outline-icon" onClick={() => changeDate(-1)} aria-label="Día anterior"><ChevronLeft size={18} /></button><button className="outline-icon" onClick={() => changeDate(1)} aria-label="Día siguiente"><ChevronRight size={18} /></button><input type="date" aria-label="Elegir fecha" value={selectedDate} onChange={e => { if (e.target.value) { setSelectedDate(e.target.value); setSelectedId(null) } }} className="date-input" /></div></div>
          <div className="stats-grid"><Stat icon={<CalendarDays size={22} />} label="Actividades programadas" value={daySessions.length} color="teal" /><Stat icon={<CheckCircle2 size={22} />} label="Salones listos" value={completed} color="green" /><Stat icon={<Clock3 size={22} />} label="Por preparar" value={pending} color="amber" /><Stat icon={<CircleAlert size={22} />} label="Incidencias abiertas" value={dayIncidents.filter(i => !i.resolved).length} color="rose" /></div>
          <div className="ticket-reminder"><div className="ticket-reminder-icon"><TicketIcon size={20} /></div><div><strong>{dueTickets.length ? `${dueTickets.length} ticket${dueTickets.length === 1 ? '' : 's'} pendiente${dueTickets.length === 1 ? '' : 's'} para hoy o antes` : pendingTickets.length ? `${pendingTickets.length} ticket${pendingTickets.length === 1 ? '' : 's'} en seguimiento` : 'Tus pendientes, en un solo lugar'}</strong><p>{pendingTickets.length ? pendingTickets.slice(0, 2).map(t => t.title).join(' · ') : 'Crea tickets para recordar entregas, reparaciones o gestiones.'}</p></div><button onClick={() => navigate('tickets')}>Ver tickets <ArrowRight size={16} /></button></div>
          {daySessions.length ? <div className="dashboard-grid">
            <section className="panel schedule-panel"><div className="panel-heading"><div><h2>Clases y eventos <span className="heading-count">{daySessions.length}</span></h2></div><button className="inline-link" onClick={() => navigate('agenda')}>Ver agenda <ArrowRight size={16} /></button></div><div className="session-list">{daySessions.map(s => <button key={s.id} className="session-row" onClick={() => openPrep(s)} aria-label={`Ver detalles y tareas de ${s.subject}`}><div className="session-time"><strong>{s.start}</strong><span>{s.end}</span></div><div className="session-marker"><span /></div><div className="session-info"><strong>{s.kind !== 'class' && <span className={`kind-badge ${s.kind}`}>{kindLabel(s.kind)}</span>}{s.subject}</strong><span><MapPin size={14} /> {s.room}{s.professor && <> <i /> <UserRound size={14} /> {s.professor}</>}</span></div><span className={`status-chip ${doneCount(s) === 4 ? 'ready' : doneCount(s) > 0 ? 'progress' : 'waiting'}`}>{doneCount(s) === 4 ? 'Listo' : doneCount(s) > 0 ? 'En progreso' : 'Pendiente'}</span><ChevronRight size={17} className="row-arrow" /></button>)}</div></section>
          </div> : <div className="empty-state"><div className="empty-icon"><CalendarDays size={29} /></div><h2>No hay clases para este día</h2><p>Agrega una clase y lleva el control de todo lo que debes preparar.</p><button className="primary-button" onClick={openNew}><Plus size={18} /> Agregar clase</button></div>}
        </>}
        {page === 'agenda' && <><section className="page-heading"><div><h1>Agenda de <em>clases.</em></h1><p>Clases, reposiciones y eventos en un solo lugar.</p></div><div className="heading-actions"><button className="secondary-button" onClick={openRepeat}><Copy size={16} /> Repetir semana</button><button className="secondary-button" onClick={() => openKind('makeup')}><RotateCcw size={16} /> Reposición</button><button className="secondary-button" onClick={() => openKind('event')}><CalendarPlus size={16} /> Evento</button><button className="secondary-button" disabled={importBusy} onClick={() => scheduleInput.current?.click()}><Upload size={16} /> {importBusy ? 'Leyendo PDF…' : 'Importar PDF de clases'}</button><input ref={scheduleInput} type="file" accept=".pdf,application/pdf" className="visually-hidden" aria-label="Seleccionar PDF de horarios" onChange={e => void readSchedule(e.target.files?.[0])} /><button className="primary-button" onClick={openNew}><Plus size={19} /> Nueva clase</button></div></section><div className="agenda-filter"><div className="filter-toggle"><button className={agendaView === 'week' ? 'active' : ''} onClick={() => setAgendaView('week')}>Por semana</button><button className={agendaView === 'all' ? 'active' : ''} onClick={() => setAgendaView('all')}>Todas</button></div>{agendaView === 'week' && <div className="week-navigation"><button className="outline-icon" onClick={() => changeDate(-7)} aria-label="Semana anterior"><ChevronLeft size={17} /></button><span>{dateLabel(weekMonday(selectedDate), { day: 'numeric', month: 'short' })} – {dateLabel(addDays(weekMonday(selectedDate), 6), { day: 'numeric', month: 'short', year: 'numeric' })}</span><button className="outline-icon" onClick={() => changeDate(7)} aria-label="Semana siguiente"><ChevronRight size={17} /></button><button className="text-button" onClick={() => { setSelectedDate(localDate()); setSelectedId(null) }}>Esta semana</button></div>}</div><section className="panel full-panel"><div className="list-toolbar"><div><h2>Actividades <span className="heading-count">{data.sessions.length}</span></h2></div><div className="search-box"><Search size={18} /><input placeholder="Buscar clase, docente o salón..." aria-label="Buscar clases" value={search} onChange={e => setSearch(e.target.value)} /></div></div>{agendaSessions.length ? <div className="agenda-list">{agendaSessions.map(s => <div className="agenda-row" key={s.id}><div className="agenda-date"><strong>{dateLabel(s.date, { day: '2-digit' })}</strong><span>{dateLabel(s.date, { month: 'short' }).replace('.', '')}</span></div><div className="agenda-details"><strong>{s.kind !== 'class' && <span className={`kind-badge ${s.kind}`}>{kindLabel(s.kind)}</span>}{s.subject}</strong><span><Clock3 size={14} /> {s.start} – {s.end} <i /> <MapPin size={14} /> {s.room}{s.professor && <> <i /> <UserRound size={14} /> {s.professor}</>}</span></div><span className={`status-chip ${doneCount(s) === 4 ? 'ready' : doneCount(s) > 0 ? 'progress' : 'waiting'}`}>{doneCount(s)}/4 tareas</span><button className="outline-icon" onClick={() => openPrep(s)} aria-label={`Ver preparación de ${s.subject}`} title="Ver preparación"><ArrowRight size={17} /></button><button className="outline-icon" onClick={() => openEdit(s)} aria-label={`Editar ${s.subject}`} title="Editar clase"><Pencil size={16} /></button></div>)}</div> : <div className="empty-state compact"><div className="empty-icon"><CalendarDays size={27} /></div><h2>{search ? 'No encontramos resultados' : agendaView === 'week' ? 'No hay clases esta semana' : 'Tu agenda está vacía'}</h2><p>{search ? 'Prueba con otra búsqueda.' : agendaView === 'week' ? 'Puedes repetir otra semana o agregar una nueva clase.' : 'Agrega tu primera clase para comenzar.'}</p>{!search && <button className="primary-button" onClick={openNew}><Plus size={18} /> Agregar clase</button>}</div>}</section></>}
        {page === 'incidents' && <><section className="page-heading"><div><h1>Registro de <em>incidencias.</em></h1><p>Anota los problemas del salón y haz seguimiento hasta resolverlos.</p></div><button className="primary-button" onClick={() => openIncident()}><Plus size={19} /> Nueva incidencia</button></section><div className="incident-summary"><span className="summary-icon"><CircleAlert size={21} /></span><div><strong>{data.incidents.filter(i => !i.resolved).length} incidencias pendientes</strong><p>Marca como resueltas las incidencias una vez atendidas.</p></div></div><section className="panel full-panel"><div className="list-toolbar"><div><h2>Todas las incidencias <span className="heading-count">{data.incidents.length}</span></h2></div></div>{data.incidents.length ? <div className="incident-list">{[...data.incidents].sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`)).map(i => { const related = data.sessions.find(s => s.id === i.sessionId); return <div className="incident-row" key={i.id}><div className={`incident-symbol ${i.resolved ? 'resolved' : ''}`}>{i.resolved ? <Check size={19} /> : <CircleAlert size={19} />}</div><div className="incident-detail"><strong>{i.detail}</strong><span>{dateLabel(i.date, { day: 'numeric', month: 'long', year: 'numeric' })} · {i.time}{related ? ` · ${related.room} · ${related.subject}` : ''}</span></div><button className={`resolve-button ${i.resolved ? 'resolved' : ''}`} onClick={() => toggleIncident(i.id)}>{i.resolved ? 'Resuelta' : 'Marcar resuelta'}</button><button className="mini-icon delete-icon" onClick={() => { if (window.confirm('¿Eliminar esta incidencia?')) setData(prev => ({ ...prev, incidents: prev.incidents.filter(item => item.id !== i.id) })) }} aria-label="Eliminar incidencia"><Trash2 size={17} /></button></div> })}</div> : <div className="empty-state compact"><div className="empty-icon"><CheckCircle2 size={28} /></div><h2>Sin incidencias registradas</h2><p>Si surge algún problema durante una clase, regístralo aquí.</p><button className="primary-button" onClick={() => openIncident()}><Plus size={18} /> Registrar incidencia</button></div>}</section></>}
        {page === 'tickets' && <><section className="page-heading"><div><h1>Tus <em>tickets.</em></h1><p>Registra pendientes, asígnales prioridad y márcalos al resolverlos.</p></div><button className="primary-button" onClick={() => openTicket()}><Plus size={19} /> Nuevo ticket</button></section><div className="ticket-overview"><div className="ticket-overview-icon"><TicketIcon size={22} /></div><div><strong>{pendingTickets.length} pendientes · {dueTickets.length} para hoy o vencidos</strong><p>Los tickets son recordatorios personales; no envían notificaciones automáticas.</p></div></div><div className="agenda-filter ticket-filter"><div className="filter-toggle"><button className={ticketFilter === 'pending' ? 'active' : ''} onClick={() => setTicketFilter('pending')}>Pendientes</button><button className={ticketFilter === 'all' ? 'active' : ''} onClick={() => setTicketFilter('all')}>Todos</button></div></div><section className="panel full-panel"><div className="list-toolbar"><div><h2>{ticketFilter === 'pending' ? 'Por resolver' : 'Todos los tickets'} <span className="heading-count">{visibleTickets.length}</span></h2></div></div>{visibleTickets.length ? <div className="ticket-list">{visibleTickets.map(t => { const related = data.sessions.find(s => s.id === t.sessionId); const overdue = !t.resolved && (t.dueDate < localDate() || t.dueDate === localDate() && !!t.dueTime && t.dueTime < new Date().toTimeString().slice(0, 5)); return <article className={`ticket-row ${t.resolved ? 'ticket-done' : ''}`} key={t.id}><button className={`ticket-check ${t.resolved ? 'checked' : ''}`} onClick={() => toggleTicket(t.id)} aria-label={t.resolved ? `Reabrir ${t.title}` : `Completar ${t.title}`} aria-pressed={t.resolved}>{t.resolved && <Check size={17} />}</button><div className="ticket-body"><div className="ticket-title"><strong>{t.title}</strong><span className={`priority-badge ${t.priority}`}><Flag size={12} /> {t.priority}</span></div>{t.detail && <p>{t.detail}</p>}<div className="ticket-meta"><span className={overdue ? 'overdue' : ''}><CalendarDays size={14} /> {t.dueDate === localDate() ? 'Hoy' : dateLabel(t.dueDate, { day: 'numeric', month: 'short', year: 'numeric' })}{t.dueTime && ` · ${t.dueTime}`}{overdue && ' · Vencido'}</span>{related && <span><MapPin size={14} /> {related.subject} · {related.room}</span>}</div></div><button className="outline-icon" onClick={() => editTicket(t)} aria-label={`Editar ${t.title}`}><Pencil size={16} /></button><button className="mini-icon delete-icon" onClick={() => deleteTicket(t.id)} aria-label={`Eliminar ${t.title}`}><Trash2 size={17} /></button></article> })}</div> : <div className="empty-state compact"><div className="empty-icon"><TicketIcon size={27} /></div><h2>{ticketFilter === 'pending' && data.tickets.length ? '¡Todo al día!' : 'Aún no hay tickets'}</h2><p>{ticketFilter === 'pending' && data.tickets.length ? 'No tienes pendientes por resolver.' : 'Crea uno para no olvidar una gestión importante.'}</p><button className="primary-button" onClick={() => openTicket()}><Plus size={18} /> Crear ticket</button></div>}</section></>}
        <footer className="page-footer"><span>AulaLista <span className="footer-dot">·</span> Un apoyo para cada clase</span><span>Tus datos permanecen en este navegador</span></footer>
      </div>
    </main>

    {modal && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setModal(null) }}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div className="modal-header"><div><h2 id="modal-title">{modal === 'session' ? editingId ? 'Editar actividad' : `Nueva ${form.kind === 'makeup' ? 'reposición' : form.kind === 'event' ? 'actividad' : 'clase'}` : modal === 'repeat' ? 'Repetir semana' : modal === 'ticket' ? editingTicketId ? 'Editar ticket' : 'Nuevo ticket' : modal === 'prep' ? selected?.subject ?? 'Actividad' : modal === 'import' ? 'Confirmar clases del PDF' : 'Nueva incidencia'}</h2></div><button className="outline-icon" onClick={() => setModal(null)} aria-label="Cerrar"><X size={19} /></button></div>
        {modal === 'import' ? <div className="import-preview">
          <p><strong>{importName}</strong> · {importRows.length} clases detectadas. Revisa y corrige antes de agregarlas. Solo se importan materia, fecha, horario, salón y nombre y apellido del docente; no se leen cédulas.</p>
          {importAssumedYear && <p className="import-warning">No encontré el año en el documento. Usé {selectedDate.slice(0, 4)}; revisa las fechas.</p>}
          <div className="import-controls"><span>{importRows.filter(item => item.selected).length} seleccionadas</span><button type="button" onClick={() => setImportRows(rows => rows.map(item => ({ ...item, selected: !isDuplicate(data.sessions, item.row) && !hasConflict(data.sessions, item.row) })))}>Seleccionar disponibles</button><button type="button" onClick={() => setImportRows(rows => rows.map(item => ({ ...item, selected: false })))}>Ninguna</button></div>
          <div className="import-list">{importRows.map(({ row, selected: checked }, index) => { const duplicate = isDuplicate(data.sessions, row); const conflict = hasConflict(data.sessions, row); return <div className="import-row" key={index}><label className="import-row-title"><input type="checkbox" checked={checked} onChange={e => setImportRows(rows => rows.map((item, i) => i === index ? { ...item, selected: e.target.checked } : item))} /><span><strong>{row.subject}</strong><small>{row.date} · {row.start}–{row.end} · {row.room} · {row.professor}</small></span></label>{(duplicate || conflict || !isValidClass(row)) && <span className="import-flag">{duplicate ? 'Ya existe' : conflict ? 'Cruce de salón' : 'Datos incompletos'}</span>}<details><summary>Revisar / corregir</summary><div className="import-fields"><label>Fecha<input type="date" value={row.date} onChange={e => updateImportRow(index, { date: e.target.value })} /></label><label>Inicio<input type="time" value={row.start} onChange={e => updateImportRow(index, { start: e.target.value })} /></label><label>Fin<input type="time" value={row.end} onChange={e => updateImportRow(index, { end: e.target.value })} /></label><label>Materia<input value={row.subject} maxLength={100} onChange={e => updateImportRow(index, { subject: e.target.value })} /></label><label>Salón<input value={row.room} maxLength={60} onChange={e => updateImportRow(index, { room: e.target.value })} /></label><label>Docente (nombre y apellido)<input value={row.professor} maxLength={100} onChange={e => updateImportRow(index, { professor: e.target.value })} /></label></div></details></div> })}</div>
          <div className="modal-actions"><button className="secondary-button" onClick={() => setModal(null)}>Cancelar</button><button className="primary-button" onClick={confirmImport} disabled={!importRows.some(item => item.selected)}><Check size={16} /> Agregar clases seleccionadas</button></div>
        </div> : modal === 'prep' ? selected && <div className="prep-detail">
          <div className="prep-meta"><span><MapPin size={15} /> {selected.room}</span><span><Clock3 size={15} /> {selected.start} – {selected.end}</span>{selected.professor && <span><UserRound size={15} /> {selected.professor}</span>}</div>
          {selected.kind === 'makeup' && selected.relatedId && <p className="prep-context">Reposición de {data.sessions.find(s => s.id === selected.relatedId)?.date ?? 'clase anterior'}</p>}
          <div className="prep-detail-label"><strong>Tareas</strong><span>{doneCount(selected)} de 4</span></div>
          <div className="checklist">{checklist.map(({ key, label, Icon }) => <button key={key} className={`check-item ${selected.checks[key] ? 'checked' : ''}`} onClick={() => toggleCheck(selected.id, key)} aria-pressed={selected.checks[key]}><span className="check-icon"><Icon size={19} /></span><span className="check-copy"><strong>{selected.kind === 'event' && key === 'welcome' ? 'Responsable recibido' : selected.kind === 'event' && key === 'pencil' ? 'Material entregado' : label}</strong></span><span className="check-box">{selected.checks[key] && <Check size={15} strokeWidth={3} />}</span></button>)}</div>
          {selected.note && <p className="prep-context"><Lightbulb size={15} /> {selected.note}</p>}
          <div className="pdf-section"><div className="prep-detail-label"><strong>PDFs de esta clase</strong><span>{pdfs.length}</span></div>
            <input ref={pdfInput} type="file" accept=".pdf,application/pdf" multiple className="visually-hidden" aria-label="Seleccionar PDFs para esta clase" onChange={e => void attachPdfs(e.target.files)} />
            {pdfs.map(pdf => <div className="pdf-row" key={pdf.id}><FileText size={17} /><span title={pdf.name}>{pdf.name}<small>{(pdf.size / 1024 / 1024).toFixed(1)} MB</small></span><button type="button" onClick={() => void downloadPdf(pdf.id)} aria-label={`Descargar ${pdf.name}`}><Download size={17} /></button><button type="button" onClick={() => void deletePdf(pdf.id)} aria-label={`Eliminar ${pdf.name}`}><Trash2 size={17} /></button></div>)}
            <button type="button" className="pdf-add" disabled={pdfBusy} onClick={() => pdfInput.current?.click()}><Plus size={16} /> {pdfBusy ? 'Guardando…' : 'Adjuntar PDF'}</button>
            <p className="pdf-help">Solo en este navegador · Máximo 15 MB por archivo · No se incluyen en el respaldo JSON.</p>
          </div>
          <div className="prep-detail-actions"><button onClick={() => openEdit(selected)}><Pencil size={16} /> Editar</button><button onClick={() => openIncident(selected.id)}><CircleAlert size={16} /> Incidencia</button><button onClick={() => openTicket(selected.id)}><TicketIcon size={16} /> Ticket</button>{selected.kind === 'class' && <button onClick={() => openKind('makeup', selected)}><RotateCcw size={16} /> Reponer</button>}</div>
        </div> : modal === 'session' ? <form onSubmit={saveSession} className="modal-form">
          <label>Tipo de actividad <select value={form.kind} onChange={e => setForm({ ...form, kind: e.target.value as SessionKind, relatedId: '' })}><option value="class">Clase regular</option><option value="makeup">Reposición de clase</option><option value="event">Evento</option></select></label>
          {form.kind === 'makeup' && <label>Clase original (opcional) <select value={form.relatedId} onChange={e => { const original = data.sessions.find(s => s.id === e.target.value); setForm({ ...form, relatedId: e.target.value, subject: original?.subject ?? form.subject, professor: original?.professor ?? form.professor, room: original?.room ?? form.room }) }}><option value="">Seleccionar clase original</option>{sorted(data.sessions.filter(s => s.kind === 'class' && s.id !== editingId)).map(s => <option value={s.id} key={s.id}>{s.date} · {s.subject} · {s.professor}</option>)}</select></label>}
          <label>{form.kind === 'event' ? 'Nombre del evento' : 'Materia o nombre de la clase'} <input required maxLength={100} placeholder={form.kind === 'event' ? 'Ej. Conferencia de bienvenida' : 'Ej. Introducción a la programación'} value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })} /></label>
          <div className="form-grid"><label>Fecha <input required type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} /></label><label>Salón <input required maxLength={60} placeholder="Ej. Auditorio" value={form.room} onChange={e => setForm({ ...form, room: e.target.value })} /></label></div>
          <div className="form-grid"><label>Hora de inicio <input required type="time" value={form.start} onChange={e => setForm({ ...form, start: e.target.value })} /></label><label>Hora de fin <input required type="time" value={form.end} onChange={e => setForm({ ...form, end: e.target.value })} /></label></div>
          <label>{form.kind === 'event' ? 'Responsable (opcional)' : 'Docente'} <input required={form.kind !== 'event'} maxLength={100} placeholder={form.kind === 'event' ? 'Persona encargada del evento' : 'Ej. Ana Rodríguez'} value={form.professor} onChange={e => setForm({ ...form, professor: e.target.value })} /></label>
          {conflict && <div className="conflict-warning" role="alert"><CircleAlert size={18} /><span><strong>Posible cruce de salón</strong> “{conflict.subject}” usa {conflict.room} de {conflict.start} a {conflict.end}. Puedes guardar igualmente si es intencional.</span></div>}
          <label>Nota para preparar el salón <textarea rows={3} maxLength={300} placeholder="Algo especial que debas recordar (opcional)" value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} /></label>
          <div className="modal-actions">{editingId && <button type="button" className="delete-button" onClick={() => { const s = data.sessions.find(item => item.id === editingId); if (s) removeSession(s) }}><Trash2 size={17} /> Eliminar</button>}<button type="button" className="secondary-button" onClick={() => setModal(null)}>Cancelar</button><button type="submit" className="primary-button">{editingId ? 'Guardar cambios' : 'Agregar actividad'}</button></div>
        </form> : modal === 'repeat' ? <form onSubmit={repeatWeek} className="modal-form">
          <p className="form-intro">Copia solo las clases regulares. Las reposiciones, eventos e incidencias no se repiten; la preparación comienza de cero.</p>
          <label>Semana de origen (elige cualquier día) <input required type="date" value={sourceWeek} onChange={e => { if (e.target.value) setSourceWeek(e.target.value) }} /></label><div className="week-preview"><CalendarDays size={18} /><span>{sourceCount} clases · {dateLabel(weekMonday(sourceWeek), { day: 'numeric', month: 'short' })} – {dateLabel(addDays(weekMonday(sourceWeek), 6), { day: 'numeric', month: 'short', year: 'numeric' })}</span></div>
          <label>Semana de destino (elige cualquier día) <input required type="date" value={targetWeek} onChange={e => { if (e.target.value) setTargetWeek(e.target.value) }} /></label><p className="form-help">Destino: {dateLabel(weekMonday(targetWeek), { day: 'numeric', month: 'short' })} – {dateLabel(addDays(weekMonday(targetWeek), 6), { day: 'numeric', month: 'short', year: 'numeric' })}. Se omitirán duplicados o cruces de salón.</p>
          <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setModal(null)}>Cancelar</button><button type="submit" className="primary-button" disabled={!sourceCount || weekMonday(sourceWeek) === weekMonday(targetWeek)}><Copy size={17} /> Copiar clases</button></div>
        </form> : modal === 'ticket' ? <form onSubmit={saveTicket} className="modal-form">
          <label>¿Qué necesitas recordar? <input required maxLength={120} placeholder="Ej. Dar seguimiento al aire del auditorio" value={ticketForm.title} onChange={e => setTicketForm({ ...ticketForm, title: e.target.value })} /></label>
          <div className="form-grid"><label>Fecha límite <input required type="date" value={ticketForm.dueDate} onChange={e => setTicketForm({ ...ticketForm, dueDate: e.target.value })} /></label><label>Hora (opcional) <input type="time" value={ticketForm.dueTime} onChange={e => setTicketForm({ ...ticketForm, dueTime: e.target.value })} /></label></div>
          <label>Prioridad <select value={ticketForm.priority} onChange={e => setTicketForm({ ...ticketForm, priority: e.target.value as Ticket['priority'] })}><option value="alta">Alta</option><option value="media">Media</option><option value="baja">Baja</option></select></label>
          <label>Actividad relacionada (opcional) <select value={ticketForm.sessionId} onChange={e => setTicketForm({ ...ticketForm, sessionId: e.target.value })}><option value="">Sin actividad específica</option>{sorted(data.sessions).map(s => <option key={s.id} value={s.id}>{s.date} · {s.subject} · {s.room}</option>)}</select></label>
          <label>Detalles (opcional) <textarea rows={4} maxLength={500} placeholder="Anota lo que falta por hacer o a quién consultar..." value={ticketForm.detail} onChange={e => setTicketForm({ ...ticketForm, detail: e.target.value })} /></label>
          <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setModal(null)}>Cancelar</button><button type="submit" className="primary-button">{editingTicketId ? 'Guardar cambios' : 'Crear ticket'}</button></div>
        </form> : <form onSubmit={addIncident} className="modal-form">
          <label>Fecha de la incidencia <input required type="date" value={incidentDate} onChange={e => { if (e.target.value) { setIncidentDate(e.target.value); setIncidentSession('') } }} /></label><label>Actividad relacionada <select value={incidentSession} onChange={e => setIncidentSession(e.target.value)}><option value="">Sin actividad específica</option>{sorted(data.sessions.filter(s => s.date === incidentDate)).map(s => <option key={s.id} value={s.id}>{s.start} · {s.subject} · {s.room}</option>)}</select></label>
          <label>¿Qué pasó? <textarea required autoFocus rows={5} maxLength={500} placeholder="Ej. El aire acondicionado no enciende en el salón..." value={incidentText} onChange={e => setIncidentText(e.target.value)} /></label><p className="form-help">Se registrará el {dateLabel(incidentDate, { day: 'numeric', month: 'long', year: 'numeric' })}.</p><div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setModal(null)}>Cancelar</button><button type="submit" className="primary-button">Guardar incidencia</button></div>
        </form>}
      </div>
    </div>}
    {toast && <div className="toast" role="status"><CheckCircle2 size={18} /> {toast}</div>}
  </div>
}

function Stat({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: number; color: string }) {
  return <div className="stat-card"><div className={`stat-icon ${color}`}>{icon}</div><div><span>{label}</span><strong>{String(value).padStart(2, '0')}</strong></div><MoreHorizontal size={19} className="stat-decoration" /></div>
}

export default App
