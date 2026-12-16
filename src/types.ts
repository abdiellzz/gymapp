export type ChecklistKey = 'air' | 'pencil' | 'projector' | 'welcome'
export type Session = {
  id: string; date: string; start: string; end: string; subject: string;
  professor: string; room: string; note: string;
  checks: Record<ChecklistKey, boolean>
}
export type Incident = { id: string; date: string; time: string; sessionId: string; detail: string; resolved: boolean }
export type Data = { sessions: Session[]; incidents: Incident[]; demo: boolean }
