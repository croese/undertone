/**
 * Drill definitions: drills are data (PLAN §6 "Drills defined as data").
 *
 * A drill is a JSON file in `src/content/drills/` that names a generator, the modes it offers, shared
 * params and a list of difficulty tiers (each tier's params override the shared ones, key by key). This
 * module validates that JSON with zod and resolves each tier's params through the generator's own
 * parser, so a typo in a drill file fails a unit test instead of a practice session.
 */
import { z } from 'zod';
import { type Confusion, MODES, type Generator, type Mode } from './types';

const paramsSchema = z.record(z.string(), z.unknown());

export const drillDefinitionSchema = z.strictObject({
  /** Stable id: SRS items and mistakes are stored against it, so never rename a shipped drill. */
  id: z.string().regex(/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/, 'lower-case words joined by . or -'),
  title: z.string().min(1),
  description: z.string().min(1),
  chapter: z.number().int().min(1).max(35),
  /**
   * Book section, e.g. "5.2", for links and ordering. Just the chapter's number ("9") for a drill the book has no
   * section for (M10): it belongs to the chapter's extra lesson.
   */
  section: z.string().regex(/^\d+(\.\d+)*$/),
  /** Course order within the section (lower first); ties go by id. */
  order: z.number().int().min(0).default(0),
  generator: z.string().min(1),
  modes: z.array(z.enum(MODES)).min(1),
  params: paramsSchema.default({}),
  tiers: z
    .array(
      z.strictObject({
        label: z.string().min(1),
        params: paramsSchema.default({}),
        /** Timed drills: a right answer slower than this (ms) earns half credit (DECISIONS.md, M2b). */
        targetMs: z.number().int().positive().optional(),
      }),
    )
    .min(1),
});

export type DrillDefinition = z.infer<typeof drillDefinitionSchema>;

export interface DrillTier {
  label: string;
  /** Shared params merged with the tier's, already parsed by the generator. */
  params: unknown;
  /** Answer-time target for timed drills, in ms. */
  targetMs?: number;
}

/** A validated drill, ready to run. */
export interface Drill {
  id: string;
  title: string;
  description: string;
  chapter: number;
  section: string;
  order: number;
  generator: Generator;
  modes: Mode[];
  tiers: DrillTier[];
}

export class DrillError extends Error {
  constructor(source: string, message: string) {
    super(`${source}: ${message}`);
    this.name = 'DrillError';
  }
}

/** Validate one drill file. `source` names it in error messages (e.g. the file path). */
export function loadDrill(
  raw: unknown,
  generators: ReadonlyMap<string, Generator>,
  source = 'drill',
): Drill {
  const parsed = drillDefinitionSchema.safeParse(raw);
  if (!parsed.success) throw new DrillError(source, z.prettifyError(parsed.error));
  const def = parsed.data;
  const generator = generators.get(def.generator);
  if (!generator) throw new DrillError(source, `unknown generator "${def.generator}"`);
  const unsupported = def.modes.filter((m) => !generator.modes.includes(m));
  if (unsupported.length > 0) {
    throw new DrillError(
      source,
      `generator "${generator.id}" has no ${unsupported.join(', ')} mode (it offers ${generator.modes.join(', ')})`,
    );
  }
  const tiers = def.tiers.map((tier, i) => {
    try {
      return {
        label: tier.label,
        params: generator.parse({ ...def.params, ...tier.params }),
        ...(tier.targetMs ? { targetMs: tier.targetMs } : {}),
      };
    } catch (e) {
      throw new DrillError(
        source,
        `tier ${i + 1} ("${tier.label}"): ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  });
  return {
    id: def.id,
    title: def.title,
    description: def.description,
    chapter: def.chapter,
    section: def.section,
    order: def.order,
    generator,
    modes: def.modes,
    tiers,
  };
}

/**
 * A targeted drill for one confusion (M3b weak spots, practice-only): the drill cut off at `tier`, so the
 * session can't stretch to harder tiers, with that tier's params narrowed by the generator's `focus`
 * (e.g. just m6 and M6). Without a focus for this confusion, the tier is unchanged (`narrowed` false).
 */
export function focusDrill(
  drill: Drill,
  tier: number,
  confusion: Confusion,
): { drill: Drill; narrowed: boolean } {
  const base = drill.tiers[tier];
  if (!base) throw new Error(`Drill ${drill.id} has no tier ${String(tier)}`);
  const focused = drill.generator.focus?.(base.params, confusion) ?? null;
  const params = focused === null ? base.params : drill.generator.parse(focused);
  return {
    drill: { ...drill, tiers: [...drill.tiers.slice(0, tier), { ...base, params }] },
    narrowed: focused !== null,
  };
}

/** Load many drills; ids must be unique. In course order: book section (5.2 before 5.10), then `order`. */
export function loadDrills(
  files: readonly { source: string; raw: unknown }[],
  generators: ReadonlyMap<string, Generator>,
): Drill[] {
  const drills = files.map((f) => loadDrill(f.raw, generators, f.source));
  const seen = new Set<string>();
  for (const [i, d] of drills.entries()) {
    if (seen.has(d.id)) throw new DrillError(files[i]?.source ?? 'drill', `duplicate id "${d.id}"`);
    seen.add(d.id);
  }
  return drills.sort(
    (a, b) =>
      compareSections(a.section, b.section) || a.order - b.order || a.id.localeCompare(b.id),
  );
}

/** Is this drill's section only its chapter's number: an extra the book doesn't have (M10)? */
export const isExtraSection = (section: string) => !section.includes('.');

/** Numerically, 5.2 before 5.10; a chapter's extras ("5") after all its sections. */
export function compareSections(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? Infinity) - (pb[i] ?? Infinity);
    if (d !== 0) return d;
  }
  return 0;
}
