export const RECIPE_CATEGORIES = ['Breakfast', 'Lunch', 'Dinner', 'Dessert', 'Snack', 'Side'] as const;
export type RecipeCategory = (typeof RECIPE_CATEGORIES)[number];

export const DAYS_OF_WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export type DayOfWeek = (typeof DAYS_OF_WEEK)[number];

export const MEAL_TYPES = ['Breakfast', 'Lunch', 'Dinner', 'Snack'] as const;
export type MealType = (typeof MEAL_TYPES)[number];

export const GROCERY_AISLES = [
  'Produce',
  'Meat & Seafood',
  'Dairy & Eggs',
  'Pantry & Dry Goods',
  'Spices & Oils',
  'Bakery',
  'Frozen',
  'Other',
] as const;
export type GroceryAisle = (typeof GROCERY_AISLES)[number];

export const PANTRY_CATEGORIES = [
  'Produce',
  'Proteins',
  'Dairy',
  'Grains & Pasta',
  'Spices & Condiments',
  'Canned & Jarred',
  'Other',
] as const;
export type PantryCategory = (typeof PANTRY_CATEGORIES)[number];

export const SCHEMA_LIMITS = {
  TITLE_MAX: 120,
  DESCRIPTION_MAX: 600,
  CUISINE_MAX: 60,
  IMAGE_URL_MAX: 300,
  NAME_MAX: 120,
  AMOUNT_MAX: 40,
  UNIT_MAX: 40,
  NOTE_MAX: 200,
  INGREDIENTS_MAX: 40,
  STEPS_MAX: 30,
  ID_MAX: 128,
} as const;

export interface RecipeIngredient {
  name: string;
  amount: string;
  unit: string;
  aisle: GroceryAisle;
}

export interface RecipeStep {
  stepNumber: number;
  instruction: string;
  durationSeconds: number;
  tip: string;
}

export interface Recipe {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  category: RecipeCategory;
  cuisine: string;
  prepTimeMinutes: number;
  cookTimeMinutes: number;
  servings: number;
  imageUrl: string;
  isFavorite: boolean;
  ingredients: RecipeIngredient[];
  steps: RecipeStep[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MealPlanItem {
  id: string;
  ownerId: string;
  weekStart: string;
  dayOfWeek: DayOfWeek;
  mealType: MealType;
  recipeId: string;
  recipeTitle: string;
  servings: number;
  ingredients: RecipeIngredient[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GroceryItem {
  id: string;
  ownerId: string;
  name: string;
  amount: string;
  unit: string;
  aisle: GroceryAisle;
  checked: boolean;
  source: 'meal-plan' | 'voice' | 'manual' | 'recipe';
  note: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PantryItem {
  id: string;
  ownerId: string;
  name: string;
  quantity: string;
  category: PantryCategory;
  inStock: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PantryRecipeSuggestion {
  title: string;
  description: string;
  category: RecipeCategory;
  cuisine: string;
  prepTimeMinutes: number;
  cookTimeMinutes: number;
  servings: number;
  missingIngredients: string[];
  ingredients: RecipeIngredient[];
  steps: RecipeStep[];
}

export interface VoiceCommandResult {
  transcript: string;
  intent: 'add_grocery' | 'add_pantry' | 'cooking_nav' | 'cooking_question' | 'unknown';
  navAction: 'none' | 'next' | 'prev' | 'repeat' | 'ingredients' | 'start_timer' | 'pause_timer';
  timerSeconds: number;
  groceryItems: { name: string; amount: string; unit: string; aisle: GroceryAisle }[];
  pantryItems: { name: string; quantity: string; category: PantryCategory }[];
  spokenResponse: string;
}

export type AppSection = 'recipes' | 'planner' | 'groceries' | 'pantry' | 'cook';
