import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStack } from '../vendor/fgda/site/lib/stacks.mjs';

// Resolve against the package, never cwd, FGDA_DATA or a remote URL.
export const data = JSON.parse(fs.readFileSync(new URL('../data/catalog.json', import.meta.url), 'utf8'));
export const pluginVersion = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
if (!Array.isArray(data.entries) || !data.entries.length || !data.version) throw new Error('Bundled asset catalog is invalid.');
// Local additions are maintained separately so upstream refresh/checksums stay
// intact and each creator's license evidence has its own verification date.
const additions = JSON.parse(fs.readFileSync(new URL('../data/additional-sources.json', import.meta.url), 'utf8'));
const additionalById = new Map();
const ids = new Set(data.entries.map(entry => entry.id));
for (const entry of additions.entries) {
  if (!entry.id || ids.has(entry.id)) throw new Error('Additional catalog entry has a missing or duplicate ID.');
  ids.add(entry.id);
  additionalById.set(entry.id, entry);
  data.entries.push(entry);
}
data.additionalSourcesVerified = additions.verified;
data.stats = { ...data.stats, total: data.entries.length,
  active: data.entries.filter(entry => entry.status === 'active').length,
  needsReview: data.entries.filter(entry => entry.status === 'needs-review').length,
  deprecated: data.entries.filter(entry => entry.status === 'deprecated').length,
  commercialOk: data.entries.filter(entry => entry.commercial === true).length,
  commercialVaries: data.entries.filter(entry => entry.commercial === 'varies').length };

// Upstream summaries build every page under the upstream site. Supplemental
// entries live on their creators' sites; keep those links usable in MCP/CLI.
export function sourceLinks(value) {
  if (Array.isArray(value)) return value.map(sourceLinks);
  if (!value || typeof value !== 'object') return value;
  const result = Object.fromEntries(Object.entries(value).map(([key, item]) => [key, sourceLinks(item)]));
  const source = additionalById.get(result.id);
  if (!source) return result;
  return { ...result, page: source.url, license_url: source.license_url, formats: source.formats,
    ...(source.usage_notes ? { usage_notes: source.usage_notes } : {}),
    ...(source.pricing_url ? { pricing_url: source.pricing_url } : {}),
    ...(source.mcp ? { mcp: source.mcp } : {}) };
}
// The release predates the stacks export. Keep its entry data unchanged and
// supplement the missing index from pinned, unmodified upstream definitions.
if (!Array.isArray(data.stacks)) {
  const directory = fileURLToPath(new URL('../vendor/fgda/stacks/', import.meta.url));
  data.stacks = fs.readdirSync(directory).filter(file => file.endsWith('.md') && file !== 'README.md').sort()
    .map(file => parseStack(fs.readFileSync(path.join(directory, file), 'utf8'), { file }).meta);
}
