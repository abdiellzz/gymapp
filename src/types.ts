export type ChecklistKey = 'air' | 'pencil' | 'projector' | 'welcome'
export type SessionKind = 'class' | 'makeup' | 'event'
export type Session = {
  id: string; date: string; start: string; end: string; subject: string;
  professor: string; room: string; note: string; kind: SessionKind; relatedId: string;
  checks: Record<ChecklistKey, boolean>
}
export type Incident = { id: string; date: string; time: string; sessionId: string; detail: string; resolved: boolean }
export type Ticket = { id: string; title: string; detail: string; dueDate: string; dueTime: string; priority: 'alta' | 'media' | 'baja'; resolved: boolean; sessionId: string }
export type Data = { sessions: Session[]; incidents: Incident[]; tickets: Ticket[]; demo: boolean }
