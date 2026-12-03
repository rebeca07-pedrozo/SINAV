/**
 * Las comprobaciones que se pueden hacer sin Apps Script.
 *
 *   npm test
 *
 * No prueban que SINAV funcione: para eso hay que correrlo contra Gmail, Drive
 * y las hojas. Prueban lo que si se puede saber leyendo los archivos, que es
 * justo donde han aparecido los problemas de verdad:
 *
 *   1. que cada .js sea JavaScript valido
 *   2. que los bloques <script> de pagina.html lo sean, y que el de la red de
 *      seguridad siga siendo ES5 (si no, no puede avisar de nada)
 *   3. que los fragmentos de htm esten cerrados, y en la forma larga: la corta
 *      <//> la destroza cualquier limpiador de comentarios y la pantalla sale
 *      en blanco
 *   4. que cada api* que llama la pantalla exista en el servidor
 *   5. que el LEEME documente las columnas que el codigo lee de verdad
 */
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const V3 = join(raiz, 'V3.0.0');
const leer = (f) => readFileSync(join(V3, f), 'utf8');

const ARCHIVOS_JS = ['ENTORNO.js', 'normalizar.js', 'codigo.js', 'cargaMes.js',
                     'yasneidy.js', 'jesus.js', 'helen.js'];

let fallos = 0;
const tmp = mkdtempSync(join(tmpdir(), 'sinav-'));

function bien(q) { console.log('  ok   ' + q); }
function mal(q) { console.log('  MAL  ' + q); fallos++; }

function sintaxisValida(codigo, etiqueta) {
  const f = join(tmp, etiqueta.replace(/[^\w.]/g, '_') + '.js');
  writeFileSync(f, codigo);
  try {
    execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
    return null;
  } catch (e) {
    return String(e.stderr || e.message).split('\n').slice(0, 4).join(' ').trim();
  }
}

/* ---- 1. los .js del servidor ------------------------------------------ */
console.log('\nLos archivos del servidor');
for (const f of ARCHIVOS_JS) {
  const e = sintaxisValida(leer(f), f);
  e ? mal(f + ': ' + e) : bien(f);
}
{
  // juntos, que es como los carga Apps Script
  const e = sintaxisValida(ARCHIVOS_JS.map(leer).join('\n'), 'todos');
  e ? mal('los siete juntos: ' + e) : bien('los siete juntos, como los carga Apps Script');
}

/* ---- 2. los bloques de pagina.html ------------------------------------ */
console.log('\nLos bloques <script> de pagina.html');
const pagina = leer('pagina.html');
const bloques = [...pagina.matchAll(/<script>\n([\s\S]*?)\n<\/script>/g)].map((m) => m[1]);
if (bloques.length !== 2) {
  mal(`esperaba 2 bloques inline y hay ${bloques.length}`);
} else {
  bien('hay 2 bloques inline');
  const [red, app] = bloques;
  for (const [i, b] of [['la red de seguridad', red], ['la aplicacion', app]]) {
    const e = sintaxisValida(b, i);
    e ? mal(i + ': ' + e) : bien(i);
  }
  // La red de seguridad tiene que correr donde la aplicacion ya no puede, asi
  // que no puede usar nada que un navegador viejo no sepa leer.
  //
  // Los comentarios se quitan ANTES de mirar: dentro de ellos se explica
  // precisamente que `const {...} = React` fue lo que dejo la pantalla en
  // blanco, y filtrar linea a linea tomaba esa explicacion por codigo.
  // Las sondas sabe('...') llevan JavaScript moderno a proposito, dentro de
  // cadenas, para preguntarle al navegador si lo entiende.
  const redSinComentarios = red
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((l) => !/^\s*\/\//.test(l) && !/sabe\('/.test(l))
    .join('\n');
  const es6 = redSinComentarios.split('\n')
    .filter((l) => /=>|^\s*(const|let)\s|\.\.\.|\basync\b|\?\./.test(l));
  es6.length
    ? mal('la red de seguridad usa JavaScript moderno: ' + es6[0].trim())
    : bien('la red de seguridad es ES5, asi que puede avisar aunque falle React');
}

/* ---- 3. los fragmentos de htm ----------------------------------------- */
console.log('\nLos fragmentos de htm');
const sinComentarios = pagina.replace(/<!--[\s\S]*?-->/g, '');
const cuenta = (re) => (sinComentarios.match(re) || []).length;
const abiertos = cuenta(/<\$\{Fragment\}>/g);
const largos = cuenta(/<\/\$\{Fragment\}>/g);
const cortos = cuenta(/<\/\/>/g);
abiertos === largos + cortos
  ? bien(`${abiertos} abiertos y ${largos + cortos} cerrados`)
  : mal(`${abiertos} abiertos y solo ${largos + cortos} cerrados: la pantalla saldra en blanco`);
cortos === 0
  ? bien('ninguno usa la forma corta <//>, que un limpiador de comentarios rompe')
  : mal(`${cortos} usan la forma corta <//>: cambialos por </\${Fragment}>`);

/* ---- 4. la pantalla y el servidor ------------------------------------- */
console.log('\nLo que la pantalla le pide al servidor');
const servidor = ARCHIVOS_JS.map(leer).join('\n');
const definidas = new Set([...servidor.matchAll(/^function (api\w+)/gm)].map((m) => m[1]));
const usadas = [...new Set([...pagina.matchAll(/llamar\('(api\w+)'/g)].map((m) => m[1]))].sort();
for (const u of usadas) {
  definidas.has(u) ? null : mal(`la pantalla llama a ${u} y no existe en el servidor`);
}
bien(`${usadas.length} funciones api*, todas existen`);

const componentes = new Set([...sinComentarios.matchAll(/<\$\{([A-Z]\w*)\}/g)].map((m) => m[1]));
// function y class: el limite de errores es una clase, porque un limite de
// errores de React no se puede escribir de otra forma
const defComp = new Set([
  ...[...sinComentarios.matchAll(/^function ([A-Z]\w*)/gm)].map((m) => m[1]),
  ...[...sinComentarios.matchAll(/^class ([A-Z]\w*)/gm)].map((m) => m[1])
]);
defComp.add('Fragment');
for (const c of componentes) {
  if (!defComp.has(c)) mal(`se usa el componente <${c}> y no esta definido`);
}
bien(`${componentes.size} componentes, todos definidos`);

/* ---- 5. el LEEME dice lo que el codigo hace --------------------------- */
console.log('\nEl LEEME, contra el codigo');
const doc = leer('LEEME.md');
const codigo = leer('codigo.js');
const carga = leer('cargaMes.js');

const listaJs = (fuente, nombre) => {
  const m = fuente.match(new RegExp('var ' + nombre + ' = \\[([\\s\\S]*?)\\];'));
  return m ? [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]) : null;
};

const comprobarCols = (titulo, cols) => {
  if (!cols) return mal(`no encuentro ${titulo} en el codigo`);
  const faltan = cols.filter((c) => !doc.includes('`' + c + '`'));
  faltan.length
    ? mal(`${titulo}: el LEEME no documenta ${faltan.join(', ')}`)
    : bien(`${titulo}: las ${cols.length} columnas estan documentadas`);
};

comprobarCols('COLS_MES', listaJs(codigo, 'COLS_MES'));
comprobarCols('COLS_AUSENCIAS', listaJs(codigo, 'COLS_AUSENCIAS'));
comprobarCols('COLS_EVENTOS', listaJs(codigo, 'COLS_EVENTOS'));

// CALENDARIO: las que cargarProfesional exige por su nombre
{
  const m = carga.match(/\[((?:'[a-z_]+',\s*)+'[a-z_]+')\]\s*\n\s*\.(?:forEach|filter)[\s\S]{0,160}?A CALENDARIO/);
  comprobarCols('CALENDARIO', m ? [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]) : null);
}

// las claves de CONFIG que alguien pide en algun sitio
{
  const fuente = codigo + carga;
  const claves = new Set([
    ...[...fuente.matchAll(/config\('([a-z_]+)'\)/g)].map((m) => m[1]),
    ...[...fuente.matchAll(/idDePropiedad\('([a-z_]+)'\)/g)].map((m) => m[1]),
    ...[...(codigo.match(/var CONFIG_BASE = \[[\s\S]*?\];/) || [''])[0]
         .matchAll(/\['([a-z_]+)',/g)].map((m) => m[1])
  ]);
  comprobarCols('CONFIG', [...claves].sort());
}

// los umbrales del sellado, que el LEEME cita con su numero
for (const nombre of ['MINIMO_SELLADO_DOC', 'MINIMO_SELLADO_IMAGEN']) {
  const m = codigo.match(new RegExp('var ' + nombre + ' = (\\d+) \\* 1024'));
  if (!m) { mal(`no encuentro ${nombre}`); continue; }
  const kb = `**${m[1]} KB**`;
  doc.includes(kb)
    ? bien(`${nombre} son ${m[1]} KB, y el LEEME lo dice`)
    : mal(`${nombre} son ${m[1]} KB y el LEEME dice otra cosa`);
}

// las dos marcas de version de pagina.html, que tienen que coincidir
{
  const a = pagina.match(/SINAV-VERSION: pagina (\S+)/);
  const b = pagina.match(/const VERSION = '([^']+)'/);
  a && b && b[1].startsWith(a[1])
    ? bien(`pagina.html dice ${a[1]} en los dos sitios`)
    : mal('las dos marcas de version de pagina.html no coinciden');
}

/* ---- 6. toda escritura olvida lo que tenia leido ---------------------- */
console.log('\nEl cache de hojas');
{
  // indices() y filas() guardan lo leido mientras dura la ejecucion. Si algo
  // escribe y no lo olvida, la siguiente lectura devuelve lo de antes: el
  // dato queda guardado pero la pantalla sigue mostrando el viejo, que es
  // peor fallo que la lentitud que el cache venia a quitar.
  let sinInvalidar = 0;
  for (const f of ARCHIVOS_JS) {
    const lineas = leer(f).split('\n');
    lineas.forEach((l, i) => {
      if (!/\.(setValue|setValues|clearContent|appendRow)\(/.test(l)) return;
      if (/getRange\(1, 1, 1, cols/.test(l)) return;        // los encabezados
      // la ventana llega hasta el final de la funcion, porque escribirCampos
      // invalida ahi y no junto a cada setValue
      const ventana = lineas.slice(i, i + 24).join('\n');
      const corte = ventana.indexOf('\n}');
      const hasta = corte >= 0 ? ventana.slice(0, corte) : ventana;
      if (!hasta.includes('olvidarHoja')) {
        mal(f + ':' + (i + 1) + ' escribe en una hoja y no llama olvidarHoja()');
        sinInvalidar++;
      }
    });
  }
  if (!sinInvalidar) bien('cada escritura olvida lo leido de su hoja');
}

/* ---- 7. lo que usan las plantillas existe ----------------------------- */
console.log('\nLo que usan las plantillas');
{
  // Un nombre que la plantilla usa y nadie declaro no es un error de
  // sintaxis: el archivo compila, y la pantalla revienta al pintarse. Paso
  // con reemplazarFila, que se uso en tres sitios sin haberse definido.
  const app = bloques[bloques.length - 1] || '';
  const limpio = app.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

  const declarados = new Set();
  const anadir = (n) => { if (/^[A-Za-z_$][\w$]*$/.test(n)) declarados.add(n); };
  for (const m of limpio.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)/g)) anadir(m[1]);
  for (const m of limpio.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)/g)) anadir(m[1]);
  for (const m of limpio.matchAll(/\bclass\s+([A-Za-z_$][\w$]*)/g)) anadir(m[1]);
  for (const m of limpio.matchAll(/\b(?:const|let|var)\s*\[([^\]]*)\]/g))
    m[1].split(',').forEach((p) => anadir(p.trim()));
  for (const m of limpio.matchAll(/\{([^{}]*)\}\s*=|function\s*\w*\s*\(\s*\{([^{}]*)\}/g))
    (m[1] || m[2] || '').split(',').forEach((p) => anadir(p.split(':').pop().trim()));
  for (const m of limpio.matchAll(/\(([^()]*)\)\s*=>/g))
    m[1].split(',').forEach((p) => anadir(p.trim().split(/[\s=]/)[0]));
  for (const m of limpio.matchAll(/function\s*\w*\s*\(([^()]*)\)/g))
    m[1].split(',').forEach((p) => anadir(p.trim().split(/[\s=]/)[0]));
  for (const m of limpio.matchAll(/catch\s*\(\s*(\w+)/g)) anadir(m[1]);
  for (const m of limpio.matchAll(/(?:for|if)\s*\(\s*(?:const|let|var)\s+(\w+)/g)) anadir(m[1]);
  for (const m of limpio.matchAll(/([A-Za-z_$][\w$]*)\s*=>/g)) anadir(m[1]);

  const GLOBALES = new Set(['React', 'ReactDOM', 'htm', 'window', 'document', 'console',
    'Math', 'JSON', 'Object', 'Array', 'String', 'Number', 'Boolean', 'Date', 'Promise',
    'Error', 'Set', 'Map', 'isNaN', 'parseInt', 'parseFloat', 'FileReader', 'google',
    'setTimeout', 'mostrarFallo', 'Fragment', 'undefined', 'null', 'true', 'false']);

  const usados = new Set();
  for (const m of limpio.matchAll(/[=<]\$\{([A-Za-z_$][\w$]*)[})\.(]/g)) usados.add(m[1]);
  const faltan = [...usados].filter((n) => !declarados.has(n) && !GLOBALES.has(n));

  faltan.length
    ? faltan.forEach((n) => mal(`las plantillas usan ${n} y no esta declarado`))
    : bien(`${usados.size} nombres usados en plantillas, todos declarados`);
}

/* ---- el veredicto ----------------------------------------------------- */
console.log('');
if (fallos) {
  console.log(`${fallos} comprobacion(es) MAL.`);
  console.log('Recuerda: esto no prueba que SINAV funcione, solo que no esta roto');
  console.log('de las formas que ya nos han costado un dia.');
  process.exit(1);
}
console.log('Todo bien. Falta lo que solo se ve corriendolo: Gmail, Drive y las hojas.');
console.log('En PRUEBAS: ensayarSellado(), probarPagina(), y los nueve pasos de');
console.log('docs/MANUAL-OPERATIVO.md, seccion 8.');
