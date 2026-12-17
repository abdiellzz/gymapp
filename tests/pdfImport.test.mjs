import test from 'node:test'
import assert from 'node:assert/strict'
import { detectClasses, isDuplicate, isValidClass, hasConflict } from '../src/pdfImport.ts'

const t = (str, x, y) => ({ str, x, y })
const page = { tokens: [
  t('CONTROL DE ASISTENCIA DOCENTE 2026-3', 100, 480),
  t('SEMANA', 120, 415), t('15', 190, 415), t('DICIEMBRE', 700, 415),
  t('JORNADA DIURNA', 130, 398), t('LUNES', 450, 398), t('14', 800, 398),
  t('MATERIA', 50, 372), t('HORA', 210, 372), t('SALÓN', 300, 372), t('NOM_PROFESOR', 490, 372),
  t('ESTADÍSTICA I', 45, 346), t('08:00A.M', 211, 346), t('-', 260, 346), t('10:15A.M', 213, 332), t('AUDITORIO*', 300, 346), t('A', 420, 346), t('KATHERINE ELAINE CASTILLO', 480, 346), t('SUIRA', 510, 332),
  t('ANÁLISIS', 45, 312), t('FORENSE', 60, 297), t('05:40P.M', 211, 312), t('-', 260, 312), t('07:55P.M', 213, 297), t('LAB', 300, 312), t('SEGURIDAD*', 290, 297), t('A', 420, 312), t('JUAN PABLO OROCU', 480, 312), t('JIMENEZ', 510, 297)
] }

test('detecta las clases del formato de asistencia, convierte horas y omite identificaciones', () => {
  const result = detectClasses([page], 2025)
  assert.equal(result.assumedYear, false)
  assert.deepEqual(result.classes, [
    { date: '2026-12-14', start: '08:00', end: '10:15', subject: 'Estadística I', room: 'Auditorio', professor: 'Katherine Castillo' },
    { date: '2026-12-14', start: '17:40', end: '19:55', subject: 'Análisis Forense', room: 'Lab Seguridad', professor: 'Juan Orocu' }
  ])
})

test('sin formato compatible no inventa clases; valida fecha y cruces antes de confirmar', () => {
  assert.equal(detectClasses([{ tokens: [t('Un documento cualquiera', 2, 5)] }], 2026).classes.length, 0)
  const [row] = detectClasses([page], 2026).classes
  assert.equal(isValidClass(row), true)
  assert.equal(isValidClass({ ...row, date: '2026-02-31' }), false)
  const existing = [{ ...row, id: 'a' }]
  assert.equal(isDuplicate(existing, row), true)
  assert.equal(hasConflict(existing, { ...row, subject: 'Otra materia' }), true)
})
