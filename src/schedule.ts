/** Semana 15, 14–18 de diciembre de 2026. Solo datos operativos; sin identificaciones. */
export type ScheduleRecord = { id: string; date: string; start: string; end: string; subject: string; room: string; professor: string }

// Nombre y primer apellido del docente, tal como se solicita para la vista.
const rows: [string, string, string, string, string, string][] = [
  // Lunes 14 · jornada diurna
  ['14', '08:00', '10:15', 'Aeropuertos II', 'Transformación', 'Nodier Suira'],
  ['14', '08:00', '10:15', 'Gestión de operaciones aeroportuarias II', 'Felicidad', 'Joy Sanchez'],
  ['14', '08:00', '10:15', 'Neuroanatomía funcional', 'Desarrollo', 'Genesis Lezcano'],
  ['14', '08:00', '10:15', 'Programación II', 'Lab Redes', 'Nunehar Mondul'],
  ['14', '08:00', '11:00', 'Inglés III', 'Auditorio', 'Diomedes Estribi'],
  ['14', '10:15', '11:45', 'Pasajes I', 'Transformación', 'Nodier Suira'],
  ['14', '10:15', '11:45', 'Servicio a bordo', 'Felicidad', 'Maria Miranda'],
  ['14', '10:15', '12:30', 'Redes de datos I', 'Lab Redes', 'Javier Gonzalez'],
  ['14', '10:15', '12:30', 'Teorías y métodos psicológicos: psicoanálisis y humanismo', 'Desarrollo', 'Genesis Lezcano'],
  // Lunes 14 · jornada nocturna
  ['14', '17:40', '19:10', 'Inspección técnica ocular I', 'Desarrollo', 'Henry Cedeno'],
  ['14', '17:40', '19:55', 'Análisis forense', 'Lab Seguridad', 'Juan Orocu'],
  ['14', '19:10', '20:40', 'Criminología', 'Desarrollo', 'Vielka Vergara'],
  ['14', '19:55', '22:10', 'Seguridad de base de datos', 'Lab Seguridad', 'Abelardo Suira'],
  // Martes 15
  ['15', '08:00', '10:15', 'Transporte multimodal II', 'Desarrollo', 'Indira Oliver'],
  ['15', '08:00', '11:00', 'Inglés III', 'Auditorio', 'Diomedes Estribi'],
  ['15', '09:30', '12:30', 'Inglés VI', 'Transformación', 'Carlina Perez'],
  ['15', '10:15', '12:30', 'Introducción a la seguridad informática', 'Lab Seguridad', 'Napoleon Ibarra'],
  ['15', '10:15', '12:30', 'Seguridad marítima', 'Desarrollo', 'Indira Quiroz'],
  // Miércoles 16
  ['16', '08:00', '10:15', 'Estadística I', 'Auditorio', 'Katherine Castillo'],
  ['16', '08:00', '10:15', 'Finanzas y banca I', 'Desarrollo', 'Marcy Martinez'],
  ['16', '08:00', '10:15', 'Matemática financiera', 'Transformación', 'Amilcar Sánchez'],
  ['16', '08:00', '10:15', 'Medición y evaluación: aptitudes y competencias', 'Inclusión', 'Ela Palacios'],
  ['16', '08:00', '11:00', 'Inglés II', 'Evolución', 'Carlina Perez'],
  ['16', '10:15', '12:30', 'Desarrollo y ciclo vital adolescentes', 'Desarrollo', 'Ela Palacios'],
  ['16', '10:15', '12:30', 'Manejo del cliente en el servicio aeroportuario', 'Liderazgo', 'Julio Guerra'],
  ['16', '10:15', '12:30', 'Mercadeo I', 'Transformación', 'Yumalis Espinoza'],
  ['16', '10:15', '12:30', 'Organización de empresas', 'Inclusión', 'Nodier Suira'],
  ['16', '11:00', '12:30', 'Informática', 'Lab Redes', 'Yonilka Moreno'],
  // Jueves 17
  ['17', '08:00', '09:30', 'Motivación y emoción', 'Humanismo', 'Genesis Lezcano'],
  ['17', '08:00', '10:15', 'Convenios marítimos internacionales', 'Desarrollo', 'Joy Sanchez'],
  ['17', '08:00', '10:15', 'Operaciones portuarias', 'Transformación', 'Julio Guerra'],
  ['17', '09:30', '11:45', 'Psicología dinámica', 'Humanismo', 'Yoliani Rojas'],
  ['17', '10:15', '12:30', 'Economía marítima y transporte', 'Desarrollo', 'Rafael Della Sera'],
  ['17', '10:15', '12:30', 'Recursos humanos I', 'Interconexión', 'Ramses Moreno'],
  // Viernes 18
  ['18', '08:00', '10:15', 'Sistemas operativos', 'Lab Seguridad', 'Javier Gonzalez']
]

export const pdfSchedule: ScheduleRecord[] = rows.map(([day, start, end, subject, room, professor], index) => ({
  id: `pdf-semana15-${index + 1}`,
  date: `2026-12-${day}`,
  start, end, subject, room, professor
}))
