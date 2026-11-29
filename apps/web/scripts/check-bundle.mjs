// Confere que o build do site não contém nenhum código nem sintoma de bug do catálogo.
// Uso: node scripts/check-bundle.mjs [pasta-do-dist]   (padrão: apps/web/dist)
// O presentationId pode aparecer: é a única coisa do bug que o site conhece, e ele é opaco.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const aqui = dirname(fileURLToPath(import.meta.url));
const dist = process.argv[2] ?? join(aqui, "..", "dist");
const definicoes = join(aqui, "..", "..", "api", "src", "bugs", "definitions");

function arquivos(dir) {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    return statSync(caminho).isDirectory() ? arquivos(caminho) : [caminho];
  });
}

if (!existsSync(dist)) {
  console.error(`check-bundle: pasta do build não encontrada: ${dist}`);
  process.exit(1);
}

const proibidos = new Set();
for (const arquivo of arquivos(definicoes).filter((f) => f.endsWith(".ts"))) {
  const fonte = readFileSync(arquivo, "utf8");
  for (const m of fonte.matchAll(/\bcode:\s*"([A-Z][A-Z0-9_]+)"/g)) proibidos.add(m[1]);
  for (const m of fonte.matchAll(/\bsymptom:\s*"([^"]+)"/g)) proibidos.add(m[1]);
}
if (proibidos.size === 0) {
  console.error("check-bundle: nenhum bug encontrado nas definições (caminho errado?)");
  process.exit(1);
}

const achados = [];
for (const arquivo of arquivos(dist)) {
  const conteudo = readFileSync(arquivo, "utf8");
  for (const p of proibidos) {
    if (conteudo.includes(p)) achados.push(`${relative(dist, arquivo)}: "${p}"`);
  }
}

if (achados.length > 0) {
  console.error(`check-bundle: o build contém o gabarito:\n${achados.map((a) => `- ${a}`).join("\n")}`);
  process.exit(1);
}
console.log(`check-bundle: ok (${proibidos.size} códigos e sintomas conferidos)`);
