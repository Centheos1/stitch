import { z } from "zod";

export const NATIVITY_PRODUCT_ID = "9";
export const NATIVITY_OPTION_NAME = "Nativity selection";
export const NATIVITY_PARTS = [
  "Mary, Jesus and Joseph",
  "Three camels",
  "Three wise men",
  "Three shepards",
  "Donkey, ox, sheep and lamb",
] as const;
export const NATIVITY_CHOICES = ["Whole scene", ...NATIVITY_PARTS] as const;
export const NATIVITY_CHOICE_SEPARATOR = " + ";
export const nativityPricesSchema = z.partialRecord(z.enum(NATIVITY_PARTS), z.number().int().nonnegative());
export const nativityMakingDaysSchema = z.partialRecord(z.enum(NATIVITY_CHOICES), z.number().int().nonnegative());
type NativityMakingDays = z.infer<typeof nativityMakingDaysSchema>;

export function nativitySelectionMakingTime(
  product: { nativityMakingDays?: NativityMakingDays; timeToMake?: string },
  selection = "Whole scene",
): string | undefined {
  let total = 0;
  for (const label of selection.split(NATIVITY_CHOICE_SEPARATOR)) {
    const choice = NATIVITY_CHOICES.find((option) => option === label);
    const days = choice === undefined ? undefined : product.nativityMakingDays?.[choice];
    if (days === undefined) return product.timeToMake;
    total += days;
  }
  return Number.isSafeInteger(total) ? `${total} business days` : undefined;
}

export const nativityShopPriceSchema = z.object({
  min: z.number().int().nonnegative(),
  max: z.number().int().nonnegative().optional(),
}).refine(({ min, max }) => max === undefined || max >= min, "The upper price must be at least the lower price.");

export type NativityPrices = z.infer<typeof nativityPricesSchema>;

type NativityProduct = { price: number; nativityPrices?: NativityPrices };

export function formatNativityShopPrice(product: { price: number; nativityShopPrice?: z.infer<typeof nativityShopPriceSchema> }): string {
  const minimum = product.nativityShopPrice?.min ?? product.price;
  const maximum = product.nativityShopPrice?.max;
  const lower = `$${(minimum / 100).toFixed(2)}`;
  return maximum === undefined ? lower : `${lower}–$${(maximum / 100).toFixed(2)}`;
}

export function nativityChoicePrice(product: NativityProduct, choice: (typeof NATIVITY_CHOICES)[number]) {
  return choice === "Whole scene" ? product.price : product.nativityPrices?.[choice];
}

export function nativitySelectionPrice(product: NativityProduct, choice: string): number | undefined {
  const selections = choice.split(NATIVITY_CHOICE_SEPARATOR);
  const chosen = NATIVITY_CHOICES.filter((option) => selections.includes(option));
  if (chosen.length !== selections.length) return undefined;
  let total = 0;
  for (const option of chosen) {
    const price = nativityChoicePrice(product, option);
    if (price === undefined) return undefined;
    total += price;
  }
  return Number.isSafeInteger(total) ? total : undefined;
}
