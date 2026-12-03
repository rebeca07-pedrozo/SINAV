/**
 * Monta pagina.html fuera de Apps Script, para poder verla.
 *
 *   node tools/mock.mjs            -> .taste-skill/mock-v32/index.html
 *
 * Toma el pagina.html DE VERDAD y le inyecta un google.script.run de mentiras
 * con datos de muestra. Importa que sea el archivo real y no una copia: un
 * mock escrito aparte se desincroniza de la pantalla que se entrega, y
 * entonces se revisa un diseno que nadie va a usar.
 *
 * Los datos son municipios y vencimientos creibles, y los totales salen
 * sumando las filas, no inventados: una cifra que no cuadra con su tabla se
 * nota y estropea la revision del diseno.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const origen = join(raiz, 'V3.0.0', 'pagina.html');
const destino = join(raiz, '.taste-skill', 'mock-v32');

const DATOS = `
/* ===== google.script.run de mentiras. Solo existe en el mock. ============ */
(function () {
  const MUNICIPIOS = [
    ['05001', 'Medellín', 'ICA', 'MENSUAL', '2026-11', '2026-12-15', 4],
    ['05266', 'Envigado', 'ICA', 'MENSUAL', '2026-11', '2026-12-18', 7],
    ['05360', 'Itagüí', 'RETEICA', 'BIMESTRAL', '2026-B6', '2026-12-19', 8],
    ['11001', 'Bogotá D.C.', 'ICA', 'BIMESTRAL', '2026-B6', '2026-12-19', 8],
    ['76001', 'Cali', 'ICA', 'MENSUAL', '2026-11', '2026-12-11', 0],
    ['08001', 'Barranquilla', 'RETEICA', 'MENSUAL', '2026-11', '2026-12-10', -1],
    ['13001', 'Cartagena', 'ICA', 'MENSUAL', '2026-11', '2026-12-05', -6],
    ['68001', 'Bucaramanga', 'AUTORRETEICA', 'MENSUAL', '2026-11', '2026-12-22', 11],
    ['66001', 'Pereira', 'ICA', 'MENSUAL', '2026-11', '2026-12-23', 12],
    ['17001', 'Manizales', 'ICA', 'MENSUAL', '2026-11', '2026-12-26', 15],
    ['52001', 'Pasto', 'EXOGENA', 'ANUAL', '2026', '2027-03-31', 110],
    ['54001', 'Cúcuta', 'ICA', 'MENSUAL', '2026-11', '2026-12-29', 18]
  ];

  const ESTADOS = ['LISTA', 'LISTA', 'ENVIADA', 'PENDIENTE', 'LISTA', 'DEVUELTA',
                   'ENVIADA', 'PENDIENTE', 'RESPONDIDA', 'LISTA', 'PENDIENTE',
                   'APROBADA'];
  const VALORES = [12480600, 3920450, 1845000, null, 0, 2150000,
                   5602300, null, 4180900, 960400, 0, 7325100];

  // El medio de pago, que ahora se lee en la lista de Enviar
  const PAGOS = ['PSE', 'EN OFICINA', 'PSE', 'EN OFICINA', 'PSE',
                 'CHEQUE DE GERENCIA', 'EN OFICINA', 'PSE', 'EN OFICINA',
                 'PSE', 'EN OFICINA', 'CHEQUE DE GERENCIA'];

  const filas = MUNICIPIOS.map((m, i) => {
    const [dane, municipio, impuesto, periodicidad, periodo, vence, dias] = m;
    const estado = ESTADOS[i];
    const valor = VALORES[i];
    const soportes = estado === 'PENDIENTE' ? 0 : (i === 2 ? 2 : 1);
    const enviado = ['ENVIADA', 'RESPONDIDA', 'APROBADA'].includes(estado);
    const respondio = ['RESPONDIDA', 'APROBADA'].includes(estado);
    const falta = [];
    if (valor === null) falta.push('valor liquidado');
    if (i === 3 || i === 7) falta.push('sticker de correspondencia');
    return {
      id: dane + '|' + impuesto + '|' + periodo,
      cod_dane: dane, municipio, impuesto, periodicidad, periodo,
      vencimiento: vence, dias,
      cod_oficina: ['1420', '1433', '1447', '1001', '2310', '2455',
                    '2501', '3120', '3344', '3410', '4120', '4208'][i],
      nit: '890903938-8',
      forma_pago: PAGOS[i],
      ceros: valor === 0,
      valor, estado, soportes,
      soporte_revisado: estado === 'LISTA' && i !== 4,
      enviable: estado === 'LISTA' && !falta.length,
      motivo: estado === 'PENDIENTE' ? 'pendiente cargar el soporte'
            : estado === 'DEVUELTA' ? 'el valor no corresponde al soporte' : '',
      falta,
      pide_correo: i === 10,
      tiene_envio: enviado,
      tiene_sellado: i === 11,
      sellados: i === 11 ? 1 : 0,
      fecha_envio: enviado ? '2026-11-27 09:14' : '',
      fecha_respuesta: respondio ? '2026-11-28 15:42' : '',
      nota: estado === 'DEVUELTA' ? 'El valor no corresponde al soporte adjunto' : '',
      cubriendo: i === 8 ? 'Helen Restrepo' : '',
      cubriendo_hasta: i === 8 ? '2026-12-15' : ''
    };
  });

  const cuenta = (p) => filas.filter(p).length;
  const abierta = (o) => o.estado !== 'APROBADA';
  const metricas = (lista) => ({
    total: lista.length,
    pendiente: lista.filter((o) => o.estado === 'PENDIENTE').length,
    lista: lista.filter((o) => o.estado === 'LISTA').length,
    enviada: lista.filter((o) => o.estado === 'ENVIADA').length,
    respondida: lista.filter((o) => o.estado === 'RESPONDIDA').length,
    aprobada: lista.filter((o) => o.estado === 'APROBADA').length,
    devuelta: lista.filter((o) => o.estado === 'DEVUELTA').length,
    vencidas: lista.filter((o) => abierta(o) && o.dias < 0).length,
    vencen_7: lista.filter((o) => abierta(o) && o.dias >= 0 && o.dias <= 7).length,
    sin_soporte: lista.filter((o) => abierta(o) && !o.soportes).length,
    faltan_datos: lista.filter((o) => abierta(o) && o.falta.length).length,
    sin_valor: lista.filter((o) => abierta(o) && o.valor === null).length,
    valor_total: lista.reduce((t, o) => t + (o.valor || 0), 0),
    respondidas_sin_sellado: lista.filter((o) => o.fecha_respuesta && !o.tiene_sellado).length,
    con_sellado: lista.filter((o) => o.tiene_sellado).length
  });

  const conteos = {
    todas: filas.length,
    sin_soporte: cuenta((o) => !o.soportes),
    listas: cuenta((o) => o.enviable),
    enviadas: cuenta((o) => o.estado === 'ENVIADA'),
    respondidas: cuenta((o) => o.estado === 'RESPONDIDA'),
    vencidas: cuenta((o) => abierta(o) && o.dias < 0),
    faltan_datos: cuenta((o) => o.falta.length)
  };

  const GENTE = [
    { correo: 'yasneidy.alvarez@davivienda.com', nombre: 'Yasneidy Álvarez', hoja: 'YASNEIDY' },
    { correo: 'jesus.monsalve@davivienda.com', nombre: 'Jesús Monsalve', hoja: 'JESUS' },
    { correo: 'helen.restrepo@davivienda.com', nombre: 'Helen Restrepo', hoja: 'HELEN' }
  ];

  const AUSENCIAS = [
    {
      id: 'AUS-20261129-084512', correo_ausente: GENTE[2].correo,
      nombre_ausente: 'Helen Restrepo', correo_backup: GENTE[1].correo,
      nombre_backup: 'Jesús Monsalve',
      desde_texto: '2026-12-01', hasta_texto: '2026-12-15',
      estado: 'ABIERTA', dias_calendario: 15, dias_habiles: 11,
      vigente: true, futura: false,
      registrada_por: 'rebeca.pedrozo@davivienda.com',
      registrada_el: '2026-11-29 08:45', cerrada_el: '',
      nota: 'Vacaciones de fin de año'
    },
    {
      id: 'AUS-20261002-113000', correo_ausente: GENTE[0].correo,
      nombre_ausente: 'Yasneidy Álvarez', correo_backup: GENTE[2].correo,
      nombre_backup: 'Helen Restrepo',
      desde_texto: '2026-10-05', hasta_texto: '2026-10-16',
      estado: 'CERRADA', dias_calendario: 12, dias_habiles: 10,
      vigente: false, futura: false,
      registrada_por: 'rebeca.pedrozo@davivienda.com',
      registrada_el: '2026-10-02 11:30', cerrada_el: '2026-10-19 07:58',
      nota: 'Incapacidad médica'
    }
  ];

  // Reparte las filas entre los tres, para que el tablero no muestre lo mismo
  const reparto = [[0, 1, 4, 9], [2, 3, 5, 6, 11], [7, 8, 10]];

  const API = {
    apiInicio: () => ({
      yo: {
        correo: 'rebeca.pedrozo@davivienda.com', nombre: 'Rebeca Pedrozo',
        perfil: 'PROFESIONAL-III', supervisa: true,
        gestiona_ausencias: true, aprueba: true
      },
      cubriendo: [],
      modo: 'PRUEBA',
      filas, conteos,
      cuota: { usada: 86, tope: 1400 },
      logo: '',
      // quien supervisa recibe el tablero ya hecho, sin segunda llamada
      tablero: API.apiTablero(),
      generado: '2026-11-29 21:40'
    }),
    apiLista: () => ({ filas, conteos, cuota: { usada: 86, tope: 1400 },
                       generado: '2026-11-29 21:40' }),
    apiTablero: () => ({
      total: metricas(filas),
      personas: GENTE.map((p, i) => ({
        hoja: p.hoja, correo: p.correo, nombre: p.nombre,
        metricas: metricas(reparto[i].map((k) => filas[k]))
      })),
      ausencias: AUSENCIAS.filter((a) => a.estado === 'ABIERTA'),
      modo: 'PRUEBA', generado: '2026-11-29 21:40'
    }),
    apiValoresParaRevisar: (filtro) => ({
      filas: filas
        .filter((o) => o.estado !== 'APROBADA')
        .filter((o) => filtro === 'sin_valor' ? !o.valor
                     : filtro === 'con_valor' ? !!o.valor : true)
        .map((o, i) => Object.assign({}, o, {
          de: GENTE[i % 3].nombre, de_hoja: GENTE[i % 3].hoja
        })),
      generado: '2026-11-29 21:40'
    }),
    apiAusencias: () => ({
      ausencias: AUSENCIAS,
      profesionales: GENTE,
      generado: '2026-11-29 21:40'
    }),
    apiAlertas: () => {
      const abiertas = filas.filter(abierta);
      const tramo = (id, et, nivel, detalle, p) => ({
        id, et, nivel, detalle, filas: abiertas.filter(p)
      });
      return {
        tramos: [
          tramo('vencidas', 'Vencidas', 'vencido',
                'El vencimiento ya pasó.', (o) => o.dias < 0),
          tramo('hoy', 'Vencen hoy', 'vencido', '', (o) => o.dias === 0),
          tramo('semana', 'Próximos 7 días', 'porvencer', '',
                (o) => o.dias > 0 && o.dias <= 7),
          tramo('despues', 'Más adelante', 'neutro', '', (o) => o.dias > 7)
        ].filter((t) => t.filas.length),
        total: abiertas.length, cortes: [7, 4, 2, 0], generado: '2026-11-29 21:40'
      };
    },
    apiPlanCarga: (nombres) => ({
      plan: (nombres || []).map((n) => ({
        archivo: n, leido: { dane: '05001', impuesto: 'ICA', periodo: '2026-11' },
        id: filas[0].id, estado: 'emparejado', motivo: '',
        opciones: [{ id: filas[0].id, et: 'Medellín · ICA · 2026-11', soportes: 1 }]
      })),
      candidatas: filas.length
    }),
    apiSoportesParaRevisar: (ids) => ({
      soportes: (ids || []).map((id) => {
        const o = filas.find((f) => f.id === id) || filas[0];
        return {
          id: o.id, soporte_id: 'SOP-' + o.cod_dane, municipio: o.municipio,
          impuesto: o.impuesto, periodo: o.periodo, vencimiento: o.vencimiento,
          cod_oficina: o.cod_oficina, valor_texto: '$' + (o.valor || 0).toLocaleString('es-CO'),
          nit: o.nit, consecutivo: '9413-' + o.cod_dane + '-11-001',
          adhesivo: '4471' + o.cod_dane.slice(-2), forma_pago: o.forma_pago,
          ceros: o.ceros,
          destinatarios: 'director' + o.cod_oficina + '@davivienda.com',
          copias_cuantas: 2, nombre: o.cod_dane + ' ' + o.impuesto + ' ' + o.periodo + '.pdf',
          peso_kb: 248, vista: '', revisado: false
        };
      })
    }),
    apiGuardarValor: () => ({ ok: true }),
    apiGuardarCorreo: () => ({ ok: true }),
    apiSubirSoporte: () => ({ ok: true }),
    apiMarcarSoporte: () => ({ quedan: 1 }),
    apiEnviar: () => ({ enviadas: ['x'], rechazadas: [], modo: 'PRUEBA' }),
    apiRevisarRespuestas: () => ({ con_respuesta: 2, con_sellado: 1, pendientes: 0,
                                   errores: [] }),
    apiEnlaceSellado: () => 'about:blank',
    // Un logo de verdad, para que el camino que lo pide quede probado. Sin
    // esto la llamada fallaba, el .catch se la tragaba, y el mock daba por
    // bueno un camino que en produccion revienta.
    apiLogo: () => 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB'
      + 'CAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    apiGuardarAusencia: () => ({ id: 'AUS-nueva', cubiertas: 4,
                                 dias_calendario: 15, dias_habiles: 11 }),
    apiCerrarAusencia: () => ({ id: 'AUS-cerrada' }),
    apiDevolver: () => ({ ok: true }),
    apiAprobar: () => ({ ok: true })
  };

  // withSuccessHandler().withFailureHandler()[fn]() devuelve un objeto nuevo
  // en cada paso: con uno compartido, dos llamadas a la vez se pisan los
  // manejadores y la segunda respuesta llega a la primera pantalla.
  function run(ok, mal) {
    const self = {
      withSuccessHandler: (f) => run(f, mal),
      withFailureHandler: (f) => run(ok, f)
    };
    for (const nombre of Object.keys(API)) {
      self[nombre] = (...args) => setTimeout(() => {
        try { ok(API[nombre](...args)); }
        catch (e) { (mal || console.error)(e); }
      }, 60);
    }
    return self;
  }

  window.google = { script: { run: run(() => {}, () => {}) } };
})();
`;

let html = readFileSync(origen, 'utf8');

// el stub va justo antes del bloque de la aplicacion, que abre comprobando
// que React y htm esten; asi ya existe cuando la pantalla pide los datos
const ancla = '<script>\n/* Lo primero de todo:';
if (!html.includes(ancla)) {
  console.error('No encuentro donde inyectar el stub en pagina.html.');
  process.exit(1);
}
// El reemplazo va como FUNCION, no como cadena. En una cadena de reemplazo
// $$, $&, $` y $' son patrones de String.replace, y el stub lleva un
// `'$' + valor` para dar formato al dinero: ese $' se comia medio archivo y
// dejaba el stub roto sin avisar de nada. Lo descubrio mirar la pantalla, no
// las comprobaciones, que pasaban todas.
html = html.replace(ancla, () => '<script>' + DATOS + '</' + 'script>\n\n' + ancla);

mkdirSync(destino, { recursive: true });

// Una pagina por pestana. El inspector mide lo que se le abre, y mirar solo
// el tablero deja sin revisar las cinco pantallas donde esta el trabajo.
const VISTAS = ['tablero', 'valores', 'enviar', 'carga', 'respuestas',
                'alertas', 'vacaciones'];
const arranque = "inicio && inicio.yo && inicio.yo.supervisa ? 'tablero' : 'enviar'";
if (!html.includes(arranque)) {
  console.error('No encuentro la vista inicial en pagina.html.');
  process.exit(1);
}

for (const vista of VISTAS) {
  const nombre = vista === 'tablero' ? 'index.html' : vista + '.html';
  writeFileSync(join(destino, nombre),
    html.replace(arranque, () => JSON.stringify(vista)));
  console.log('  ' + join(destino, nombre));
}
console.log('\nEs pagina.html con datos de muestra, una pagina por pestana.');
