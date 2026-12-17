# AulaLista

Una herramienta sencilla para organizar la atención de clases y preparación de salones en una universidad.

## Funciones

- Agenda por día y semana con **clases regulares, reposiciones y eventos**. Las reposiciones pueden vincularse con su clase original; los eventos admiten un responsable opcional.
- Crear, editar, buscar y eliminar actividades con fecha, horario, salón y nota.
- Repetir una semana en otra: copia **solo clases regulares** y sus notas, reinicia la preparación y omite duplicados o cruces de salón. Las reposiciones, eventos, incidencias y tickets no se copian.
- Aviso cuando una actividad nueva o editada coincide con otra en el mismo salón y horario; puedes confirmar si el cruce es intencional.
- Lista de preparación: aire acondicionado, lápiz o material, proyector y recepción del docente o responsable.
- Registro de incidencias y seguimiento de su resolución.
- **Tickets** para tareas pendientes: fecha límite, hora opcional, prioridad, detalles y actividad relacionada. Se pueden editar, completar, reabrir y eliminar; el tablero muestra los pendientes para hoy o vencidos.
- Exportación de actividades a CSV y copia de seguridad/restauración de actividades, incidencias y tickets en JSON desde **Datos y ajustes**.
- En **Agenda de clases → Importar PDF de clases**, leer un horario en PDF con texto seleccionable y columnas de materia, hora, salón y profesor (como la lista de asistencia). La vista previa permite corregir y seleccionar las clases antes de agregarlas; evita duplicados y cruces de salón. PDFs escaneados como imagen o formatos desconocidos pueden requerir creación manual.
- Adjuntar varios PDFs a cada clase desde su detalle; se guardan en IndexedDB, hasta 15 MB por archivo, y pueden descargarse o eliminarse.
- Diseño adaptable a computadora y teléfono.

La agenda inicial contiene las **35 clases** de la lista de asistencia de la semana 15 (14–18 de diciembre de 2026), Universidad del Istmo, sede David. Se incorporaron únicamente materia, fecha, horario, salón y **nombre y primer apellido** del docente. No se incluye el PDF original, cédulas, firmas, horas de entrada/salida reales ni otros identificadores personales. Los registros importados se encuentran en `src/schedule.ts`. Para volver a incorporarlas tras borrarlas, importa de nuevo la lista original desde la agenda y confirma las filas detectadas.

Los registros se guardan en `localStorage` y los PDFs adjuntos en IndexedDB, solo en este navegador y dispositivo. **El respaldo JSON no incluye PDFs adjuntos**, así que descárgalos aparte antes de borrar datos o restaurar un respaldo. No se envían archivos al servidor. **No hay cuentas, sincronización ni notificaciones automáticas**. Descarga un respaldo JSON para conservar tus cambios o trasladarlos a otro navegador. Restaurarlo reemplaza los datos existentes, previa confirmación. Los respaldos de la versión anterior también se admiten. El respaldo puede contener nombres y notas: guárdalo en un lugar seguro. Para compartir la información en tiempo real con otros becarios haría falta agregar una base de datos y autenticación.

## Desarrollo

```bash
npm install
npm run dev
```

Comprobar pruebas y compilación:

```bash
npm test
npm run build
```
