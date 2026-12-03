/**
 * SINAV · cargaMes.js — traer el mes del calendario a la hoja de cada uno.
 *
 * ---------------------------------------------------------------------------
 * COMO LEE EL CALENDARIO
 *
 * CALENDARIO tiene una columna por mes. El ENCABEZADO es el periodo que se
 * declara y la CELDA es la fecha de vencimiento:
 *
 *   municipio | impuesto | periodicidad | responsable | OCT-2026  | NOV-2026
 *   Nilo      | ICA      | MENSUAL      | yas@…       | 18/11/26  | 15/12/26
 *
 * Celda vacia = ese municipio no declara ese periodo. Para un bimestral solo
 * hay fecha cada dos meses, y es asi como se sabe.
 *
 * ---------------------------------------------------------------------------
 * QUE SE CORRE
 *
 *   prepararElMes()         el PERIODO VENCIDO, para los tres. Se declara mes
 *                           vencido: en diciembre, el periodo de noviembre
 *   prepararElMes(2026, 11) un periodo concreto
 *   cargarYasneidy()        solo lo de ella
 *
 * Se puede correr las veces que haga falta: cada obligacion se crea una sola
 * vez, identificada por su id, y lo que ya esta escrito no se pisa.
 */

var NOMBRES_MES_CORTOS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN',
                          'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];

/* ===========================================================================
   LEER EL CALENDARIO
   =========================================================================== */

/**
 * El mes de un encabezado, escrito como venga. ADHESIVOS y CALENDARIO.
 *
 * Primero lo que mesDeColumna() entiende con ano: una fecha de verdad,
 * 2026-12, DIC-2026. Si no, el nombre del mes SUELTO, que es como llegan las
 * hojas de correspondencia: 'NOV - NUM' no lleva ano.
 *
 * Suelto quiere decir PALABRA, y no tres letras dentro de otra. Antes esto era
 * un indexOf pelado y cobraba caro:
 *
 *   PERIODICIDAD  ->  perio-DIC-idad  ->  la tomaba por diciembre
 *   forma_pago    ->  p-AGO           ->  la tomaba por agosto
 *
 * Las dos son columnas de este mismo proyecto. En diciembre, adhesivosDelMes()
 * leia PERIODICIDAD esperando un numero, normAdhesivo descartaba 'MENSUAL' sin
 * decir nada, no entraba ni un sticker, y el informe culpaba a correspondencia
 * de no haberlos mandado.
 */
function mesDeEncabezado(encabezado) {
  var p = mesDeColumna(encabezado);
  if (p) return p;

  var k = limpiar(encabezado);
  if (!k) return null;
  for (var i = 0; i < 12; i++) {
    var re = new RegExp('(^|[^A-Z])' + NOMBRES_MES_CORTOS[i] + '[A-Z]*([^A-Z]|$)');
    if (re.test(k)) return { anio: null, mes: i + 1 };
  }
  return null;
}

/**
 * De que mes y año es una columna, CUANDO EL ENCABEZADO TRAE EL AÑO.
 *
 * Entiende OCT-2026, NOV 2026, 2026-11 y una fecha de verdad. Para un
 * 'Noviembre' o un 'NOV - NUM' a secas devuelve null: ese lo resuelve
 * mesDeEncabezado(), que es el que hay que llamar.
 */
function mesDeColumna(encabezado) {
  if (encabezado instanceof Date && !isNaN(encabezado.getTime())) {
    return { anio: encabezado.getFullYear(), mes: encabezado.getMonth() + 1 };
  }
  var s = limpiar(encabezado);
  if (!s) return null;

  var m = s.match(/^(\d{4})[-\/](\d{1,2})$/);          // 2026-11
  if (m) return { anio: +m[1], mes: +m[2] };

  m = s.match(/([A-Z]{3,})[^\d]*(\d{4})/);             // OCT-2026, OCTUBRE 2026
  if (m) {
    var corto = m[1].slice(0, 3);
    var i = NOMBRES_MES_CORTOS.indexOf(corto);
    if (i >= 0) return { anio: +m[2], mes: i + 1 };
  }
  return null;
}

/** El periodo que le toca a un mes segun la periodicidad. */
/**
 * El periodo que toca trabajar hoy: EL MES VENCIDO, no el corriente.
 *
 * Se declara mes vencido. En CALENDARIO el encabezado de la columna es el
 * PERIODO y la celda es la fecha de vencimiento, asi que la columna de
 * noviembre lleva vencimientos de principios de diciembre: eso es lo que hay
 * que presentar en estos dias.
 *
 * Antes el valor por defecto era el mes corriente, y en diciembre cargaba el
 * periodo de diciembre, que se vence en enero. Salian obligaciones que nadie
 * tenia que presentar todavia, y las de verdad no estaban. Los stickers
 * tampoco cuadraban, porque correspondencia manda los del periodo vencido.
 *
 * Con argumentos explicitos no cambia nada: prepararElMes(2026, 12) sigue
 * siendo el periodo de diciembre.
 */
/**
 * Los nombres con los que puede venir cada columna de CALENDARIO.
 *
 * La hoja la arma otra gente y llega con los encabezados que ellos usan:
 * 'Codigo Dane', 'NIT', 'Municipio'. Antes se exigian en minusculas y
 * exactos, y con 'Municipio' en vez de 'municipio' la carga se caia entera.
 *
 * Las columnas que no estan aqui SE IGNORAN. Departamento, Estado,
 * Comentario, Empresa, Descuento pronto pago, Resolucion: pueden estar o no,
 * da igual, el programa no las mira.
 */
var ALIAS_CALENDARIO = {
  municipio:    ['MUNICIPIO'],
  cod_dane:     ['CODIGODANE', 'CODDANE', 'DANE', 'CODIGOMUNICIPIO'],
  impuesto:     ['IMPUESTO', 'OBLIGACION'],
  periodicidad: ['PERIODICIDAD', 'PERIODO'],
  responsable:  ['RESPONSABLE', 'PROFESIONAL', 'ENCARGADO'],
  nit:          ['NIT']
};

/** El encabezado sin tildes, sin espacios, sin guiones y en mayusculas. */
function claveEncabezado(v) {
  return limpiar(v).replace(/[^A-Z0-9]/g, '');
}

/**
 * Las columnas de CALENDARIO que el programa lee, por su nombre venga como
 * venga. Lo que no reconoce no estorba: no se mira.
 */
function indicesCalendario(cabeceras) {
  var ix = {};
  cabeceras.forEach(function (c, i) {
    var k = claveEncabezado(c);
    if (!k) return;
    for (var campo in ALIAS_CALENDARIO) {
      if (campo in ix) continue;
      if (ALIAS_CALENDARIO[campo].indexOf(k) >= 0) { ix[campo] = i; return; }
    }
  });
  return ix;
}

function mesQueToca() {
  var hoy = new Date();
  var anterior = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1);
  return { anio: anterior.getFullYear(), mes: anterior.getMonth() + 1 };
}

function periodoDe(anio, mes, periodicidad) {
  if (periodicidad === 'BIMESTRAL') return anio + '-B' + Math.ceil(mes / 2);
  if (periodicidad === 'TRIMESTRAL') return anio + '-T' + Math.ceil(mes / 3);
  if (periodicidad === 'CUATRIMESTRAL') return anio + '-C' + Math.ceil(mes / 4);
  if (periodicidad === 'SEMESTRAL') return anio + '-S' + Math.ceil(mes / 6);
  if (periodicidad === 'ANUAL') return String(anio);
  return anio + '-' + (mes < 10 ? '0' + mes : String(mes));
}

/** El id de una obligacion. Sale de sus datos, no de un contador. */
function idObligacion(codDane, impuesto, periodo) {
  return [normCodigo(codDane, 5), impuesto, periodo].join('|');
}

/* ===========================================================================
   LOS ADHESIVOS

   ADHESIVOS tiene una columna por mes igual que el calendario. Se cruza por
   municipio e impuesto: la columna de codigo de esa hoja trae el codigo de
   OFICINA, no el DANE, asi que no sirve para cruzar contra el calendario.
   =========================================================================== */

var _cacheAdhesivos = null;

function adhesivosDelMes(anio, mes) {
  var clave = anio + '-' + mes;
  if (_cacheAdhesivos && _cacheAdhesivos.clave === clave) return _cacheAdhesivos.mapa;

  var mapa = {};
  var h = libro().getSheetByName(HOJA.ADHESIVOS);
  if (h && h.getLastRow() > 1) {
    var todo = h.getRange(1, 1, h.getLastRow(), h.getLastColumn()).getValues();
    var cab = todo[0].map(function (c) { return String(c).trim(); });

    var cMun = -1, cImp = -1, cMes = -1;
    cab.forEach(function (c, i) {
      var k = limpiar(c);
      if (cMun < 0 && k.indexOf('MUNICIPIO') >= 0) cMun = i;
      if (cImp < 0 && (k === 'OBLIGACION' || k === 'IMPUESTO')) cImp = i;
      if (cMes < 0) {
        // Si el encabezado trae ano, tiene que ser EL ano: una hoja con
        // NOV-2025 y NOV-2026 al lado no puede dar lo mismo.
        var m = mesDeEncabezado(c);
        if (m && m.mes === mes && (m.anio === null || m.anio === anio)) cMes = i;
      }
    });

    if (cMun >= 0 && cMes >= 0) {
      for (var f = 1; f < todo.length; f++) {
        var mun = limpiar(todo[f][cMun]);
        if (!mun) continue;
        var adh = normAdhesivo(todo[f][cMes]);
        if (!adh) continue;
        var imp = cImp >= 0 ? (normImpuesto(todo[f][cImp]) || 'TODAS') : 'TODAS';
        mapa[mun + '|' + imp] = adh;
      }
    }
  }

  _cacheAdhesivos = { clave: clave, mapa: mapa };
  return mapa;
}

/**
 * Si la hoja ADHESIVOS se puede leer para un mes, y si no, por que.
 *
 * adhesivosDelMes() necesita DOS columnas: la del municipio y la del mes. Si
 * le falta cualquiera de las dos devuelve un mapa vacio y no dice nada, asi
 * que ninguna obligacion encuentra sticker. El informe salia entonces igual
 * que si correspondencia no los hubiera mandado, y no es lo mismo: lo primero
 * se arregla en la hoja en diez segundos.
 */
function revisarHojaAdhesivos(anio, mes) {
  var h = libro().getSheetByName(HOJA.ADHESIVOS);
  if (!h) return { problema: 'no existe la hoja ADHESIVOS', cabeceras: [], meses: [] };
  if (h.getLastRow() < 2) {
    return { problema: 'la hoja ADHESIVOS esta vacia: solo tiene encabezados',
             cabeceras: [], meses: [] };
  }

  var crudas = h.getRange(1, 1, 1, h.getLastColumn()).getValues()[0];
  var cab = crudas.map(function (c) {
    return c instanceof Date ? Utilities.formatDate(c, TZ(), 'yyyy-MM-dd')
                             : String(c).trim();
  });

  var cMun = -1, cImp = -1, cMes = -1, meses = [];
  crudas.forEach(function (c, i) {
    var k = limpiar(c);
    if (cMun < 0 && k.indexOf('MUNICIPIO') >= 0) cMun = i;
    if (cImp < 0 && (k === 'OBLIGACION' || k === 'IMPUESTO')) cImp = i;
    var p = mesDeEncabezado(c);
    if (p) {
      meses.push(NOMBRES_MES_CORTOS[p.mes - 1] + (p.anio ? '-' + p.anio : ''));
      if (cMes < 0 && p.mes === mes && (p.anio === null || p.anio === anio)) cMes = i;
    }
  });

  var falta = [];
  if (cMun < 0) falta.push('ninguna columna lleva la palabra MUNICIPIO en el encabezado');
  if (cMes < 0) {
    falta.push('la hoja NO TIENE columna de ' + NOMBRES_MES_CORTOS[mes - 1] +
      (meses.length
        ? '. Los meses que si trae: ' + meses.join(', ') +
          '. Si eso es todo lo que mando correspondencia, los stickers de ' +
          NOMBRES_MES_CORTOS[mes - 1] + ' todavia no han llegado'
        : '. No se entiende NINGUNA columna como un mes'));
  }

  return { problema: falta.join('. '), cabeceras: cab, meses: meses,
           col_municipio: cMun, col_obligacion: cImp, col_mes: cMes,
           filas: h.getLastRow() - 1 };
}




/** Las pistas de por que un sticker no entra. No escribe nada. */
function diagnosticarAdhesivos(anio, mes) {
  var toca = mesQueToca();
  var a = Number(anio) || toca.anio;
  var m = Number(mes) || toca.mes;

  _cacheAdhesivos = null;
  var r = revisarHojaAdhesivos(a, m);
  var l = ['ADHESIVOS, buscando ' + NOMBRE_MES[m - 1] + ' de ' + a + '.', ''];

  l.push('Encabezados de la hoja:');
  l.push('  ' + (r.cabeceras.join('  |  ') || '(ninguno)'));
  l.push('Filas de datos: ' + (r.filas || 0));
  l.push('');

  if (r.problema) {
    l.push('NO SE PUEDE LEER: ' + r.problema + '.');
    l.push('');
    l.push('El mes se reconoce por el encabezado, y vale cualquiera de estas:');
    l.push('  una fecha de verdad, ' + a + '-' + (m < 10 ? '0' + m : m) + ', ' +
           NOMBRES_MES_CORTOS[m - 1] + '-' + a + ', ' +
           NOMBRE_MES[m - 1].toUpperCase() + ' ' + a +
           ', o que contenga ' + NOMBRES_MES_CORTOS[m - 1] + '.');
    l.push('  Un ' + (m < 10 ? '0' + m : m) + '/' + a + ' NO se entiende: el ano va primero.');
    l.push('La del municipio tiene que llevar la palabra MUNICIPIO.');
  } else {
    var mapa = adhesivosDelMes(a, m);
    var claves = Object.keys(mapa);
    l.push('Se lee bien. Columna del municipio: ' + r.cabeceras[r.col_municipio] +
           '. Columna del mes: ' + r.cabeceras[r.col_mes] + '.');
    l.push('Columna de obligacion: ' +
           (r.col_obligacion >= 0 ? r.cabeceras[r.col_obligacion]
                                  : 'no hay, los stickers valen para TODAS'));
    l.push('Stickers legibles para este mes: ' + claves.length + '.');
    if (!claves.length) {
      l.push('');
      l.push('La columna esta ahi pero no hay NI UN sticker de seis cifras en');
      l.push('ella. Revisa que los numeros esten en esa columna y no en otra.');
    } else {
      l.push('');
      l.push('Los primeros, para comprobar que son los que esperas:');
      claves.slice(0, 12).forEach(function (k) {
        l.push('  ' + k.replace('|', ' · ') + '  ->  ' + mapa[k]);
      });
    }
  }

  Logger.log(l.join('\n'));
  return l.join('\n');
}

/**
 * Trae a las obligaciones ya cargadas los stickers que les falten.
 *
 * El sticker se copia una sola vez, cuando prepararElMes crea la obligacion.
 * Si la hoja de correspondencia llega despues, prepararElMes ya no sirve:
 * salta las obligaciones que existen, y existen todas. Esta es la segunda
 * pasada.
 *
 *   1. Pega en ADHESIVOS la hoja nueva de correspondencia.
 *   2. Corre completarAdhesivos().
 *
 * Solo rellena lo que esta vacio: nunca pisa un sticker ya puesto, ni toca
 * las obligaciones cerradas. Y al final dice cuales siguen sin sticker, con
 * su municipio, para poder reclamarlos de una vez en vez de uno por uno.
 *
 * Con otro mes:  completarAdhesivos(2026, 11)
 */
function completarAdhesivos(anio, mes) {
  var toca = mesQueToca();
  var a = Number(anio) || toca.anio;
  var m = Number(mes) || toca.mes;

  _cacheAdhesivos = null;                 // la hoja acaba de cambiar

  var l = ['Stickers de ' + NOMBRE_MES[m - 1] + ' de ' + a + '.', ''];

  // Antes de listar 195 municipios y mandar a pedirlos a correspondencia:
  // comprobar que la hoja se puede leer. Si falta la columna del municipio o
  // la del mes, NINGUNO va a entrar, y el informe de abajo estaria culpando a
  // quien no tiene la culpa.
  var revision = revisarHojaAdhesivos(a, m);
  if (revision.problema) {
    l.push('LA HOJA ADHESIVOS NO SE PUEDE LEER, y por eso no entro ninguno.');
    l.push('NO es que falten los stickers: es que no se encontro donde buscarlos.');
    l.push('');
    l.push('  ' + revision.problema + '.');
    l.push('');
    l.push('Corrige el encabezado en la hoja y vuelve a correr esto.');
    l.push('diagnosticarAdhesivos() lo cuenta con mas detalle.');
    Logger.log(l.join('\n'));
    return l.join('\n');
  }

  var puestos = 0, yaTenian = 0, sinSticker = [], ilegibles = [];

  misHojas().forEach(function (nombre) {
    var h = libro().getSheetByName(nombre);
    if (!h || h.getLastRow() < 2) return;

    registros(nombre).forEach(function (o) {
      if (!String(o.id || '').trim()) return;
      if (String(o.estado || '').toUpperCase() === ESTADO.APROBADA) return;

      if (String(o.adhesivo || '').trim()) { yaTenian++; return; }

      var adh = adhesivoDe(o.municipio, o.impuesto, a, m);
      if (adh) {
        escribirCampos(nombre, o._fila, { adhesivo: adh });
        registrar(o.id, EVENTO.AVISO, 'sticker ' + adh + ' puesto a mano');
        puestos++;
        l.push('  + ' + o.municipio + ' ' + o.impuesto + ' ' + o.periodo +
               '  ->  ' + adh);
      } else {
        // Distinguir "no esta en la hoja" de "esta pero no se entiende": un
        // sticker de menos de seis cifras, o con letras, lo descarta
        // normAdhesivo sin decir nada, y entonces el municipio aparece en
        // ADHESIVOS y la obligacion sigue bloqueada igual.
        var et = o.municipio + ' \u00b7 ' + o.impuesto + ' \u00b7 ' + o.periodo;
        var crudo = adhesivoCrudo(o.municipio, a, m);
        if (crudo) ilegibles.push(et + '  la hoja dice \u00ab' + crudo + '\u00bb');
        else sinSticker.push(et + '  (' + nombre + ')');
      }
    });
  });

  if (!puestos) l.push('  (ninguno se pudo completar)');
  l.push('');
  l.push('Puestos ahora: ' + puestos + '. Ya lo tenian: ' + yaTenian +
         '. Sin sticker: ' + sinSticker.length +
         '. Ilegibles en la hoja: ' + ilegibles.length + '.');

  if (ilegibles.length) {
    l.push('');
    l.push('ESTOS SI ESTAN EN ADHESIVOS, PERO NO SE ENTIENDEN. Un sticker son');
    l.push('seis cifras o mas; con menos, o con letras, se descarta sin avisar.');
    l.push('Corrige el valor en la hoja ADHESIVOS y vuelve a correr esto:');
    ilegibles.forEach(function (x) { l.push('  ! ' + x); });
  }

  if (sinSticker.length) {
    l.push('');
    l.push('ESTOS NO ESTAN EN LA HOJA ADHESIVOS. Son los que hay que pedirle a');
    l.push('correspondencia, o escribir a mano en la columna adhesivo:');
    sinSticker.forEach(function (x) { l.push('  - ' + x); });
  }

  Logger.log(l.join('\n'));
  return l.join('\n');
}

/**
 * Lo que la hoja ADHESIVOS trae para ese municipio, SIN normalizar.
 *
 * Sirve para explicar por que un sticker que esta escrito no se usa: con
 * menos de seis cifras, o con letras, normAdhesivo lo descarta y la
 * obligacion se queda bloqueada sin que nada lo diga.
 */
function adhesivoCrudo(municipio, anio, mes) {
  var h = libro().getSheetByName(HOJA.ADHESIVOS);
  if (!h || h.getLastRow() < 2) return '';
  var todo = h.getRange(1, 1, h.getLastRow(), h.getLastColumn()).getValues();

  var cMun = -1, cMes = -1;
  todo[0].forEach(function (c, i) {
    var k = limpiar(c);
    if (cMun < 0 && k.indexOf('MUNICIPIO') >= 0) cMun = i;
    if (cMes < 0) {
      var p = mesDeEncabezado(c);
      if (p && p.mes === mes && (p.anio === null || p.anio === anio)) cMes = i;
    }
  });
  if (cMun < 0 || cMes < 0) return '';

  var busco = limpiar(municipio);
  for (var f = 1; f < todo.length; f++) {
    if (limpiar(todo[f][cMun]) !== busco) continue;
    var v = todo[f][cMes];
    v = String(v === null || v === undefined ? '' : v).trim();
    if (v) return v;
  }
  return '';
}

function adhesivoDe(municipio, impuesto, anio, mes) {
  var mapa = adhesivosDelMes(anio, mes);
  var mun = limpiar(municipio);
  return mapa[mun + '|' + impuesto] || mapa[mun + '|TODAS'] || '';
}

/* ===========================================================================
   EL CONSECUTIVO DE GIRO

   Revisoria busca estos numeros, asi que no se inventan: cada municipio tiene
   el suyo, fijo, y lo unico que cambia de un periodo a otro es el mes.

   Si CODIGOSYCORREOS trae una columna 'consecutivo', esa manda: asi se puede
   corregir un numero sin tocar el codigo.
   =========================================================================== */

/** Cambia el mes de una plantilla y deja prefijo y numero igual. */
function giroConMes(plantilla, mes) {
  var partes = String(plantilla || '').trim().split('-');
  if (partes.length < 3 || !mes) return String(plantilla || '').trim();
  partes[partes.length - 2] = mes < 10 ? '0' + mes : String(mes);
  return partes.join('-');
}

/** El consecutivo de una obligacion, con el mes de SU periodo. */
function consecutivoDe(datos, anio, mes) {
  var plantilla = String((datos || {}).consecutivo || '').trim();
  return plantilla ? giroConMes(plantilla, mes) : '';
}

/* ===========================================================================
   LA CARGA
   =========================================================================== */

/**
 * Trae el mes a las hojas de todos los profesionales declarados.
 *
 *   prepararElMes()          el mes en curso
 *   prepararElMes(2026, 11)  uno concreto
 */
function prepararElMes(anio, mes) {
  exige('configurar');

  var toca = mesQueToca();
  var a = Number(anio) || toca.anio;
  var m = Number(mes) || toca.mes;

  var lista = profesionales();
  if (!lista.length) {
    throw new Error('No hay profesionales declarados. Pega yasneidy.js, ' +
                    'jesus.js y helen.js.');
  }

  var l = ['SINAV · ' + NOMBRE_MES[m - 1] + ' de ' + a, ''];
  lista.forEach(function (p) {
    l.push(cargarProfesional(p, a, m));
    l.push('');
  });

  registrar('', EVENTO.AVISO, 'mes preparado: ' + a + '-' + m);
  var txt = l.join('\n');
  Logger.log(txt);
  return txt;
}

/**
 * Trae a la hoja de UNA persona lo que le toca del mes.
 *
 * Lee el calendario entero una vez, se queda con sus filas y escribe de un
 * golpe. Con 1.478 filas de calendario eso es una lectura y una escritura,
 * no mil quinientas.
 */
function cargarProfesional(perfil, anio, mes) {
  var toca = mesQueToca();
  var a = Number(anio) || toca.anio;
  var m = Number(mes) || toca.mes;

  var hc = libro().getSheetByName(HOJA.CALENDARIO);
  if (!hc || hc.getLastRow() < 2) {
    return perfil.hoja + ': CALENDARIO está vacío.';
  }

  var todo = hc.getRange(1, 1, hc.getLastRow(), hc.getLastColumn()).getValues();
  var cab = todo[0].map(function (c) {
    return c instanceof Date ? Utilities.formatDate(c, TZ(), 'yyyy-MM-dd')
                             : String(c).trim();
  });
  var ix = indicesCalendario(todo[0]);

  var faltanCols = ['municipio', 'cod_dane', 'impuesto', 'periodicidad', 'responsable']
    .filter(function (c) { return !(c in ix); });
  if (faltanCols.length) {
    throw new Error('A CALENDARIO le falta la columna «' + faltanCols.join('», «') +
      '». Los encabezados que tiene son: ' + cab.join(', ') +
      '. Mayúsculas, tildes y espacios no importan.');
  }

  // La columna del mes. mesDeEncabezado entiende 'Noviembre' a secas, sin
  // ano, que es como llega la hoja; si el encabezado SI trae ano, tiene que
  // ser ese ano. Y busca el nombre del mes como PALABRA: 'Periodicidad' lleva
  // DIC en la mitad y antes se la llevaba por delante en diciembre.
  var colMes = -1;
  todo[0].forEach(function (c, i) {
    if (colMes >= 0) return;
    var p = mesDeEncabezado(c);
    if (p && p.mes === m && (p.anio === null || p.anio === a)) colMes = i;
  });
  if (colMes < 0) {
    return perfil.hoja + ': CALENDARIO no tiene columna para ' +
           NOMBRE_MES[m - 1] + ' de ' + a + '. Los encabezados dicen: ' +
           cab.join(', ');
  }

  // lo que ya existe en su hoja, para no duplicar
  var ixh = indices(perfil.hoja);
  var existentes = {};
  filas(perfil.hoja).forEach(function (f) {
    var id = String(f[ixh.id] || '').trim();
    if (id) existentes[id] = true;
  });

  var correo = String(perfil.correo).toLowerCase();
  var nuevas = [], eventos = [], sinDatos = {}, saltadas = 0;

  for (var f = 1; f < todo.length; f++) {
    var fila = todo[f];
    if (String(fila[ix.responsable] || '').trim().toLowerCase() !== correo) continue;

    var vence = normFecha(fila[colMes]);
    if (!vence) continue;                 // no declara ese periodo

    var impuesto = normImpuesto(fila[ix.impuesto]);
    var periodicidad = normPeriodicidad(fila[ix.periodicidad]);
    var dane = normCodigo(fila[ix.cod_dane], 5);
    if (!impuesto || !periodicidad || !dane) continue;

    var periodo = periodoDe(a, m, periodicidad);
    var id = idObligacion(dane, impuesto, periodo);
    if (existentes[id]) { saltadas++; continue; }
    existentes[id] = true;

    var datos = datosDe(dane, impuesto);
    if (!datos.correos && !datos.cod_oficina) {
      sinDatos[dane + ' ' + String(fila[ix.municipio])] = true;
    }

    var o = {
      id: id,
      cod_dane: dane,
      municipio: String(fila[ix.municipio] || '').trim(),
      impuesto: impuesto,
      periodicidad: periodicidad,
      periodo: periodo,
      vencimiento: vence,
      nit: 'nit' in ix ? normCodigo(fila[ix.nit]) : '',
      cod_oficina: datos.cod_oficina,
      correos: datos.correos,
      forma_pago: datos.forma_pago,
      consecutivo: consecutivoDe(datos, a, m),
      adhesivo: adhesivoDe(fila[ix.municipio], impuesto, a, m),
      valor: '',
      estado: ESTADO.PENDIENTE,
      soporte_id: '', soporte_revisado: '', hilo_id: '', sellado_id: '',
      fecha_envio: '', fecha_respuesta: '', ultimo_mensaje: '', nota: ''
    };

    nuevas.push(COLS_MES.map(function (c) {
      return o[c] === undefined || o[c] === null ? '' : o[c];
    }));
    eventos.push({ id: id, quePaso: EVENTO.CREADA,
                   detalle: o.municipio + ' ' + impuesto + ' ' + periodo });
  }

  if (nuevas.length) {
    conCerrojo(function () {
      agregarFilas(perfil.hoja, nuevas);
      registrarVarios(eventos);
    });
  }

  var r = [perfil.hoja + ': ' + nuevas.length + ' obligaciones nuevas' +
           (saltadas ? ', ' + saltadas + ' ya estaban' : '') + '.'];
  var faltan = Object.keys(sinDatos);
  if (faltan.length) {
    r.push('   ' + faltan.length + ' municipios sin correo ni dependencia en ' +
           'CODIGOSYCORREOS. La pantalla pedirá el correo al enviarlas:');
    faltan.sort().slice(0, 10).forEach(function (x) { r.push('      ' + x); });
    if (faltan.length > 10) r.push('      … y ' + (faltan.length - 10) + ' más');
  }
  return r.join('\n');
}

/* ===========================================================================
   MANTENIMIENTO
   =========================================================================== */

/**
 * Quita de las hojas lo que ya esta cerrado y vencido hace mas de un mes.
 *
 * Lo que sigue abierto NO se toca, por viejo que sea: una obligacion de marzo
 * sin cerrar tiene que seguir a la vista. Y nada se borra sin dejar rastro:
 * cada fila que sale queda anotada en EVENTOS con su id.
 */
function limpiarMesesViejos() {
  exige('configurar');

  var hoy = new Date();
  var corte = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
  var l = [];

  profesionales().forEach(function (p) {
    var h = libro().getSheetByName(p.hoja);
    if (!h || h.getLastRow() < 2) { l.push(p.hoja + ': vacía.'); return; }

    var ix = indices(p.hoja);
    var datos = filas(p.hoja);
    var quedan = [], fuera = [];

    datos.forEach(function (f) {
      var v = normFecha(f[ix.vencimiento]);
      var cerrada = String(f[ix.estado] || '').trim().toUpperCase() === ESTADO.APROBADA;
      if (cerrada && v && v < corte) fuera.push(String(f[ix.id]));
      else quedan.push(f);
    });

    if (!fuera.length) { l.push(p.hoja + ': nada que archivar.'); return; }

    conCerrojo(function () {
      if (h.getLastRow() > 1) {
        h.getRange(2, 1, h.getLastRow() - 1, h.getLastColumn()).clearContent();
        olvidarHoja(nombre);
      }
      if (quedan.length) {
        h.getRange(2, 1, quedan.length, quedan[0].length).setValues(quedan);
        olvidarHoja(nombre);
      }
      registrarVarios(fuera.map(function (id) {
        return { id: id, quePaso: EVENTO.AVISO, detalle: 'archivada de ' + p.hoja };
      }));
    });

    l.push(p.hoja + ': ' + fuera.length + ' cerradas archivadas, ' +
           quedan.length + ' siguen.');
  });

  var txt = l.join('\n');
  Logger.log(txt);
  return txt;
}

/** Deja el activador del dia 1 puesto. Idempotente. */
function programarCargaMensual() {
  exige('configurar');

  var ya = ScriptApp.getProjectTriggers().filter(function (t) {
    return t.getHandlerFunction() === 'prepararElMes';
  });
  if (ya.length) return 'Ya estaba programada para el día 1. No se creó otra.';

  ScriptApp.newTrigger('prepararElMes')
    .timeBased().onMonthDay(1).atHour(5)
    .inTimezone(libro().getSpreadsheetTimeZone())
    .create();

  registrar('', EVENTO.AVISO, 'carga mensual programada');
  return 'Programada: el día 1 de cada mes, entre 5 y 6 de la mañana.\n' +
         'La corre la cuenta que acaba de instalarla.';
}

/** Para saber si de verdad quedó, sin adivinar. */
function estadoCargaMensual() {
  var ya = ScriptApp.getProjectTriggers().filter(function (t) {
    return t.getHandlerFunction() === 'prepararElMes';
  });
  var txt = ya.length ? 'Programada (' + ya.length + ').'
                      : 'NO está programada. Corre programarCargaMensual().';
  Logger.log(txt);
  return txt;
}

/* ===========================================================================
   DIAGNOSTICO DEL CALENDARIO

   «A Helen le cargó y a los demas no» tiene tres causas posibles y ninguna se
   ve desde la hoja: que esa columna de mes este vacia para ellos, que el
   correo del responsable no coincida con el del archivo, o que el impuesto o
   la periodicidad no se reconozcan. Esto las cuenta todas.
   =========================================================================== */

function diagnosticarCalendario() {
  var hc = libro().getSheetByName(HOJA.CALENDARIO);
  if (!hc || hc.getLastRow() < 2) return 'CALENDARIO está vacío.';

  var todo = hc.getRange(1, 1, hc.getLastRow(), hc.getLastColumn()).getValues();
  var cab = todo[0].map(function (c) { return String(c).trim(); });
  var ix = {};
  cab.forEach(function (c, i) { if (c && !(c in ix)) ix[c] = i; });

  // las columnas que son meses
  var meses = [];
  cab.forEach(function (c, i) {
    var p = mesDeColumna(todo[0][i]);
    if (p) meses.push({ col: i, et: c, anio: p.anio, mes: p.mes });
  });

  var declarados = {};
  profesionales().forEach(function (p) {
    declarados[String(p.correo).toLowerCase()] = p.hoja;
  });

  var porResp = {}, sinDueno = {}, sinImpuesto = {}, sinPeriodicidad = {};
  var total = 0;

  for (var f = 1; f < todo.length; f++) {
    var fila = todo[f];
    var resp = String(fila[ix.responsable] || '').trim().toLowerCase();
    if (!resp && !String(fila[ix.municipio] || '').trim()) continue;
    total++;

    if (!declarados[resp]) {
      sinDueno[resp || '(vacío)'] = (sinDueno[resp || '(vacío)'] || 0) + 1;
    }
    if (!normImpuesto(fila[ix.impuesto])) {
      sinImpuesto[String(fila[ix.impuesto])] = true;
    }
    if (!normPeriodicidad(fila[ix.periodicidad])) {
      sinPeriodicidad[String(fila[ix.periodicidad])] = true;
    }

    if (!porResp[resp]) porResp[resp] = { filas: 0, meses: {} };
    porResp[resp].filas++;
    meses.forEach(function (m) {
      if (normFecha(fila[m.col])) {
        porResp[resp].meses[m.et] = (porResp[resp].meses[m.et] || 0) + 1;
      }
    });
  }

  var l = ['CALENDARIO: ' + total + ' filas.', '',
           'Columnas de mes que reconozco: ' +
           (meses.length ? meses.map(function (m) { return m.et; }).join(', ')
                         : 'NINGUNA — revisa los encabezados'), ''];

  Object.keys(porResp).sort().forEach(function (r) {
    var p = porResp[r];
    l.push((declarados[r] ? '→ ' + declarados[r] : '   SIN HOJA') + '   ' +
           (r || '(sin responsable)') + '   ' + p.filas + ' filas');
    var conFecha = meses.map(function (m) {
      return m.et + ': ' + (p.meses[m.et] || 0);
    });
    l.push('      con fecha → ' + conFecha.join('  ·  '));
  });

  if (Object.keys(sinDueno).length) {
    l.push('', 'Correos que NO corresponden a ningún profesional declarado:');
    Object.keys(sinDueno).sort().forEach(function (k) {
      l.push('   ' + sinDueno[k] + '  ' + k);
    });
    l.push('   (compáralos con los de yasneidy.js, jesus.js y helen.js)');
  }
  var ri = Object.keys(sinImpuesto);
  if (ri.length) l.push('', 'Impuestos que no reconozco: ' + ri.join(', '));
  var rp = Object.keys(sinPeriodicidad);
  if (rp.length) l.push('', 'Periodicidades que no reconozco: ' + rp.join(', '));

  var txt = l.join('\n');
  Logger.log(txt);
  return txt;
}
