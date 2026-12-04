import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const dataSource = fs.readFileSync(new URL("../course-library-data.js", import.meta.url), "utf8");
const speechSource = fs.readFileSync(new URL("../course-speech-overrides.js", import.meta.url), "utf8");
const context = { window: {} };
vm.runInNewContext(dataSource, context);
vm.runInNewContext(speechSource, context);

const courses = context.window.BRUNER_COURSE_LIBRARY;
assert.equal(courses.length, 24, "La biblioteca debe incluir los 24 cursos públicos.");
assert.equal(new Set(courses.map((course) => course.id)).size, 24, "Cada curso debe tener un id único.");
assert.ok(courses.every((course) => course.nombre && course.desc && course.duracion), "Cada curso debe tener nombre, descripción y duración.");
assert.ok(courses.every((course) => /^https:\/\//.test(course.imagen)), "Cada curso debe tener una imagen pública segura.");
assert.ok(courses.every((course) => Array.isArray(course.aliases) && course.aliases.length), "Cada curso debe poder vincularse con Cursos Disponibles.");

const speeches = context.window.BRUNER_COURSE_SPEECHES;
assert.equal(Object.keys(speeches).length, 16, "Deben existir 16 speeches contrastados con Keep.");
assert.ok(Object.keys(speeches).every((id) => courses.some((course) => course.id === id)), "Cada speech de Keep debe pertenecer a un curso público.");
assert.ok(Object.values(speeches).every((entry) => entry.source === "Google Keep" && entry.speech.length > 160 && entry.lead.length > 70), "Cada speech de Keep debe estar completo y declarar su fuente.");
assert.ok(Object.values(speeches).every((entry) => !/\$|\/INFO|\/DIA|\/VALOR|\b20\d{2}\b/.test(`${entry.lead} ${entry.speech}`)), "Los speeches no deben fijar precios, comandos ni fechas que puedan quedar desactualizados.");
assert.ok(html.includes("course-speech-overrides.js"), "La biblioteca debe cargar los speeches revisados.");
assert.ok(html.includes("Speech revisado con Keep"), "La interfaz debe identificar los speeches revisados.");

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

console.log("Biblioteca comercial OK: 24 cursos, 16 speeches de Keep, imágenes, filtros y copys disponibles.");
