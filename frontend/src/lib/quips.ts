export type QuipTrigger =
  | "overviewLowStock"
  | "transactionsBillIssues"
  | "categoriesUnassigned"
  | "productsDataIssues"
  | "apiError";

export const quips: Record<QuipTrigger, string[]> = {
  overviewLowStock: [
    "Amazing at managing stocks, aren't we?",
    "CLaude.",
    "Fantastic job",
    "LOW STOCK LOW STOCK LOW STOCK"
  ],
  transactionsBillIssues: [
    "Mast data rakha hai.", 
    "Chut",
    "I am appalled by how incompetent you are.",
  ],
  categoriesUnassigned: ["Stop being such a lazy bitch."],
  productsDataIssues: ["FIX THE ITEMS?"],
  apiError: ["i jus a behbeh 🥺🥺"],
};
