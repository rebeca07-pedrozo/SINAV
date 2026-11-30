# SINAV v3

Reescritura. Siete archivos en vez de treinta y cinco, siete hojas en vez de
diez.

> **Al pegar en Apps Script, pegar los archivos tal cual, con sus
> comentarios.** No pasarles ningún limpiador. `pagina.html` cierra los
> fragmentos de htm con `</${Fragment}>`, y un limpiador que lea esas barras
> como un comentario `//` se come el resto de la línea: desaparece el acento
> invertido que cierra la plantilla y **la pantalla sale en blanco**. Pasó una
> vez. `probarPagina()` lo detecta y lo dice.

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

### Una sola vez, al montar

| # | Función | Archivo | Qué hace |
|---|---|---|---|
| 1 | `normalizarHojas` | **normalizar.js** | Deja los datos escritos de una sola forma |
| 2 | `instalar` | **codigo.js** | Crea las hojas de los tres y las columnas que falten, **AUSENCIAS** incluida |
| 3 | `programarCargaMensual` | **cargaMes.js** | Deja el activador del día 1 puesto |

El perfil sale de **USUARIOS**, de la columna `nivel`: `III` da
PROFESIONAL-III, y con él el Tablero, Valores y Vacaciones. Quien tenga `rol`
= ADMIN los tiene también. Si el Tablero no aparece, es que `nivel` no dice
`III`.

### Cada mes

| # | Función | Archivo | Qué hace |
|---|---|---|---|
| 1 | Pegar la hoja de correspondencia en `ADHESIVOS` | — | — |
| 2 | `prepararElMes` | **cargaMes.js** | Trae el mes a las tres hojas. Lo hace solo el día 1 |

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
| `limpiarSelladosFalsos` | **codigo.js** | Desengancha los sellados que en realidad eran logos de firmas. No borra nada de Drive |
| `probarPagina` | **codigo.js** | De qué versión son los HTML pegados, y si les quitaron los comentarios |

**Lo que nadie corre a mano:** `onOpen` (la llama Google), `doGet` (la llama
la aplicación web) y todo lo que empieza por `api…` (lo llama la pantalla).

## Las pantallas

Las pestañas **no son las mismas para todos**. Quien trabaja obligaciones
abre en Enviar; quien supervisa (ADMIN y PROFESIONAL-III) abre en el Tablero,
porque no trabaja ninguna: las mira.

| Pestaña | Quién la ve | Para qué |
|---|---|---|
| **Tablero** | Supervisa | Las cifras de los tres: vencidas, sin soporte, sin valor, respondidas sin sellado |
| **Valores** | Supervisa | Lo que liquidó cada uno. Se corrige aquí mismo, o se devuelve con el motivo |
| **Enviar** | Todos | La lista. El valor se escribe aquí, el correo que falte también |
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
