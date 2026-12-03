/**
 * Las declaraciones EN CEROS, probadas de verdad.
 *
 *   npm test   (o: node tools/ceros.mjs)
 *
 * Carga normalizar.js y codigo.js tal como los carga Apps Script y les cambia
 * config() y datosDe() por dos de mentiras, que es lo unico que toca las
 * hojas. Lo demas es el codigo real: a quien le llega, quien va en copia, que
 * dice el asunto y que dice el cuerpo.
 *
 * Esto es lo que no se puede comprobar leyendo: que un cero NO se confunda con
 * una casilla vacia, y que el correo de una declaracion en ceros no se le
 * mande a tesoreria.
 */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const V3 = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'V3.0.0') + '/';
const src = ['normalizar.js', 'codigo.js'].map((f) => readFileSync(V3 + f, 'utf8')).join('\n');

const CONF = { copias_fijas: 'tesoreria@davivienda.com, grp@davivienda.com',
               copias_ceros: 'elizabeth@davivienda.com',
               dominio_oficinas: 'davivienda.com', egreso: '25',
               nombre_remitente: 'Impuestos Davivienda', codigo_departamento: '9413' };
const CODIGOS = {
  '05001|ICA': { cod_oficina: '1689', correos: 'director1689@davivienda.com, caja1689@davivienda.com, tesoreria1689@davivienda.com', correos_ceros: '', forma_pago: 'PSE' },
  '76001|ICA': { cod_oficina: '', correos: 'alcaldia@cali.gov.co', correos_ceros: '', forma_pago: 'EN OFICINA' },
  '13001|ICA': { cod_oficina: '', correos: 'oficina@davivienda.com', correos_ceros: 'director.x@davivienda.com, subdirector.x@davivienda.com', forma_pago: 'PSE' }
};

const run = new Function(src + `
  config = function (k) { return ARRIBA.CONF[k] || ''; };
  datosDe = function (dane, imp) {
    return ARRIBA.CODIGOS[dane + '|' + imp] ||
           { cod_oficina: '', municipio: '', correos: '', correos_ceros: '', forma_pago: '' };
  };
  blobDelLogo = function () { return null; };
  return { enCeros, destinatariosDe, copiasDe, faltaParaElCorreo, puedeEnviar,
           asuntoOficina, cuerpoTextoOficina, datosDelCorreo, pesos };
`.replace(/ARRIBA/g, 'globalThis.__A'));
globalThis.__A = { CONF, CODIGOS };
const S = run();

let mal = 0;
const ok = (q, a, b) => {
  const bien = JSON.stringify(a) === JSON.stringify(b);
  if (!bien) mal++;
  console.log((bien ? '  ok   ' : '  MAL  ') + q + (bien ? '' : `\n         esperaba ${JSON.stringify(b)}\n         y dio    ${JSON.stringify(a)}`));
};

const base = { cod_dane: '05001', impuesto: 'ICA', municipio: 'MEDELLIN',
  periodicidad: 'MENSUAL', periodo: '2026-11', vencimiento: '2026-12-15',
  nit: '890903938-8', cod_oficina: '1689', consecutivo: '9413-05001-11-001',
  adhesivo: '447101', estado: 'LISTA', soporte_id: 'SOP1',
  correos: CODIGOS['05001|ICA'].correos, forma_pago: 'PSE' };

const conValor = Object.assign({}, base, { valor: 1773000 });
const enCero   = Object.assign({}, base, { valor: 0 });
const vacio    = Object.assign({}, base, { valor: '' });

console.log('\nQue cuenta como ceros');
ok('valor 1.773.000 no es ceros', S.enCeros(conValor), false);
ok('valor 0 es ceros', S.enCeros(enCero), true);
ok('valor vacio NO es ceros', S.enCeros(vacio), false);
ok("valor '0' escrito a mano es ceros", S.enCeros(Object.assign({}, base, { valor: '0' })), true);
ok("valor '$0' es ceros", S.enCeros(Object.assign({}, base, { valor: '$0' })), true);

console.log('\nLo que falta');
ok('con valor no falta nada', S.faltaParaElCorreo(conValor), []);
ok('en ceros no falta nada (antes bloqueaba)', S.faltaParaElCorreo(enCero), []);
ok('vacio sigue faltando el valor', S.faltaParaElCorreo(vacio), ['valor liquidado']);

console.log('\nA quien le llega');
ok('con valor: lo de CODIGOSYCORREOS, toda la oficina',
   S.destinatariosDe(conValor), 'director1689@davivienda.com,caja1689@davivienda.com,tesoreria1689@davivienda.com');
ok('en ceros: SOLO director y subdirector',
   S.destinatariosDe(enCero), 'director1689@davivienda.com,subdirector1689@davivienda.com');
ok('en ceros sin dependencia y sin correos_ceros: no hay destino',
   S.destinatariosDe(Object.assign({}, base, { valor: 0, cod_dane: '76001', cod_oficina: '', correos: 'alcaldia@cali.gov.co' })), '');
ok('en ceros sin dependencia pero con correos_ceros escritos: esos',
   S.destinatariosDe(Object.assign({}, base, { valor: 0, cod_dane: '13001', cod_oficina: '', correos: 'oficina@davivienda.com' })),
   'director.x@davivienda.com,subdirector.x@davivienda.com');
ok('con valor y sin dependencia: la columna correos, como siempre',
   S.destinatariosDe(Object.assign({}, base, { valor: 500, cod_dane: '76001', cod_oficina: '', correos: 'alcaldia@cali.gov.co' })), 'alcaldia@cali.gov.co');

console.log('\nQuien va en copia');
ok('con valor: copias_fijas', S.copiasDe(conValor), 'tesoreria@davivienda.com,grp@davivienda.com');
ok('en ceros: solo copias_ceros', S.copiasDe(enCero), 'elizabeth@davivienda.com');
ok('vacio: copias_fijas', S.copiasDe(vacio), 'tesoreria@davivienda.com,grp@davivienda.com');

console.log('\nSe puede enviar');
ok('con valor', S.puedeEnviar(conValor).ok, true);
ok('en ceros, con dependencia', S.puedeEnviar(enCero).ok, true);
ok('en ceros, sin dependencia: no, y lo dice',
   S.puedeEnviar(Object.assign({}, base, { valor: 0, cod_dane: '76001', cod_oficina: '' })).motivo,
   'en ceros: falta el correo del director y el subdirector de la oficina');

console.log('\nEl asunto');
ok('con valor lleva EGRESO y consecutivo',
   S.asuntoOficina(conValor).replace(/ \[.*/, ''),
   '1689 -Declaración de ICA MEDELLIN - MENSUAL - $1.773.000 - EGRESO 25 No - 9413-05001-11-001');
ok('en ceros no lleva ni EGRESO ni consecutivo',
   S.asuntoOficina(enCero).replace(/ \[.*/, ''),
   '1689 -Declaración de ICA MEDELLIN - MENSUAL - $0');

console.log('\nEl cuerpo');
const tCeros = S.cuerpoTextoOficina(enCero, 'PRODUCCION');
const tValor = S.cuerpoTextoOficina(conValor, 'PRODUCCION');
ok('en ceros NO dice "en ceros"', /en ceros/i.test(tCeros), false);
ok('en ceros dice el valor, $0', tCeros.includes('por el valor de $0'), true);
ok('en ceros dice que no hay afectacion contable', tCeros.includes('no genera afectación contable'), true);
ok('en ceros NO manda elaborar egreso', /elaborando egreso/.test(tCeros), false);
ok('en ceros NO menciona consecutivo de giro', /consecutivo de giro asignado/.test(tCeros), false);
ok('en ceros sigue pidiendo el sellado sobre el mismo correo', tCeros.includes('SOBRE ESTE MISMO CORREO'), true);
ok('en ceros conserva la fecha de vencimiento', tCeros.includes('Fecha de vencimiento el 15 de diciembre de 2026.'), true);
ok('con valor sigue mandando elaborar egreso 25', tValor.includes('elaborando egreso 25'), true);
ok('con valor sigue citando el consecutivo', tValor.includes('No 9413-05001-11-001'), true);
ok('la forma de pago llega al correo', S.datosDelCorreo(enCero, 'PRODUCCION').forma_pago, 'PSE');
ok('en ceros el consecutivo va vacio en la ficha', S.datosDelCorreo(enCero, 'PRODUCCION').consecutivo, '');

console.log('\n--- texto que recibe la oficina en ceros ---\n');
console.log(tCeros);
console.log('\n' + (mal ? mal + ' MAL' : 'Todo bien'));
process.exit(mal ? 1 : 0);
