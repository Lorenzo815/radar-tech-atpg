// Validates a weekly discovery-agent output and adds it to data/runs.
// The site always shows the run with the most recent run_metadata.execution_date, whatever its file name.
// Usage: npm run data:publish -- <path-to-run.json>
import { copyFileSync, readdirSync, readFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const runsDir = join(root, "data", "runs");
const input = process.argv[2];

if (!input) {
  console.error("Uso: npm run data:publish -- <arquivo.json>");
  process.exit(1);
}

const sourcePath = resolve(input);
const raw = readFileSync(sourcePath, "utf8");
let run;
try {
  run = JSON.parse(raw);
} catch (error) {
  console.error(`JSON inválido em ${sourcePath}: ${error.message}`);
  process.exit(1);
}

const errors = [];
const warnings = [];
const isoDate = /^\d{4}-\d{2}-\d{2}$/;

for (const key of [
  "run_metadata",
  "searched_geographies",
  "search_coverage",
  "events",
  "rejected_candidates_summary",
  "data_quality_summary",
]) {
  if (!(key in run)) errors.push(`Seção obrigatória ausente: ${key}`);
}

if (!isoDate.test(run.run_metadata?.execution_date ?? "")) {
  errors.push("run_metadata.execution_date deve estar no formato AAAA-MM-DD");
}

const ids = new Set();
for (const [index, event] of (run.events ?? []).entries()) {
  const label = event?.event_name ?? `events[${index}]`;
  if (!event?.stable_event_id) errors.push(`${label}: stable_event_id ausente`);
  else if (ids.has(event.stable_event_id)) errors.push(`${label}: stable_event_id duplicado`);
  else ids.add(event.stable_event_id);
  if (!event?.event_name) errors.push(`${label}: event_name ausente`);
  if (!isoDate.test(event?.schedule?.start_date ?? "")) errors.push(`${label}: schedule.start_date inválido`);
  if (event?.schedule?.end_date && !isoDate.test(event.schedule.end_date)) {
    errors.push(`${label}: schedule.end_date inválido`);
  }
  if (!event?.location?.city && event?.format !== "online") errors.push(`${label}: cidade ausente`);
  if (!Array.isArray(event?.source_records) || event.source_records.length === 0) {
    errors.push(`${label}: nenhuma fonte registrada`);
  }
  if (event?.confidence_label === "low") warnings.push(`${label}: confiança baixa (não deveria ser publicado)`);
  const end = event?.schedule?.end_date ?? event?.schedule?.start_date;
  if (end && end < run.run_metadata?.execution_date) warnings.push(`${label}: já encerrado na data da execução`);
}

const citeTokens = (raw.match(/<cite>/g) ?? []).length;
if (citeTokens > 0) warnings.push(`${citeTokens} marcadores <cite> serão removidos na exibição`);

for (const warning of warnings) console.warn(`aviso: ${warning}`);
if (errors.length > 0) {
  for (const error of errors) console.error(`erro: ${error}`);
  console.error(`Publicação cancelada: ${errors.length} erro(s).`);
  process.exit(1);
}

const archivedPath = join(runsDir, basename(sourcePath));
if (resolve(archivedPath) !== sourcePath) copyFileSync(sourcePath, archivedPath);

const newerRuns = readdirSync(runsDir)
  .filter((file) => file.toLowerCase().endsWith(".json") && file !== basename(sourcePath))
  .filter((file) => {
    try {
      const date = JSON.parse(readFileSync(join(runsDir, file), "utf8")).run_metadata?.execution_date ?? "";
      return date > run.run_metadata.execution_date;
    } catch {
      return false;
    }
  });
if (newerRuns.length > 0) {
  console.warn(`aviso: existem execuções mais recentes (${newerRuns.join(", ")}); esta não será a exibida no site`);
}

console.log(
  `Publicado: ${run.events.length} eventos da execução ${run.run_metadata.execution_date} -> data/runs/${basename(sourcePath)}`,
);
