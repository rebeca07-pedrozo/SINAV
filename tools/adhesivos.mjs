/**
 * Los encabezados de ADHESIVOS, probados de verdad.
 *
 *   npm test   (o: node tools/adhesivos.mjs)
 *
 * El mes se busca por el encabezado, y eso era un indexOf pelado sobre el
 * nombre corto. PERIODICIDAD lleva DIC en la mitad y forma_pago lleva AGO:
 * dos columnas de este mismo proyecto. En diciembre SINAV tomaba PERIODICIDAD
 * por la columna del mes, no sacaba ni un sticker, y el informe decia que
 * correspondencia no los habia mandado.
 *
 * Por eso estas comprobaciones existen: son encabezados de verdad, los de la
 * hoja que lo destapo.
 */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const V3 = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'V3.0.0') + '/';
const src = ['normalizar.js', 'cargaMes.js'].map((f) => readFileSync(V3 + f, 'utf8')).join('\n');
const { mesDeEncabezado, mesQueToca, periodoDe, indicesCalendario, normImpuesto,
        normPeriodicidad } = new Function(src +
  '; return { mesDeEncabezado, mesQueToca, periodoDe, indicesCalendario, normImpuesto, normPeriodicidad };')();

let mal = 0;
const ok = (q, a, b) => {
  const bien = JSON.stringify(a) === JSON.stringify(b);
  if (!bien) mal++;
  console.log((bien ? '  ok   ' : '  MAL  ') + q +
    (bien ? '' : `\n         esperaba ${JSON.stringify(b)} y dio ${JSON.stringify(a)}`));
};
const mes = (c) => { const r = mesDeEncabezado(c); return r ? r.mes : null; };

console.log('\nLas columnas del proyecto NO son meses');
ok('PERIODICIDAD no es diciembre (perio-DIC-idad)', mes('PERIODICIDAD'), null);
ok('forma_pago no es agosto (p-AGO)', mes('forma_pago'), null);
ok('obligacion no es un mes', mes('obligacion'), null);
ok('MUNICIPIO no es un mes', mes('MUNICIPIO'), null);
ok('cod_oficina no es un mes', mes('cod_oficina'), null);
ok('consecutivo no es un mes', mes('consecutivo'), null);
ok('responsable no es un mes', mes('responsable'), null);
ok('vencimiento no es un mes', mes('vencimiento'), null);
ok('GENERAL no es enero (g-ENE-ral)', mes('GENERAL'), null);

console.log('\nLas de correspondencia SI lo son');
ok('OCT - NUM es octubre', mes('OCT - NUM'), 10);
ok('NOV - NUM es noviembre', mes('NOV - NUM'), 11);
ok('DIC - NUM es diciembre', mes('DIC - NUM'), 12);
ok('DICIEMBRE es diciembre', mes('DICIEMBRE'), 12);
ok('STICKER DICIEMBRE es diciembre', mes('STICKER DICIEMBRE'), 12);
ok('AGOSTO es agosto', mes('AGOSTO'), 8);
ok('2026-12 es diciembre', mesDeEncabezado('2026-12'), { anio: 2026, mes: 12 });
ok('DIC-2026 es diciembre de 2026', mesDeEncabezado('DIC-2026'), { anio: 2026, mes: 12 });
ok('DICIEMBRE 2026 lleva el ano', mesDeEncabezado('DICIEMBRE 2026'), { anio: 2026, mes: 12 });
ok('una fecha de verdad', mesDeEncabezado(new Date(2026, 11, 1)), { anio: 2026, mes: 12 });
ok('DIC - NUM no trae ano', mesDeEncabezado('DIC - NUM'), { anio: null, mes: 12 });
ok('con acento: DICIÉMBRE', mes('DICIÉMBRE'), 12);

console.log('\nLa hoja de Rebeca, tal como esta hoy');
const HOJA = ['obligacion', 'PERIODICIDAD', 'MUNICIPIO', 'cod_oficina', 'OCT - NUM', 'NOV - NUM'];
const cual = (m) => { const i = HOJA.findIndex((c) => (mesDeEncabezado(c) || {}).mes === m); return i < 0 ? null : HOJA[i]; };
ok('diciembre: NO hay columna (antes daba PERIODICIDAD)', cual(12), null);
ok('noviembre: NOV - NUM', cual(11), 'NOV - NUM');
ok('octubre: OCT - NUM', cual(10), 'OCT - NUM');
ok('agosto: NO hay columna', cual(8), null);

console.log('\nEl periodo que toca: SE DECLARA MES VENCIDO');
{
  // mesQueToca() mira el reloj, asi que lo que se comprueba es la REGLA: el
  // periodo de trabajo es el mes ANTERIOR al de hoy. Antes era el corriente,
  // y en diciembre cargaba el periodo de diciembre, que vence en enero.
  const hoy = new Date();
  const e = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1);
  const t = mesQueToca();
  ok('es el mes anterior al de hoy', t, { anio: e.getFullYear(), mes: e.getMonth() + 1 });
  ok('NO es el mes corriente',
     t.mes === hoy.getMonth() + 1 && t.anio === hoy.getFullYear(), false);
  const enero = new Date(2027, -1, 1);
  ok('en enero se va al diciembre del ano pasado',
     { anio: enero.getFullYear(), mes: enero.getMonth() + 1 }, { anio: 2026, mes: 12 });
}

console.log('\nEl periodo, segun la periodicidad');
ok('MENSUAL de noviembre', periodoDe(2026, 11, 'MENSUAL'), '2026-11');
ok('BIMESTRAL de noviembre es B6', periodoDe(2026, 11, 'BIMESTRAL'), '2026-B6');
ok('ANUAL', periodoDe(2026, 11, 'ANUAL'), '2026');

console.log('\nCALENDARIO con los encabezados que manda el otro equipo');
{
  // Esta es la fila 1 tal como la pegan ellos. Antes se exigian los nombres
  // en minusculas y exactos, y con 'Municipio' la carga se caia entera.
  const CAB = ['NIT', 'Código Dane', 'Departamento', 'Municipio', 'Impuesto',
    'Descuento pronto pago', 'Estado', 'Comentario', 'Periodicidad',
    'Resolución calendario tributario', 'Empresa', 'Noviembre', 'Diciembre',
    'Responsable'];
  const ix = indicesCalendario(CAB);
  ok('NIT', CAB[ix.nit], 'NIT');
  ok('Código Dane, con tilde y espacio', CAB[ix.cod_dane], 'Código Dane');
  ok('Municipio, con mayuscula', CAB[ix.municipio], 'Municipio');
  ok('Impuesto', CAB[ix.impuesto], 'Impuesto');
  ok('Periodicidad', CAB[ix.periodicidad], 'Periodicidad');
  ok('Responsable', CAB[ix.responsable], 'Responsable');
  ok('no falta ninguna obligatoria',
     ['municipio', 'cod_dane', 'impuesto', 'periodicidad', 'responsable']
       .filter((c) => !(c in ix)), []);
  ok('Departamento no se lee', 'Departamento' in ix, false);
  ok('Noviembre es el mes 11, sin ano', mesDeEncabezado('Noviembre'), { anio: null, mes: 11 });
  ok('Diciembre es el mes 12', (mesDeEncabezado('Diciembre') || {}).mes, 12);
  ok('Periodicidad NO es un mes', mesDeEncabezado('Periodicidad'), null);
  ok('Descuento pronto pago NO es agosto', mesDeEncabezado('Descuento pronto pago'), null);
  ok('Resolución calendario tributario NO es un mes',
     mesDeEncabezado('Resolución calendario tributario'), null);
  ok('Departamento NO es un mes', mesDeEncabezado('Departamento'), null);
}

console.log('\nLos impuestos, escritos como los escriben ellos');
[['ica', 'ICA'], ['Ica', 'ICA'], ['Industria y Comercio', 'ICA'],
 ['impuesto de industria y comercio', 'ICA'],
 ['reteica', 'RETEICA'], ['Retención de ICA', 'RETEICA'],
 ['retencion de industria y comercio', 'RETEICA'],
 ['autorreteica', 'AUTORRETEICA'], ['autorretención', 'AUTORRETEICA'],
 ['Autorretención de ICA', 'AUTORRETEICA'],
 ['autorretención de industria y comercio', 'AUTORRETEICA'],
 ['autoretencion', 'AUTORRETEICA'],
 ['exógena', 'EXOGENA'], ['medios magnéticos', 'EXOGENA'],
 ['informacion exogena', 'EXOGENA'],
 ['retefuente', '']
].forEach(([escrito, espera]) => ok(JSON.stringify(escrito), normImpuesto(escrito), espera));

console.log('\nLas periodicidades');
[['mensual', 'MENSUAL'], ['Mensual', 'MENSUAL'], ['bimestral', 'BIMESTRAL'],
 ['bimensual', 'BIMESTRAL'], ['Anual ', 'ANUAL'], ['año', 'ANUAL']
].forEach(([escrito, espera]) => ok(JSON.stringify(escrito), normPeriodicidad(escrito), espera));

console.log('\n' + (mal ? mal + ' MAL' : 'Todo bien'));
process.exit(mal ? 1 : 0);
