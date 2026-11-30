# SINAV · manual operativo

**Versión 3.** Montaje, operación mensual, vigilancia y diagnóstico.

Lo que **no** está aquí, porque está en [`V3.0.0/LEEME.md`](../V3.0.0/LEEME.md):
las columnas de cada hoja, cómo nombrar los PDF, de dónde sale cada
destinatario, qué cuenta como respuesta y el circuito de valores y
devoluciones. Este documento es lo otro: montar, operar y arreglar.

> Si encuentra en algún sitio referencias a `migrar()`, a la hoja
> `OBLIGACIONES`, a la columna `requiere_envio` o a una carpeta `dist/`, son de
> la versión 2 y ya no existen.

---

## 1 · Los archivos

Nueve archivos y un manifiesto. No hay compilación: se pegan tal cual.

| En el editor de Apps Script | Qué se pega | Tipo |
|---|---|---|
| `ENTORNO` | `V3.0.0/ENTORNO.js` | Secuencia de comandos |
| `normalizar` | `V3.0.0/normalizar.js` | Secuencia de comandos |
| `codigo` | `V3.0.0/codigo.js` | Secuencia de comandos |
| `cargaMes` | `V3.0.0/cargaMes.js` | Secuencia de comandos |
| `yasneidy` | `V3.0.0/yasneidy.js` | Secuencia de comandos |
| `jesus` | `V3.0.0/jesus.js` | Secuencia de comandos |
| `helen` | `V3.0.0/helen.js` | Secuencia de comandos |
| `pagina` | `V3.0.0/pagina.html` | HTML |
| `correos` | `V3.0.0/correos.html` | HTML |
| `appsscript.json` | `appsscript.json` | Manifiesto |

El orden de los archivos en el editor da igual: Apps Script carga todo el
proyecto antes de ejecutar cualquier función.

> ### Al pegar, pegar íntegro y con los comentarios
>
> No pasar los archivos por ningún limpiador antes de pegarlos. `pagina.html`
> cierra los fragmentos de htm con `</${Fragment}>`, y una herramienta que lea
> esas dos barras como un comentario `//` se come el resto de la línea: con
> ella desaparece el acento invertido que cierra la plantilla y **la pantalla
> sale en blanco**. Ocurrió una vez y costó un día encontrarlo.
>
> `probarPagina()` lo detecta y lo dice.

---

## 2 · Montaje, una sola vez

### 2.1 · Enlazar el script al libro

Abrir el Sheets **SINAV** → **Extensiones** → **Apps Script**.

El proyecto tiene que quedar **enlazado a ese libro**, no suelto. Si se crea
desde `script.google.com`, `SpreadsheetApp.getActive()` no encuentra nada y no
funciona ni una pantalla. `probarPagina()` avisa si el proyecto no está
enlazado.

### 2.2 · Ver el manifiesto

**Configuración del proyecto → Mostrar el archivo de manifiesto
`appsscript.json`**, y pegar el del repositorio. Declara la zona horaria, los
permisos y el despliegue.

### 2.3 · Correr las tres funciones de montaje, en este orden

| # | Función | Archivo | Qué hace |
|---|---|---|---|
| 1 | `normalizarHojas` | `normalizar` | Deja los datos escritos de una sola forma |
| 2 | `instalar` | `codigo` | Crea las hojas de los tres profesionales, **AUSENCIAS**, **EVENTOS** y las columnas que falten |
| 3 | `programarCargaMensual` | `cargaMes` | Deja puesto el activador del día 1 |

Para correr una: abrir su archivo, elegirla en el desplegable de la barra
superior y pulsar **Ejecutar**. La primera vez Google pide autorizar los
permisos. El resultado sale en el **Registro de ejecución**.

### 2.4 · Desplegar la aplicación web

**Implementar → Nueva implementación → Aplicación web.**

| Campo | Valor |
|---|---|
| Ejecutar como | **Usuario que accede** |
| Quién tiene acceso | **Cualquier usuario del dominio** |

Las dos cosas importan. *Usuario que accede* hace que cada profesional envíe
los correos desde **su propia cuenta**, que es lo que permite que las
respuestas de las oficinas le lleguen a su bandeja. *Cualquier usuario del
dominio* limita el acceso al dominio del banco.

**Cada persona tiene que entrar una vez y autorizar los permisos.** Hasta que
lo haga, la aplicación no funciona para ella. No es algo que pueda hacer el
administrador por ella.

### 2.5 · Las dos direcciones

| Dirección | Qué sirve | Cuándo se usa |
|---|---|---|
| `/dev` | Siempre el código más reciente | Para probar mientras se ajusta algo |
| `/exec` | La última **versión publicada** | La que usan los profesionales |

> **`/exec` no cambia al pegar código.** Hay que crear una versión:
> **Implementar → Administrar implementaciones → el lápiz → Versión: Nueva
> versión → Implementar.** Si se pega y solo se recarga, se sigue viendo lo
> viejo. Es la confusión más frecuente.

### 2.6 · Dar acceso al libro

Los profesionales necesitan acceso de edición al Sheets, aparte del acceso a
la aplicación: la aplicación escribe en las hojas **con la cuenta de cada
uno**.

### 2.7 · Ajustar perfiles

En la hoja **USUARIOS**, la columna `nivel`: `III` da PROFESIONAL-III, y con él
el Tablero, Valores y Ausencias. `rol` = `ADMIN` da eso y además configurar.
Si el Tablero no aparece, es que `nivel` no dice `III`.

---

## 3 · La carga mensual

Cada hoja de profesional lleva **solo el mes en curso**. El día 1 entra el mes
nuevo.

**El criterio es la fecha de vencimiento, no el periodo.** Una declaración del
periodo de octubre que vence el 18 de noviembre entra en noviembre, que es
cuando toca presentarla.

### Cada mes

1. Pegar la hoja de correspondencia en **ADHESIVOS**.
2. Correr `prepararElMes()` (archivo `cargaMes`), o dejar que lo haga el
   activador del día 1.

No duplica nada: el identificador de cada obligación es
`cod_dane|impuesto|periodo`, y lo que ya existe se salta.

### Si los stickers llegan tarde

**El sticker se copia una sola vez**, cuando `prepararElMes` crea la
obligación. Si correspondencia entrega la hoja después, volver a correr
`prepararElMes` **no sirve**: salta las obligaciones que ya existen, y existen
todas. Quedarían bloqueadas, porque la pantalla no deja enviar sin sticker.

Para eso está la segunda pasada:

1. Pegar la hoja nueva en **ADHESIVOS**.
2. Correr **`completarAdhesivos()`** (archivo `cargaMes`).

Solo rellena lo que está vacío: nunca pisa un sticker ya puesto, ni toca lo
cerrado. Al terminar dice tres cosas:

| Lo que dice | Qué significa |
|---|---|
| **Puestos ahora** | Los que acaba de traer de la hoja |
| **Sin sticker** | El municipio no aparece en ADHESIVOS. Hay que pedírselos a correspondencia |
| **Ilegibles en la hoja** | El municipio **sí** está, pero el valor no se entiende |

> **Un sticker son seis cifras o más.** Con menos, o con letras, el programa
> lo descarta **sin avisar**: el municipio aparece en ADHESIVOS y la
> obligación sigue bloqueada igual, que es el caso más difícil de adivinar.
> `completarAdhesivos()` los lista aparte y muestra qué trae la hoja, para
> poder corregirlo ahí y volver a correrlo.

Si un sticker no llega a tiempo, se puede escribir a mano en la columna
`adhesivo` de la hoja del profesional. Es la única columna de esa hoja, junto
con `valor`, `consecutivo` y `correos`, que se puede tocar sin romper nada.

### Comprobaciones

| Función | Archivo | Para qué |
|---|---|---|
| `estadoCargaMensual` | `cargaMes` | ¿Quedó puesto el activador? |
| `diagnosticarCalendario` | `cargaMes` | Cuántas filas tiene cada profesional y cuántas con fecha en cada mes |
| `cargarYasneidy`, `cargarJesus`, `cargarHelen` | el suyo | Cargar solo a una persona |
| `limpiarMesesViejos` | `cargaMes` | Archivar lo cerrado de meses anteriores |

Si `prepararElMes()` dice que **CALENDARIO no tiene columna** para ese mes, es
que falta la columna del periodo o su encabezado no se entiende. El mensaje
lista los encabezados que sí vio.

---

## 4 · El interruptor de entorno

En **CONFIG**, la clave `modo`.

| Modo | Qué pasa con los correos |
|---|---|
| `PRUEBA` | Llegan **a la bandeja de quien envía**, nunca a las oficinas. La pantalla lo indica en el lateral |
| `PRODUCCION` | Salen a las oficinas de verdad |

| Función | Archivo |
|---|---|
| `verEntorno` | `ENTORNO` · en qué modo está y qué hay en CONFIG |
| `aPruebas` / `aProduccion` | `ENTORNO` · el interruptor |

Antes de cualquier prueba, `aPruebas()`. Y comprobar con `verEntorno()` que
quedó, **antes** de seleccionar nada.

---

## 5 · Ausencias

Se registran desde la pestaña **Ausencias**, que solo ve quien supervisa.

**Las obligaciones no cambian de hoja.** Mientras la ausencia está abierta,
las del ausente que vencen dentro de esas fechas le aparecen también a su
respaldo, marcadas con el nombre de quien cubre, y puede enviarlas. Al
finalizarla desaparecen de su lista solas.

Por eso la columna `movidas` de la hoja AUSENCIAS se queda siempre vacía: era
de un diseño anterior que movía las filas, y se conserva solo para no
desalinear la hoja.

Los días se cuentan de dos formas y se muestran las dos: **hábiles** (sin
sábados ni domingos) y de calendario. **Ninguna descuenta los festivos de
Colombia**, que son unos dieciocho al año: mantener ese calendario es trabajo
de cada enero, y una cifra que se queda vieja sin avisar es peor que no darla.
Si la cifra tiene que ser exacta para un trámite de personal, se calcula
aparte.

Lo que el programa no deja hacer, a propósito: que alguien se cubra a sí
mismo, que la vuelta sea antes de la ida, y que haya dos ausencias abiertas de
la misma persona solapadas, porque entonces no está definido quién cubre qué.

---

## 6 · Qué vigilar

### 6.1 · El activador del día 1

Es lo único que corre solo. Si se cae, nadie se entera hasta que las hojas
aparecen vacías el día 2. `estadoCargaMensual()` lo dice.

### 6.2 · Los municipios sin correo de oficina

No bloquean nada: la fila lo indica y la casilla para escribirlo sale ahí
mismo. Lo que se escriba queda en **CODIGOSYCORREOS** y no se vuelve a
preguntar por ese municipio.

### 6.3 · La cuota de Gmail

**1.400 destinatarios al día** por cuenta (Workspace da 1.500; se deja
margen). La pestaña Enviar muestra cuántos van. Se cuenta por **destinatario**,
no por correo: uno con cuatro copias gasta cuatro.

### 6.4 · El umbral del soporte sellado

El filtro descarta imágenes por debajo de **80 KB** por considerarlas logos de
firma. Es un criterio, no una ley: si un municipio manda la foto del sellado
muy comprimida, se descarta un sellado bueno **y no se nota**.

`ensayarSellado()` (archivo `codigo`) recorre los hilos que ya hay y muestra
qué tomaría y qué descartaría, con el peso y el motivo de cada cosa, **sin
escribir nada**. Lo que descarte por ser una imagen pequeña lo lista aparte,
marcado. Si ahí aparece un sellado de verdad, hay que bajar
`MINIMO_SELLADO_IMAGEN`.

`limpiarSelladosFalsos()` desengancha los logos que quedaron guardados como
sellados mientras el filtro estuvo mal. No borra nada de Drive.

### 6.5 · Las tres fechas, que no son la misma

`vencimiento` es cuándo hay que presentar. `fecha_envio` es cuándo salió el
correo. `fecha_respuesta` es cuándo contestó la oficina. Mezclarlas al leer un
reporte lleva a conclusiones equivocadas.

### 6.6 · Los códigos son texto

`05001` guardado como número se convierte en `5001` y deja de encontrar a
Medellín. Las columnas de códigos van con formato **Texto**.

### 6.7 · CALENDARIO al cambiar de año

Hay que añadir las columnas del año nuevo, con el encabezado del periodo y la
fecha de vencimiento de cada municipio en cada celda. Celda vacía significa que
ese municipio no declara ese periodo.

### 6.8 · Las columnas nuevas van al final

Una columna metida en la mitad desalinea todo lo que ya está escrito debajo.

### 6.9 · Nadie edita a mano las hojas de los profesionales

Salvo cuatro columnas: `valor`, `adhesivo`, `consecutivo` y `correos`. Tocar
`estado`, `soporte_id`, `hilo_id` o `sellado_id` rompe el rastro de lo que
pasó.

---

## 7 · Si algo sale mal

### La pantalla sale en blanco

No debería volver a pasar: la página trae una red de seguridad que muestra un
recuadro con el origen, el detalle, el archivo, la línea, el navegador y qué
librerías llegaron. Si aun así sale en blanco del todo, es que no está pegado
el `pagina.html` del repositorio.

1. `probarPagina()` (archivo `codigo`). Tiene que decir la versión, el número
   de caracteres y `fragmentos: N abiertos, N cerrados largo, 0 cortos`.
2. Si dice **SIN MARCA DE VERSIÓN** o **este archivo no tiene ni un
   comentario**, el archivo se pegó a medias o le pasaron un limpiador.
3. Si los fragmentos **no cuadran**, es exactamente eso: hay que volver a pegar
   el archivo del repositorio, íntegro.

### Sale el recuadro «SINAV no pudo abrir»

Lo que diga el recuadro es el diagnóstico. Los casos habituales:

| Lo que dice | Qué es |
|---|---|
| `No se pudo descargar React…` | La red bloquea los tres CDN. Pedir que permitan `cdnjs.cloudflare.com`, `unpkg.com` y `cdn.jsdelivr.net` |
| `apiInicio, en el servidor` | Falla una hoja o un permiso. Mirar **Ejecuciones** en el editor |
| `No se pudo identificar tu cuenta` | Entró con una cuenta que no es la corporativa |
| `Tu correo no tiene una hoja asignada` | Falta en **USUARIOS**, o el correo de `responsable` en CALENDARIO no coincide |

Los errores de la pantalla salen en la consola del navegador bajo el marco
**`userCodeAppPanel`**, no en el principal.

### El Tablero no aparece

`nivel` en **USUARIOS** no dice `III`, o `rol` no es `ADMIN`.

### Un botón da error al pulsarlo

Mirar **Ejecuciones** en el editor: ahí está el error del servidor con su
traza. Los estados tienen transiciones fijas, y lo que no esté permitido se
rechaza: una obligación solo se devuelve desde ENVIADA o RESPONDIDA, y solo se
aprueba desde RESPONDIDA.

---

## 8 · Desarrollo

### Las comprobaciones

```
npm test
```

Comprueba lo que se puede saber sin Apps Script: que los siete `.js` sean
JavaScript válido por separado y juntos, que los dos bloques de `pagina.html`
lo sean, que la red de seguridad siga escrita en ES5 (si no, no podría avisar
cuando falla React), que los fragmentos de htm estén cerrados y en la forma
larga, que cada `api*` que llama la pantalla exista en el servidor, y que el
LEEME documente las columnas que el código lee de verdad.

**No prueba que SINAV funcione.** Prueba que no está roto de las formas que ya
costaron un día.

### Ver la interfaz sin desplegar

```
node tools/mock.mjs
```

Escribe en `.taste-skill/mock-v32/` una página por pestaña: es el
`pagina.html` real con un `google.script.run` de mentiras y datos de muestra.
Se abre en el navegador. Como parte del archivo real, no se desincroniza de lo
que se entrega.

### Antes de pasar a producción

En **PRUEBAS** (`aPruebas()`), y comprobando con `verEntorno()` que quedó:

1. `probarPagina()` → la versión correcta y los fragmentos cuadrados.
2. `instalar()` → crea las hojas que falten.
3. `ensayarSellado()` → leer la salida entera antes de fiarse del filtro.
4. `limpiarSelladosFalsos()`, solo después de que el ensayo convenza.
5. Enviar una obligación de prueba. Responderse **adjuntando un PDF**,
   consultar respuestas y abrir el soporte: tiene que ser el PDF, no un logo.
6. Repetir respondiendo **sin adjuntar nada**: tiene que decir *Respuesta sin
   anexo*, no mostrar un archivo.
7. Registrar una ausencia con fechas que cubran alguna obligación. Entrar con
   la cuenta del respaldo y comprobar que le aparecen marcadas. Finalizarla y
   comprobar que desaparecen.
8. Con el perfil que supervisa: revisar el Tablero, corregir un valor y
   devolver una obligación.
9. Escribir un valor, **recargar la página** y comprobar que la cifra sigue
   ahí. Después `completarAdhesivos()` y comprobar que los stickers que puso
   se ven en la pantalla sin tener que volver a entrar.

**Por qué el paso 9.** Las hojas se leen una vez por ejecución y lo leído se
guarda en memoria. Si una escritura no lo descarta, el dato queda bien
guardado pero la pantalla sigue mostrando el de antes, y parece que no se
guardó nada. Es el fallo que no da error y que nadie encuentra mirando el
código.

Los pasos 7 y 8 tocan quién puede ver y tocar qué. Un error ahí no da pantalla
en blanco: deja a alguien enviando lo que no debe.

Cuando los nueve pasen: `aProduccion()`, y crear una **versión nueva** de la
implementación.
