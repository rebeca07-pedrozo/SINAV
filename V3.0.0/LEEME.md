# SINAV v3

Reescritura. Siete archivos en vez de treinta y cinco, siete hojas en vez de
diez.

> **Al pegar en Apps Script, pegar los archivos tal cual, con sus
> comentarios.** No pasarles ningún limpiador. `pagina.html` cierra los
> fragmentos de htm con `</${Fragment}>`, y un limpiador que lea esas barras
> como un comentario `//` se come el resto de la línea: desaparece el acento
> invertido que cierra la plantilla y **la pantalla sale en blanco**. Pasó una
> vez. `probarPagina()` lo detecta y lo dice.

## Qué hay en este documento

| | |
|---|---|
| [Los archivos](#los-archivos) y [las hojas](#las-hojas) | El mapa, en dos tablas |
| [Qué correr, y de qué archivo](#qué-correr-y-de-qué-archivo) | Las funciones, y cuándo |
| **[Cómo entra cada persona](#cómo-entra-cada-persona)** | **Lo que hay que hacer una vez por profesional** |
| [Las pantallas](#las-pantallas) | Qué ve cada perfil |
| **[Las hojas, una por una](#las-hojas-una-por-una)** | **Las columnas que el código lee de verdad** |
| **[El mes, paso a paso](#el-mes-paso-a-paso)** | Del adhesivo al cierre |
| **[Cómo nombrar los PDF](#cómo-nombrar-los-pdf)** | Para que el emparejado funcione |
| **[Los correos](#los-correos-de-dónde-sale-cada-destinatario)** | De dónde sale cada destinatario |
| **[Las respuestas y el sellado](#las-respuestas-y-el-sellado)** | Qué cuenta, y qué se guarda |
| **[Los valores y las devoluciones](#los-valores-y-las-devoluciones)** | Y el cuadro de estados |

> `docs/MANUAL-OPERATIVO.md` es de la **v2**: habla de `migrar()`, de la hoja
> OBLIGACIONES, de `requiere_envio` y de la columna `backup` de USUARIOS, que
> en la v3 ya no existen. Sirve para el despliegue y los activadores; para las
> hojas y el flujo, lo de aquí.

## Los archivos

| Archivo | En el editor | Qué hay dentro |
|---|---|---|
| `ENTORNO.js` | `ENTORNO` | En qué modo está y cómo cambiarlo. **No depende de nada más** |
| `normalizar.js` | `Normalizar` | Dejar los datos escritos de una sola forma |
| `codigo.js` | `Codigo` | El núcleo: hojas, roles, estados, envío, respuestas |
| `cargaMes.js` | `CargaMes` | Traer el mes del calendario, adhesivos, correos, consecutivos |
| `yasneidy.js` | `Yasneidy` | Lo de ella |
| `jesus.js` | `Jesus` | Lo de él |
| `helen.js` | `Helen` | Lo de ella |
| `pagina.html` | `pagina` | Toda la interfaz |
| `correos.html` | `correos` | El correo que recibe la oficina |

## Las hojas

| Hoja | Quién la escribe |
|---|---|
| **CALENDARIO** | A mano, una vez al año |
| **CODIGOSYCORREOS** | A mano, y la aplicación cuando alguien escribe un correo que faltaba |
| **ADHESIVOS** | Se pega cada mes |
| **USUARIOS** | A mano |
| **CONFIG** | A mano |
| **AUSENCIAS** | La aplicación |
| **EVENTOS** | La aplicación. Append-only |
| **YASNEIDY**, **JESUS**, **HELEN** | La aplicación: una por profesional, solo el mes en curso |

## Qué correr, y de qué archivo

El montaje y la operación de cada mes están en
[`docs/MANUAL-OPERATIVO.md`](../docs/MANUAL-OPERATIVO.md), con los pasos y el
despliegue. Aquí queda el mapa del código.

### Cuando haga falta

| Función | Archivo | Para qué |
|---|---|---|
| `verEntorno` | **ENTORNO.js** | En qué modo está y qué hay en CONFIG |
| `diagnosticarCalendario` | **cargaMes.js** | Cuántas filas tiene cada uno y cuántas con fecha en cada mes |
| `aProduccion` / `aPruebas` | **ENTORNO.js** | El interruptor |
| `cargarYasneidy` | **yasneidy.js** | Solo lo de ella |
| `cargarJesus` | **jesus.js** | Solo lo de él |
| `cargarHelen` | **helen.js** | Solo lo de ella |
| `estadoCargaMensual` | **cargaMes.js** | ¿Quedó el activador? |
| `limpiarMesesViejos` | **cargaMes.js** | Archiva lo cerrado de meses anteriores |
| `diagnosticarLogo` | **codigo.js** | Cuánto pesa el logo y si cabe en memoria. Un logo grande se relee de Drive en cada apertura |
| `completarAdhesivos` | **cargaMes.js** | Trae los stickers que faltan, cuando correspondencia entrega tarde. Dice cuáles siguen sin sticker y cuáles están mal escritos |
| `diagnosticarAdhesivos` | **cargaMes.js** | Por qué no entra ningún sticker: qué encabezados tiene la hoja, cuál tomó por el mes y cuántos lee. No escribe nada |
| `limpiarSelladosFalsos` | **codigo.js** | Desengancha los sellados que en realidad eran logos de firmas. No borra nada de Drive |
| `probarPagina` | **codigo.js** | De qué versión son los HTML pegados, y si les quitaron los comentarios |
| `ensayarSellado` | **codigo.js** | Ensayo en seco: qué adjuntos tomaría y cuáles descartaría, y por qué. No escribe nada |

**Lo que nadie corre a mano:** `onOpen` (la llama Google), `doGet` (la llama
la aplicación web) y todo lo que empieza por `api…` (lo llama la pantalla).

## Cómo entra cada persona

Esto hay que hacerlo **una vez por persona**, y no lo puede hacer el
administrador por ellas.

### Lo que prepara el administrador

| # | Qué | Dónde |
|---|---|---|
| 1 | Que su correo esté en **USUARIOS**, con `activo` distinto de `NO` | hoja USUARIOS |
| 2 | Que tenga **hoja asignada**: su correo en la columna `responsable` de sus municipios | hoja CALENDARIO |
| 3 | Darle **acceso de edición al Sheets** | Compartir, en el propio libro |
| 4 | Pasarle la dirección **`/exec`** de la aplicación | Implementar → Administrar implementaciones |

El paso 3 es aparte del acceso a la aplicación: SINAV escribe en las hojas
**con la cuenta de cada uno**, así que sin permiso sobre el libro la pantalla
abre pero no deja guardar nada.

> **La dirección es la que termina en `/exec`.** La `/dev` solo funciona para
> quien tenga acceso de edición al proyecto de Apps Script, no para ellos.

### Lo que hace cada persona

1. Abrir la dirección `/exec` **con su cuenta corporativa**. Si tiene varias
   sesiones de Google abiertas, conviene usar una ventana de incógnito o
   comprobar arriba a la derecha con cuál entró.
2. Google pide autorizar los permisos. Hay que aceptar. Si aparece una
   pantalla de advertencia, **Configuración avanzada → Ir a SINAV**.
3. Listo. A partir de ahí entra directo.

Mientras alguien no haya autorizado, a esa persona la aplicación **no le
funciona**, y no hay forma de hacerlo por ella.

### Si alguien no puede entrar

| Lo que ve | Qué pasa |
|---|---|
| *No se pudo identificar tu cuenta* | Entró con una cuenta que no es la corporativa. Cerrar sesión y volver con la del banco |
| *Tu correo está en USUARIOS con activo = NO* | Está desactivado a propósito. Se cambia en la hoja USUARIOS |
| *Tu correo no tiene una hoja asignada* | No es responsable de ningún municipio. Hay que poner su correo en la columna `responsable` de CALENDARIO |
| No ve el **Tablero** | Es normal: solo lo ve quien tiene `nivel` = `III` o `rol` = `ADMIN` |
| La pantalla abre pero no guarda | Le falta acceso de edición al Sheets (paso 3) |

### El alta automática

Quien entre con un correo del dominio configurado y **no esté en USUARIOS** se
da de alta solo, como `PROFESIONAL` nivel `I` y activo. No recibe hoja: hasta
que alguien lo ponga como `responsable` en CALENDARIO, verá el aviso de que no
tiene hoja asignada.

Esto es cómodo, pero conviene revisar USUARIOS de vez en cuando: el acceso lo
limita el dominio, no una lista.

### Dar de baja a alguien

Poner `NO` en la columna `activo` de **USUARIOS**. No se borra la fila: sus
obligaciones y su rastro en EVENTOS siguen teniendo sentido.

## Las pantallas

Las pestañas **no son las mismas para todos**. Quien trabaja obligaciones
abre en Enviar; quien supervisa (ADMIN y PROFESIONAL-III) abre en el Tablero,
porque no trabaja ninguna: las mira.

| Pestaña | Quién la ve | Para qué |
|---|---|---|
| **Tablero** | Supervisa | Las cifras de los tres: vencidas, sin soporte, sin valor, respondidas sin sellado |
| **Valores** | Supervisa | Lo que liquidó cada uno. Se corrige aquí mismo, o se devuelve con el motivo |
| **Enviar** | Todos | La lista, con el método de pago de cada municipio. El valor se escribe aquí, el correo que falte también |
| **Carga masiva** | Todos | Muchos PDF de golpe, emparejados por el nombre |
| **Respuestas** | Todos | Lo enviado y sus sellados |
| **Alertas** | Todos | Qué se vence y cuándo |
| **Vacaciones** | Supervisa | Quién se va, cuándo, y quién lo cubre |

### Las vacaciones no mueven nada

Al registrar una ausencia **las obligaciones no cambian de hoja**. Mientras
esté abierta, las del ausente que vencen dentro de esas fechas le aparecen
también a su backup, marcadas con el nombre de quien cubre. Al cerrarla
desaparecen de su lista solas.

Mover las filas de una hoja a otra parecía lo simple y no lo es: cada
movimiento reescribe dos hojas, y si falla por la mitad quedan obligaciones
duplicadas o sin dueño. Por eso la columna `movidas` de **AUSENCIAS** se queda
vacía: era del otro diseño, y se conserva para no desalinear la hoja.

Los días se cuentan de dos formas, y las dos se muestran: **hábiles** (sin
sábados ni domingos, que es lo que cuenta para unas vacaciones) y de
calendario. Ninguna descuenta los festivos de Colombia; mantener ese
calendario cada año es una cifra que se queda vieja sin avisar.

## El orden en que se lee

1. `ENTORNO.js` — el interruptor
2. `normalizar.js` — los datos limpios
3. `codigo.js` — todo lo demás

## Lo que cambió respecto a v2

- Una hoja por profesional, con el mes en curso. Antes era una sola con el
  año entero: 6.320 filas que el libro leía completas en cada pantalla.
- El calendario tiene una columna por mes. El encabezado es el periodo; la
  celda, la fecha de vencimiento. Celda vacía = ese municipio no declara ese
  periodo.
- Desaparecen PROGRAMACION, OBLIGACIONES, VIGENCIAS y ROLES.

---

# Las hojas, una por una

Lo que sigue son las columnas **que el código lee de verdad**. Si una columna
obligatoria no está, o se llama de otra forma, esa hoja no sirve: el programa
busca los encabezados por su nombre, no por su posición.

Tres reglas que valen para todas:

- **El encabezado va en la fila 1**, y es el nombre exacto que se busca.
- **Las columnas nuevas, al final.** Una metida en la mitad desalinea todo lo
  que ya está escrito debajo.
- **Los códigos son texto, no números.** `05001` como número se convierte en
  `5001` y deja de encontrar a Medellín. Formato de celda: *Texto*.

## 1 · CALENDARIO

**La escribes tú, una vez al año.** Es de dónde sale todo lo demás.

| Columna | ¿Obligatoria? | Qué va |
|---|---|---|
| `municipio` | Sí | El nombre, para leerlo |
| `cod_dane` | Sí | 5 cifras, como texto: `05001` |
| `impuesto` | Sí | `ICA`, `RETEICA`, `AUTORRETEICA` o `EXOGENA` |
| `periodicidad` | Sí | `MENSUAL`, `BIMESTRAL`, `TRIMESTRAL`, `CUATRIMESTRAL`, `SEMESTRAL` o `ANUAL` |
| `responsable` | Sí | **El correo** del profesional que la trabaja |
| `nit` | No | El NIT del municipio. Si no está, va vacío al correo |

Y después, **una columna por periodo**:

- El **encabezado** es el periodo. Vale una fecha de verdad, o `2026-11`, o
  `NOV-2026`, o `NOVIEMBRE 2026`.
- La **celda** es la fecha de vencimiento de ese municipio en ese periodo.
- **Celda vacía = ese municipio no declara ese periodo.** No es un olvido: es
  la forma de decirlo.

```
municipio  cod_dane  impuesto  periodicidad  responsable        2026-11     2026-12
MEDELLIN   05001     ICA       MENSUAL       helen@...          2026-12-15  2027-01-18
BOGOTA     11001     RETEICA   BIMESTRAL     jesus@...          2026-12-19
ENVIGADO   05266     ICA       MENSUAL       yasneidy@...                   2027-01-20
```

> **`responsable` tiene que coincidir exactamente** con el correo de
> USUARIOS. Es lo único que decide de quién es cada obligación: si está mal
> escrito, esa fila no le aparece a nadie y nadie la echa de menos.

### Mayúsculas, minúsculas y tildes: da igual

**En los encabezados y en las celdas.** `Municipio`, `MUNICIPIO` y `municipio`
son lo mismo; `Código Dane`, `CODIGO DANE` y `cod_dane` también. Y `ica`,
`Ica` e `ICA` también.

Las columnas que el programa **no** reconoce **se ignoran**: `Departamento`,
`Estado`, `Comentario`, `Empresa`, `Descuento pronto pago`, `Resolución
calendario tributario`… pueden estar o no, da igual.

### Cómo se puede escribir el `impuesto`

| Escribe cualquiera de estas | Y queda |
|---|---|
| `ICA`, `Industria y Comercio`, `Impuesto de Industria y Comercio`, `ICA anual` | **ICA** |
| `RETEICA`, `Retención ICA`, `Retención de ICA`, `Retención de Industria y Comercio` | **RETEICA** |
| `AUTORRETEICA`, `Autorretención`, `Autorretención ICA`, `Autorretención de ICA`, `Autorretención de Industria y Comercio` | **AUTORRETEICA** |
| `EXOGENA`, `Medios magnéticos`, `Medio magnético`, `Información exógena` | **EXOGENA** |

Con una sola `r` (`autoretencion`) también vale: es el error de dedo de
siempre.

### Y la `periodicidad`

| Escribe | Y queda |
|---|---|
| `MENSUAL`, `mes` | **MENSUAL** |
| `BIMESTRAL`, `bimensual`, `bimestre` | **BIMESTRAL** |
| `TRIMESTRAL`, `trimestre` | **TRIMESTRAL** |
| `CUATRIMESTRAL`, `cuatrimestre` | **CUATRIMESTRAL** |
| `SEMESTRAL`, `semestre` | **SEMESTRAL** |
| `ANUAL`, `año`, `ano` | **ANUAL** |

> **Lo que no esté en esas tablas, la fila se salta.** No es un error que se
> vea: la obligación simplemente no aparece en la hoja de nadie. Si falta
> alguna, es lo primero que hay que mirar.

## 2 · CODIGOSYCORREOS

**La escribes tú, y la aplicación también:** cuando alguien escribe en la
pantalla un correo que faltaba, queda aquí y no se vuelve a preguntar.

| Columna | ¿Obligatoria? | Qué va |
|---|---|---|
| `cod_dane` | Sí | 5 cifras, texto |
| `municipio` | Sí | El nombre |
| `obligacion` | No | A qué impuesto aplica. **Vacía o `TODAS` = a todos** |
| `cod_oficina` | No | La dependencia, 4 cifras |
| `correos` | No | A quién le llega. Separados por coma, punto y coma o espacio |
| `correos_ceros` | No | **Solo para las declaraciones en ceros.** El director y el subdirector, cuando el `cod_oficina` no sirve para armarlos. La crea `instalar()` |
| `forma_pago` | No | El medio de pago. `PSE`, `EN OFICINA` y `TRANSFERENCIA` se escriben siempre igual; **cualquier otra cosa se respeta tal cual** |
| `consecutivo` | No | La plantilla del consecutivo de giro |

**El consecutivo de giro** no se inventa: cada municipio tiene el suyo, fijo,
y lo único que cambia de un periodo a otro es el mes. Se escribe la plantilla
y el programa le pone el mes del periodo en el **penúltimo segmento**:

```
plantilla  9413-05001-01-001
en marzo   9413-05001-03-001
                       ^^ solo esto cambia
```

Revisoría busca esos números, así que si hay uno mal, se corrige **aquí** y no
en el código.

## 3 · ADHESIVOS

**Se pega cada mes**, tal como llega de correspondencia.

| Columna | ¿Obligatoria? | Qué va |
|---|---|---|
| Una que contenga `MUNICIPIO` | Sí | El nombre del municipio |
| `OBLIGACION` o `IMPUESTO` | No | Si no está, el sticker vale para todos |
| Una por mes | Sí | El número del sticker |

La columna del mes se reconoce por el encabezado, igual que en CALENDARIO: una
fecha, `2026-11`, `NOV-2026`, `NOVIEMBRE 2026`, o que lleve `NOV` **como
palabra** (`NOV - NUM`, que es como llega de correspondencia). No hace falta
que esté limpia ni ordenada, solo que el encabezado del mes se entienda.

> **Como palabra, no tres letras dentro de otra.** Esto era un `indexOf` pelado
> y cobraba caro: `PERIODICIDAD` lleva `DIC` en la mitad (perio-**DIC**-idad) y
> `forma_pago` lleva `AGO` (p-**AGO**). En diciembre SINAV tomaba
> `PERIODICIDAD` por la columna del sticker, no sacaba ni uno, y el informe
> decía que correspondencia no los había mandado. Si el encabezado trae año,
> además tiene que ser **ese** año.

Si no entra ningún sticker, **`diagnosticarAdhesivos()`** dice qué encabezados
tiene la hoja, cuál tomó por el mes y cuántos lee. No escribe nada.

## 4 · USUARIOS

**La escribes tú.** Decide quién entra y qué ve.

| Columna | ¿Obligatoria? | Qué va |
|---|---|---|
| `correo` | Sí | El corporativo con el que entra |
| `nombre` | Sí | Para la pantalla y el correo |
| `rol` | Sí | `PROFESIONAL`, o `ADMIN` |
| `nivel` | Sí | `I`, `II` o `III` |
| `activo` | Sí | `NO` le quita el acceso. Cualquier otra cosa lo deja entrar |
| `area` | No | Informativa |

**El perfil sale de `nivel`:** `III` da PROFESIONAL-III, y con él el Tablero,
Valores y Vacaciones. `rol` = `ADMIN` da todo eso y además configurar. Si el
Tablero no te aparece, es que `nivel` no dice `III`.

## 5 · CONFIG

**La escribes tú.** Dos columnas: la clave y el valor.

| Clave | Qué es |
|---|---|
| `modo` | `PRUEBA` o `PRODUCCION`. En PRUEBA los correos llegan a tu bandeja |
| `nombre_remitente` | Quién firma el correo |
| `dominio_oficinas` | El dominio para el patrón de dependencia |
| `dias_aviso` | Los cortes de la pestaña Alertas. Por defecto `7,4,2,0` |
| `egreso` | El número de egreso que va en el texto |
| `codigo_departamento` | El código que va en la devolución del sellado |
| `nombre_recibe` | A nombre de quién se devuelve |
| `copias_fijas` | Correos en copia en los envíos **con valor** |
| `copias_ceros` | Correos en copia en los envíos **en ceros**. Si está vacía, esos salen sin copia a nadie |
| `carpeta_soportes` | La carpeta de Drive de los soportes |
| `carpeta_sellados` | La carpeta de los sellados que devuelven |
| `carpeta_exogenas` | La de exógenas, que van aparte |
| `logo_id` | El logo de la aplicación |
| `logo_correo_id` | El logo del correo. **Son dos distintos** |
| `rol_defecto`, `area_defecto`, `nivel_defecto` | Con qué entra quien se da de alta solo |

Las carpetas y los logos aceptan el enlace completo de Drive o el id pelado:
el programa saca el id.

## 6 · YASNEIDY, JESUS, HELEN

**Las escribe la aplicación. No se editan a mano**, salvo las cuatro columnas
que se dicen abajo. Llevan solo el mes en curso.

Las 23 columnas, en este orden: `id`, `cod_dane`, `municipio`, `impuesto`,
`periodicidad`, `periodo`, `vencimiento`, `nit`, `cod_oficina`, `correos`,
`forma_pago`, `consecutivo`, `adhesivo`, `valor`, `estado`, `soporte_id`,
`soporte_revisado`, `hilo_id`, `sellado_id`, `fecha_envio`, `fecha_respuesta`,
`ultimo_mensaje`, `nota`.

**El `id`** es `cod_dane|impuesto|periodo` — por ejemplo `05001|ICA|2026-11`.
Es lo que evita cargar la misma obligación dos veces.

**El periodo** se arma según la periodicidad: `2026-11` mensual, `2026-B6`
bimestral, `2026-T4` trimestral, `2026-C3` cuatrimestral, `2026-S2`
semestral, `2026` anual.

Si hay que corregir algo a mano, que sea solo: `valor`, `adhesivo`,
`consecutivo` o `correos`. Tocar `estado`, `soporte_id`, `hilo_id` o
`sellado_id` a mano rompe el rastro de lo que pasó.

## 7 · AUSENCIAS

**La escribe la aplicación**, desde la pestaña Vacaciones.

`id`, `correo_ausente`, `desde`, `hasta`, `correo_backup`, `estado`,
`movidas`, `registrada_por`, `registrada_el`, `cerrada_el`, `nota`.

`movidas` se queda **siempre vacía**: era del diseño que movía las filas de
hoja, que se descartó. Se conserva para no desalinear la hoja.

## 8 · EVENTOS

**La escribe la aplicación, y solo añade.** `fecha`, `id_obligacion`, `actor`,
`que_paso`, `detalle`.

Nadie borra ni edita aquí. Es lo que permite explicar, meses después, por qué
una declaración salió cuando salió y quién puso cada cifra.

---

# El mes, paso a paso

## 1 · Pegar ADHESIVOS

Llega la hoja de correspondencia y se pega en **ADHESIVOS**.

## 2 · Correr `prepararElMes()` (en `cargaMes.js`)

Lee CALENDARIO, busca la columna del mes, y a cada profesional le escribe en
su hoja las obligaciones cuyo `responsable` es su correo y que tienen fecha en
ese periodo. Trae de paso el adhesivo, los correos, el NIT y el consecutivo.

> **Sin argumentos carga el MES VENCIDO, no el corriente.** Se declara mes
> vencido: en CALENDARIO el encabezado es el **periodo** y la celda es la
> **fecha de vencimiento**, así que la columna de noviembre lleva vencimientos
> de principios de diciembre, y eso es lo que hay que presentar en estos días.
> En diciembre, `prepararElMes()` carga el periodo de **noviembre**.
>
> Con argumentos manda lo que digas: `prepararElMes(2026, 12)` carga el periodo
> de diciembre, que se vence en enero.
>
> `completarAdhesivos()` y `diagnosticarAdhesivos()` siguen la misma regla, y
> por eso cuadran con la hoja de correspondencia: ellos mandan los stickers del
> periodo vencido, no del corriente.

Lo hace solo el día 1, y el activador lo dispara (`programarCargaMensual()`).
Las que ya existen no se duplican: el `id` lo impide.

Si algo no cuadra, `diagnosticarCalendario()` dice cuántas filas tiene cada
profesional y cuántas con fecha en cada mes.

## 3 · Cargar los PDF

Ver **[Cómo nombrar los PDF](#cómo-nombrar-los-pdf)**, abajo. Al subir el
soporte la obligación pasa de **PENDIENTE** a **LISTA**.

## 4 · Escribir el valor liquidado

En la tabla de **Enviar**, en la columna del valor. Se guarda al salir de la
casilla o con Enter.

## 5 · Revisar y enviar

Se marcan las que van, se pulsa **Enviar seleccionadas** y se abre la revisión:
el documento a la derecha y los datos a la izquierda. Hay que ver cada uno y
marcarlo correcto; solo cuando están todos se puede autorizar.

> Un PDF con el nombre correcto puede llevar dentro la declaración de otro
> municipio, y eso no se descubre hasta que lo recibe la oficina. Por eso hay
> que verlo antes.

## 6 · Revisar respuestas

Pestaña **Respuestas**, botón **Revisar respuestas ahora**.

## 7 · El supervisor revisa y cierra

Pestaña **Valores**: comprueba lo liquidado, corrige o devuelve. Y **Cerrar**
las que ya tienen el sellado bien.

---

# Cómo nombrar los PDF

Esto es lo que decide si el emparejado automático funciona.

## Lo único imprescindible: el DANE

**El nombre tiene que traer el código DANE de 5 cifras seguidas.** Sin eso no
hay emparejado posible, porque el DANE es lo único que identifica un municipio
sin ambigüedad.

## Lo que ayuda

| Qué | Cómo se escribe | Qué reconoce |
|---|---|---|
| El impuesto | por la palabra | `ICA` o `INDUSTRIA`; `RETEICA`, `RETE ICA` o `RETENCION`; `AUTORRET...`; `EXOGENA` o `MAGNETICO` |
| El periodo | `20XX` **con separador** | `2026-11`, `2026_11`, `2026 11`, `2026-B6`. Solo el año también vale |

> El año tiene que empezar por `20` y llevar separador. Si no, el propio DANE
> se lee como periodo: `05001` se partía en `0500` y `1`, y daba `0500-01`.

## Nombres que funcionan

```
05001 ICA 2026-11.pdf          -> emparejado, seguro
11001 RETEICA 2026-B6.pdf      -> emparejado
05266 ICA 2026_11.pdf          -> emparejado
05001-2026-11.pdf              -> emparejado si Medellín solo tiene una
Declaracion 05001 ica nov.pdf  -> empareja el municipio y el impuesto
```

## Nombres que no

```
ICA Medellin noviembre.pdf   -> sin DANE: no hay nada que emparejar
declaracion final.pdf        -> idem
5001 ICA 2026-11.pdf         -> faltó el cero: el DANE son 5 cifras
05001 ICA 11-2026.pdf        -> el periodo no se lee (el año va primero)
```

## Los tres resultados

Al elegir los archivos sale el plan, **y no se sube nada todavía**:

| Estado | Qué significa | Qué hacer |
|---|---|---|
| **emparejado** | Un solo destino posible | Nada |
| **elegir** | Coincide con varios | Elegir en el desplegable |
| **sin pareja** | Ninguna obligación tuya coincide | Corregir el nombre, o dejarlo fuera |

Primero se ve el plan entero, y solo entonces se carga. Subir y después
descubrir que fue a la obligación equivocada no tiene arreglo.

**Dos archivos a la misma obligación no es un error:** una declaración puede ir
con sus anexos. El primero reemplaza y los demás se añaden.

---

# Los correos: de dónde sale cada destinatario

El programa busca en este orden, y se queda con el primero que encuentre:

1. **La columna `correos` de la obligación**, en la hoja del profesional.
2. **CODIGOSYCORREOS**, por `cod_dane` + `obligacion` (o `TODAS`).
3. **El patrón de dependencia**, si hay `cod_oficina`:
   ```
   director<dep>@<dominio_oficinas>, subdirector<dep>@<dominio_oficinas>
   ```

Más lo que haya en `copias_fijas` de CONFIG, en copia.

## Las declaraciones en ceros van a otra gente

Una declaración **liquidada en ceros** (valor `0`, escrito; no es lo mismo que
la casilla vacía) no tiene afectación contable: no se elabora egreso ni se
gira. Así que tesorería y los demás que van en copia cuando hay valor no
tienen nada que hacer con ese correo, y no se les manda.

| | Con valor | En ceros |
|---|---|---|
| **Para** | La columna `correos`, o CODIGOSYCORREOS, o el patrón de dependencia | **Solo** `director<dep>@` y `subdirector<dep>@`. La columna `correos` no se mira |
| **En copia** | `copias_fijas` de CONFIG | `copias_ceros` de CONFIG, y nada más |
| **El texto** | Pide elaborar egreso y girar | Dice que no hay afectación contable, y que solo hay que presentarla |
| **El asunto** | Lleva `EGRESO 25 No` y el consecutivo | No los lleva |

Si un municipio en ceros **no tiene `cod_oficina`**, no hay con qué armar
`director…@`: la fila lo dice y pide escribirlos ahí mismo. Lo que se escriba
queda en la columna `correos_ceros` de CODIGOSYCORREOS y no se vuelve a
preguntar por ese municipio. La columna `correos` **no se toca**: esa sigue
valiendo para los envíos con valor.

> El cero hay que **escribirlo**. Mientras la casilla del valor esté vacía, la
> obligación sigue diciendo que falta el valor liquidado y no se envía. Un `0`
> escrito es una liquidación hecha, y la fila avisa, debajo del valor, que ese
> correo va solo al director y al subdirector.

Los correos se validan y se limpian: se parten por coma, punto y coma o
espacio, se pasan a minúsculas, se quitan los repetidos y se descarta lo que no
tenga forma de correo.

## Si no hay correo

La fila lo dice y **la casilla para escribirlo sale ahí mismo**. Lo que se
escriba queda guardado en CODIGOSYCORREOS: no se vuelve a preguntar por ese
municipio.

## Lo que hace falta para que salga el correo

Una obligación **no se puede enviar** si le falta algo de esto:

- El **soporte** cargado.
- Estar en estado **LISTA**.
- Un **correo** de oficina, por cualquiera de las tres vías.

Y la fila avisa de lo que falta aunque se pueda enviar: el **valor liquidado**
y el **sticker de correspondencia**.

Hay un tope de **1.400 destinatarios al día** (Workspace da 1.500; se deja
margen). La pestaña Enviar lo muestra.

---

# Las respuestas y el sellado

## Qué cuenta como respuesta

| Mensaje del hilo | ¿Cuenta? |
|---|---|
| El primero | **Nunca.** Es el que mandó SINAV |
| De la oficina | **Siempre** |
| Tuyo propio | **Solo si trae adjunto.** Es el caso del sellado que la alcaldía manda por fuera y alguien reenvía sobre el hilo |

## Qué se guarda como sellado

El sellado es el **documento que devuelve la oficina**, no el logo de la firma
de quien escribe. El filtro, en orden:

1. **Las imágenes incrustadas en el cuerpo no se piden siquiera.** Ahí se queda
   fuera toda la firma corporativa.
2. Fuera los nombres que delatan decoración (`image001.png`, `logo`, `firma`…)
   y las extensiones que nunca son un sellado (`.p7s`, `.vcf`…).
3. Un peso mínimo según lo que sea: **5 KB** un documento, **80 KB** una
   imagen. Una foto del sellado hecha con el teléfono nunca baja de ahí, así
   que una imagen ligera es un logo.

> **Ese 80 KB es un criterio, no una ley.** Si un municipio manda la foto muy
> comprimida, se descarta un sellado bueno y no se nota. Para comprobarlo con
> tus correos de verdad: **`ensayarSellado()`** enseña qué tomaría y qué
> tiraría, con el peso y el motivo, **sin escribir nada**. Lo que descarte por
> ser una imagen pequeña lo lista aparte, marcado. Si ahí aparece un sellado
> de verdad, se baja `MINIMO_SELLADO_IMAGEN`.

Si en las hojas quedaron logos guardados como sellados,
**`limpiarSelladosFalsos()`** los desengancha. No borra nada de Drive.

## Los tres casos que muestra la pantalla

| Lo que se ve | Qué pasó |
|---|---|
| **Ver sellado** | Respondieron y mandaron el documento |
| **respondieron sin adjuntar** | Contestaron, pero sin nada. **Hay que reclamarlo** |
| **—** | Todavía no han contestado |

---

# Los valores y las devoluciones

## Quién escribe el valor

El profesional, en su tabla de **Enviar**. Es su cifra y queda a su nombre.

## Cómo se revisa

El supervisor, en la pestaña **Valores**, con filtro de todas / sin valor /
con valor. Ve de quién es cada una y cuánto puso.

## Las dos cosas que puede hacer

**Corregir la cifra** ahí mismo, en la tabla. Queda anotada en EVENTOS a nombre
de quien la cambió: puede escribir un valor, pero no de forma anónima.

**Devolverla**, y entonces **el motivo es obligatorio**. Una obligación que
vuelve sin decir por qué obliga a adivinar, y se devuelve otra vez igual. Pasa
a **DEVUELTA**, el motivo queda en la columna `nota` y le reaparece al
profesional, que puede cambiar el soporte y volver a dejarla **LISTA**.

## Los estados, y a dónde puede ir cada uno

```
PENDIENTE ──(se carga el soporte)──> LISTA
                                      │
LISTA ──(se quita el soporte)──> PENDIENTE
LISTA ──(sale el correo)──────────> ENVIADA
                                      │
ENVIADA ──(contestan)────────────> RESPONDIDA ──(el supervisor cierra)──> APROBADA
ENVIADA ──(el supervisor devuelve)──> DEVUELTA
RESPONDIDA ──(el supervisor devuelve)──> DEVUELTA
                                      │
DEVUELTA ──> LISTA  o  PENDIENTE
APROBADA ──> (no sale de aquí)
```

Lo que no está en ese cuadro **no pasa**. Y **APROBADA es el final**: es lo que
saca una obligación de todas las listas.
