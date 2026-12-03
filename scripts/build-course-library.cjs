const fs = require("fs");
const path = require("path");
const vm = require("vm");

const dashboardRoot = path.resolve(__dirname, "..");
const catalogSource = path.resolve(dashboardRoot, "..", "bruner-cursos", "catalogo.js");
const outputPath = path.resolve(dashboardRoot, "course-library-data.js");
const publicBase = "https://nahueldenardo-991.github.io/bruner-cursos/";

const source = fs.readFileSync(catalogSource, "utf8");
const sourceEnd = source.indexOf("const sedesInfo=");
if (sourceEnd < 0) throw new Error("No se encontró el bloque de datos del catálogo.");

const dataOnly = source
  .slice(0, sourceEnd)
  .replace("const cursos=", "cursos=")
  .replace("const categoriasCursos=", "categoriasCursos=")
  .replace("const imagenesCursos=", "imagenesCursos=");
const context = {};
vm.runInNewContext(dataOnly, context, { timeout: 1000 });

const aliases = {
  soldadura: ["Soldadura", "Soldadura integral"],
  muebles: ["Armado de muebles", "Diseño y armado de muebles MDF"],
  cerrajeria: ["Cerrajería", "Cerrajería domiciliaria"],
  electricista: ["Electricidad domiciliaria", "Electricidad domiciliaria inicial"],
  cat3: ["Electricidad Categoría III", "Electricista Habilitado Categoría III", "ERSEP"],
  cnc: ["Programación CNC"],
  "instalacion-aire": ["Instalación de aire acondicionado", "Instalación de aires acondicionados"],
  "reparacion-aire": ["Aire acondicionado", "Reparación de aire acondicionado", "Mantenimiento, reparación e instalación de aires acondicionados"],
  refrigeracion: ["Refrigeración"],
  motos: ["Mecánica de motos"],
  "electricidad-motos": ["Electricidad de motos"],
  "inyeccion-motos": ["Inyección de motos", "Inyección electrónica de motos"],
  plomeria: ["Plomería", "Plomería e instalaciones sanitarias"],
  microbollos: ["Microbollos", "Microbollos · Sacabollos"],
  impresion3d: ["Impresión 3D"],
  molderia: ["Moldería, corte y confección", "Moldería, costura, corte y confección"],
  "lenceria-trajes-bano": ["Lencería y trajes de baño", "Lencería"],
  "fotografia-producto": ["Fotografía de producto para emprendedores", "Fotografía de productos para emprendedores"],
  "fotografia-eventos": ["Fotografía de eventos"],
  "community-manager": ["Community Manager"],
  globologia: ["Taller Globología", "Taller intensivo de Globología", "Globología"],
  "facturacion-medica-online": ["Secretariado y facturación de prestaciones médicas"],
  "facturacion-medica": ["Secretariado y facturación médica"],
  "auxiliar-farmacia": ["Auxiliar de farmacia"],
};

const fields = [
  "id", "cat", "nombre", "icono", "color", "duracion", "semanal", "desc", "destacado",
  "acerca", "aprendes", "practica", "salida", "ideal", "requisito", "sedes", "modalidad",
];
const courses = context.cursos.map((course) => {
  const item = {};
  fields.forEach((field) => {
    if (course[field] !== undefined) item[field] = course[field];
  });
  item.imagen = course.imagen ? publicBase + course.imagen : "";
  item.aliases = aliases[course.id] || [course.nombre];
  return item;
});

const output = [
  "// Archivo generado desde bruner-cursos/catalogo.js. No editar a mano.",
  `window.BRUNER_COURSE_LIBRARY_SOURCE = ${JSON.stringify(publicBase)};`,
  `window.BRUNER_COURSE_LIBRARY = ${JSON.stringify(courses, null, 2)};`,
  "",
].join("\n");

fs.writeFileSync(outputPath, output, "utf8");
console.log(`Biblioteca generada: ${courses.length} cursos.`);
