import {
  GROOM_RECIPE_FIELDS,
  GROOM_RECIPE_LABELS,
  normalizeGroomRecipe,
} from "@/lib/groom-recipe";

// Grooming notes don't store which visit they belong to, so a visit "has a
// note" when the pet got a grooming note on or after the visit's day.
// 06:00 UTC is midnight in Central standard time (an hour early in summer,
// which only matters for notes written between 11pm and midnight).
export function visitDayStartUTC(appointmentDate: string) {
  return `${appointmentDate}T06:00:00Z`;
}

const SAME_PREFIX = "Same as last time";

// Short "Body: #4 blade" style chips from the pet's grooming recipe.
export function recipeChips(groomRecipe: unknown): string[] {
  const recipe = normalizeGroomRecipe(groomRecipe);
  return GROOM_RECIPE_FIELDS.filter((f) => recipe[f]).map(
    (f) => `${GROOM_RECIPE_LABELS[f]}: ${recipe[f]}`,
  );
}

// What "Same as last time" saves: the words of the last haircut note (or the
// recipe when there's no note yet), so the note still makes sense on its own
// months later. Never nests "Same as last time — Same as last time — …".
export function sameAsLastTimeNote(lastNote: string | null, chips: string[]) {
  const base = (lastNote ?? "")
    .replace(new RegExp(`^${SAME_PREFIX}( — )?`), "")
    .trim();
  const detail = base || chips.join(", ");
  return detail ? `${SAME_PREFIX} — ${detail}` : SAME_PREFIX;
}
