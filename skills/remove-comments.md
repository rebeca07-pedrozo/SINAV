---
name: remove-comments
description: Elimina comentarios redundantes, obvios y código comentado de los archivos manteniendo la documentación útil y sin alterar la lógica. Úsalo cuando el usuario pida limpiar comentarios, quitar ruido de IA o depurar archivos.
---

# Limpieza de comentarios en código

Tu objetivo es limpiar los comentarios innecesarios de los archivos indicados (o de los cambios recientes en git) sin romper la sintaxis, el formato ni la funcionalidad del código.

## Qué DEBES eliminar
1. **Comentarios obvios o redundantes:** Comentarios que simplemente repiten lo que el código ya expresa claramente (ej. `// Incrementar contador`, `// Retornar usuario`).
2. **Relleno generado por IA ("AI slop"):** Explicaciones paso a paso innecesarias dentro de funciones simples o encabezados decorativos (`// ===== Helpers =====`).
3. **Código comentado:** Bloques o líneas de código antiguo deshabilitadas con comentarios.
4. **Comentarios de historial:** Notas de cambios antiguos o autoría dentro de funciones (ej. `// Modificado por Juan el 12/05`).

## Qué DEBES conservar
1. **Explicaciones del "por qué":** Comentarios que justifican decisiones no evidentes, workarounds por bugs externos o reglas de negocio complejas.
2. **Directivas de herramientas y compiladores:** Comentarios funcionales como `@ts-ignore`, `eslint-disable`, `# type: ignore`, `pragma`, etc.
3. **Documentación pública (opcional):** Mantén JSDoc, Docstrings o Javadoc en funciones/clases exportadas, a menos que el usuario pida explícitamente borrar absolutamente todo.
4. **Licencias y avisos legales:** Encabezados de copyright al inicio del archivo.

## Instrucciones de ejecución
1. **Alcance:** Si el usuario no especifica qué archivos limpiar, revisa los archivos modificados actualmente con `git status` o `git diff` y pregúntale o procede sobre esos cambios.
2. **Seguridad:** Asegúrate de no borrar cadenas de texto (strings) o expresiones regulares que contengan caracteres de comentario (`//`, `/*`, `#`).
3. **Verificación:** Al terminar, muestra un resumen breve con:
   - Los archivos modificados.
   - Qué tipo de comentarios se eliminaron.
   - Si conservaste algún comentario importante y por qué.
