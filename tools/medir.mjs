/**
 * Cuantos viajes a Google hace cada pantalla.
 *
 *   node tools/medir.mjs [filas por hoja]
 *
 * En Apps Script lo que se paga no son los bucles, es cada ida y vuelta a la
 * hoja: un getValues() o un setValue() cuesta del orden de 20-50 ms aunque
 * traiga una sola celda. Una funcion que recorre mil filas en memoria es
 * instantanea al lado de otra que hace treinta lecturas de una celda.
 *
 * Esto carga codigo.js de verdad contra un Google de mentiras que cuenta las
 * llamadas, asi que los numeros son los del codigo que se entrega, no una
 * estimacion.
 */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const V3 = join(raiz, 'V3.0.0');
const FILAS = Number(process.argv[2]) || 40;
// El nivel cambia cuantas hojas se leen: I ve la suya, III las tres.
const NIVEL = (process.argv[3] || 'III').toUpperCase();

const cuenta = { leer: 0, escribir: 0, celdas: 0 };

/* ---- las hojas de mentira ---------------------------------------------- */

const COLS_MES = ['id', 'cod_dane', 'municipio', 'impuesto', 'periodicidad',
  'periodo', 'vencimiento', 'nit', 'cod_oficina', 'correos', 'forma_pago',
  'consecutivo', 'adhesivo', 'valor', 'estado', 'soporte_id', 'soporte_revisado',
  'hilo_id', 'sellado_id', 'fecha_envio', 'fecha_respuesta', 'ultimo_mensaje', 'nota'];

function filaMes(i) {
  const dane = String(5001 + i).padStart(5, '0');
  return ['' + dane + '|ICA|2026-11', dane, 'Municipio ' + i, 'ICA', 'MENSUAL',
    '2026-11', new Date(2026, 11, 15), '890903938-8', '1420',
    'oficina' + i + '@davivienda.com', 'Cheque', '9413-' + dane + '-11-001',
    '447100', 1000000 + i, i % 3 === 0 ? 'PENDIENTE' : 'LISTA',
    i % 3 === 0 ? '' : 'SOP' + i, '', '', '', '', '', '', ''];
}

const HOJAS = {
  YASNEIDY: [COLS_MES, ...Array.from({ length: FILAS }, (_, i) => filaMes(i))],
  JESUS: [COLS_MES, ...Array.from({ length: FILAS }, (_, i) => filaMes(i + 100))],
  HELEN: [COLS_MES, ...Array.from({ length: FILAS }, (_, i) => filaMes(i + 200))],
  // El correo tiene que ser el de un perfil real, o hojaDe() no le encuentra
  // hoja y todo mide cero.
  USUARIOS: [['correo', 'nombre', 'rol', 'area', 'nivel', 'activo'],
             ['yasneidy.ramirez@davivienda.com', 'Yasneidy Ramirez',
              'PROFESIONAL', 'MUNICIPALES', NIVEL, 'SI']],
  CONFIG: [['clave', 'valor'],
           ['modo', 'PRUEBA'], ['dominio_oficinas', 'davivienda.com'],
           ['dias_aviso', '7,4,2,0'], ['nombre_remitente', 'Impuestos'],
           ['egreso', '25'], ['codigo_departamento', '9413']],
  CODIGOSYCORREOS: [['cod_dane', 'municipio', 'obligacion', 'cod_oficina',
                     'correos', 'forma_pago', 'consecutivo'],
                    ...Array.from({ length: 300 }, (_, i) => [
                      String(5001 + i).padStart(5, '0'), 'Municipio ' + i, 'TODAS',
                      '1420', 'of' + i + '@x.com', 'Cheque', '9413-00000-11-001'])],
  AUSENCIAS: [['id', 'correo_ausente', 'desde', 'hasta', 'correo_backup', 'estado',
               'movidas', 'registrada_por', 'registrada_el', 'cerrada_el', 'nota']],
  EVENTOS: [['fecha', 'id_obligacion', 'actor', 'que_paso', 'detalle']]
};

function rango(datos, f, c, nf, nc) {
  return {
    getValues() {
      cuenta.leer++;
      cuenta.celdas += nf * nc;
      const out = [];
      for (let i = 0; i < nf; i++) {
        out.push((datos[f - 1 + i] || []).slice(c - 1, c - 1 + nc));
      }
      return out;
    },
    setValue(v) { cuenta.escribir++; if (datos[f - 1]) datos[f - 1][c - 1] = v; },
    setValues(m) { cuenta.escribir++; return this; },
    setNumberFormat() { return this; },
    setFontWeight() { return this; },
    setBackground() { return this; }
  };
}

function hojaFalsa(nombre) {
  const datos = HOJAS[nombre];
  return {
    getName: () => nombre,
    getLastRow: () => datos.length,
    getLastColumn: () => datos[0].length,
    getRange: (f, c, nf = 1, nc = 1) => rango(datos, f, c, nf, nc),
    getDataRange: () => rango(datos, 1, 1, datos.length, datos[0].length),
    insertSheet: () => hojaFalsa(nombre),
    setFrozenRows: () => {}, autoResizeColumns: () => {}, hideSheet: () => {}
  };
}

const libroFalso = {
  getName: () => 'SINAV', getId: () => 'libro-de-mentiras',
  getSheetByName: (n) => (HOJAS[n] ? hojaFalsa(n) : null),
  insertSheet: (n) => { HOJAS[n] = [[]]; return hojaFalsa(n); },
  getSheets: () => Object.keys(HOJAS).map(hojaFalsa)
};

/* ---- el resto de Google, lo justo para que cargue ---------------------- */

globalThis.SpreadsheetApp = { getActive: () => libroFalso, getActiveSpreadsheet: () => libroFalso };
globalThis.Session = {
  getActiveUser: () => ({ getEmail: () => 'yasneidy.ramirez@davivienda.com' }),
  getScriptTimeZone: () => 'America/Bogota'
};
globalThis.PropertiesService = {
  getScriptProperties: () => ({ getProperty: () => '', setProperty: () => {} }),
  getUserProperties: () => ({ getProperty: () => '0', setProperty: () => {} })
};
globalThis.CacheService = { getScriptCache: () => ({ get: () => null, put: () => {} }) };
globalThis.Utilities = {
  formatDate: (d, tz, f) => new Date(d).toISOString().slice(0, 10),
  sleep: () => {}, base64Decode: () => [], newBlob: () => ({})
};
globalThis.LockService = {
  getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {}, waitLock: () => {} })
};
globalThis.DriveApp = { getFileById: () => ({ getName: () => 'x', getSize: () => 0 }) };
globalThis.GmailApp = { search: () => [], getUserLabelByName: () => null };
globalThis.ScriptApp = { getScriptId: () => 'x', getProjectTriggers: () => [] };
globalThis.HtmlService = { createHtmlOutputFromFile: () => ({ getContent: () => '' }) };
globalThis.Logger = { log: () => {} };

/* ---- cargar el codigo de verdad ---------------------------------------- */

const ARCHIVOS = ['ENTORNO.js', 'normalizar.js', 'codigo.js', 'cargaMes.js',
                  'yasneidy.js', 'jesus.js', 'helen.js'];
// SINAV_CODIGO apunta a otra version de codigo.js, para comparar dos.
let fuente = ARCHIVOS
  .map((f) => readFileSync(
    f === 'codigo.js' && process.env.SINAV_CODIGO
      ? process.env.SINAV_CODIGO
      : join(V3, f), 'utf8'))
  .join('\n');

// los tres perfiles apuntan a las hojas de mentira
fuente += `
globalThis.__api = {
  apiInicio, apiLista, apiGuardarValor, apiTablero, apiValoresParaRevisar,
  apiAlertas, buscarObligacion, listarMias, apiPlanCarga, escribirCampos,
  apiGuardarCorreo, registros, indices, filas
};

/* Cada llamada desde la pantalla es una ejecucion NUEVA de Apps Script, con
   todas las memorias vacias. Sin esto, la segunda medicion aprovecha lo que
   leyo la primera y los numeros salen mucho mejores de lo que son. */
globalThis.__nuevaEjecucion = function () {
  _cacheIndices = {}; _cacheFilas = {};
  _libro = null; _cacheConfig = null; _yo = null; _cacheCodigos = null;
  _ausencias = null; _coberturas = null; _nombres = null;
  _blobLogo = undefined; _blobLogoBuscado = false; _cacheAdhesivos = null;
};
`;
(0, eval)(fuente);

/* ---- medir -------------------------------------------------------------- */

function medir(etiqueta, fn) {
  globalThis.__nuevaEjecucion();
  cuenta.leer = 0; cuenta.escribir = 0; cuenta.celdas = 0;
  let nota = '';
  try { fn(); } catch (e) { nota = '  (' + String(e.message).slice(0, 44) + ')'; }
  console.log('  %s %s %s %s%s',
    etiqueta.padEnd(28),
    String(cuenta.leer).padStart(5),
    String(cuenta.escribir).padStart(6),
    String(cuenta.celdas).padStart(9),
    nota);
}

const api = globalThis.__api;
console.log('\nViajes a la hoja · perfil %s · %d filas por profesional\n', NIVEL, FILAS);
console.log('  %s %s %s %s', 'funcion'.padEnd(28), 'leer'.padStart(5),
            'escrib'.padStart(6), 'celdas'.padStart(9));
console.log('  ' + '-'.repeat(52));

medir('apiInicio()', () => api.apiInicio());

// Lo que Apps Script no sabe mandar a la pantalla: Date, undefined, funcion.
{
  globalThis.__nuevaEjecucion();
  const r = api.apiInicio();
  const malos = [];
  (function mira(x, ruta) {
    if (x === null) return;
    if (x instanceof Date) { malos.push(ruta + '  (Date)'); return; }
    if (typeof x === 'undefined') { malos.push(ruta + '  (undefined)'); return; }
    if (typeof x === 'function') { malos.push(ruta + '  (funcion)'); return; }
    if (Array.isArray(x)) { x.slice(0, 3).forEach((v, i) => mira(v, ruta + '[' + i + ']')); return; }
    if (typeof x === 'object') Object.keys(x).forEach((k) => mira(x[k], ruta + '.' + k));
  })(r, 'apiInicio');
  console.log('');
  console.log(malos.length
    ? '  NO SE PUEDEN ENVIAR:' + String.fromCharCode(10) + '   ' + malos.join(String.fromCharCode(10) + '   ')
    : '  apiInicio: todo lo que devuelve se puede enviar a la pantalla');
}
medir('apiLista()', () => api.apiLista());
medir('listarMias()', () => api.listarMias());
medir('apiAlertas()', () => api.apiAlertas());
medir('apiTablero()', () => api.apiTablero());
medir('apiValoresParaRevisar("todas")', () => api.apiValoresParaRevisar('todas'));
medir('buscarObligacion(1 id)', () => api.buscarObligacion('05001|ICA|2026-11'));
medir('apiGuardarValor(1 valor)', () => api.apiGuardarValor('05001|ICA|2026-11', '1234'));
medir('apiPlanCarga(10 archivos)', () => api.apiPlanCarga(
  Array.from({ length: 10 }, (_, i) => '0500' + i + ' ICA 2026-11.pdf')));
medir('escribirCampos(1 campo)', () => api.escribirCampos('YASNEIDY', 2, { valor: 1 }));
medir('escribirCampos(4 campos)', () => api.escribirCampos('YASNEIDY', 2,
  { estado: 'LISTA', soporte_id: 'x', soporte_revisado: 'si', nota: 'n' }));
medir('registros(1 hoja)', () => api.registros('YASNEIDY'));

console.log('');
console.log('  Lo que pasa AL ABRIR la pantalla:');
medir('  supervisor: inicio+tablero', () => { api.apiInicio(); api.apiTablero(); });
medir('  profesional: solo inicio', () => { api.apiInicio(); });

console.log('');
console.log('  Lo que hace la pantalla al escribir UN valor:');
medir('  guardar + recargar lista', () => {
  api.apiGuardarValor('05001|ICA|2026-11', '1234');
  api.apiLista();
});

console.log(`
  Una lectura o escritura cuesta del orden de 20-50 ms, traiga una celda o
  mil. La columna de celdas dice cuantas se mueven: si es baja y las lecturas
  son muchas, el coste esta en el numero de viajes, no en el tamano de la hoja.
`);
