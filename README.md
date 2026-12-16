# AulaLista

Una herramienta sencilla para organizar la atención de clases y preparación de salones en una universidad.

## Funciones

- Agenda de clases por fecha, hora, docente y salón; crear, editar, buscar y eliminar clases.
- Lista de preparación por clase: aire acondicionado, lápiz o puntero, proyector y recepción del docente.
- Registro de incidencias y seguimiento de su resolución.
- Exportación de clases y estado de preparación a CSV.
- Diseño adaptable a computadora y teléfono.

La agenda inicial contiene las **35 clases** de la lista de asistencia de la semana 15 (14–18 de diciembre de 2026), Universidad del Istmo, sede David. Se incorporaron únicamente materia, fecha, horario, salón y **nombre y primer apellido** del docente. No se incluye el PDF original, cédulas, firmas, horas de entrada/salida reales ni otros identificadores personales. Los registros importados se encuentran en `src/schedule.ts`. En la agenda, el botón **Cargar semana del PDF** permite recuperar las clases que falten sin duplicarlas.

Los datos se guardan solo en el almacenamiento local del navegador (`localStorage`): no hay cuentas, sincronización ni avisos automáticos. Para usarla en varios dispositivos o compartirla con otros becarios haría falta agregar una base de datos y autenticación.

## Desarrollo

```bash
npm install
npm run dev
```

Para comprobar la compilación de producción:

```bash
npm run build
```
