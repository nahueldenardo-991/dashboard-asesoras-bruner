import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const dataSource = fs.readFileSync(new URL("../course-library-data.js", import.meta.url), "utf8");
const context = { window: {} };
vm.runInNewContext(dataSource, context);

const courses = context.window.BRUNER_COURSE_LIBRARY;
assert.equal(courses.length, 24, "La biblioteca debe incluir los 24 cursos públicos.");
assert.equal(new Set(courses.map((course) => course.id)).size, 24, "Cada curso debe tener un id único.");
assert.ok(courses.every((course) => course.nombre && course.desc && course.duracion), "Cada curso debe tener nombre, descripción y duración.");
assert.ok(courses.every((course) => /^https:\/\//.test(course.imagen)), "Cada curso debe tener una imagen pública segura.");
assert.ok(courses.every((course) => Array.isArray(course.aliases) && course.aliases.length), "Cada curso debe poder vincularse con Cursos Disponibles.");

for (const id of [
  "openMyMaterials", "openAdminMaterials", "materialsPage", "materialsSearch", "materialsCategory",
  "materialsList", "refreshMaterials", "backFromMaterials",
]) {
  assert.ok(html.includes(`id="${id}"`), `Falta el control ${id}.`);
}

for (const behavior of [
  "function openMaterials", "function renderMaterials", "function materialSpeech",
  "function materialWhatsapp", "function materialPriceCopy", "function copyMaterial",
]) {
  assert.ok(html.includes(behavior), `Falta ${behavior}.`);
}

console.log("Biblioteca comercial OK: 24 cursos, imágenes, filtros y copys disponibles.");
