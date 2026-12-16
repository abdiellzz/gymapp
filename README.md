# AulaLista

Una herramienta sencilla para organizar la atención de clases y preparación de salones en una universidad.

## Funciones

- Agenda por día y semana con materia, fecha, hora, docente y salón; crear, editar, buscar y eliminar clases.
- Repetir una semana en otra: conserva clases y notas, reinicia la preparación y omite duplicados. No copia incidencias.
- Aviso cuando una clase nueva o editada coincide con otra en el mismo salón y horario; puedes confirmar si el cruce es intencional.
- Lista de preparación: aire acondicionado, lápiz o puntero, proyector y recepción del docente.
- Registro de incidencias y seguimiento de su resolución.
- Exportación de clases a CSV y copia de seguridad/restauración de clases e incidencias en JSON desde **Datos y ajustes**.
- Diseño adaptable a computadora y teléfono.

La agenda inicial contiene las **35 clases** de la lista de asistencia de la semana 15 (14–18 de diciembre de 2026), Universidad del Istmo, sede David. Se incorporaron únicamente materia, fecha, horario, salón y **nombre y primer apellido** del docente. No se incluye el PDF original, cédulas, firmas, horas de entrada/salida reales ni otros identificadores personales. Los registros importados se encuentran en `src/schedule.ts`. En la agenda, **Cargar semana del PDF** permite recuperar clases faltantes sin duplicarlas.

Los datos se guardan solo en el almacenamiento local del navegador (`localStorage`): **no hay cuentas ni sincronización**. Descarga un respaldo JSON para conservar tus cambios o trasladarlos a otro navegador. Restaurar un respaldo reemplaza los datos existentes, previa confirmación. El respaldo puede contener nombres y notas de incidencias: guárdalo en un lugar seguro. Para compartir la información en tiempo real con otros becarios haría falta agregar una base de datos y autenticación.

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
