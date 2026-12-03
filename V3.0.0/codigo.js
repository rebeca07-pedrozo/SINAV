/**
 * SINAV · codigo.js — el núcleo.
 *
 * ---------------------------------------------------------------------------
 * LO QUE HAY QUE SABER ANTES DE TOCAR ESTO
 *
 * 1. Cada profesional tiene SU hoja, con el mes en curso y nada mas. Antes
 *    habia una sola con el año entero y el libro la leia completa en cada
 *    pantalla. Por eso iba lento.
 *
 * 2. Las reglas de estado son puras: reciben la fila y devuelven si se puede
 *    o no. Ni leen hojas ni escriben. Asi se pueden probar sin un libro.
 *
 * 3. Los permisos se validan AQUI, en el servidor. Que la interfaz esconda un
 *    boton no es seguridad: una llamada directa a la API tiene que fallar
 *    igual.
 *
 * 4. Las escrituras van por bloques. Una llamada a setValues con mil filas
 *    tarda lo mismo que una con una sola.
 */

/* LAS HOJAS Y SUS COLUMNAS */

var HOJA = {
  CALENDARIO: 'CALENDARIO',
  CODIGOS: 'CODIGOSYCORREOS',
  ADHESIVOS: 'ADHESIVOS',
  USUARIOS: 'USUARIOS',
  CONFIG: 'CONFIG',
  AUSENCIAS: 'AUSENCIAS',
  EVENTOS: 'EVENTOS'
};

/**
 * Las columnas de la hoja de cada profesional.
 *
 * El orden importa y lo nuevo va SIEMPRE al final: asegurarHojas() reescribe
 * la fila 1 sin mover los datos, y una columna metida en la mitad desalinea
 * todo lo que ya esta escrito debajo.
 */
var COLS_MES = [
  'id', 'cod_dane', 'municipio', 'impuesto', 'periodicidad', 'periodo',
  'vencimiento', 'nit', 'cod_oficina', 'correos', 'forma_pago',
  'consecutivo', 'adhesivo', 'valor', 'estado',
  'soporte_id', 'soporte_revisado', 'hilo_id', 'sellado_id',
  'fecha_envio', 'fecha_respuesta', 'ultimo_mensaje', 'nota'
];

/** Las que son codigos y tienen que quedarse en texto. */
var COLS_TEXTO_MES = ['cod_dane', 'cod_oficina', 'nit', 'periodo', 'consecutivo',
                      'adhesivo', 'soporte_id', 'soporte_revisado', 'hilo_id',
                      'sellado_id', 'ultimo_mensaje'];

var COLS_EVENTOS = ['fecha', 'id_obligacion', 'actor', 'que_paso', 'detalle'];

var COLS_AUSENCIAS = ['id', 'correo_ausente', 'desde', 'hasta', 'correo_backup',
                      'estado', 'movidas', 'registrada_por', 'registrada_el',
                      'cerrada_el', 'nota'];

/* LOS ESTADOS */

var ESTADO = {
  PENDIENTE: 'PENDIENTE',     // existe, falta el soporte
  LISTA: 'LISTA',             // tiene soporte, se puede enviar
  ENVIADA: 'ENVIADA',         // salio el correo
  RESPONDIDA: 'RESPONDIDA',   // la oficina contesto
  APROBADA: 'APROBADA',       // cerrada
  DEVUELTA: 'DEVUELTA'        // hay que rehacerla
};

/** A donde puede ir cada estado. Lo que no este aqui, no pasa. */
var TRANSICIONES = {
  PENDIENTE: ['LISTA'],
  LISTA: ['ENVIADA', 'PENDIENTE'],
  ENVIADA: ['RESPONDIDA', 'DEVUELTA'],
  RESPONDIDA: ['APROBADA', 'DEVUELTA'],
  APROBADA: [],
  DEVUELTA: ['LISTA', 'PENDIENTE']
};

/** En estos todavia se puede cambiar el soporte. */
var ESTADOS_ADMITEN_SOPORTE = ['PENDIENTE', 'LISTA', 'DEVUELTA'];

/** En estos todavia tiene sentido mirar el hilo del correo. */
function estadosEsperanRespuesta() {
  return [ESTADO.ENVIADA, ESTADO.RESPONDIDA];
}

var EVENTO = {
  CREADA: 'CREADA', ASIGNADA: 'ASIGNADA', SOPORTE_CARGADO: 'SOPORTE_CARGADO',
  ENVIADA: 'ENVIADA', RESPONDIDA: 'RESPONDIDA', APROBADA: 'APROBADA',
  DEVUELTA: 'DEVUELTA', CORREO_GUARDADO: 'CORREO_GUARDADO',
  ALTA_AUTOMATICA: 'ALTA_AUTOMATICA', ERROR: 'ERROR', AVISO: 'AVISO'
};

/* LOS PERFILES */

var PERFIL = {
  ADMIN: 'ADMIN',
  PROFESIONAL_I: 'PROFESIONAL-I',
  PROFESIONAL_II: 'PROFESIONAL-II',
  PROFESIONAL_III: 'PROFESIONAL-III'
};

/** Quien supervisa: ve las tres hojas y puede cerrar obligaciones. */
var SUPERVISORES = [PERFIL.ADMIN, PERFIL.PROFESIONAL_III];

var PERMISO = {
  verTodo: SUPERVISORES,
  aprobar: SUPERVISORES,
  enviarAjenas: SUPERVISORES,
  gestionarAusencias: SUPERVISORES,
  configurar: [PERFIL.ADMIN]
};

/*
   ACCESO A LAS HOJAS

   Todo pasa por aqui. Nadie llama a SpreadsheetApp directamente fuera de
   esta seccion: asi hay un solo sitio donde arreglar las cosas.
 */

var _libro = null;
var _cacheConfig = null;

function libro() {
  if (!_libro) _libro = SpreadsheetApp.getActive();
  return _libro;
}

function hoja(nombre) {
  var h = libro().getSheetByName(nombre);
  if (!h) throw new Error('No existe la hoja ' + nombre + '. Corre instalar().');
  return h;
}

/** Los encabezados de una hoja: nombre -> posicion. */
/* Lo leido de cada hoja, mientras dure esta ejecucion.
   Una llamada a la hoja cuesta lo mismo por una celda que por mil, asi que lo
   caro es el numero de viajes. indices() se llama desde registros(), desde
   escribirCampos() y desde buscarObligacion(): sin esto, una sola operacion
   leia tres veces la misma fila de encabezados. */
var _cacheIndices = {};
var _cacheFilas = {};

/** Olvidar lo leido de una hoja. Obligatorio despues de escribir en ella. */
function olvidarHoja(nombre) {
  if (nombre) {
    delete _cacheIndices[nombre];
    delete _cacheFilas[nombre];
  } else {
    _cacheIndices = {};
    _cacheFilas = {};
  }
}

function indices(nombre) {
  if (_cacheIndices[nombre]) return _cacheIndices[nombre];
  var h = hoja(nombre);
  var cab = h.getRange(1, 1, 1, Math.max(h.getLastColumn(), 1)).getValues()[0];
  var ix = {};
  cab.forEach(function (c, i) {
    var k = String(c).trim();
    if (k && !(k in ix)) ix[k] = i;
  });
  _cacheIndices[nombre] = ix;
  return ix;
}

/** Corta con un mensaje util si falta una columna. */
function exigeColumna(ix, nombre, enHoja) {
  if (ix && typeof ix[nombre] === 'number') return ix[nombre];
  throw new Error('A la hoja ' + (enHoja || '') + ' le falta la columna «' +
    nombre + '».\n\nCorre instalar(): crea las columnas que falten sin tocar ' +
    'los datos que ya están escritos.');
}

/** Las filas de datos, sin el encabezado. Una sola lectura. */
function filas(nombre) {
  if (_cacheFilas[nombre]) return _cacheFilas[nombre];
  var h = hoja(nombre);
  var n = h.getLastRow() - 1;
  if (n < 1) return [];
  _cacheFilas[nombre] = h.getRange(2, 1, n, Math.max(h.getLastColumn(), 1)).getValues();
  return _cacheFilas[nombre];
}

/** Lo mismo, pero como objetos. Trae _fila para poder escribir despues. */
function registros(nombre) {
  var ix = indices(nombre);
  var claves = Object.keys(ix);
  return filas(nombre).map(function (f, i) {
    var o = { _fila: i + 2, _hoja: nombre };
    claves.forEach(function (k) { o[k] = f[ix[k]]; });
    return o;
  });
}

/** Escribe unos campos de una fila. Una llamada por campo, pocas filas. */
/**
 * Escribe unos campos de una fila, agrupando las columnas que van seguidas.
 *
 * Antes era una llamada por campo. Al cargar un soporte se escriben cuatro
 * que ademas estan juntas en la hoja, y eran cuatro viajes donde basta uno.
 * Lo que queda entre medias se reescribe con su propio valor, que no cambia
 * nada, y por eso solo se agrupan huecos de una columna.
 */
function escribirCampos(nombre, fila, campos) {
  var ix = indices(nombre);
  var h = hoja(nombre);

  var cols = Object.keys(campos)
    .filter(function (k) { return k in ix; })
    .map(function (k) { return ix[k]; })
    .sort(function (a, b) { return a - b; });
  if (!cols.length) return;

  var actual = null;
  var tramos = [];
  cols.forEach(function (c) {
    if (actual && c - actual.fin <= 2) actual.fin = c;
    else { actual = { ini: c, fin: c }; tramos.push(actual); }
  });

  var porCol = {};
  Object.keys(campos).forEach(function (k) {
    if (k in ix) porCol[ix[k]] = campos[k];
  });

  var ancho = Math.max(h.getLastColumn(), 1);
  tramos.forEach(function (t) {
    var n = t.fin - t.ini + 1;
    if (n === 1) {
      h.getRange(fila, t.ini + 1).setValue(porCol[t.ini]);
      return;
    }
    var previos = h.getRange(fila, t.ini + 1, 1, n).getValues()[0];
    for (var i = 0; i < n; i++) {
      if ((t.ini + i) in porCol) previos[i] = porCol[t.ini + i];
    }
    h.getRange(fila, t.ini + 1, 1, n).setValues([previos]);
  });

  olvidarHoja(nombre);
}

/** Agrega filas al final de una hoja, de un golpe. */
function agregarFilas(nombre, matriz) {
  if (!matriz.length) return;
  var h = hoja(nombre);
  h.getRange(h.getLastRow() + 1, 1, matriz.length, matriz[0].length).setValues(matriz);
  olvidarHoja(nombre);
}

/**
 * Dos personas escribiendo a la vez se pisan. El cerrojo las pone en fila.
 * Treinta segundos: si en treinta segundos no se pudo, algo esta mal y es
 * mejor fallar que escribir encima.
 */
function conCerrojo(fn) {
  var cerrojo = LockService.getScriptLock();
  if (!cerrojo.tryLock(30000)) {
    throw new Error('El libro está ocupado. Vuelve a intentarlo en un momento.');
  }
  try {
    return fn();
  } finally {
    cerrojo.releaseLock();
  }
}

/** Un parametro de CONFIG. Se lee una vez por ejecucion. */
function config(clave) {
  if (!_cacheConfig) {
    _cacheConfig = {};
    var h = libro().getSheetByName(HOJA.CONFIG);
    if (h && h.getLastRow() > 1) {
      h.getRange(2, 1, h.getLastRow() - 1, 2).getValues().forEach(function (f) {
        var k = String(f[0]).trim();
        if (k) _cacheConfig[k] = f[1];
      });
    }
  }
  var v = _cacheConfig[clave];
  return v === undefined || v === null ? '' : String(v).trim();
}

function guardarConfig(clave, valor) {
  exige('configurar');
  escribirParametro(clave, valor);      // de ENTORNO.js
  _cacheConfig = null;
  return true;
}

function hoy() { return new Date(); }

/**
 * La zona horaria, como FUNCION y no como var.
 *
 * Un `var` en el nivel superior que llama a un servicio se evalua al cargar
 * el archivo, y en Apps Script el orden de carga no esta garantizado: si ese
 * servicio no esta listo, revienta el proyecto entero con un error que no
 * dice cual es el archivo culpable. Ya paso una vez.
 */
function TZ() {
  return Session.getScriptTimeZone();
}

function fechaTexto(d) {
  if (!d) return '';
  var f = d instanceof Date ? d : normFecha(d);
  return f ? Utilities.formatDate(f, TZ(), 'yyyy-MM-dd') : '';
}

function fechaHoraTexto(d) {
  if (!d) return '';
  var f = d instanceof Date ? d : normFecha(d);
  return f ? Utilities.formatDate(f, TZ(), 'yyyy-MM-dd HH:mm') : '';
}

/** Una fecha de verdad, venga como venga. */
function normFecha(v) {
  if (!v && v !== 0) return null;
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v;
  var s = String(v).trim();
  if (!s) return null;
  var m = s.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  m = s.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
  var d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

/** Un valor en pesos, venga con $ o con puntos. */
function normValor(v) {
  if (v === null || v === undefined || v === '') return '';
  var s = String(v).replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}\b)/g, '')
                   .replace(',', '.');
  var n = Number(s);
  return isNaN(n) ? '' : Math.round(n);
}

/*
   QUIEN SOY Y QUE PUEDO

   El rol se resuelve aqui y solo aqui. Si algun dia hay que cambiar como se
   decide quien puede que, se cambia en un sitio.
 */

var _yo = null;

/** Quien esta usando la aplicacion, con su perfil ya resuelto. */
function yo() {
  if (_yo) return _yo;

  var correo = '';
  try { correo = String(Session.getActiveUser().getEmail() || '').toLowerCase(); }
  catch (e) { correo = ''; }

  _yo = { correo: correo, nombre: '', rol: '', area: '', nivel: '',
          perfil: '', activo: false, hoja: '' };
  if (!correo) return _yo;

  var ix = indices(HOJA.USUARIOS);
  var fila = filas(HOJA.USUARIOS).filter(function (f) {
    return String(f[ix.correo] || '').trim().toLowerCase() === correo;
  })[0];
  if (!fila) return _yo;

  _yo.nombre = String(fila[ix.nombre] || '');
  _yo.rol = limpiar(fila[ix.rol]);
  _yo.area = 'area' in ix ? limpiar(fila[ix.area]) : '';
  _yo.nivel = 'nivel' in ix ? limpiar(fila[ix.nivel]) : '';
  _yo.activo = limpiar(fila[ix.activo]) !== 'NO';
  _yo.perfil = perfilDe(_yo);
  _yo.hoja = hojaDe(correo);
  return _yo;
}

/** El perfil es el rol mas el nivel: ADMIN, PROFESIONAL-I, -II, -III. */
function perfilDe(q) {
  if (!q || !q.rol) return '';
  if (q.rol === PERFIL.ADMIN) return PERFIL.ADMIN;
  var n = (q.nivel || 'I').replace(/[^IV]/g, '') || 'I';
  return 'PROFESIONAL-' + n;
}

function puede(accion) {
  var q = yo();
  if (!q.activo) return false;
  var perfiles = PERMISO[accion];
  if (!perfiles) throw new Error('Acción desconocida: ' + accion);
  return perfiles.indexOf(q.perfil) >= 0;
}

function exige(accion) {
  if (!puede(accion)) {
    throw new Error('Tu perfil (' + (yo().perfil || 'sin perfil') +
                    ') no puede: ' + accion);
  }
  return true;
}

/**
 * El correo que entra por primera vez queda inscrito solo, con el perfil por
 * defecto. Subirlo de nivel es a mano, en USUARIOS: dar permisos solo se hace
 * a proposito.
 */
function asegurarAlta() {
  var correo = '';
  try { correo = String(Session.getActiveUser().getEmail() || '').toLowerCase(); }
  catch (e) { return false; }
  if (!correo) return false;

  var dominio = config('dominio_oficinas') || 'davivienda.com';
  if (correo.slice(-(dominio.length + 1)) !== '@' + dominio) return false;

  var ix = indices(HOJA.USUARIOS);
  var existe = filas(HOJA.USUARIOS).some(function (f) {
    return String(f[ix.correo] || '').trim().toLowerCase() === correo;
  });
  if (existe) return false;

  var nueva = [];
  for (var i = 0; i < Object.keys(ix).length; i++) nueva.push('');
  nueva[ix.correo] = correo;
  if ('nombre' in ix) nueva[ix.nombre] = correo.split('@')[0].replace(/[._]/g, ' ');
  if ('rol' in ix) nueva[ix.rol] = config('rol_defecto') || 'PROFESIONAL';
  if ('area' in ix) nueva[ix.area] = config('area_defecto') || 'MUNICIPALES';
  if ('nivel' in ix) nueva[ix.nivel] = config('nivel_defecto') || 'I';
  if ('activo' in ix) nueva[ix.activo] = 'SI';

  agregarFilas(HOJA.USUARIOS, [nueva]);
  registrar('', EVENTO.ALTA_AUTOMATICA, 'alta automática de ' + correo);
  _yo = null;
  return true;
}

/* ---------------------------------------------------------------------------
   LAS HOJAS DE CADA PROFESIONAL

   Cada uno declara la suya en su propio archivo (yasneidy.js, jesus.js,
   helen.js). Se consultan con typeof y no con una lista escrita aqui, para
   que agregar a alguien sea crear un archivo y nada mas.
   --------------------------------------------------------------------------- */

/**
 * Los profesionales declarados.
 *
 * Se pregunta con typeof por cada uno, que es lo unico seguro: typeof sobre
 * algo que no existe no revienta, asi que si un archivo no esta pegado
 * simplemente no aparece, y el resto sigue funcionando.
 */
function profesionales() {
  var salida = [];
  if (typeof perfilYasneidy === 'function') salida.push(perfilYasneidy());
  if (typeof perfilJesus === 'function') salida.push(perfilJesus());
  if (typeof perfilHelen === 'function') salida.push(perfilHelen());
  return salida.filter(function (p) { return p && p.hoja; });
}

/** La hoja de una persona, o '' si no tiene. */
function hojaDe(correo) {
  var c = String(correo || '').trim().toLowerCase();
  var p = profesionales().filter(function (x) {
    return String(x.correo || '').toLowerCase() === c;
  })[0];
  return p ? p.hoja : '';
}

/** Las hojas que yo puedo ver: la mia, o todas si superviso. */
function misHojas() {
  var q = yo();
  if (puede('verTodo')) {
    return profesionales().map(function (p) { return p.hoja; });
  }
  return q.hoja ? [q.hoja] : [];
}

/*
   EL REGISTRO

   Append-only: nadie borra ni edita EVENTOS, solo agrega. Es lo que permite
   explicar meses despues por que una declaracion salio cuando salio.
 */

function registrar(idObligacion, quePaso, detalle) {
  try {
    agregarFilas(HOJA.EVENTOS, [[new Date(), String(idObligacion || ''),
      yo().correo || 'sistema', quePaso, String(detalle || '')]]);
  } catch (e) {
    // que no se pueda anotar no puede tumbar lo que se estaba haciendo
  }
}

function registrarVarios(lista) {
  if (!lista.length) return;
  try {
    var actor = yo().correo || 'sistema';
    var ahora = new Date();
    agregarFilas(HOJA.EVENTOS, lista.map(function (e) {
      return [ahora, String(e.id || ''), actor, e.quePaso, String(e.detalle || '')];
    }));
  } catch (e) { /* idem */ }
}

/*
   LAS REGLAS

   Puras: reciben la fila y devuelven si se puede o no. Ni leen hojas ni
   escriben. Se pueden probar sin un libro delante.
 */

function puedePasar(de, a) {
  var salidas = TRANSICIONES[String(de || '').trim().toUpperCase()];
  return !!salidas && salidas.indexOf(String(a || '').trim().toUpperCase()) >= 0;
}

/** Varios ids de Drive en una celda, separados por coma. */
function listaIds(v) {
  var salida = [], vistos = {};
  String(v || '').split(/[,;\s]+/).forEach(function (x) {
    var s = x.trim();
    if (!s || vistos[s]) return;
    vistos[s] = true;
    salida.push(s);
  });
  return salida;
}

/**
 * Se puede SELECCIONAR esta fila para enviarla.
 *
 * La revision del soporte NO entra aqui a proposito: si entrara, no se podria
 * seleccionar nada para llegar a revisarlo. Es la ultima puerta, no la
 * primera.
 */
function puedeEnviar(fila) {
  var f = fila || {};

  if (!listaIds(f.soporte_id).length) {
    return { ok: false, motivo: 'pendiente cargar el soporte' };
  }
  if (String(f.estado || '').toUpperCase() !== ESTADO.LISTA) {
    return { ok: false, motivo: 'en estado ' + (f.estado || 'vacío') +
                                '. El envío solo procede desde LISTA' };
  }
  if (!destinatariosDe(f)) {
    return { ok: false, motivo: enCeros(f)
      ? 'en ceros: falta el correo del director y el subdirector de la oficina'
      : 'sin correo de oficina registrado' };
  }
  return { ok: true, motivo: '' };
}

/** TODOS los archivos adjuntos tienen que estar revisados. */
function soporteRevisado(fila) {
  var f = fila || {};
  var tiene = listaIds(f.soporte_id);
  if (!tiene.length) return false;
  var vistos = {};
  listaIds(f.soporte_revisado).forEach(function (x) { vistos[x] = true; });
  for (var i = 0; i < tiene.length; i++) if (!vistos[tiene[i]]) return false;
  return true;
}

/**
 * Una declaracion liquidada EN CEROS: el valor esta escrito y es cero.
 *
 * Vacio y cero NO son lo mismo. Vacio es "todavia no se ha liquidado"; cero
 * es una liquidacion hecha que no da valor, y esa declaracion se presenta
 * igual, pero el correo va a otra gente: en ceros no hay afectacion contable,
 * asi que solo tiene que verlo quien presenta, no quien paga.
 */
function enCeros(fila) {
  var v = normValor((fila || {}).valor);
  return v !== '' && Number(v) === 0;
}

/** Lo que le falta a una obligacion para que el correo tenga sentido. */
function faltaParaElCorreo(fila) {
  var f = fila || {};
  var falta = [];
  // Antes aqui caian el vacio y el cero por igual, porque Number('') y
  // Number(0) son los dos falsos: una declaracion en ceros no se podia
  // enviar nunca. Lo que falta es que NO ESTE ESCRITO.
  if (normValor(f.valor) === '') falta.push('valor liquidado');
  if (!String(f.adhesivo || '').trim()) falta.push('sticker de correspondencia');
  return falta;
}

/** Valida un cambio de estado contra el grafo y contra los datos. */
function validarPaso(fila, a, perfil) {
  var de = String(fila.estado || '').toUpperCase();
  a = String(a || '').toUpperCase();

  if (de === a) return { ok: false, motivo: 'ya está en ' + a };
  if (!puedePasar(de, a)) {
    return { ok: false, motivo: 'no se puede pasar de ' + de + ' a ' + a };
  }
  if (a === ESTADO.LISTA && !listaIds(fila.soporte_id).length) {
    return { ok: false, motivo: 'sin soporte no hay envío' };
  }
  if (a === ESTADO.ENVIADA) {
    var e = puedeEnviar(fila);
    if (!e.ok) return { ok: false, motivo: e.motivo };
    if (!soporteRevisado(fila)) {
      return { ok: false, motivo: 'falta verificar el soporte' };
    }
    var falta = faltaParaElCorreo(fila);
    if (falta.length) return { ok: false, motivo: 'faltan datos: ' + falta.join(', ') };
  }
  if (a === ESTADO.APROBADA && SUPERVISORES.indexOf(perfil) < 0) {
    return { ok: false, motivo: 'solo un supervisor cierra una obligación' };
  }
  return { ok: true, motivo: '' };
}

/*
   A QUIEN LE LLEGA EL CORREO

   Dos caminos, en este orden:
     1. los correos escritos en CODIGOSYCORREOS para ese municipio
     2. si no hay, la dependencia: director<dep>@ y subdirector<dep>@
   Si no hay ninguno de los dos, la pantalla pide el correo y lo guarda.

   EN CEROS ES OTRA LISTA. Una declaracion que se presenta en ceros no tiene
   afectacion contable: no se elabora egreso ni se gira, asi que tesoreria y
   los demas que van en copia cuando si hay valor no tienen nada que hacer con
   ese correo. Va SOLO al director y al subdirector de la oficina, y en copia
   lo que diga `copias_ceros` de CONFIG, nada mas.
 */

/** El destino que se puede armar con la dependencia, o ''. */
function destinoPorDependencia(fila) {
  var dep = String((fila || {}).cod_oficina || '').trim().replace(/^0+/, '');
  if (!dep) return '';
  var dominio = config('dominio_oficinas') || 'davivienda.com';
  return 'director' + dep + '@' + dominio + ',' +
         'subdirector' + dep + '@' + dominio;
}

/** A donde va el correo de una obligacion. */
function destinatariosDe(fila) {
  if (enCeros(fila)) return destinatariosCeros(fila);
  return normCorreos((fila || {}).correos) || destinoPorDependencia(fila);
}

/**
 * A donde va una declaracion en ceros: SOLO director y subdirector.
 *
 * La columna `correos` no se mira: esa lleva a toda la oficina. Vale primero
 * lo que se haya escrito a mano en `correos_ceros` de CODIGOSYCORREOS, que es
 * la salida para las oficinas donde el patron no sirve, y si no, el patron de
 * la dependencia. Si no hay ninguno de los dos no hay destino, y la pantalla
 * lo pide en la propia fila.
 */
function destinatariosCeros(fila) {
  var f = fila || {};
  return normCorreos(datosDe(f.cod_dane, f.impuesto).correos_ceros) ||
         destinoPorDependencia(f);
}

/** Las copias fijas de CONFIG. */
function copiasFijas() {
  return normCorreos(config('copias_fijas'));
}

/** Las copias de UN envio. En ceros son otras, y son las unicas. */
function copiasDe(fila) {
  return enCeros(fila) ? normCorreos(config('copias_ceros')) : copiasFijas();
}

/**
 * CODIGOSYCORREOS indexada: 'DANE|IMPUESTO' y 'DANE|TODAS'.
 * Se lee una vez por ejecucion.
 */
var _cacheCodigos = null;

function codigosYCorreos() {
  if (_cacheCodigos) return _cacheCodigos;
  _cacheCodigos = {};
  var h = libro().getSheetByName(HOJA.CODIGOS);
  if (!h || h.getLastRow() < 2) return _cacheCodigos;

  var ix = indices(HOJA.CODIGOS);
  filas(HOJA.CODIGOS).forEach(function (f) {
    var dane = normCodigo(f[ix.cod_dane], 5);
    if (!dane) return;
    var imp = normImpuesto(f[ix.obligacion]) || 'TODAS';
    _cacheCodigos[dane + '|' + imp] = {
      cod_oficina: normCodigo(f[ix.cod_oficina], 4),
      municipio: String(f[ix.municipio] || '').trim(),
      correos: normCorreos(f[ix.correos]),
      // opcional: la hoja se escribe a mano y puede no tenerla todavia
      correos_ceros: 'correos_ceros' in ix ? normCorreos(f[ix.correos_ceros]) : '',
      // normFormaPago solo conoce PSE, TRANSFERENCIA y OFICINA, y devuelve ''
      // para todo lo demas. Eso BORRABA lo que estuviera escrito —BANCO,
      // CHEQUE, ALCALDIA, lo que sea— y el dato desaparecia de la pantalla y
      // del correo sin que nada lo dijera. Se conoce o se respeta tal cual,
      // igual que normalizar.js ya hace con impuesto y periodicidad.
      forma_pago: normFormaPago(f[ix.forma_pago]) || normTexto(f[ix.forma_pago])
    };
  });
  return _cacheCodigos;
}

/** Lo que sabemos de un municipio para un impuesto. Lo especifico manda. */
function datosDe(codDane, impuesto) {
  var t = codigosYCorreos();
  var dane = normCodigo(codDane, 5);
  return t[dane + '|' + impuesto] || t[dane + '|TODAS'] ||
         { cod_oficina: '', municipio: '', correos: '', correos_ceros: '',
           forma_pago: '' };
}

/**
 * La columna `correos_ceros` de CODIGOSYCORREOS, creada si no esta.
 *
 * Va SIEMPRE al final. La hoja se escribe a mano, y una columna metida en la
 * mitad desalinea todo lo que ya hay debajo.
 */
function asegurarColumnaCeros() {
  if ('correos_ceros' in indices(HOJA.CODIGOS)) return false;
  var h = hoja(HOJA.CODIGOS);
  var col = Math.max(h.getLastColumn(), 1) + 1;
  h.getRange(1, col).setValue('correos_ceros');
  olvidarHoja(HOJA.CODIGOS);
  h.getRange(1, col).setFontWeight('bold');
  return true;
}

/**
 * Guarda un correo que faltaba, para no volver a pedirlo nunca.
 *
 * Escribe en CODIGOSYCORREOS, que es la memoria, y de paso en la obligacion
 * que se esta trabajando, para que se pueda enviar ya mismo.
 *
 * Si la obligacion esta EN CEROS, lo escrito son el director y el subdirector
 * y va a `correos_ceros`. La columna `correos` no se toca: esa lleva a toda la
 * oficina y sigue valiendo para los envios con valor. Por eso tampoco se
 * copia a la fila de la obligacion, que no tiene esa columna: el destino de
 * los ceros se resuelve leyendo CODIGOSYCORREOS en cada envio.
 */
function apiGuardarCorreo(id, correosEscritos) {
  var correos = normCorreos(correosEscritos);
  if (!correos) throw new Error('Eso no parece un correo. Ejemplo: alguien@municipio.gov.co');

  var o = buscarObligacion(id);
  if (!o) throw new Error('No existe la obligación ' + id);
  exigeMia(o);

  var ceros = enCeros(o);
  if (ceros) asegurarColumnaCeros();

  return conCerrojo(function () {
    var h = libro().getSheetByName(HOJA.CODIGOS);
    var ix = indices(HOJA.CODIGOS);
    var dane = normCodigo(o.cod_dane, 5);
    var fila = 0;
    filas(HOJA.CODIGOS).forEach(function (f, i) {
      if (fila) return;
      if (normCodigo(f[ix.cod_dane], 5) !== dane) return;
      var imp = normImpuesto(f[ix.obligacion]);
      if (imp === o.impuesto || imp === 'TODAS') fila = i + 2;
    });

    var cual = ceros ? 'correos_ceros' : 'correos';

    if (fila) {
      h.getRange(fila, ix[cual] + 1).setValue(correos);
      olvidarHoja(HOJA.CODIGOS);
    } else {
      var nueva = [];
      for (var i = 0; i < Object.keys(ix).length; i++) nueva.push('');
      nueva[ix.cod_dane] = dane;
      if ('cod_oficina' in ix) nueva[ix.cod_oficina] = o.cod_oficina || '';
      if ('municipio' in ix) nueva[ix.municipio] = o.municipio || '';
      if ('obligacion' in ix) nueva[ix.obligacion] = o.impuesto || '';
      nueva[ix[cual]] = correos;
      agregarFilas(HOJA.CODIGOS, [nueva]);
    }
    _cacheCodigos = null;

    if (!ceros) escribirCampos(o._hoja, o._fila, { correos: correos });
    registrar(id, EVENTO.CORREO_GUARDADO,
              o.municipio + ' ' + o.impuesto + ': ' + correos +
              (ceros ? ' (en ceros: director y subdirector)' : ''));

    return { id: id, correos: correos, ceros: ceros };
  });
}

/* LAS OBLIGACIONES DEL MES */

/** Busca una obligacion por id en las hojas que puedo ver. */
function buscarObligacion(id) {
  var buscado = String(id || '').trim();
  // hojasQueAlcanzo, no misHojas: quien esta cubriendo a otro tiene que poder
  // encontrar las obligaciones del ausente. Que pueda TOCARLAS lo decide
  // exigeMia, que ademas comprueba las fechas.
  var hojas = hojasQueAlcanzo();
  for (var i = 0; i < hojas.length; i++) {
    var ix = indices(hojas[i]);
    var datos = filas(hojas[i]);
    for (var f = 0; f < datos.length; f++) {
      if (String(datos[f][ix.id]).trim() === buscado) {
        var o = { _fila: f + 2, _hoja: hojas[i] };
        Object.keys(ix).forEach(function (k) { o[k] = datos[f][ix[k]]; });
        return o;
      }
    }
  }
  return null;
}

/** Corta si la obligacion no es mia y no tengo permiso para las ajenas. */
function exigeMia(o) {
  if (puede('enviarAjenas')) return true;
  if (o._hoja === yo().hoja) return true;

  // Estoy cubriendo a alguien? Entonces esta es mia, pero solo si vence
  // dentro de las fechas de la ausencia: cubrir unas vacaciones no es
  // quedarse con la hoja entera de la otra persona.
  var c = coberturaDe(o);
  if (c) return true;

  throw new Error('Esa obligación es de otra persona.');
}

/** Lo que la pantalla necesita de cada obligacion. */
function decorar(o) {
  var vence = normFecha(o.vencimiento);
  var dias = null;
  if (vence) {
    var h0 = new Date(); h0.setHours(0, 0, 0, 0);
    var v0 = new Date(vence); v0.setHours(0, 0, 0, 0);
    dias = Math.round((v0 - h0) / 86400000);
  }

  var env = puedeEnviar(o);
  var soportes = listaIds(o.soporte_id);

  var nivel = 'neutro';
  if (o.estado === ESTADO.APROBADA) nivel = 'aldia';
  else if (dias !== null && dias < 0) nivel = 'vencido';
  else if (dias !== null && dias <= 4) nivel = 'porvencer';
  else if (o.estado === ESTADO.ENVIADA || o.estado === ESTADO.RESPONDIDA) nivel = 'aldia';

  return {
    id: String(o.id),
    hoja: o._hoja,
    cod_dane: String(o.cod_dane || ''),
    municipio: String(o.municipio || ''),
    impuesto: String(o.impuesto || ''),
    periodicidad: String(o.periodicidad || ''),
    periodo: String(o.periodo || ''),
    vencimiento: fechaTexto(o.vencimiento),
    dias: dias,
    nit: String(o.nit || ''),
    cod_oficina: String(o.cod_oficina || ''),
    correos: normCorreos(o.correos),
    destinatarios: destinatariosDe(o),
    pide_correo: !destinatariosDe(o),
    ceros: enCeros(o),
    // La hoja del mes guarda la forma de pago que habia el dia de la carga.
    // Si ese dia CODIGOSYCORREOS no la tenia, la fila se queda sin ella para
    // siempre, y rellenarla despues no servia de nada. Se vuelve a preguntar.
    forma_pago: String(o.forma_pago || '') ||
                String(datosDe(o.cod_dane, o.impuesto).forma_pago || ''),
    consecutivo: String(o.consecutivo || ''),
    adhesivo: String(o.adhesivo || ''),
    valor: o.valor === '' || o.valor === null ? null : Number(o.valor),
    estado: String(o.estado || ''),
    soportes: soportes.length,
    soporte_revisado: soporteRevisado(o),
    enviable: env.ok,
    motivo: env.motivo,
    falta: faltaParaElCorreo(o),
    tiene_envio: !!String(o.hilo_id || '').trim(),
    tiene_sellado: !!listaIds(o.sellado_id).length,
    sellados: listaIds(o.sellado_id).length,
    fecha_envio: fechaHoraTexto(o.fecha_envio),
    fecha_respuesta: fechaHoraTexto(o.fecha_respuesta),
    nota: String(o.nota || ''),
    nivel: nivel
  };
}

/** Todas las obligaciones que puedo ver, ya decoradas. */
function listarMias() {
  var salida = [];
  var vistas = {};

  misHojas().forEach(function (nombre) {
    var h = libro().getSheetByName(nombre);
    if (!h || h.getLastRow() < 2) return;
    registros(nombre).forEach(function (o) {
      var id = String(o.id || '').trim();
      if (!id) return;
      vistas[id] = true;
      var d = decorar(o);
      d.hoja = nombre;            // para agrupar por profesional sin releer
      salida.push(d);
    });
  });

  /* Lo que estoy cubriendo.
     No se mueve ninguna fila: se anade a MI lista lo del ausente que vence
     dentro de sus fechas, marcado con de quien es. Cuando la ausencia se
     cierra, esto deja de devolver nada y la lista vuelve a ser la mia sola.
     El filtro de vistas es para quien supervisa, que ya veia las tres hojas
     y si no se le duplicarian. */
  coberturasMias().forEach(function (c) {
    var h = libro().getSheetByName(c.hoja);
    if (!h || h.getLastRow() < 2) return;
    registros(c.hoja).forEach(function (o) {
      var id = String(o.id || '').trim();
      if (!id || vistas[id]) return;
      if (String(o.estado || '').toUpperCase() === ESTADO.APROBADA) return;
      var v = aCero(o.vencimiento);
      if (!v || v < c.desde || v > c.hasta) return;
      vistas[id] = true;
      var d = decorar(o);
      d.hoja = c.hoja;
      d.cubriendo = c.de;
      d.cubriendo_hasta = fechaTexto(c.hasta);
      salida.push(d);
    });
  });

  salida.sort(function (a, b) {
    return String(a.vencimiento).localeCompare(String(b.vencimiento));
  });
  return salida;
}

/*
   EL SOPORTE

   Un PDF con el nombre correcto puede llevar dentro la declaracion de otro
   municipio. Eso no se descubre hasta que la oficina lo recibe, y para
   entonces ya se mando lo de un municipio a la alcaldia de otro. Por eso hay
   que VERLO antes de que salga el correo.
 */

var MINIMO_ADJUNTO = 512;      // por debajo son firmas y logos, no documentos
var MAX_SOPORTES = 10;
var MAX_ADJUNTO_MB = 24;       // Gmail corta en 25

/* ---------------------------------------------------------------------------
   QUE CUENTA COMO SELLADO, Y QUE ES DECORACION DEL CORREO

   El sellado es el documento que la oficina devuelve: la declaracion con el
   sello de recibido. No es el logo de la firma de quien escribe.

   Hasta aqui el unico filtro era pesar mas de 512 bytes, y con eso entraba
   cualquier logo: el de la firma del banco pesa de sobra. Al abrir el sellado
   salia la imagen del logo en vez de la declaracion.

   Ahora hay tres filtros, y el primero es el que de verdad importa:

   1. las imagenes incrustadas en el cuerpo no se piden siquiera
      (includeInlineImages: false), y ahi se queda fuera toda la firma;
   2. los nombres que delatan decoracion;
   3. un peso minimo, distinto segun lo que sea: un PDF de una pagina baja de
      los 80 KB con facilidad, pero una FOTO del sellado hecha con el telefono
      no baja nunca, de modo que una imagen ligera es un logo.
   --------------------------------------------------------------------------- */

var MINIMO_SELLADO_DOC = 5 * 1024;        // un PDF o un Word de verdad
var MINIMO_SELLADO_IMAGEN = 80 * 1024;    // una foto del sello, no un logotipo

/** Nombres que pone el propio correo, no una persona. */
var NOMBRE_DECORACION =
  /^(image|imagen|img|logo|logotipo|firma|signature|banner|encabezado|footer|header|pie)[-_ ]?\d*\.(png|jpe?g|gif|bmp|webp|svg)$/i;

/** Lo que nunca es un sellado, por mucho que venga adjunto. */
var EXTENSION_NO_SELLADO = /\.(p7s|p7m|asc|sig|vcf|ics|eml|msg)$/i;

/** La carpeta donde va el soporte: <clase>/<municipio>/<impuesto>. */
function carpetaDe(clase, municipio, impuesto) {
  var id = config(clase === 'sellados' ? 'carpeta_sellados'
                : (impuesto === 'EXOGENA' ? 'carpeta_exogenas' : 'carpeta_soportes'));
  if (!id) throw new Error('Falta la carpeta ' + clase + ' en CONFIG.');

  var raiz;
  try { raiz = DriveApp.getFolderById(String(id).trim()); }
  catch (e) { throw new Error('No se pudo abrir la carpeta ' + id + ': ' + e.message); }

  return subcarpeta(subcarpeta(raiz, nombreCarpeta(municipio)), nombreCarpeta(impuesto));
}

function subcarpeta(padre, nombre) {
  var it = padre.getFoldersByName(nombre);
  return it.hasNext() ? it.next() : padre.createFolder(nombre);
}

function nombreCarpeta(v) {
  var s = String(v || '').replace(/[\\\/]+/g, '-').replace(/\s+/g, ' ').trim();
  return s || 'SIN DATO';
}

/**
 * Sube un soporte. agregar = true lo añade a los que ya hay.
 *
 * El visto bueno es POR ARCHIVO: los que ya se revisaron siguen revisados y
 * el nuevo nace sin revisar, asi que el envio se vuelve a frenar hasta que
 * alguien lo mire.
 */
function apiSubirSoporte(id, nombre, tipo, datosBase64, agregar) {
  if (!id) throw new Error('Falta el id de la obligación.');
  if (!datosBase64) throw new Error('Llegó vacío el archivo ' + nombre);

  var o = buscarObligacion(id);
  if (!o) throw new Error('No existe la obligación ' + id);
  exigeMia(o);

  var estado = String(o.estado || '').toUpperCase();
  if (ESTADOS_ADMITEN_SOPORTE.indexOf(estado) < 0) {
    throw new Error('No se cambia el soporte de una obligación en ' + estado + '.');
  }

  // Drive FUERA del cerrojo: es lo lento de todo esto
  var blob = Utilities.newBlob(Utilities.base64Decode(datosBase64),
                               tipo || 'application/octet-stream',
                               nombre || ('soporte-' + id));
  var ext = (nombre || '').indexOf('.') > 0
    ? nombre.slice(nombre.lastIndexOf('.')) : '';
  blob.setName((o.municipio + ' ' + o.impuesto + ' ' + o.periodo)
    .replace(/[\\\/:*?"<>|]/g, '-') + ext);
  var archivo = carpetaDe('soportes', o.municipio, o.impuesto).createFile(blob);

  return conCerrojo(function () {
    var f = buscarObligacion(id);
    var previos = agregar ? listaIds(f.soporte_id) : [];
    if (previos.length >= MAX_SOPORTES) {
      throw new Error('Ya hay ' + previos.length + ' archivos. Si de verdad hacen ' +
                      'falta más, júntalos en un solo PDF.');
    }
    var todos = previos.concat([archivo.getId()]);

    var revisadosAntes = {};
    listaIds(f.soporte_revisado).forEach(function (x) { revisadosAntes[x] = true; });

    var campos = {
      soporte_id: todos.join(','),
      soporte_revisado: previos.filter(function (x) { return revisadosAntes[x]; }).join(',')
    };
    if (estado !== ESTADO.LISTA) campos.estado = ESTADO.LISTA;

    escribirCampos(f._hoja, f._fila, campos);
    registrar(id, EVENTO.SOPORTE_CARGADO,
              (agregar ? 'anexo ' + todos.length + ': ' : '') + archivo.getName());

    return { id: id, soportes: todos.length, estado: campos.estado || estado };
  });
}

/** Lo que la ventana de envio necesita: un renglon por ARCHIVO. */
function apiSoportesParaRevisar(ids) {
  var buscados = {};
  (ids || []).forEach(function (x) { buscados[String(x)] = true; });

  var salida = [];
  misHojas().forEach(function (nombre) {
    var h = libro().getSheetByName(nombre);
    if (!h || h.getLastRow() < 2) return;
    registros(nombre).forEach(function (o) {
      if (!buscados[String(o.id)]) return;

      var archivos = listaIds(o.soporte_id);
      var vistos = {};
      listaIds(o.soporte_revisado).forEach(function (x) { vistos[x] = true; });
      var copias = copiasDe(o);

      archivos.forEach(function (sid, k) {
        var nombreArchivo = '', pesoKB = 0;
        try {
          var a = DriveApp.getFileById(sid);
          nombreArchivo = a.getName();
          pesoKB = Math.round(a.getSize() / 1024);
        } catch (e) { nombreArchivo = '(no se pudo abrir en Drive)'; }

        salida.push({
          id: String(o.id), soporte_id: sid,
          municipio: String(o.municipio), impuesto: String(o.impuesto),
          periodo: String(o.periodo), vencimiento: fechaTexto(o.vencimiento),
          cod_oficina: String(o.cod_oficina || ''), nit: String(o.nit || ''),
          valor_texto: pesos(o.valor), consecutivo: String(o.consecutivo || ''),
          adhesivo: String(o.adhesivo || ''), forma_pago: String(o.forma_pago || ''),
          destinatarios: destinatariosDe(o), ceros: enCeros(o),
          copias_cuantas: copias ? copias.split(',').length : 0,
          nombre: nombreArchivo, peso_kb: pesoKB, cual: k + 1, de: archivos.length,
          vista: 'https://drive.google.com/file/d/' + sid + '/preview',
          enlace: 'https://drive.google.com/file/d/' + sid + '/view',
          revisado: !!vistos[sid]
        });
      });
    });
  });
  return { soportes: salida };
}

/**
 * Marca un archivo como correcto o no.
 *
 * NO CORRESPONDE quita ESE archivo y su visto bueno: dejarlo puesto solo
 * invita a que alguien lo mande sin mirar. Si era el unico, la obligacion
 * vuelve a PENDIENTE.
 */
function apiMarcarSoporte(id, correcto, soporteId) {
  if (!id) throw new Error('Falta el id de la obligación.');

  return conCerrojo(function () {
    var o = buscarObligacion(id);
    if (!o) throw new Error('No existe la obligación ' + id);
    exigeMia(o);

    var archivos = listaIds(o.soporte_id);
    if (!archivos.length) throw new Error('Esa obligación no tiene soporte.');

    var cual = String(soporteId || '').trim() || archivos[0];
    if (archivos.indexOf(cual) < 0) {
      throw new Error('Ese archivo ya no está en la obligación. Recarga la pantalla.');
    }

    var revisados = listaIds(o.soporte_revisado);
    var estado = String(o.estado || '').toUpperCase();

    if (correcto) {
      if (revisados.indexOf(cual) < 0) revisados.push(cual);
      revisados = revisados.filter(function (x) { return archivos.indexOf(x) >= 0; });
      escribirCampos(o._hoja, o._fila, { soporte_revisado: revisados.join(',') });
      return { id: id, revisado: true, soporte_id: cual };
    }

    var quedan = archivos.filter(function (x) { return x !== cual; });
    var campos = {
      soporte_id: quedan.join(','),
      soporte_revisado: revisados.filter(function (x) {
        return x !== cual && quedan.indexOf(x) >= 0;
      }).join(',')
    };
    if (!quedan.length && estado === ESTADO.LISTA) campos.estado = ESTADO.PENDIENTE;

    escribirCampos(o._hoja, o._fila, campos);
    registrar(id, EVENTO.ERROR, 'soporte marcado como no válido. Quedan ' +
              quedan.length + ' archivos.');

    return { id: id, revisado: false, soporte_id: cual, quedan: quedan.length,
             estado: campos.estado || estado };
  });
}

/** $1.773.000, sin decimales, como lo escriben ellos. */
function pesos(v) {
  var n = Number(normValor(v)) || 0;
  return '$' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/*
   EL ENVIO

   El correo sale de la cuenta de QUIEN ENVIA, con su cuota y su bandeja. Por
   eso la aplicacion se despliega «ejecutando como el usuario que accede»: la
   respuesta de la alcaldia vuelve a su buzon, no a uno compartido.

   Lo mas importante de aqui: se guarda el hilo_id en el momento del envio.
   Sin eso, la respuesta no se puede asociar despues a nada.
 */

var CUOTA_DIARIA = 1400;       // Workspace da 1.500; se deja margen
var SEGUNDOS_MAX = 270;        // Apps Script corta a los 6 minutos

/** La marca del asunto. Es con esto que luego se encuentra el hilo. */
function marcador(id) {
  return 'SINAV-' + String(id).replace(/[^A-Za-z0-9]+/g, '-');
}

function cuotaUsada() {
  var k = 'cuota_' + Utilities.formatDate(new Date(), TZ(), 'yyyy-MM-dd');
  return Number(PropertiesService.getUserProperties().getProperty(k)) || 0;
}

function sumarCuota(n) {
  var k = 'cuota_' + Utilities.formatDate(new Date(), TZ(), 'yyyy-MM-dd');
  PropertiesService.getUserProperties().setProperty(k, String(cuotaUsada() + n));
}

/**
 * Envia las obligaciones seleccionadas.
 *
 * Va por lotes con guardia de tiempo: si se acerca el limite, devuelve lo que
 * falta y el cliente vuelve a llamar. Lo ya enviado queda enviado.
 */
function apiEnviar(ids) {
  var q = yo();
  if (!q.activo) throw new Error('Tu usuario está inactivo en SINAV.');

  var arranque = Date.now();
  var modo = entorno();
  var remitente = config('nombre_remitente') || 'Impuestos Davivienda';

  var enviadas = [], rechazadas = [], pendientes = [], eventos = [];

  for (var i = 0; i < (ids || []).length; i++) {
    var id = String(ids[i]);

    if ((Date.now() - arranque) / 1000 > SEGUNDOS_MAX) {
      pendientes = ids.slice(i).map(String);
      break;
    }

    var o = buscarObligacion(id);
    if (!o) { rechazadas.push({ id: id, motivo: 'no existe' }); continue; }

    if (!puede('enviarAjenas') && o._hoja !== q.hoja) {
      rechazadas.push({ id: id, motivo: 'es de otra persona' });
      continue;
    }

    var paso = validarPaso(o, ESTADO.ENVIADA, q.perfil);
    if (!paso.ok) {
      rechazadas.push({ id: id, motivo: paso.motivo });
      eventos.push({ id: id, quePaso: EVENTO.ERROR, detalle: 'no se envió: ' + paso.motivo });
      continue;
    }

    // Las copias se preguntan por obligacion: una en ceros no lleva las de
    // siempre, lleva las suyas. Calcularlas una vez para todo el lote mandaba
    // a tesoreria los ceros que vinieran en la misma tanda.
    var copias = modo === 'PRUEBA' ? '' : copiasDe(o);
    var destinos = modo === 'PRUEBA' ? q.correo : destinatariosDe(o);
    var cuantos = destinos.split(',').length + (copias ? copias.split(',').length : 0);
    if (cuotaUsada() + cuantos > CUOTA_DIARIA) {
      pendientes = ids.slice(i).map(String);
      rechazadas.push({ id: id, motivo: 'se agotó tu cuota diaria de correos' });
      break;
    }

    try {
      var adjuntos = [], bytes = 0;
      listaIds(o.soporte_id).forEach(function (sid) {
        var a = DriveApp.getFileById(sid);
        bytes += a.getSize();
        adjuntos.push(a.getBlob());
      });
      if (!adjuntos.length) throw new Error('no se pudo abrir ningún soporte en Drive');
      if (bytes > MAX_ADJUNTO_MB * 1024 * 1024) {
        throw new Error('los adjuntos pesan ' + Math.round(bytes / 1048576) +
                        ' MB y Gmail corta en 25');
      }

      var opciones = { name: remitente, attachments: adjuntos,
                       htmlBody: cuerpoHtmlOficina(o, modo) };
      if (copias) opciones.cc = copias;
      var logo = blobDelLogo();
      if (logo) opciones.inlineImages = { logo: logo };

      GmailApp.sendEmail(destinos, asuntoOficina(o), cuerpoTextoOficina(o, modo), opciones);
      sumarCuota(cuantos);

      var hilo = hiloDelEnvio(o.id);
      escribirCampos(o._hoja, o._fila, {
        estado: ESTADO.ENVIADA,
        fecha_envio: new Date(),
        hilo_id: hilo
      });

      eventos.push({ id: id, quePaso: EVENTO.ENVIADA,
                     detalle: (modo === 'PRUEBA' ? '[PRUEBA] ' : '') + 'a ' + destinos });
      if (!hilo) {
        eventos.push({ id: id, quePaso: EVENTO.ERROR,
          detalle: 'no se encontró el hilo: la respuesta no se va a detectar sola' });
      }
      enviadas.push({ id: id, destinos: destinos });

    } catch (e) {
      rechazadas.push({ id: id, motivo: String(e.message || e) });
      eventos.push({ id: id, quePaso: EVENTO.ERROR, detalle: 'falló el envío: ' + e });
    }
  }

  if (eventos.length) registrarVarios(eventos);

  return { enviadas: enviadas, rechazadas: rechazadas, pendientes: pendientes,
           modo: modo, cuota: { usada: cuotaUsada(), tope: CUOTA_DIARIA } };
}

/** Busca el hilo recien salido por la marca del asunto, y lo etiqueta. */
function hiloDelEnvio(id) {
  var q = 'in:sent subject:"' + marcador(id) + '"';
  for (var intento = 0; intento < 3; intento++) {
    var hilos = GmailApp.search(q, 0, 1);
    if (hilos.length) {
      try {
        var et = GmailApp.getUserLabelByName('SINAV') || GmailApp.createLabel('SINAV');
        hilos[0].addLabel(et);
      } catch (e) { /* la etiqueta no es critica */ }
      return hilos[0].getId();
    }
    Utilities.sleep(1500);
  }
  return '';
}

/*
   LAS RESPUESTAS

   Se lee EL HILO que mandamos, no la bandeja: el hilo ya dice a que
   obligacion pertenece la respuesta. Buscar por asunto o por remitente seria
   adivinar, y una declaracion sellada archivada en el municipio equivocado es
   un error que se descubre meses despues.
 */

/**
 * Que cuenta como respuesta.
 *
 * El primer mensaje del hilo nunca: es el que mando SINAV. Lo de la oficina
 * siempre. Lo propio solo si trae adjunto, que es el caso del sellado que la
 * alcaldia manda por fuera y alguien reenvia sobre el hilo.
 */
function cuentaComoRespuesta(mensaje, indice, miCorreo) {
  if (indice === 0) return false;
  var de = String(mensaje.getFrom() || '').toLowerCase();
  if (de.indexOf(String(miCorreo || '').toLowerCase()) < 0) return true;
  return tieneAdjuntoUtil(mensaje);
}

/**
 * Los adjuntos de un mensaje que pueden ser el sellado.
 *
 * Un solo sitio donde se decide, porque antes el criterio estaba escrito dos
 * veces con dos numeros distintos y eso fue parte del problema.
 */
function adjuntosDeSellado(mensaje) {
  var adj;
  try {
    // ESTA es la linea que deja fuera el logo de la firma. Sin ella, Gmail
    // devuelve las imagenes del cuerpo del correo como si fueran adjuntos.
    adj = mensaje.getAttachments({ includeInlineImages: false,
                                   includeAttachments: true });
  } catch (e) {
    return [];                            // si no se puede leer, no hay nada
  }

  var utiles = [];
  for (var i = 0; i < adj.length; i++) {
    var a = adj[i];
    var peso = 0;
    try { peso = a.getSize(); } catch (e) { continue; }
    var v = veredictoAdjunto(String(a.getName() || ''),
                             String(a.getContentType() || ''), peso);
    if (v.ok) utiles.push(a);
  }
  return utiles;
}

/**
 * Es esto un sellado, y por que.
 *
 * El criterio esta aqui y en ningun otro sitio, para que ensayarSellado()
 * pueda ensenar lo que va a pasar usando la MISMA decision que se toma de
 * verdad. Un ensayo con su propia copia del criterio no prueba nada.
 */
function veredictoAdjunto(nombre, contentType, peso) {
  var nom = String(nombre || '');
  var tipo = String(contentType || '').toLowerCase();
  var kb = Math.round((peso || 0) / 1024);

  if (NOMBRE_DECORACION.test(nom)) {
    return { ok: false, motivo: 'el nombre es de una imagen del correo, no de un documento' };
  }
  if (EXTENSION_NO_SELLADO.test(nom)) {
    return { ok: false, motivo: 'esa extension nunca es un sellado' };
  }

  if (tipo.indexOf('image/') === 0) {
    if (tipo === 'image/gif' || tipo === 'image/svg+xml') {
      return { ok: false, motivo: 'un ' + tipo + ' en un correo es decoracion' };
    }
    if (peso < MINIMO_SELLADO_IMAGEN) {
      return { ok: false, motivo: 'imagen de ' + kb + ' KB, por debajo de los ' +
               Math.round(MINIMO_SELLADO_IMAGEN / 1024) + ' KB que se piden a una ' +
               'foto de un sellado. OJO: si esto era un sellado de verdad, hay ' +
               'que bajar MINIMO_SELLADO_IMAGEN' };
    }
    return { ok: true, motivo: 'imagen de ' + kb + ' KB: puede ser la foto del sellado' };
  }

  if (peso < MINIMO_SELLADO_DOC) {
    return { ok: false, motivo: 'solo ' + kb + ' KB, por debajo de los ' +
             Math.round(MINIMO_SELLADO_DOC / 1024) + ' KB de un documento' };
  }
  return { ok: true, motivo: kb + ' KB, ' + (tipo || 'sin tipo') };
}

function tieneAdjuntoUtil(mensaje) {
  return adjuntosDeSellado(mensaje).length > 0;
}

/**
 * ENSAYO EN SECO: que haria apiRevisarRespuestas con los correos que ya hay.
 *
 * No escribe nada: ni en las hojas, ni en Drive, ni en Gmail. Solo mira los
 * hilos y cuenta, de cada adjunto, si lo tomaria como sellado y por que.
 *
 * Para que sirve: el filtro descarta imagenes pequenas porque supone que son
 * logos. Si en tus correos hay un sellado de verdad por debajo de ese peso,
 * aqui se ve ANTES de perderlo, y se baja MINIMO_SELLADO_IMAGEN.
 *
 * Correr asi:  ensayarSellado()      las primeras 25
 *              ensayarSellado(200)   mas
 */
function ensayarSellado(cuantas) {
  var tope = Number(cuantas) || 25;
  var l = ['ENSAYO EN SECO. No se escribe nada.',
           '',
           'Se piden al menos ' + Math.round(MINIMO_SELLADO_DOC / 1024) +
           ' KB a un documento y ' + Math.round(MINIMO_SELLADO_IMAGEN / 1024) +
           ' KB a una imagen.', ''];
  var vistos = 0, conHilo = 0, tomaria = 0, tiraria = 0, sinNada = 0;
  var dudosos = [];

  misHojas().forEach(function (nombre) {
    var h = libro().getSheetByName(nombre);
    if (!h || h.getLastRow() < 2) return;

    registros(nombre).forEach(function (o) {
      if (vistos >= tope) return;
      if (!String(o.hilo_id || '').trim()) return;
      conHilo++;
      vistos++;

      var hilo;
      try { hilo = GmailApp.getThreadById(String(o.hilo_id).trim()); }
      catch (e) {
        l.push(o.municipio + ' ' + o.impuesto + ' ' + o.periodo +
               ': el hilo no esta en tu bandeja');
        return;
      }
      if (!hilo) return;

      l.push(o.municipio + ' ' + o.impuesto + ' ' + o.periodo +
             '   [' + o.estado + ']');

      var mensajes = hilo.getMessages();
      var algo = false;

      for (var j = 0; j < mensajes.length; j++) {
        var m = mensajes[j];
        if (j === 0) continue;                       // el que mando SINAV

        // TODOS los adjuntos, incluidas las imagenes del cuerpo, para poder
        // ver tambien lo que se esta descartando.
        var todos;
        try {
          todos = m.getAttachments({ includeInlineImages: true,
                                     includeAttachments: true });
        } catch (e) { continue; }

        var deQuien = String(m.getFrom() || '').replace(/<.*/, '').trim();
        for (var k = 0; k < todos.length; k++) {
          var a = todos[k];
          var peso = 0;
          try { peso = a.getSize(); } catch (e) { continue; }
          var nom = String(a.getName() || '(sin nombre)');
          var tipo = String(a.getContentType() || '');

          // En linea o adjunto de verdad? Lo segundo es lo que mira el filtro.
          var enLinea = true;
          try {
            var soloReales = m.getAttachments({ includeInlineImages: false,
                                                includeAttachments: true });
            for (var r = 0; r < soloReales.length; r++) {
              if (soloReales[r].getName() === nom &&
                  soloReales[r].getSize() === peso) { enLinea = false; break; }
            }
          } catch (e) { enLinea = false; }

          algo = true;
          if (enLinea) {
            tiraria++;
            l.push('   FUERA  ' + nom + '  (' + Math.round(peso / 1024) +
                   ' KB)  va incrustado en el cuerpo: es la firma, de ' + deQuien);
            continue;
          }

          var v = veredictoAdjunto(nom, tipo, peso);
          if (v.ok) {
            tomaria++;
            l.push('   TOMA   ' + nom + '  ' + v.motivo);
          } else {
            tiraria++;
            l.push('   FUERA  ' + nom + '  ' + v.motivo);
            if (v.motivo.indexOf('OJO') >= 0) {
              dudosos.push(o.municipio + ' ' + o.impuesto + ': ' + nom +
                           ' (' + Math.round(peso / 1024) + ' KB)');
            }
          }
        }
      }

      if (!algo) {
        sinNada++;
        l.push('   (nadie adjunto nada en este hilo)');
      }
    });
  });

  l.push('');
  l.push('Obligaciones con hilo revisadas: ' + conHilo);
  l.push('Se tomarian como sellado: ' + tomaria);
  l.push('Se descartarian:          ' + tiraria);
  l.push('Hilos sin ningun adjunto: ' + sinNada);

  if (dudosos.length) {
    l.push('');
    l.push('MIRA ESTOS A MANO. Son imagenes descartadas por pequenas, y si');
    l.push('alguna era el sellado hay que bajar MINIMO_SELLADO_IMAGEN:');
    dudosos.forEach(function (d) { l.push('   ' + d); });
  }

  if (!conHilo) {
    l.push('');
    l.push('No hay ninguna obligacion con hilo de correo todavia: manda una');
    l.push('en PRUEBAS, respondete adjuntando un PDF, y vuelve a correr esto.');
  }

  Logger.log(l.join('\n'));
  return l.join('\n');
}

/** Revisa los hilos y guarda lo que haya llegado. Por lotes. */
function apiRevisarRespuestas() {
  var q = yo();
  if (!q.activo) throw new Error('Tu usuario está inactivo en SINAV.');

  var arranque = Date.now();
  var conRespuesta = 0, conSellado = 0, errores = [], pendientes = 0;

  misHojas().forEach(function (nombre) {
    var h = libro().getSheetByName(nombre);
    if (!h || h.getLastRow() < 2) return;

    registros(nombre).forEach(function (o) {
      if ((Date.now() - arranque) / 1000 > SEGUNDOS_MAX) { pendientes++; return; }
      if (!String(o.hilo_id || '').trim()) return;
      if (estadosEsperanRespuesta().indexOf(String(o.estado).toUpperCase()) < 0) return;

      var hilo;
      try { hilo = GmailApp.getThreadById(String(o.hilo_id).trim()); }
      catch (e) { return; }                 // no esta en mi bandeja: no me toca
      if (!hilo) return;

      var mensajes = hilo.getMessages();
      var visto = String(o.ultimo_mensaje || '').trim();
      var desde = 0;
      if (visto) {
        for (var i = 0; i < mensajes.length; i++) {
          if (mensajes[i].getId() === visto) { desde = i + 1; break; }
        }
      }

      var nuevos = 0, adjuntos = [], ultimo = visto, fecha = null, de = '';
      for (var j = desde; j < mensajes.length; j++) {
        var m = mensajes[j];
        ultimo = m.getId();
        if (!cuentaComoRespuesta(m, j, q.correo)) continue;
        nuevos++;
        fecha = m.getDate();
        de = String(m.getFrom() || '');
        adjuntosDeSellado(m).forEach(function (a) { adjuntos.push(a); });
      }

      if (!nuevos && ultimo === visto) return;

      var campos = { ultimo_mensaje: ultimo };

      if (adjuntos.length) {
        try {
          var dir = carpetaDe('sellados', o.municipio, o.impuesto);
          var yaHabia = listaIds(o.sellado_id);
          var guardados = [];
          var base = (o.municipio + ' ' + o.impuesto + ' ' + o.periodo + ' sellado')
            .replace(/[\\\/:*?"<>|]/g, '-');
          adjuntos.forEach(function (a) {
            var ext = a.getName().indexOf('.') > 0
              ? a.getName().slice(a.getName().lastIndexOf('.')) : '';
            var cuantos = yaHabia.length + guardados.length;
            guardados.push(dir.createFile(a.copyBlob()
              .setName(base + (cuantos ? ' ' + (cuantos + 1) : '') + ext)));
          });
          campos.sellado_id = yaHabia.concat(guardados.map(function (f) {
            return f.getId();
          })).join(',');
          conSellado += guardados.length;
        } catch (e) {
          errores.push(o.municipio + ' ' + o.impuesto + ': ' + e.message);
        }
      }

      if (nuevos) {
        conRespuesta++;
        if (!o.fecha_respuesta && fecha) campos.fecha_respuesta = fecha;
        if (String(o.estado).toUpperCase() === ESTADO.ENVIADA) {
          campos.estado = ESTADO.RESPONDIDA;
        }
        registrar(o.id, EVENTO.RESPONDIDA, nuevos + ' mensaje(s) de ' + de +
          (adjuntos.length ? ' · ' + adjuntos.length + ' adjunto(s)' : ' · sin adjunto'));
      }

      escribirCampos(nombre, o._fila, campos);
    });
  });

  return { con_respuesta: conRespuesta, con_sellado: conSellado,
           pendientes: pendientes, errores: errores };
}

/** El enlace para abrir un sellado desde la pantalla. */
function apiEnlaceSellado(id, cual) {
  var o = buscarObligacion(id);
  var l = o ? listaIds(o.sellado_id) : [];
  if (!l.length) {
    throw new Error('Esa obligación no tiene sellado: respondieron sin adjuntar ' +
                    'nada, o lo que adjuntaron era la firma del correo.');
  }
  exigeMia(o);
  var i = Number(cual || 0);
  if (!(i >= 0 && i < l.length)) i = 0;
  return 'https://drive.google.com/file/d/' + l[i] + '/view';
}

/**
 * Desengancha los sellados que en realidad eran logos.
 *
 * Mientras el filtro estuvo mal, se guardo como sellado lo que viniera, y en
 * las hojas quedaron apuntados logos de firmas. Esto los quita de la columna
 * sellado_id aplicando el criterio de ahora.
 *
 * NO borra nada de Drive: solo deja de llamarlos sellados. Si alguno se
 * desengancha por error, el archivo sigue en su carpeta.
 */
function limpiarSelladosFalsos() {
  var l = [], revisados = 0, quitados = 0;

  misHojas().forEach(function (nombre) {
    var h = libro().getSheetByName(nombre);
    if (!h || h.getLastRow() < 2) return;

    registros(nombre).forEach(function (o) {
      var ids = listaIds(o.sellado_id);
      if (!ids.length) return;

      var buenos = [];
      ids.forEach(function (fid) {
        revisados++;
        var f;
        try { f = DriveApp.getFileById(fid); }
        catch (e) {
          l.push('  ? ' + fid + ': no se pudo abrir, se deja');
          buenos.push(fid);
          return;
        }
        // El mismo veredicto que se aplica al recibir el correo. Tenia aqui
        // una copia del criterio, y dos copias de una regla acaban siempre
        // diciendo cosas distintas.
        var nom = f.getName();
        var v = veredictoAdjunto(nom, String(f.getMimeType() || ''), f.getSize());
        if (!v.ok) {
          quitados++;
          l.push('  - ' + o.municipio + ' ' + o.impuesto + ' ' + o.periodo +
                 ': fuera "' + nom + '" → ' + v.motivo);
        } else {
          buenos.push(fid);
        }
      });

      if (buenos.length !== ids.length) {
        escribirCampos(nombre, o._fila, { sellado_id: buenos.join(',') });
      }
    });
  });

  var cab = 'Sellados revisados: ' + revisados + '. Desenganchados: ' + quitados + '.';
  if (!quitados) l.push('  (ninguno sobraba)');
  l.push('', 'Los archivos siguen en Drive. Solo dejaron de contar como sellado.');
  Logger.log(cab + '\n' + l.join('\n'));
  return cab + '\n' + l.join('\n');
}

/*
   EL CORREO QUE RECIBE LA OFICINA

   El texto vive en correos.html. No es decoracion: es una instruccion de
   trabajo que dice que egreso elaborar, con que consecutivo girar y a donde
   devolver el sellado.
 */

var IMPUESTO_LARGO = {
  ICA: 'Industria y Comercio',
  RETEICA: 'Retención de Industria y Comercio',
  AUTORRETEICA: 'Autorretención de Industria y comercio',
  EXOGENA: 'Medios magnéticos'
};

var IMPUESTO_ASUNTO = {
  ICA: 'Declaración de ICA',
  RETEICA: 'Declaración Retención de ICA',
  AUTORRETEICA: 'Declaración Autorretención de ICA',
  EXOGENA: 'Medios magnéticos'
};

var NOMBRE_MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
                  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre',
                  'diciembre'];

/** La dependencia sin el cero de relleno: director851@, no director0851@. */
function dependenciaDe(o) {
  return String((o || {}).cod_oficina || '').trim().replace(/^0+/, '');
}

function fechaLarga(v) {
  var d = normFecha(v);
  if (!d) return 'sin fecha';
  return d.getDate() + ' de ' + NOMBRE_MES[d.getMonth()] + ' de ' + d.getFullYear();
}

/**
 * El asunto, con el formato del equipo:
 *   1689 -Declaración Autorretención de ICA NILO - MENSUAL - $1.773.000 -
 *   EGRESO 25 No - LR-10-74 [SINAV-…]
 */
function asuntoOficina(o) {
  var partes = [
    dependenciaDe(o) + ' -' + (IMPUESTO_ASUNTO[o.impuesto] || o.impuesto) +
      ' ' + String(o.municipio || '').toUpperCase(),
    String(o.periodicidad || '').toUpperCase(),
    pesos(o.valor)
  ];
  // En ceros no se elabora egreso ni se gira: anunciarlos en el asunto es
  // mandar a la oficina a hacer algo que no hay que hacer.
  var ceros = enCeros(o);
  var egreso = ceros ? '' : String(config('egreso') || '').trim();
  var giro = ceros ? '' : String(o.consecutivo || '').trim();
  if (egreso) partes.push('EGRESO ' + egreso + ' No');
  if (giro) partes.push(giro);
  return partes.join(' - ') + ' [' + marcador(o.id) + ']';
}

/** Los datos que correos.html necesita para pintarse. */
function datosDelCorreo(o, modo) {
  var egreso = String(config('egreso') || '25').trim();
  var codigo = String(config('codigo_departamento') || '').trim();
  var recibe = String(config('nombre_recibe') || '').trim();
  var ceros = enCeros(o);

  return {
    modo: modo,
    ceros: ceros,
    municipio: String(o.municipio || '').toUpperCase(),
    impuesto_largo: IMPUESTO_LARGO[o.impuesto] || o.impuesto,
    periodicidad: String(o.periodicidad || '').toUpperCase(),
    periodo: String(o.periodo || ''),
    vigencia: String(o.periodo || '').slice(0, 4),
    valor: pesos(o.valor),
    nit: String(o.nit || '—'),
    dependencia: dependenciaDe(o) || '—',
    adhesivo: String(o.adhesivo || ''),
    // en ceros se calla: no hay giro al que asignarle consecutivo
    consecutivo: ceros ? '' : String(o.consecutivo || ''),
    forma_pago: String(o.forma_pago || '—'),
    vencimiento: fechaLarga(o.vencimiento),
    egreso: egreso,
    codigo_departamento: codigo,
    nombre_recibe: recibe,
    remitente: config('nombre_remitente') || 'Impuestos Davivienda',
    destinatarios: destinatariosDe(o),
    hay_logo: !!blobDelLogo(),
    // hay un logo CLARO hecho para el correo: solo entonces la cabecera va
    // sobre rojo. Con el logo oscuro de la aplicacion, la franja se lo come
    logo_propio: !!idDePropiedad('logo_correo_id')
  };
}

function cuerpoHtmlOficina(o, modo) {
  var t = HtmlService.createTemplateFromFile('correos');
  t.d = datosDelCorreo(o, modo);
  return t.evaluate().getContent();
}

/** La version en texto, para quien lea sin HTML. */
function cuerpoTextoOficina(o, modo) {
  var d = datosDelCorreo(o, modo);
  var l = [];
  if (modo === 'PRUEBA') {
    l.push('[MODO PRUEBA] Este correo iba para: ' + d.destinatarios, '');
  }
  l.push('Buenos días,', '',
    'Reciban un cordial saludo, les informo que enviamos por correo interno ' +
    (d.adhesivo ? 'con el sticker No ' + d.adhesivo + ' ' : '') +
    'la ' + d.impuesto_largo + ' ' + d.periodicidad + ' del ' + d.vigencia +
    ', del Municipio ' + d.municipio + ', por el valor de ' + d.valor +
    ' con el NIT ' + d.nit + ' a la dependencia ' + d.dependencia + '.', '');

  l.push(d.ceros
    ? 'La presente declaración no genera afectación contable, por lo cual no ' +
      'requiere la elaboración de egreso ni la asignación de consecutivo de ' +
      'giro. Agradecemos adelantar únicamente la presentación ante la entidad ' +
      'recaudadora una vez reciban el soporte.'
    : 'Favor realizar el pago por contingencia elaborando egreso ' + d.egreso +
      (d.consecutivo ? ', de acuerdo al consecutivo de giro asignado para este pago No ' +
        d.consecutivo : '') + ', realizar la presentación y el pago una vez reciban ' +
      'el soporte.', '');

  l.push('Fecha de vencimiento el ' + d.vencimiento + '.', '',
    'Agradecemos dar respuesta SOBRE ESTE MISMO CORREO, sin iniciar uno nuevo,',
    'adjuntando la declaración con el sello de recibido.', '',
    'Cordialmente,', d.remitente);
  return l.join('\n');
}

/* ---- el logo ------------------------------------------------------------- */

var _blobLogo, _blobLogoBuscado = false;

/**
 * El logo se INCRUSTA, no se enlaza: Gmail bloquea las imagenes remotas hasta
 * que quien lee da permiso, y entonces el correo llega roto.
 */
function blobDelLogo() {
  if (_blobLogoBuscado) return _blobLogo;
  _blobLogoBuscado = true;
  _blobLogo = null;

  var id = idDePropiedad('logo_correo_id') || idDePropiedad('logo_id');
  if (!id) return null;
  try { _blobLogo = DriveApp.getFileById(id).getBlob().setName('logo'); }
  catch (e) { _blobLogo = null; }
  return _blobLogo;
}

/** Acepta el id pelado o el enlace completo de Drive. */
function idDePropiedad(nombre) {
  var v = '';
  try { v = PropertiesService.getScriptProperties().getProperty(nombre) || ''; }
  catch (e) { v = ''; }
  if (!v) v = config(nombre);
  var s = String(v || '').trim();
  if (!s) return '';
  var m = /\/d\/([A-Za-z0-9_-]+)/.exec(s) || /[?&]id=([A-Za-z0-9_-]+)/.exec(s);
  return m ? m[1] : s;
}

/* LO QUE LLAMA LA PANTALLA */

function doGet() {
  return HtmlService.createTemplateFromFile('pagina')
    .evaluate()
    .setTitle('SINAV')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function include(nombre) {
  return HtmlService.createHtmlOutputFromFile(nombre).getContent();
}

/** Lo primero que pide la pantalla al abrirse. */
function apiInicio() {
  asegurarAlta();
  var q = yo();

  if (!q.correo) {
    return { error: 'No se pudo identificar tu cuenta. Entra con tu correo corporativo.' };
  }
  if (!q.activo) {
    return { yo: q, error: 'Tu correo está en USUARIOS con activo = NO.' };
  }
  if (!q.hoja && !puede('verTodo') && !coberturasMias().length) {
    return { yo: q, error: 'Tu correo no tiene una hoja asignada. Habla con el administrador.' };
  }

  var lista = listarMias();
  var cob = coberturasMias();
  return {
    yo: { correo: q.correo, nombre: q.nombre, perfil: q.perfil,
          supervisa: puede('verTodo'),
          gestiona_ausencias: puede('gestionarAusencias'),
          aprueba: puede('aprobar') },
    cubriendo: cob.map(function (c) {
      return { de: c.de, hasta: fechaTexto(c.hasta) };
    }),
    modo: entorno(),
    filas: lista,
    conteos: conteos(lista),
    cuota: { usada: cuotaUsada(), tope: CUOTA_DIARIA },
    // El logo NO va aqui: lo pide la pantalla aparte, ya pintada. Leerlo de
    // Drive y mandarlo en base64 retrasaba el arranque entero por una imagen.
    logo: '',
    // Quien supervisa abre en el Tablero: se manda hecho con las filas que ya
    // se leyeron, y asi la pantalla no tiene que pedirlo por separado.
    tablero: puede('verTodo') ? tableroDesde(lista) : null,
    generado: fechaHoraTexto(new Date())
  };
}

function apiLista() {
  var lista = listarMias();
  return { filas: lista, conteos: conteos(lista),
           cuota: { usada: cuotaUsada(), tope: CUOTA_DIARIA },
           generado: fechaHoraTexto(new Date()) };
}

function conteos(lista) {
  var c = { todas: lista.length, sin_soporte: 0, listas: 0, enviadas: 0,
            respondidas: 0, vencidas: 0, faltan_datos: 0 };
  lista.forEach(function (o) {
    if (!o.soportes) c.sin_soporte++;
    if (o.enviable) c.listas++;
    if (o.estado === ESTADO.ENVIADA) c.enviadas++;
    if (o.estado === ESTADO.RESPONDIDA) c.respondidas++;
    if (o.dias !== null && o.dias < 0 && o.estado !== ESTADO.APROBADA) c.vencidas++;
    if (o.falta.length) c.faltan_datos++;
  });
  return c;
}

/** El valor, escrito en la propia tabla. Devuelve la fila ya actualizada. */
function apiGuardarValor(id, valor) {
  var o = buscarObligacion(id);
  if (!o) throw new Error('No existe la obligación ' + id);
  exigeMia(o);

  var limpio = normValor(valor);
  escribirCampos(o._hoja, o._fila, { valor: limpio });

  // La fila ya se tenia: se actualiza en memoria en vez de volver a leer la
  // hoja entera para recuperar el numero que acabamos de escribir.
  o.valor = limpio;
  return { id: id, fila: decorar(o) };
}

/** El logo de la aplicacion, como data URI. Se cachea seis horas. */
/**
 * El logo, como data URI.
 *
 * Se guarda PARTIDO EN TROZOS. Una clave de cache no admite mas de 100 KB, y
 * antes, si el logo pasaba de ahi, sencillamente no se guardaba: cada vez que
 * alguien abria la aplicacion se volvia a leer el archivo de Drive y a
 * convertirlo, que es de lo mas lento que hay aqui, y nada lo decia.
 *
 * Ya no viaja dentro de apiInicio: la pantalla lo pide aparte cuando ya
 * esta pintada. El logo es lo menos importante de la pantalla y estaba
 * retrasando lo demas.
 */
var TROZO_CACHE = 90000;
var MAX_TROZOS = 12;

function apiLogo() {
  var id = idDePropiedad('logo_id');
  if (!id) return '';
  var cache = CacheService.getScriptCache();

  var cuantos = Number(cache.get('logo:n:' + id)) || 0;
  if (cuantos) {
    var partes = [];
    for (var i = 0; i < cuantos; i++) {
      var t = cache.get('logo:' + i + ':' + id);
      if (t === null) { partes = null; break; }   // caduco a medias
      partes.push(t);
    }
    if (partes) return partes.join('');
  }

  try {
    var b = DriveApp.getFileById(id).getBlob();
    var uri = 'data:' + b.getContentType() + ';base64,' +
              Utilities.base64Encode(b.getBytes());

    var n = Math.ceil(uri.length / TROZO_CACHE);
    if (n <= MAX_TROZOS) {
      for (var j = 0; j < n; j++) {
        cache.put('logo:' + j + ':' + id,
                  uri.substr(j * TROZO_CACHE, TROZO_CACHE), 21600);
      }
      cache.put('logo:n:' + id, String(n), 21600);
    }
    return uri;
  } catch (e) {
    return '';
  }
}

/**
 * Cuanto pesa el logo y si se esta guardando en memoria.
 *
 * Un logo que no cabe en la memoria se relee de Drive en cada apertura, y eso
 * se nota en el tiempo de carga sin que nada lo explique.
 */
function diagnosticarLogo() {
  var l = [];
  var id = idDePropiedad('logo_id');
  if (!id) {
    l.push('No hay logo_id en CONFIG. La pantalla muestra el nombre y ya.');
    Logger.log(l.join('\n'));
    return l.join('\n');
  }

  try {
    var b = DriveApp.getFileById(id).getBlob();
    var bytes = b.getBytes().length;
    var uri = Math.ceil(bytes * 4 / 3) + 40;
    var trozos = Math.ceil(uri / TROZO_CACHE);
    l.push('Logo: ' + DriveApp.getFileById(id).getName());
    l.push('Tipo: ' + b.getContentType());
    l.push('Pesa: ' + Math.round(bytes / 1024) + ' KB  (' +
           Math.round(uri / 1024) + ' KB al mandarlo a la pantalla)');
    l.push('Se guarda en ' + trozos + ' trozo(s) de memoria.');
    l.push('');
    if (trozos > MAX_TROZOS) {
      l.push('DEMASIADO GRANDE. No cabe, asi que se lee de Drive CADA VEZ que');
      l.push('alguien abre la aplicacion. Sube un PNG mas pequeno: para una');
      l.push('franja de 26 px de alto bastan 20 o 30 KB.');
    } else if (bytes > 120 * 1024) {
      l.push('Cabe, pero son ' + Math.round(uri / 1024) + ' KB que viajan a la');
      l.push('pantalla cada seis horas. Con 20 o 30 KB se ve igual de bien.');
    } else {
      l.push('Tamano correcto.');
    }
  } catch (e) {
    l.push('No se pudo leer el logo (' + id + '): ' + e.message);
  }

  Logger.log(l.join('\n'));
  return l.join('\n');
}

/*
   INSTALAR

   Crea lo que falte y no toca lo que ya este. Se puede correr las veces que
   haga falta.
 */

/** Los parametros base. Los que ya existan no se pisan. */
var CONFIG_BASE = [
  ['modo', 'PRUEBA'],
  ['nombre_remitente', 'Impuestos Davivienda'],
  ['dominio_oficinas', 'davivienda.com'],
  ['dias_aviso', '7,4,2,0'],
  ['egreso', '25'],
  ['codigo_departamento', '9413'],
  ['rol_defecto', 'PROFESIONAL'],
  ['area_defecto', 'MUNICIPALES'],
  ['nivel_defecto', 'I'],
  ['copias_fijas', ''],
  ['copias_ceros', '']
];

function instalar() {
  exige('configurar');

  var l = ['SINAV · instalación', ''];
  l.push(asegurarHojasBase());
  l.push(asegurarHojasDeProfesionales());
  l.push(asegurarConfig());
  try {
    l.push(asegurarColumnaCeros()
      ? HOJA.CODIGOS + ': columna correos_ceros creada'
      : HOJA.CODIGOS + ': correos_ceros ya estaba');
  } catch (e) {
    l.push(HOJA.CODIGOS + ': no se pudo revisar correos_ceros (' + e.message + ')');
  }

  var faltan = parametrosQueFaltan(leerConfigEntera());
  if (faltan.length) l.push('', 'OJO, faltan en CONFIG: ' + faltan.join(', '));

  registrar('', EVENTO.AVISO, 'instalación ejecutada');
  var txt = l.join('\n');
  Logger.log(txt);
  return txt;
}

/** Las hojas que la aplicacion escribe y que tienen esquema fijo. */
function asegurarHojasBase() {
  var l = [];
  [[HOJA.EVENTOS, COLS_EVENTOS], [HOJA.AUSENCIAS, COLS_AUSENCIAS]].forEach(function (par) {
    l.push(ponerEncabezados(par[0], par[1], []));
  });

  // las que son de datos: se avisa si faltan, pero no se inventan
  [HOJA.CALENDARIO, HOJA.CODIGOS, HOJA.ADHESIVOS, HOJA.USUARIOS, HOJA.CONFIG]
    .forEach(function (n) {
      if (!libro().getSheetByName(n)) l.push('FALTA la hoja ' + n + '.');
    });

  return l.join('\n');
}

/** Una hoja por profesional declarado. */
function asegurarHojasDeProfesionales() {
  var lista = profesionales();
  if (!lista.length) {
    return 'No hay profesionales declarados. Pega yasneidy.js, jesus.js y helen.js.';
  }
  return lista.map(function (p) {
    return ponerEncabezados(p.hoja, COLS_MES, COLS_TEXTO_MES);
  }).join('\n');
}

/**
 * Pone los encabezados de una hoja, creandola si no existe.
 *
 * Reescribe SOLO la fila 1. Los datos de abajo no se mueven, que es por lo
 * que las columnas nuevas tienen que ir siempre al final.
 */
function ponerEncabezados(nombre, cols, colsTexto) {
  var h = libro().getSheetByName(nombre);
  var creada = false;
  if (!h) { h = libro().insertSheet(nombre); creada = true; }

  var ancho = Math.max(h.getLastColumn(), cols.length);
  var cab = h.getRange(1, 1, 1, ancho).getValues()[0]
             .slice(0, cols.length).map(function (v) { return String(v).trim(); });

  var cambio = cab.join('|') !== cols.join('|');
  if (cambio) {
    h.getRange(1, 1, 1, cols.length).setValues([cols]);
    olvidarHoja(nombre);
  }

  h.getRange(1, 1, 1, cols.length).setFontWeight('bold');
  if (h.getFrozenRows() < 1) h.setFrozenRows(1);

  (colsTexto || []).forEach(function (c) {
    var i = cols.indexOf(c);
    if (i >= 0) h.getRange(2, i + 1, h.getMaxRows() - 1, 1).setNumberFormat('@');
  });

  return nombre + ': ' + (creada ? 'creada' : (cambio ? 'encabezados al día' : 'ya estaba'));
}

function asegurarConfig() {
  var actual = leerConfigEntera();
  var nuevos = [];
  CONFIG_BASE.forEach(function (par) {
    if (String(actual[par[0]] === undefined ? '' : actual[par[0]]).trim()) return;
    escribirParametro(par[0], par[1]);
    nuevos.push(par[0]);
  });
  _cacheConfig = null;
  return nuevos.length ? 'CONFIG: se agregó ' + nuevos.join(', ')
                       : 'CONFIG: ya estaba completa';
}

/* ---- el menu ------------------------------------------------------------- */

/**
 * UN menu. Antes eran seis y era imposible encontrar nada.
 * Google llama a onOpen sola al abrir el libro: nunca se corre a mano.
 */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('SINAV')
    .addItem('Preparar el mes', 'prepararElMesDesdeMenu')
    .addSeparator()
    .addItem('Instalar / verificar', 'instalarDesdeMenu')
    .addItem('Normalizar los datos', 'normalizarDesdeMenu')
    .addSeparator()
    .addItem('¿En qué modo está?', 'verEntornoDesdeMenu')
    .addToUi();
}

function instalarDesdeMenu() { aviso('Instalación', instalar()); }
function normalizarDesdeMenu() { aviso('Normalización', normalizarHojas()); }
function verEntornoDesdeMenu() { aviso('Entorno', verEntorno()); }

function prepararElMesDesdeMenu() {
  if (typeof prepararElMes !== 'function') {
    aviso('Preparar el mes', 'Falta pegar cargaMes.js.');
    return;
  }
  aviso('Preparar el mes', prepararElMes());
}

/** Los resumenes son largos: el texto completo queda en Ejecuciones. */
function aviso(titulo, texto) {
  var t = String(texto);
  SpreadsheetApp.getUi().alert('SINAV · ' + titulo,
    t.length > 1400 ? t.slice(0, 1400) + '\n\n[…] El texto completo está en ' +
      'Ejecuciones, en el editor.' : t,
    SpreadsheetApp.getUi().ButtonSet.OK);
}

/*
   CARGA MASIVA

   Veinte PDF de golpe en vez de uno por uno. El emparejamiento se hace por lo
   que dice el NOMBRE del archivo, y la regla de oro es: cuando duda, NO
   elige. Un soporte en la obligacion equivocada se descubre cuando la
   alcaldia recibe la declaracion de otro municipio, meses despues.
 */

/** Lo que se puede leer del nombre de un archivo. */
function leerNombre(nombre) {
  var s = limpiar(nombre).replace(/\.[A-Z0-9]+$/, '');

  // el DANE: cinco cifras seguidas, que es lo que de verdad identifica
  var dane = '';
  var m = s.match(/(?:^|[^\d])(\d{5})(?:[^\d]|$)/);
  if (m) dane = m[1];

  var impuesto = '';
  if (/AUTORRET/.test(s)) impuesto = 'AUTORRETEICA';
  else if (/RETE?ICA|RETENCION/.test(s)) impuesto = 'RETEICA';
  else if (/EXOGENA|MAGNETICO/.test(s)) impuesto = 'EXOGENA';
  else if (/\bICA\b|INDUSTRIA/.test(s)) impuesto = 'ICA';

  // El periodo: 2026-11, 2026-B5, 2026.
  //
  // El año tiene que empezar por 20 y llevar separador, o el propio DANE se
  // lee como periodo: 05001 se partia en «0500» y «1», y daba 0500-01.
  var periodo = '';
  var resto = dane ? s.replace(dane, ' ') : s;
  m = resto.match(/(20\d{2})[-_ ]\s*([BTCS]\d{1,2}|\d{1,2})\b/);
  if (m) {
    periodo = /^[BTCS]/.test(m[2])
      ? m[1] + '-' + m[2]
      : m[1] + '-' + (m[2].length === 1 ? '0' + m[2] : m[2]);
  } else {
    m = resto.match(/\b(20\d{2})\b/);
    if (m) periodo = m[1];
  }

  return { dane: dane, impuesto: impuesto, periodo: periodo };
}

/**
 * Para cada archivo, a que obligacion se parece.
 *
 * Solo mira las que todavia admiten soporte: una ya enviada no se toca.
 */
function apiPlanCarga(nombres) {
  var candidatas = [];
  misHojas().forEach(function (nombre) {
    var h = libro().getSheetByName(nombre);
    if (!h || h.getLastRow() < 2) return;
    registros(nombre).forEach(function (o) {
      if (!String(o.id || '').trim()) return;
      if (ESTADOS_ADMITEN_SOPORTE.indexOf(String(o.estado).toUpperCase()) < 0) return;
      candidatas.push({
        id: String(o.id), cod_dane: normCodigo(o.cod_dane, 5),
        municipio: String(o.municipio || ''), impuesto: String(o.impuesto || ''),
        periodo: String(o.periodo || ''), soportes: listaIds(o.soporte_id).length,
        et: o.municipio + ' · ' + o.impuesto + ' · ' + o.periodo
      });
    });
  });

  var plan = (nombres || []).map(function (nombre) {
    var leido = leerNombre(nombre);
    var pegan = candidatas.filter(function (c) {
      if (leido.dane && c.cod_dane !== leido.dane) return false;
      if (leido.impuesto && c.impuesto !== leido.impuesto) return false;
      if (leido.periodo && c.periodo !== leido.periodo) return false;
      return !!(leido.dane || leido.impuesto);
    });

    var motivo = '';
    if (!leido.dane) motivo = 'el nombre no trae el código DANE de 5 cifras';
    else if (!pegan.length) motivo = 'ningún municipio tuyo coincide';
    else if (pegan.length > 1) motivo = 'coincide con ' + pegan.length + ': elige cuál';

    return {
      archivo: nombre,
      leido: leido,
      id: pegan.length === 1 ? pegan[0].id : '',
      estado: pegan.length === 1 ? 'emparejado'
            : (pegan.length ? 'elegir' : 'sin pareja'),
      motivo: motivo,
      opciones: pegan.slice(0, 12)
    };
  });

  return { plan: plan, candidatas: candidatas.length };
}

/*
   ALERTAS

   La pregunta de esta pantalla es «qué se me vence y cuándo». Los cortes
   salen de CONFIG.dias_aviso. Una vencida alerta siempre, este donde este:
   el vencimiento no se reinicia nunca.
 */

function diasDeAviso() {
  var crudo = String(config('dias_aviso') || '7,4,2,0');
  var ds = crudo.split(/[,;\s]+/).map(function (x) { return parseInt(x, 10); })
                .filter(function (n) { return !isNaN(n) && n >= 0; });
  if (!ds.length) ds = [7, 4, 2, 0];
  return ds.sort(function (a, b) { return b - a; });
}

/** Las obligaciones agrupadas por lo que les queda. */
function apiAlertas() {
  var lista = listarMias().filter(function (o) { return o.estado !== ESTADO.APROBADA; });
  var cortes = diasDeAviso();

  var tramos = [
    { id: 'vencidas', et: 'Vencidas y sin cerrar', nivel: 'vencido',
      detalle: 'El vencimiento no se reinicia nunca.',
      filas: lista.filter(function (o) { return o.dias !== null && o.dias < 0; }) },
    { id: 'hoy', et: 'Vencen hoy', nivel: 'vencido',
      detalle: 'Último día para presentar.',
      filas: lista.filter(function (o) { return o.dias === 0; }) }
  ];

  var mayor = cortes.filter(function (d) { return d > 0; });
  mayor.sort(function (a, b) { return a - b; });
  var antes = 0;
  mayor.forEach(function (d) {
    tramos.push({
      id: 'en' + d, et: 'En ' + d + (d === 1 ? ' día' : ' días') + ' o menos',
      nivel: d <= 2 ? 'vencido' : 'porvencer', detalle: '',
      filas: lista.filter(function (o) {
        return o.dias !== null && o.dias > antes && o.dias <= d;
      })
    });
    antes = d;
  });

  tramos.push({
    id: 'despues', et: 'Más adelante', nivel: 'neutro', detalle: '',
    filas: lista.filter(function (o) { return o.dias !== null && o.dias > antes; })
  });

  return {
    tramos: tramos.filter(function (t) { return t.filas.length; }),
    total: lista.length,
    cortes: cortes,
    generado: fechaHoraTexto(new Date())
  };
}

/*
   LAS AUSENCIAS, Y QUIEN CUBRE

   Quien se va, desde cuando, hasta cuando y quien lo cubre.

   LAS OBLIGACIONES NO SE MUEVEN DE HOJA. Mientras la ausencia esta abierta,
   las del ausente que vencen dentro de esas fechas le aparecen TAMBIEN a su
   backup, marcadas, y al cerrarla desaparecen de su lista solas.

   Mover las filas de una hoja a otra parecia lo simple y no lo es: cada
   movimiento reescribe dos hojas, y si falla por la mitad quedan obligaciones
   duplicadas o sin dueno, que es la peor averia posible aqui. Asi no hay nada
   que deshacer, porque no se ha tocado nada.

   Por eso la columna `movidas` de la hoja AUSENCIAS se queda vacia: estaba
   pensada para el otro diseno, y se conserva para no desalinear la hoja.
 */

var AUSENCIA = { ABIERTA: 'ABIERTA', CERRADA: 'CERRADA' };

/** Un dia, en milisegundos. */
var UN_DIA = 86400000;

/** La fecha de hoy a las cero horas, que es con la que se compara todo. */
function hoyCero() {
  var d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function aCero(v) {
  var d = normFecha(v);
  if (!d) return null;
  var c = new Date(d);
  c.setHours(0, 0, 0, 0);
  return c;
}

/** Dias de calendario, contando el primero y el ultimo. */
function diasDeCalendario(desde, hasta) {
  var a = aCero(desde), b = aCero(hasta);
  if (!a || !b) return 0;
  return Math.round((b - a) / UN_DIA) + 1;
}

/**
 * Dias habiles: sin sabados ni domingos.
 *
 * Es el numero que de verdad importa para unas vacaciones, y no coincide con
 * el de calendario. No descuenta los festivos de Colombia: para eso habria
 * que mantener el calendario de festivos cada ano, y una cifra que se queda
 * vieja sin avisar es peor que no darla. El de calendario va al lado.
 */
function diasHabiles(desde, hasta) {
  var a = aCero(desde), b = aCero(hasta);
  if (!a || !b || b < a) return 0;
  var n = 0;
  for (var d = new Date(a); d <= b; d = new Date(d.getTime() + UN_DIA)) {
    var s = d.getDay();
    if (s !== 0 && s !== 6) n++;
  }
  return n;
}

/* USUARIOS se lee una vez por ejecucion.
   nombreDe() hacia dos viajes a la hoja en cada llamada, y se la llama desde
   dentro de bucles de filas: con 120 obligaciones eran 240 lecturas solo
   para resolver tres nombres. */
var _nombres = null;

/** El nombre de una persona, por su correo. El correo si no esta en USUARIOS. */
function nombreDe(correo) {
  var c = String(correo || '').trim().toLowerCase();
  if (!c) return '';

  if (!_nombres) {
    _nombres = {};
    try {
      var ix = indices(HOJA.USUARIOS);
      filas(HOJA.USUARIOS).forEach(function (f) {
        var k = String(f[ix.correo] || '').trim().toLowerCase();
        var n = String(f[ix.nombre] || '').trim();
        if (k && n) _nombres[k] = n;
      });
    } catch (e) { /* sin USUARIOS, se devuelve el correo */ }
  }
  return _nombres[c] || c;
}

/* Las ausencias se leen una vez por ejecucion.
   coberturaDe() se pregunta por CADA obligacion de la lista; sin esto, cada
   pregunta releeria la hoja entera y la pantalla tardaria lo que tarda
   multiplicado por el numero de filas. */
var _ausencias = null;
var _coberturas = null;

/** Todas las ausencias de la hoja, ya legibles. */
function leerAusencias() {
  if (_ausencias) return _ausencias;

  var crudas;
  try {
    // getLastRow() es barato; registros() son dos viajes. Casi siempre la
    // hoja esta vacia, y entonces no hay nada que traer.
    var h = libro().getSheetByName(HOJA.AUSENCIAS);
    if (!h || h.getLastRow() < 2) { _ausencias = []; return _ausencias; }
    crudas = registros(HOJA.AUSENCIAS);
  } catch (e) {
    // La hoja puede no existir todavia. Que falte no puede tumbar la
    // pantalla de quien solo venia a enviar sus declaraciones.
    _ausencias = [];
    return _ausencias;
  }

  var hoy = hoyCero();
  _ausencias = crudas
    .filter(function (a) { return String(a.id || '').trim(); })
    .map(function (a) {
      var desde = aCero(a.desde), hasta = aCero(a.hasta);
      var estado = String(a.estado || '').trim().toUpperCase() || AUSENCIA.ABIERTA;
      return {
        id: String(a.id).trim(),
        _fila: a._fila,
        correo_ausente: String(a.correo_ausente || '').trim().toLowerCase(),
        nombre_ausente: nombreDe(a.correo_ausente),
        correo_backup: String(a.correo_backup || '').trim().toLowerCase(),
        nombre_backup: nombreDe(a.correo_backup),
        desde: desde, hasta: hasta,
        desde_texto: fechaTexto(desde), hasta_texto: fechaTexto(hasta),
        estado: estado,
        dias_calendario: diasDeCalendario(desde, hasta),
        dias_habiles: diasHabiles(desde, hasta),
        vigente: estado === AUSENCIA.ABIERTA && !!desde && !!hasta &&
                 desde <= hoy && hoy <= hasta,
        futura: estado === AUSENCIA.ABIERTA && !!desde && desde > hoy,
        registrada_por: String(a.registrada_por || ''),
        registrada_el: fechaHoraTexto(a.registrada_el),
        cerrada_el: fechaHoraTexto(a.cerrada_el),
        nota: String(a.nota || '')
      };
    });
  return _ausencias;
}

/** Olvidar lo leido, para cuando se acaba de escribir una ausencia. */
function olvidarAusencias() {
  _ausencias = null;
  _coberturas = null;
}

/**
 * Las coberturas que me tocan hoy: de quien soy backup, y entre que fechas.
 *
 * Solo las vigentes. Una ausencia que empieza el mes que viene no me pone
 * todavia nada en la pantalla, y una cerrada tampoco.
 */
function coberturasMias() {
  if (_coberturas) return _coberturas;
  var q = yo();
  if (!q.correo) { _coberturas = []; return _coberturas; }
  _coberturas = leerAusencias().filter(function (a) {
    return a.vigente && a.correo_backup === q.correo && a.correo_ausente;
  }).map(function (a) {
    return {
      hoja: hojaDe(a.correo_ausente),
      de: a.nombre_ausente,
      correo: a.correo_ausente,
      desde: a.desde, hasta: a.hasta,
      ausencia: a.id
    };
  }).filter(function (c) { return c.hoja; });
  return _coberturas;
}

/** Las hojas que alcanzo: las mias, y las de quien estoy cubriendo. */
function hojasQueAlcanzo() {
  var l = misHojas();
  coberturasMias().forEach(function (c) {
    if (l.indexOf(c.hoja) < 0) l.push(c.hoja);
  });
  return l;
}

/** Cubro esta obligacion? Solo si vence dentro de las fechas de la ausencia. */
function coberturaDe(o) {
  var vence = aCero(o.vencimiento);
  if (!vence) return null;
  var c = coberturasMias().filter(function (x) {
    return x.hoja === o._hoja && x.desde <= vence && vence <= x.hasta;
  })[0];
  return c || null;
}

function apiAusencias() {
  if (!puede('gestionarAusencias')) {
    throw new Error('Las ausencias las registra quien supervisa.');
  }
  var l = leerAusencias();
  l.sort(function (a, b) { return (b.desde || 0) - (a.desde || 0); });
  return {
    ausencias: l.map(ausenciaPlana),
    profesionales: profesionales().map(function (p) {
      return { correo: p.correo, nombre: nombreDe(p.correo), hoja: p.hoja };
    }),
    generado: fechaHoraTexto(new Date())
  };
}

/**
 * Registra una ausencia.
 *
 * Valida antes de escribir, porque una ausencia mal puesta no se nota: lo que
 * se nota es que las obligaciones de alguien no le aparecen a nadie.
 */
function apiGuardarAusencia(d) {
  if (!puede('gestionarAusencias')) {
    throw new Error('Las ausencias las registra quien supervisa.');
  }
  var dato = d || {};
  var ausente = String(dato.correo_ausente || '').trim().toLowerCase();
  var backup = String(dato.correo_backup || '').trim().toLowerCase();
  var desde = aCero(dato.desde), hasta = aCero(dato.hasta);

  if (!ausente) throw new Error('Falta quien se va.');
  if (!backup) throw new Error('Falta quien lo cubre.');
  if (ausente === backup) throw new Error('Nadie se cubre a si mismo.');
  if (!desde) throw new Error('La fecha de ida no se entiende.');
  if (!hasta) throw new Error('La fecha de vuelta no se entiende.');
  if (hasta < desde) throw new Error('La vuelta es antes de la ida.');

  var correos = profesionales().map(function (p) {
    return String(p.correo || '').trim().toLowerCase();
  });
  if (correos.indexOf(ausente) < 0) {
    throw new Error('Quien se va no es uno de los profesionales con hoja.');
  }
  if (correos.indexOf(backup) < 0) {
    throw new Error('Quien cubre no es uno de los profesionales con hoja.');
  }

  // Dos ausencias abiertas de la misma persona a la vez dejarian sin definir
  // quien cubre que.
  var choque = leerAusencias().filter(function (a) {
    return a.estado === AUSENCIA.ABIERTA && a.correo_ausente === ausente &&
           a.desde && a.hasta && desde <= a.hasta && a.desde <= hasta;
  })[0];
  if (choque) {
    throw new Error('Ya hay una ausencia abierta de esa persona del ' +
                    choque.desde_texto + ' al ' + choque.hasta_texto + '.');
  }

  var id = 'AUS-' + Utilities.formatDate(new Date(), 'America/Bogota', 'yyyyMMdd-HHmmss');
  agregarFilas(HOJA.AUSENCIAS, [[
    id, ausente, desde, hasta, backup, AUSENCIA.ABIERTA,
    '',                                  // movidas: no se mueve nada, a proposito
    yo().correo || 'sistema', new Date(), '', String(dato.nota || '')
  ]]);
  olvidarAusencias();

  var cuantas = obligacionesQueCubre(hojaDe(ausente), desde, hasta);
  registrar('', EVENTO.AVISO, 'Ausencia ' + id + ': ' + nombreDe(ausente) +
    ' del ' + fechaTexto(desde) + ' al ' + fechaTexto(hasta) +
    ', cubre ' + nombreDe(backup) + '. ' + cuantas + ' obligacion(es) en ese rango.');

  return { id: id, cubiertas: cuantas,
           dias_calendario: diasDeCalendario(desde, hasta),
           dias_habiles: diasHabiles(desde, hasta) };
}

/** Cuantas obligaciones de esa hoja vencen entre esas dos fechas. */
function obligacionesQueCubre(hoja, desde, hasta) {
  if (!hoja) return 0;
  var h = libro().getSheetByName(hoja);
  if (!h || h.getLastRow() < 2) return 0;
  var a = aCero(desde), b = aCero(hasta);
  return registros(hoja).filter(function (o) {
    if (!String(o.id || '').trim()) return false;
    if (String(o.estado || '').toUpperCase() === ESTADO.APROBADA) return false;
    var v = aCero(o.vencimiento);
    return v && a <= v && v <= b;
  }).length;
}

function apiCerrarAusencia(id) {
  if (!puede('gestionarAusencias')) {
    throw new Error('Las ausencias las cierra quien supervisa.');
  }
  var a = leerAusencias().filter(function (x) { return x.id === String(id).trim(); })[0];
  if (!a) throw new Error('No existe la ausencia ' + id);
  if (a.estado === AUSENCIA.CERRADA) throw new Error('Esa ausencia ya estaba cerrada.');

  escribirCampos(HOJA.AUSENCIAS, a._fila,
    { estado: AUSENCIA.CERRADA, cerrada_el: new Date() });
  olvidarAusencias();
  registrar('', EVENTO.AVISO, 'Ausencia ' + a.id + ' cerrada. ' +
    nombreDe(a.correo_backup) + ' deja de cubrir a ' + nombreDe(a.correo_ausente) + '.');
  return { id: a.id };
}

/*
   EL TABLERO DE QUIEN SUPERVISA

   El Profesional III no trabaja obligaciones: mira como van las de los tres.
   Lo que necesita es distinto de una lista, y por eso es otra pantalla: en
   que estado esta cada cosa, que se vencio, que valores se liquidaron y cual
   falta, y quien respondio sin mandar el sellado.
 */

function metricasDe(lista) {
  var m = {
    total: lista.length,
    pendiente: 0, lista: 0, enviada: 0, respondida: 0, aprobada: 0, devuelta: 0,
    vencidas: 0, vencen_7: 0,
    sin_soporte: 0, faltan_datos: 0,
    sin_valor: 0, valor_total: 0,
    respondidas_sin_sellado: 0, con_sellado: 0
  };

  lista.forEach(function (o) {
    var e = String(o.estado || '').toUpperCase();
    if (e === ESTADO.PENDIENTE) m.pendiente++;
    else if (e === ESTADO.LISTA) m.lista++;
    else if (e === ESTADO.ENVIADA) m.enviada++;
    else if (e === ESTADO.RESPONDIDA) m.respondida++;
    else if (e === ESTADO.APROBADA) m.aprobada++;
    else if (e === ESTADO.DEVUELTA) m.devuelta++;

    var abierta = e !== ESTADO.APROBADA;
    if (abierta && o.dias !== null && o.dias < 0) m.vencidas++;
    if (abierta && o.dias !== null && o.dias >= 0 && o.dias <= 7) m.vencen_7++;
    if (abierta && !o.soportes) m.sin_soporte++;
    if (abierta && o.falta.length) m.faltan_datos++;

    if (o.valor === null || o.valor === '') { if (abierta) m.sin_valor++; }
    else m.valor_total += Number(o.valor) || 0;

    if (o.tiene_sellado) m.con_sellado++;
    else if (o.fecha_respuesta) m.respondidas_sin_sellado++;
  });

  return m;
}

/**
 * El tablero. Los totales, el desglose por profesional y las ausencias.
 */
/**
 * El tablero, a partir de filas que ya estan en memoria.
 *
 * No lee ninguna hoja. Quien supervisa ya tiene las tres leidas y decoradas
 * en listarMias(), y antes el tablero las volvia a leer y a decorar enteras
 * para sacar las mismas cuentas: el doble de trabajo y, sobre todo, una
 * segunda llamada al servidor con su espera completa.
 */
function tableroDesde(lista) {
  var porPersona = profesionales().map(function (p) {
    var suyas = lista.filter(function (o) { return o.hoja === p.hoja; });
    return {
      hoja: p.hoja,
      correo: p.correo,
      nombre: nombreDe(p.correo),
      metricas: metricasDe(suyas)
    };
  });

  return {
    total: metricasDe(lista),
    personas: porPersona,
    ausencias: leerAusencias()
      .filter(function (a) { return a.estado === AUSENCIA.ABIERTA; })
      .map(ausenciaPlana),
    modo: entorno(),
    generado: fechaHoraTexto(new Date())
  };
}

/**
 * La ausencia con solo texto y numeros.
 *
 * leerAusencias() guarda `desde` y `hasta` como Date y arrastra `_fila`, que
 * son de uso interno. Al devolverlos a la pantalla, Apps Script no pudo
 * serializar la respuesta y entrego null entero: apiInicio parecia no
 * devolver nada y la pantalla reventaba leyendo datos.error. La pantalla solo
 * usa las fechas en texto, asi que se manda eso.
 */
function ausenciaPlana(a) {
  return {
    id: String(a.id || ''),
    correo_ausente: String(a.correo_ausente || ''),
    nombre_ausente: String(a.nombre_ausente || ''),
    correo_backup: String(a.correo_backup || ''),
    nombre_backup: String(a.nombre_backup || ''),
    desde_texto: String(a.desde_texto || ''),
    hasta_texto: String(a.hasta_texto || ''),
    estado: String(a.estado || ''),
    dias_calendario: Number(a.dias_calendario) || 0,
    dias_habiles: Number(a.dias_habiles) || 0,
    vigente: !!a.vigente,
    futura: !!a.futura,
    registrada_por: String(a.registrada_por || ''),
    registrada_el: String(a.registrada_el || ''),
    cerrada_el: String(a.cerrada_el || ''),
    nota: String(a.nota || '')
  };
}

function apiTablero() {
  if (!puede('verTodo')) {
    throw new Error('El tablero es para quien supervisa.');
  }

  var porPersona = [];
  var todas = [];

  profesionales().forEach(function (p) {
    var h = libro().getSheetByName(p.hoja);
    var suyas = [];
    if (h && h.getLastRow() >= 2) {
      registros(p.hoja).forEach(function (o) {
        if (!String(o.id || '').trim()) return;
        suyas.push(decorar(o));
      });
    }
    todas = todas.concat(suyas);
    porPersona.push({
      hoja: p.hoja,
      correo: p.correo,
      nombre: nombreDe(p.correo),
      metricas: metricasDe(suyas)
    });
  });

  var aus = leerAusencias()
    .filter(function (a) { return a.estado === AUSENCIA.ABIERTA; })
    .map(ausenciaPlana);

  return {
    total: metricasDe(todas),
    personas: porPersona,
    ausencias: aus,
    modo: entorno(),
    generado: fechaHoraTexto(new Date())
  };
}

/**
 * Las obligaciones con su valor, para revisarlo.
 *
 * Es la lista que mira quien supervisa cuando comprueba lo que se liquido:
 * trae de quien es cada una y quien escribio la cifra, que es lo que permite
 * preguntar por ella.
 */
function apiValoresParaRevisar(filtro) {
  if (!puede('verTodo')) {
    throw new Error('Esta revision es para quien supervisa.');
  }
  var cual = String(filtro || 'todas');
  var salida = [];

  profesionales().forEach(function (p) {
    var h = libro().getSheetByName(p.hoja);
    if (!h || h.getLastRow() < 2) return;
    // una vez por hoja, no una por fila: es el mismo nombre para todas
    var de = nombreDe(p.correo);
    registros(p.hoja).forEach(function (o) {
      if (!String(o.id || '').trim()) return;
      var d = decorar(o);
      if (String(d.estado).toUpperCase() === ESTADO.APROBADA) return;
      if (cual === 'sin_valor' && d.valor !== null) return;
      if (cual === 'con_valor' && d.valor === null) return;
      d.de = de;
      d.de_hoja = p.hoja;
      salida.push(d);
    });
  });

  salida.sort(function (a, b) {
    return String(a.vencimiento).localeCompare(String(b.vencimiento));
  });
  return { filas: salida, generado: fechaHoraTexto(new Date()) };
}

/**
 * Devolver una obligacion al profesional, con el motivo.
 *
 * La nota no es opcional: una obligacion que vuelve sin decir por que obliga
 * a adivinar, y se devuelve otra vez igual.
 */
function apiDevolver(id, nota) {
  if (!puede('aprobar')) {
    throw new Error('Devolver una obligacion es de quien supervisa.');
  }
  var motivo = String(nota || '').trim();
  if (!motivo) throw new Error('Escribe por que la devuelves.');

  var o = buscarObligacion(id);
  if (!o) throw new Error('No existe la obligación ' + id);
  var de = String(o.estado || '').toUpperCase();
  if (!puedePasar(de, ESTADO.DEVUELTA)) {
    throw new Error('Una obligación en ' + de + ' no se puede devolver.');
  }

  escribirCampos(o._hoja, o._fila, { estado: ESTADO.DEVUELTA, nota: motivo });
  registrar(id, EVENTO.DEVUELTA, motivo);
  return { id: id, fila: decorar(buscarObligacion(id)) };
}

/**
 * Cerrar una obligacion: el sellado esta y esta bien.
 *
 * Hacia falta. Todas las pantallas filtran por estado !== APROBADA, pero no
 * habia forma de aprobar nada, asi que nada salia nunca de las listas.
 */
function apiAprobar(id) {
  if (!puede('aprobar')) {
    throw new Error('Aprobar una obligacion es de quien supervisa.');
  }
  var o = buscarObligacion(id);
  if (!o) throw new Error('No existe la obligación ' + id);
  var de = String(o.estado || '').toUpperCase();
  if (!puedePasar(de, ESTADO.APROBADA)) {
    throw new Error('Una obligación en ' + de + ' no se puede aprobar. ' +
                    'Solo se cierra lo que ya respondieron.');
  }
  escribirCampos(o._hoja, o._fila, { estado: ESTADO.APROBADA });
  registrar(id, EVENTO.APROBADA, 'cerrada por ' + (yo().correo || 'sistema'));
  return { id: id, fila: decorar(buscarObligacion(id)) };
}

/**
 * Que archivos HTML ve el proyecto, y de QUE VERSION son.
 *
 * Comparar tamaños no sirve de nada: el editor guarda el texto a su manera y
 * los numeros nunca cuadran. Por eso cada HTML lleva una marca en su primera
 * linea, y esto la saca. Si la marca no aparece, el archivo pegado no es el
 * del repositorio.
 */
function probarPagina() {
  var l = [];

  ['pagina', 'correos'].forEach(function (n) {
    try {
      var c = HtmlService.createHtmlOutputFromFile(n).getContent();

      // La marca buena es la que va en CODIGO. La del comentario HTML no
      // sirve para esto: si al archivo le pasaron un limpiador por encima el
      // comentario ya no esta, y el aviso culpaba al pegado sin motivo.
      var m = c.match(/VERSION = '([^']+)'/) ||
              c.match(/data-sinav-version="([^"]+)"/) ||
              c.match(/SINAV-VERSION:\s*\S+\s+(\S+)/);
      l.push(n + ': ' + (m ? 'VERSION ' + m[1] : 'SIN MARCA DE VERSION') +
             '   (' + c.length + ' caracteres)');
      if (!m) {
        l.push('   \u2192 el archivo pegado NO es el del repositorio, o se peg\u00f3 a medias');
      }

      // Le pasaron un limpiador de comentarios? Se nota, y hay que decirlo:
      // es lo que dejo la pantalla en blanco la primera vez.
      if (c.indexOf('/*') < 0 && c.indexOf('<!--') < 0) {
        l.push('   \u2192 ESTE ARCHIVO NO TIENE NI UN COMENTARIO. Le pasaron un ' +
               'limpiador por encima. Pega el del repositorio, tal cual est\u00e1.');
      }

      if (n === 'pagina') {
        // El dano concreto: htm abre los fragmentos y hay que cerrarlos. Si un
        // cierre desaparece, la plantilla se queda abierta y el navegador ya no
        // puede leer la pagina entera.
        // Sin los comentarios: el de la cabecera explica las dos formas de
        // cierre y las escribe tal cual, y contarlo daria un aviso falso.
        var cod = c.replace(/<!--[\s\S]*?-->/g, '');
        var abiertos = (cod.match(/<\$\{Fragment\}>/g) || []).length;
        var largos = (cod.match(/<\/\$\{Fragment\}>/g) || []).length;
        var cortos = (cod.match(/<\/\/>/g) || []).length;
        l.push('   fragmentos: ' + abiertos + ' abiertos, ' + largos +
               ' cerrados largo, ' + cortos + ' cerrados corto');
        if (abiertos !== largos + cortos) {
          l.push('   \u2192 NO CUADRAN: faltan ' + (abiertos - largos - cortos) +
                 ' cierres. La pantalla va a salir EN BLANCO. Es exactamente lo ' +
                 'que deja un limpiador que se comi\u00f3 los <//>.');
        }
        if (cortos) {
          l.push('   \u2192 hay ' + cortos + ' cierres en la forma corta <//>, que es ' +
                 'la fr\u00e1gil. El repositorio los escribe largos desde la v3.0.5.');
        }
      }
    } catch (e) {
      l.push(n + ': NO SE PUDO LEER \u2192 ' + e.message);
    }
  });

  try {
    l.push('doGet() devolvió ' + doGet().getContent().length + ' caracteres.');
  } catch (e) {
    l.push('doGet() falló → ' + e.message);
  }

  l.push('', 'Proyecto: ' + (ScriptApp.getScriptId ? ScriptApp.getScriptId() : '?'));
  try {
    l.push('Libro:    ' + libro().getName() + '  ' + libro().getId());
  } catch (e) {
    l.push('Libro:    NO HAY LIBRO ENLAZADO → este proyecto no está unido a ' +
           'ningún Sheets. Ábrelo desde el Sheets: Extensiones → Apps Script.');
  }

  Logger.log(l.join('\n'));
  return l.join('\n');
}
