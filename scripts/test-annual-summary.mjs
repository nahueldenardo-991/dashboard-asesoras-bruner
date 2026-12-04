import fs from 'node:fs';

const html = fs.readFileSync(new URL('../gestion.html', import.meta.url), 'utf8');
const backend = fs.readFileSync(new URL('../netlify/functions/bruner.ts', import.meta.url), 'utf8');

const requiredIds = [
  'monthlyTab',
  'annualTab',
  'monthlyView',
  'annualView',
  'annualYear',
  'annualRefresh',
  'annualPdf',
  'annualTrend',
  'annualCourseBars',
  'annualCourseRows',
  'annualMonthRows',
];

for (const id of requiredIds) {
  if (!html.includes(`id="${id}"`)) throw new Error(`Falta el elemento #${id}`);
}

const requiredFunctions = [
  'configureAnnualYears',
  'aggregateAnnualCourses',
  'renderAnnualTrend',
  'renderAnnualCourses',
  'renderAnnualSummary',
  'loadAnnual',
  'showDashboardView',
  'annualPdfOverview',
  'annualPdfCoursePage',
  'annualPdfBlob',
  'downloadAnnualPdf',
];

for (const name of requiredFunctions) {
  if (!html.includes(`function ${name}(`)) throw new Error(`Falta la función ${name}`);
}

if (!html.includes('Inscripciones discriminadas por curso')) {
  throw new Error('Falta el detalle anual por curso');
}

if (!html.includes("annualMonthLabels=['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic']")) {
  throw new Error('El gráfico anual no contempla los doce meses');
}

if (html.includes("action:'annualDashboard'")) {
  throw new Error('El navegador no debe depender del endpoint anual para cargar el resumen');
}

if (!html.includes('comparisonDashboard(key,true)') || !html.includes('meses cargados')) {
  throw new Error('Falta la carga anual progresiva y silenciosa');
}

if (!backend.includes('action === "annualDashboard"') || !backend.includes('slimAnnualMonth')) {
  throw new Error('Falta el endpoint anual optimizado');
}

if (!html.includes('No se pudo conectar con Bruner. Revisá la conexión y reintentá.')) {
  throw new Error('Falta el mensaje de conexión comprensible');
}

const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
if (!script) throw new Error('No se encontró el script de gestión');
new Function(script);

console.log('OK: resumen anual y sintaxis de gestion.html');
