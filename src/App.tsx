import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { pdfSchedule } from './schedule'
import type { ChecklistKey, Session, Incident, Data } from './types'
import { addDays, dateFromString, duplicateWeek, localDate, parseBackup, roomConflict, sessionsInWeek, weekMonday } from './operations'
import {
  AirVent, ArrowRight, Bell, CalendarDays, Check, CheckCircle2, ChevronDown,
  ChevronLeft, ChevronRight, CircleAlert, ClipboardCheck, Clock3, Download,
  GraduationCap, LayoutDashboard, Lightbulb, MapPin, Menu, MoreHorizontal,
  Pencil, Plus, Projector, Search, Settings2, ShieldCheck, Sparkles, Trash2,
  Copy, Upload, DatabaseBackup,
  UserRound, X
} from 'lucide-react'

type Page = 'dashboard' | 'agenda' | 'incidents'

const STORAGE_KEY = 'aulalista-v1'
const emptyChecks = (): Record<ChecklistKey, boolean> => ({ air: false, pencil: false, projector: false, welcome: false })
const dateLabel = (value: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('es-PA', options).format(dateFromString(value))
const uid = () => typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`
const importedSessions = (): Session[] => pdfSchedule.map(s => ({ ...s, note: '', checks: emptyChecks() }))
const initialData = (): Data => ({ demo: false, sessions: importedSessions(), incidents: [] })
const loadData = (): Data => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed.sessions) && Array.isArray(parsed.incidents)) {
        // Replace the old sample schedule, without touching real classes or incident logs.
        if (parsed.demo && parsed.sessions.every((s: Session) => s.id?.startsWith('sample-')) && parsed.incidents.length === 0) return initialData()
        return parsed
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
const emptyForm = (date: string): Omit<Session, 'id' | 'checks'> => ({ date, start: '08:00', end: '09:30', subject: '', professor: '', room: '', note: '' })

function App() {
  const [data, setData] = useState<Data>(loadData)
  const [page, setPage] = useState<Page>('dashboard')
  const [selectedDate, setSelectedDate] = useState(localDate)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [modal, setModal] = useState<'session' | 'incident' | 'repeat' | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState(emptyForm(localDate()))
  const [incidentText, setIncidentText] = useState('')
  const [incidentSession, setIncidentSession] = useState('')
  const [incidentDate, setIncidentDate] = useState(localDate)
  const [sourceWeek, setSourceWeek] = useState(weekMonday(localDate()))
  const [targetWeek, setTargetWeek] = useState(addDays(weekMonday(localDate()), 7))
  const backupInput = useRef<HTMLInputElement>(null)
  const [search, setSearch] = useState('')
  const [agendaView, setAgendaView] = useState<'week' | 'all'>('week')
  const [mobileNav, setMobileNav] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [toast, setToast] = useState('')

  useEffect(() => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)) } catch { /* Storage may be disabled. */ } }, [data])
  useEffect(() => { if (!toast) return; const timeout = setTimeout(() => setToast(''), 3500); return () => clearTimeout(timeout) }, [toast])
  useEffect(() => { if (!modal) return; const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setModal(null) }; window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey) }, [modal])

  const daySessions = useMemo(() => sorted(data.sessions.filter(s => s.date === selectedDate)), [data.sessions, selectedDate])
  const selected = daySessions.find(s => s.id === selectedId) ?? daySessions.find(s => doneCount(s) < 4) ?? daySessions[0]
  const completed = daySessions.filter(s => doneCount(s) === 4).length
  const pending = daySessions.length - completed
  const dayIncidents = data.incidents.filter(i => i.date === selectedDate)
  const conflict = form.room && form.end > form.start ? roomConflict(data.sessions, form, editingId) : undefined
  const sourceCount = sessionsInWeek(data.sessions, sourceWeek).length
  const agendaSessions = sorted(data.sessions).filter(s => agendaView === 'all' || weekMonday(s.date) === weekMonday(selectedDate)).filter(s => `${s.subject} ${s.professor} ${s.room}`.toLowerCase().includes(search.toLowerCase()))

  const navigate = (target: Page) => { setPage(target); setMobileNav(false); setShowSettings(false) }
  const changeDate = (days: number) => { const d = dateFromString(selectedDate); d.setDate(d.getDate() + days); setSelectedDate(localDate(d)); setSelectedId(null) }
  const openNew = () => { setEditingId(null); setForm(emptyForm(selectedDate)); setModal('session') }
  const openEdit = (session: Session) => { setEditingId(session.id); setForm({ date: session.date, start: session.start, end: session.end, subject: session.subject, professor: session.professor, room: session.room, note: session.note }); setModal('session') }
  const saveSession = (event: FormEvent) => {
    event.preventDefault()
    if (form.end <= form.start) { setToast('La hora de fin debe ser posterior al inicio.'); return }
    if (conflict && !window.confirm(`El salón ${form.room} ya está ocupado por “${conflict.subject}” (${conflict.start}–${conflict.end}). ¿Guardar esta clase de todos modos?`)) return
    const record: Session = { ...form, subject: form.subject.trim(), professor: form.professor.trim(), room: form.room.trim(), note: form.note.trim(), id: editingId ?? uid(), checks: data.sessions.find(s => s.id === editingId)?.checks ?? emptyChecks() }
    setData(prev => ({ ...prev, sessions: editingId ? prev.sessions.map(s => s.id === editingId ? record : s) : [...prev.sessions, record] }))
    setSelectedDate(record.date); setSelectedId(record.id); setModal(null); setToast(editingId ? 'Clase actualizada.' : 'Clase agregada a tu agenda.')
  }
  const removeSession = (session: Session) => {
    if (!window.confirm(`¿Eliminar la clase “${session.subject}”? También se eliminarán sus incidencias.`)) return
    setData(prev => ({ ...prev, sessions: prev.sessions.filter(s => s.id !== session.id), incidents: prev.incidents.filter(i => i.sessionId !== session.id) }))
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
  const importPdf = () => {
    const existing = new Set(data.sessions.map(s => s.id))
    const missing = importedSessions().filter(s => !existing.has(s.id))
    if (!missing.length) { setToast('Las clases del PDF ya están en tu agenda.'); return }
    setData(prev => ({ ...prev, demo: false, sessions: [...prev.sessions.filter(s => !(prev.demo && s.id.startsWith('sample-'))), ...missing] }))
    setSelectedDate('2026-12-16'); setSelectedId(null); setToast(`${missing.length} clases del PDF agregadas.`)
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
    const content = JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), sessions: data.sessions, incidents: data.incidents }, null, 2)
    const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }))
    const link = document.createElement('a'); link.href = url; link.download = `aulalista-respaldo-${localDate()}.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
    setShowSettings(false); setToast('Copia de seguridad descargada. Guárdala en un lugar seguro.')
  }
  const restoreBackup = async (file?: File) => {
    if (!file) return
    try {
      if (file.size > 2_000_000) throw new Error('Archivo demasiado grande (máximo 2 MB).')
      const restored = parseBackup(JSON.parse(await file.text()))
      if (!restored) throw new Error('El archivo no es un respaldo válido de AulaLista.')
      if (!window.confirm(`¿Reemplazar tus datos actuales por ${restored.sessions.length} clases y ${restored.incidents.length} incidencias del respaldo? Esta acción no se puede deshacer.`)) return
      setData(restored); setSelectedId(null); setSelectedDate(restored.sessions[0]?.date ?? localDate()); setShowSettings(false)
      setToast('Copia de seguridad restaurada.')
    } catch (error) { setToast(error instanceof SyntaxError ? 'El archivo no contiene JSON válido.' : error instanceof Error ? error.message : 'No se pudo leer el archivo.') }
    finally { if (backupInput.current) backupInput.current.value = '' }
  }
  const clearDemo = () => { setData({ sessions: [], incidents: [], demo: false }); setSelectedId(null); setToast('Lista vacía. Agrega tu primera clase.') }
  const clearAll = () => {
    if (!window.confirm('¿Eliminar todas las clases e incidencias guardadas en este navegador? Esta acción no se puede deshacer.')) return
    setData({ sessions: [], incidents: [], demo: false }); setSelectedId(null); setShowSettings(false); setToast('Datos eliminados.')
  }
  const openIncident = (sessionId = '') => { setIncidentSession(sessionId); setIncidentDate(sessionId ? selectedDate : localDate()); setIncidentText(''); setModal('incident') }

  return <div className="app-shell">
    {mobileNav && <div className="nav-scrim" onClick={() => setMobileNav(false)} />}
    <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
      <div className="brand"><div className="brand-icon"><GraduationCap size={23} strokeWidth={2.2} /></div><div><strong>AulaLista<span>.</span></strong><small>Asistente de salones</small></div><button className="mobile-close icon-button" onClick={() => setMobileNav(false)} aria-label="Cerrar menú"><X size={20} /></button></div>
      <div className="sidebar-section-label">ESPACIO DE TRABAJO</div>
      <nav className="navigation" aria-label="Navegación principal">
        <button className={page === 'dashboard' ? 'nav-item active' : 'nav-item'} onClick={() => navigate('dashboard')}><LayoutDashboard size={19} /> Mi jornada</button>
        <button className={page === 'agenda' ? 'nav-item active' : 'nav-item'} onClick={() => navigate('agenda')}><CalendarDays size={19} /> Agenda de clases</button>
        <button className={page === 'incidents' ? 'nav-item active' : 'nav-item'} onClick={() => navigate('incidents')}><CircleAlert size={19} /> Incidencias {data.incidents.filter(i => !i.resolved).length > 0 && <span className="nav-count">{data.incidents.filter(i => !i.resolved).length}</span>}</button>
      </nav>
      <div className="sidebar-bottom">
        <div className="tip-card"><div className="tip-icon"><Lightbulb size={19} /></div><strong>Un salón listo, una clase mejor.</strong><p>Marca cada paso mientras preparas el espacio para el docente.</p></div>
        <div className="settings-wrap"><button className="settings-button" onClick={() => setShowSettings(!showSettings)}><Settings2 size={18} /> Datos y ajustes <ChevronDown size={15} className={showSettings ? 'rotate' : ''} /></button>{showSettings && <div className="settings-menu"><button onClick={exportCsv}><Download size={16} /> Exportar clases CSV</button><button onClick={downloadBackup}><DatabaseBackup size={16} /> Descargar respaldo JSON</button><button onClick={() => backupInput.current?.click()}><Upload size={16} /> Restaurar respaldo JSON</button><button className="danger-text" onClick={clearAll}><Trash2 size={16} /> Borrar todos los datos</button></div>}</div>
        <input ref={backupInput} type="file" accept=".json,application/json" className="visually-hidden" aria-label="Seleccionar copia de seguridad JSON" onChange={e => void restoreBackup(e.target.files?.[0])} />
        <div className="local-note"><ShieldCheck size={16} /> Guardado en este dispositivo</div>
      </div>
    </aside>

    <main className="main-content">
      <header className="topbar"><div className="topbar-left"><button className="menu-button icon-button" onClick={() => setMobileNav(true)} aria-label="Abrir menú"><Menu size={22} /></button><span className="breadcrumb">Espacio de trabajo</span><ChevronRight size={15} className="breadcrumb-chevron" /><span className="breadcrumb-current">{page === 'dashboard' ? 'Mi jornada' : page === 'agenda' ? 'Agenda de clases' : 'Incidencias'}</span></div><div className="topbar-right"><span className="today-pill"><span className="green-dot" /> {dateLabel(localDate(), { day: 'numeric', month: 'long', year: 'numeric' })}</span><span className="avatar" title="Mi espacio">AL</span></div></header>
      <div className="content-wrap">
        {data.demo && <div className="demo-banner"><Sparkles size={17} /><span>Estás viendo clases de ejemplo. Puedes editarlas o empezar con tu propia agenda.</span><button onClick={clearDemo}>Empezar desde cero <ArrowRight size={15} /></button></div>}
        {data.sessions.some(s => s.id.startsWith('pdf-semana15-')) && <div className="source-banner"><ClipboardCheck size={17} /><span>Agenda basada en la lista de asistencia · Universidad del Istmo, sede David · 14–18 dic 2026. Solo nombres y apellidos, sin cédulas.</span></div>}
        {page === 'dashboard' && <>
          <section className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> TU CENTRO DE CONTROL</div><h1>Tu jornada, <em>bajo control.</em></h1><p>Todo lo que necesitas para recibir cada clase con tranquilidad.</p></div><button className="primary-button" onClick={openNew}><Plus size={19} strokeWidth={2.5} /> Nueva clase</button></section>
          <div className="date-controls"><div className="date-title"><CalendarDays size={19} /><strong>{dateLabel(selectedDate, { weekday: 'long', day: 'numeric', month: 'long' })}</strong>{selectedDate === localDate() && <span className="today-tag">Hoy</span>}</div><div className="date-actions"><button className="text-button" onClick={() => { setSelectedDate(localDate()); setSelectedId(null) }}>Ir a hoy</button><button className="outline-icon" onClick={() => changeDate(-1)} aria-label="Día anterior"><ChevronLeft size={18} /></button><button className="outline-icon" onClick={() => changeDate(1)} aria-label="Día siguiente"><ChevronRight size={18} /></button><input type="date" aria-label="Elegir fecha" value={selectedDate} onChange={e => { if (e.target.value) { setSelectedDate(e.target.value); setSelectedId(null) } }} className="date-input" /></div></div>
          <div className="stats-grid"><Stat icon={<CalendarDays size={22} />} label="Clases programadas" value={daySessions.length} color="teal" /><Stat icon={<CheckCircle2 size={22} />} label="Salones listos" value={completed} color="green" /><Stat icon={<Clock3 size={22} />} label="Por preparar" value={pending} color="amber" /><Stat icon={<CircleAlert size={22} />} label="Incidencias abiertas" value={dayIncidents.filter(i => !i.resolved).length} color="rose" /></div>
          {daySessions.length ? <div className="dashboard-grid">
            <section className="panel schedule-panel"><div className="panel-heading"><div><div className="section-kicker">AGENDA DEL DÍA</div><h2>Próximas clases <span className="heading-count">{daySessions.length}</span></h2></div><button className="inline-link" onClick={() => navigate('agenda')}>Ver agenda <ArrowRight size={16} /></button></div><div className="session-list">{daySessions.map(s => <button key={s.id} className={`session-row ${selected?.id === s.id ? 'selected' : ''}`} onClick={() => setSelectedId(s.id)}><div className="session-time"><strong>{s.start}</strong><span>{s.end}</span></div><div className="session-marker"><span /></div><div className="session-info"><strong>{s.subject}</strong><span><MapPin size={14} /> {s.room} <i /> <UserRound size={14} /> {s.professor}</span></div><span className={`status-chip ${doneCount(s) === 4 ? 'ready' : doneCount(s) > 0 ? 'progress' : 'waiting'}`}>{doneCount(s) === 4 ? 'Listo' : doneCount(s) > 0 ? 'En progreso' : 'Pendiente'}</span><ChevronRight size={17} className="row-arrow" /></button>)}</div></section>
            <section className="panel prep-panel"><div className="panel-heading prep-heading"><div><div className="section-kicker">PREPARACIÓN DEL SALÓN</div><h2>Lista de verificación</h2></div><div className="prep-heading-icon"><ClipboardCheck size={22} /></div></div>{selected && <><div className="selected-class"><div className="selected-class-top"><span><span className="pulse-dot" /> CLASE SELECCIONADA</span><button className="mini-icon" onClick={() => openEdit(selected)} aria-label="Editar clase" title="Editar clase"><Pencil size={16} /></button></div><h3>{selected.subject}</h3><p><MapPin size={15} /> {selected.room} <span>·</span> {selected.start} – {selected.end}</p></div><div className="progress-row"><span>Progreso de preparación</span><strong>{doneCount(selected)} de 4</strong></div><div className="progress-track"><div style={{ width: `${doneCount(selected) * 25}%` }} /></div><div className="checklist">{checklist.map(({ key, label, detail, Icon }) => <button key={key} className={`check-item ${selected.checks[key] ? 'checked' : ''}`} onClick={() => toggleCheck(selected.id, key)} aria-pressed={selected.checks[key]}><span className="check-icon"><Icon size={19} /></span><span className="check-copy"><strong>{label}</strong><small>{detail}</small></span><span className="check-box">{selected.checks[key] && <Check size={15} strokeWidth={3} />}</span></button>)}</div>{selected.note && <p className="class-note"><Lightbulb size={15} /> {selected.note}</p>}<button className="report-button" onClick={() => openIncident(selected.id)}><CircleAlert size={17} /> Reportar un problema <ArrowRight size={16} /></button></>}</section>
          </div> : <div className="empty-state"><div className="empty-icon"><CalendarDays size={29} /></div><h2>No hay clases para este día</h2><p>Agrega una clase y lleva el control de todo lo que debes preparar.</p><button className="primary-button" onClick={openNew}><Plus size={18} /> Agregar clase</button></div>}
          <div className="footer-hint"><Bell size={17} /><span>Consejo: selecciona una clase para ver su lista de preparación y marcar cada tarea al terminarla.</span></div>
        </>}
        {page === 'agenda' && <><section className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> ORGANIZA TU SEMANA</div><h1>Agenda de <em>clases.</em></h1><p>Todas tus clases en un solo lugar, listas para organizar.</p></div><div className="heading-actions"><button className="secondary-button" onClick={openRepeat}><Copy size={16} /> Repetir semana</button><button className="secondary-button" onClick={importPdf}><Download size={16} /> Cargar semana del PDF</button><button className="primary-button" onClick={openNew}><Plus size={19} /> Nueva clase</button></div></section><div className="agenda-filter"><div className="filter-toggle"><button className={agendaView === 'week' ? 'active' : ''} onClick={() => setAgendaView('week')}>Por semana</button><button className={agendaView === 'all' ? 'active' : ''} onClick={() => setAgendaView('all')}>Todas</button></div>{agendaView === 'week' && <div className="week-navigation"><button className="outline-icon" onClick={() => changeDate(-7)} aria-label="Semana anterior"><ChevronLeft size={17} /></button><span>{dateLabel(weekMonday(selectedDate), { day: 'numeric', month: 'short' })} – {dateLabel(addDays(weekMonday(selectedDate), 6), { day: 'numeric', month: 'short', year: 'numeric' })}</span><button className="outline-icon" onClick={() => changeDate(7)} aria-label="Semana siguiente"><ChevronRight size={17} /></button><button className="text-button" onClick={() => { setSelectedDate(localDate()); setSelectedId(null) }}>Esta semana</button></div>}</div><section className="panel full-panel"><div className="list-toolbar"><div><div className="section-kicker">TU PROGRAMACIÓN</div><h2>Todas las clases <span className="heading-count">{data.sessions.length}</span></h2></div><div className="search-box"><Search size={18} /><input placeholder="Buscar clase, docente o salón..." aria-label="Buscar clases" value={search} onChange={e => setSearch(e.target.value)} /></div></div>{agendaSessions.length ? <div className="agenda-list">{agendaSessions.map(s => <div className="agenda-row" key={s.id}><div className="agenda-date"><strong>{dateLabel(s.date, { day: '2-digit' })}</strong><span>{dateLabel(s.date, { month: 'short' }).replace('.', '')}</span></div><div className="agenda-details"><strong>{s.subject}</strong><span><Clock3 size={14} /> {s.start} – {s.end} <i /> <MapPin size={14} /> {s.room} <i /> <UserRound size={14} /> {s.professor}</span></div><span className={`status-chip ${doneCount(s) === 4 ? 'ready' : doneCount(s) > 0 ? 'progress' : 'waiting'}`}>{doneCount(s)}/4 tareas</span><button className="outline-icon" onClick={() => { setSelectedDate(s.date); setSelectedId(s.id); navigate('dashboard') }} aria-label={`Ver preparación de ${s.subject}`} title="Ver preparación"><ArrowRight size={17} /></button><button className="outline-icon" onClick={() => openEdit(s)} aria-label={`Editar ${s.subject}`} title="Editar clase"><Pencil size={16} /></button></div>)}</div> : <div className="empty-state compact"><div className="empty-icon"><CalendarDays size={27} /></div><h2>{search ? 'No encontramos resultados' : agendaView === 'week' ? 'No hay clases esta semana' : 'Tu agenda está vacía'}</h2><p>{search ? 'Prueba con otra búsqueda.' : agendaView === 'week' ? 'Puedes repetir otra semana o agregar una nueva clase.' : 'Agrega tu primera clase para comenzar.'}</p>{!search && <button className="primary-button" onClick={openNew}><Plus size={18} /> Agregar clase</button>}</div>}</section></>}
        {page === 'incidents' && <><section className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> SEGUIMIENTO SENCILLO</div><h1>Registro de <em>incidencias.</em></h1><p>Anota los problemas del salón y haz seguimiento hasta resolverlos.</p></div><button className="primary-button" onClick={() => openIncident()}><Plus size={19} /> Nueva incidencia</button></section><div className="incident-summary"><span className="summary-icon"><CircleAlert size={21} /></span><div><strong>{data.incidents.filter(i => !i.resolved).length} incidencias pendientes</strong><p>Marca como resueltas las incidencias una vez atendidas.</p></div></div><section className="panel full-panel"><div className="list-toolbar"><div><div className="section-kicker">HISTORIAL</div><h2>Todas las incidencias <span className="heading-count">{data.incidents.length}</span></h2></div></div>{data.incidents.length ? <div className="incident-list">{[...data.incidents].sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`)).map(i => { const related = data.sessions.find(s => s.id === i.sessionId); return <div className="incident-row" key={i.id}><div className={`incident-symbol ${i.resolved ? 'resolved' : ''}`}>{i.resolved ? <Check size={19} /> : <CircleAlert size={19} />}</div><div className="incident-detail"><strong>{i.detail}</strong><span>{dateLabel(i.date, { day: 'numeric', month: 'long', year: 'numeric' })} · {i.time}{related ? ` · ${related.room} · ${related.subject}` : ''}</span></div><button className={`resolve-button ${i.resolved ? 'resolved' : ''}`} onClick={() => toggleIncident(i.id)}>{i.resolved ? 'Resuelta' : 'Marcar resuelta'}</button><button className="mini-icon delete-icon" onClick={() => { if (window.confirm('¿Eliminar esta incidencia?')) setData(prev => ({ ...prev, incidents: prev.incidents.filter(item => item.id !== i.id) })) }} aria-label="Eliminar incidencia"><Trash2 size={17} /></button></div> })}</div> : <div className="empty-state compact"><div className="empty-icon"><CheckCircle2 size={28} /></div><h2>Sin incidencias registradas</h2><p>Si surge algún problema durante una clase, regístralo aquí.</p><button className="primary-button" onClick={() => openIncident()}><Plus size={18} /> Registrar incidencia</button></div>}</section></>}
        <footer className="page-footer"><span>AulaLista <span className="footer-dot">·</span> Un apoyo para cada clase</span><span>Tus datos permanecen en este navegador</span></footer>
      </div>
    </main>

    {modal && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setModal(null) }}><div className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-header"><div><div className="section-kicker">{modal === 'session' ? 'TU AGENDA' : modal === 'repeat' ? 'PLANIFICACIÓN SEMANAL' : 'REGISTRO DE SALÓN'}</div><h2 id="modal-title">{modal === 'session' ? editingId ? 'Editar clase' : 'Nueva clase' : modal === 'repeat' ? 'Repetir semana' : 'Nueva incidencia'}</h2></div><button className="outline-icon" onClick={() => setModal(null)} aria-label="Cerrar"><X size={19} /></button></div>{modal === 'session' ? <form onSubmit={saveSession} className="modal-form"><label>Materia o nombre de la clase <input required maxLength={100} placeholder="Ej. Introducción a la programación" value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })} /></label><div className="form-grid"><label>Fecha <input required type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} /></label><label>Salón <input required maxLength={60} placeholder="Ej. B-204" value={form.room} onChange={e => setForm({ ...form, room: e.target.value })} /></label></div><div className="form-grid"><label>Hora de inicio <input required type="time" value={form.start} onChange={e => setForm({ ...form, start: e.target.value })} /></label><label>Hora de fin <input required type="time" value={form.end} onChange={e => setForm({ ...form, end: e.target.value })} /></label></div><label>Docente <input required maxLength={100} placeholder="Ej. Dra. Ana Rodríguez" value={form.professor} onChange={e => setForm({ ...form, professor: e.target.value })} /></label>{conflict && <div className="conflict-warning" role="alert"><CircleAlert size={18} /><span><strong>Posible cruce de salón</strong> “{conflict.subject}” usa {conflict.room} de {conflict.start} a {conflict.end}. Puedes guardar igualmente si es intencional.</span></div>}<label>Nota para preparar el salón <textarea rows={3} maxLength={300} placeholder="Algo especial que debas recordar (opcional)" value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} /></label><div className="modal-actions">{editingId && <button type="button" className="delete-button" onClick={() => { const s = data.sessions.find(item => item.id === editingId); if (s) removeSession(s) }}><Trash2 size={17} /> Eliminar</button>}<button type="button" className="secondary-button" onClick={() => setModal(null)}>Cancelar</button><button type="submit" className="primary-button">{editingId ? 'Guardar cambios' : 'Agregar clase'}</button></div></form> : modal === 'repeat' ? <form onSubmit={repeatWeek} className="modal-form"><p className="form-intro">Copia las clases de una semana a otra. La preparación empezará de cero; las incidencias no se copian.</p><label>Semana de origen (elige cualquier día) <input required type="date" value={sourceWeek} onChange={e => { if (e.target.value) setSourceWeek(e.target.value) }} /></label><div className="week-preview"><CalendarDays size={18} /><span>{sourceCount} clases · {dateLabel(weekMonday(sourceWeek), { day: 'numeric', month: 'short' })} – {dateLabel(addDays(weekMonday(sourceWeek), 6), { day: 'numeric', month: 'short', year: 'numeric' })}</span></div><label>Semana de destino (elige cualquier día) <input required type="date" value={targetWeek} onChange={e => { if (e.target.value) setTargetWeek(e.target.value) }} /></label><p className="form-help">Destino: {dateLabel(weekMonday(targetWeek), { day: 'numeric', month: 'short' })} – {dateLabel(addDays(weekMonday(targetWeek), 6), { day: 'numeric', month: 'short', year: 'numeric' })}. Se omitirán duplicados o cruces de salón.</p><div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setModal(null)}>Cancelar</button><button type="submit" className="primary-button" disabled={!sourceCount || weekMonday(sourceWeek) === weekMonday(targetWeek)}><Copy size={17} /> Copiar clases</button></div></form> : <form onSubmit={addIncident} className="modal-form"><label>Fecha de la incidencia <input required type="date" value={incidentDate} onChange={e => { if (e.target.value) { setIncidentDate(e.target.value); setIncidentSession('') } }} /></label><label>Clase relacionada <select value={incidentSession} onChange={e => setIncidentSession(e.target.value)}><option value="">Sin clase específica</option>{sorted(data.sessions.filter(s => s.date === incidentDate)).map(s => <option key={s.id} value={s.id}>{s.start} · {s.subject} · {s.room}</option>)}</select></label><label>¿Qué pasó? <textarea required autoFocus rows={5} maxLength={500} placeholder="Ej. El aire acondicionado no enciende en el salón B-204..." value={incidentText} onChange={e => setIncidentText(e.target.value)} /></label><p className="form-help">Se registrará el {dateLabel(incidentDate, { day: 'numeric', month: 'long', year: 'numeric' })}.</p><div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setModal(null)}>Cancelar</button><button type="submit" className="primary-button">Guardar incidencia</button></div></form>}</div></div>}
    {toast && <div className="toast" role="status"><CheckCircle2 size={18} /> {toast}</div>}
  </div>
}

function Stat({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: number; color: string }) {
  return <div className="stat-card"><div className={`stat-icon ${color}`}>{icon}</div><div><span>{label}</span><strong>{String(value).padStart(2, '0')}</strong></div><MoreHorizontal size={19} className="stat-decoration" /></div>
}

export default App
