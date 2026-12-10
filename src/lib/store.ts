import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  GROCERY_AISLES,
  MEAL_TYPES,
  PANTRY_CATEGORIES,
  RECIPE_CATEGORIES,
  DAYS_OF_WEEK,
  SCHEMA_LIMITS,
  type DayOfWeek,
  type GroceryAisle,
  type GroceryItem,
  type MealPlanItem,
  type MealType,
  type PantryCategory,
  type PantryItem,
  type Recipe,
  type RecipeCategory,
  type RecipeIngredient,
  type RecipeStep,
} from '../types';

function clampStr(value: unknown, max: number, fallback = ''): string {
  const str = typeof value === 'string' ? value.trim() : fallback;
  return str.slice(0, max);
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.min(max, Math.max(min, num));
}

function normalizeAisle(val: unknown): GroceryAisle {
  return GROCERY_AISLES.includes(val as GroceryAisle) ? (val as GroceryAisle) : 'Other';
}

function normalizePantryCat(val: unknown): PantryCategory {
  return PANTRY_CATEGORIES.includes(val as PantryCategory) ? (val as PantryCategory) : 'Other';
}

function normalizeRecipeCat(val: unknown): RecipeCategory {
  return RECIPE_CATEGORIES.includes(val as RecipeCategory) ? (val as RecipeCategory) : 'Dinner';
}

function normalizeDay(val: unknown): DayOfWeek {
  return DAYS_OF_WEEK.includes(val as DayOfWeek) ? (val as DayOfWeek) : 'Mon';
}

function normalizeMealType(val: unknown): MealType {
  return MEAL_TYPES.includes(val as MealType) ? (val as MealType) : 'Dinner';
}

function sanitizeIngredients(list: unknown): RecipeIngredient[] {
  if (!Array.isArray(list) || list.length === 0) {
    return [{ name: 'Salt & pepper', amount: '1', unit: 'pinch', aisle: 'Spices & Oils' }];
  }
  return list.slice(0, SCHEMA_LIMITS.INGREDIENTS_MAX).map((item) => {
    const obj = (item ?? {}) as Record<string, unknown>;
    return {
      name: clampStr(obj.name, SCHEMA_LIMITS.NAME_MAX, 'Ingredient') || 'Ingredient',
      amount: clampStr(obj.amount, SCHEMA_LIMITS.AMOUNT_MAX, '1'),
      unit: clampStr(obj.unit, SCHEMA_LIMITS.UNIT_MAX, ''),
      aisle: normalizeAisle(obj.aisle),
    };
  });
}

function sanitizeSteps(list: unknown): RecipeStep[] {
  if (!Array.isArray(list) || list.length === 0) {
    return [{ stepNumber: 1, instruction: 'Prepare ingredients and cook to taste.', durationSeconds: 0, tip: '' }];
  }
  return list.slice(0, SCHEMA_LIMITS.STEPS_MAX).map((item, idx) => {
    const obj = (item ?? {}) as Record<string, unknown>;
    return {
      stepNumber: idx + 1,
      instruction: clampStr(obj.instruction, 500, 'Continue cooking.') || 'Continue cooking.',
      durationSeconds: clampInt(obj.durationSeconds, 0, 14400, 0),
      tip: clampStr(obj.tip, 240, ''),
    };
  });
}

// ---------------------------------------------------------------------------
// Subscriptions
// ---------------------------------------------------------------------------
export function subscribeRecipes(
  uid: string,
  onData: (recipes: Recipe[]) => void
): Unsubscribe {
  const path = 'recipes';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const items: Recipe[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Recipe, 'id'>),
      }));
      items.sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite) || a.title.localeCompare(b.title));
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeMealPlans(
  uid: string,
  weekStart: string,
  onData: (items: MealPlanItem[]) => void
): Unsubscribe {
  const path = 'mealPlanItems';
  const q = query(
    collection(db, path),
    where('ownerId', '==', uid),
    where('weekStart', '==', weekStart),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: MealPlanItem[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<MealPlanItem, 'id'>),
      }));
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeGroceryItems(
  uid: string,
  onData: (items: GroceryItem[]) => void
): Unsubscribe {
  const path = 'groceryItems';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(120));
  return onSnapshot(
    q,
    (snap) => {
      const items: GroceryItem[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<GroceryItem, 'id'>),
      }));
      items.sort((a, b) => Number(a.checked) - Number(b.checked) || a.aisle.localeCompare(b.aisle) || a.name.localeCompare(b.name));
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribePantryItems(
  uid: string,
  onData: (items: PantryItem[]) => void
): Unsubscribe {
  const path = 'pantryItems';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(120));
  return onSnapshot(
    q,
    (snap) => {
      const items: PantryItem[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<PantryItem, 'id'>),
      }));
      items.sort((a, b) => Number(b.inStock) - Number(a.inStock) || a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

// ---------------------------------------------------------------------------
// Recipes CRUD
// ---------------------------------------------------------------------------
export async function createRecipe(
  uid: string,
  input: Omit<Recipe, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const path = 'recipes';
  try {
    const ref = await addDoc(collection(db, path), {
      ownerId: uid,
      title: clampStr(input.title, SCHEMA_LIMITS.TITLE_MAX, 'Untitled Recipe') || 'Untitled Recipe',
      description: clampStr(input.description, SCHEMA_LIMITS.DESCRIPTION_MAX, ''),
      category: normalizeRecipeCat(input.category),
      cuisine: clampStr(input.cuisine, SCHEMA_LIMITS.CUISINE_MAX, 'Home'),
      prepTimeMinutes: clampInt(input.prepTimeMinutes, 0, 1440, 15),
      cookTimeMinutes: clampInt(input.cookTimeMinutes, 0, 1440, 20),
      servings: clampInt(input.servings, 1, 50, 2),
      imageUrl: clampStr(input.imageUrl, SCHEMA_LIMITS.IMAGE_URL_MAX, ''),
      isFavorite: Boolean(input.isFavorite),
      ingredients: sanitizeIngredients(input.ingredients),
      steps: sanitizeSteps(input.steps),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateRecipe(
  recipeId: string,
  input: Omit<Recipe, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const path = `recipes/${recipeId}`;
  try {
    await updateDoc(doc(db, 'recipes', recipeId), {
      title: clampStr(input.title, SCHEMA_LIMITS.TITLE_MAX, 'Untitled Recipe') || 'Untitled Recipe',
      description: clampStr(input.description, SCHEMA_LIMITS.DESCRIPTION_MAX, ''),
      category: normalizeRecipeCat(input.category),
      cuisine: clampStr(input.cuisine, SCHEMA_LIMITS.CUISINE_MAX, 'Home'),
      prepTimeMinutes: clampInt(input.prepTimeMinutes, 0, 1440, 15),
      cookTimeMinutes: clampInt(input.cookTimeMinutes, 0, 1440, 20),
      servings: clampInt(input.servings, 1, 50, 2),
      imageUrl: clampStr(input.imageUrl, SCHEMA_LIMITS.IMAGE_URL_MAX, ''),
      isFavorite: Boolean(input.isFavorite),
      ingredients: sanitizeIngredients(input.ingredients),
      steps: sanitizeSteps(input.steps),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function toggleRecipeFavorite(recipeId: string, isFavorite: boolean): Promise<void> {
  const path = `recipes/${recipeId}`;
  try {
    await updateDoc(doc(db, 'recipes', recipeId), {
      isFavorite,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteRecipe(recipeId: string): Promise<void> {
  const path = `recipes/${recipeId}`;
  try {
    await deleteDoc(doc(db, 'recipes', recipeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Meal Plan CRUD
// ---------------------------------------------------------------------------
export async function addMealPlanItem(
  uid: string,
  input: Omit<MealPlanItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const path = 'mealPlanItems';
  try {
    const ref = await addDoc(collection(db, path), {
      ownerId: uid,
      weekStart: clampStr(input.weekStart, 10, '2026-12-07'),
      dayOfWeek: normalizeDay(input.dayOfWeek),
      mealType: normalizeMealType(input.mealType),
      recipeId: clampStr(input.recipeId, SCHEMA_LIMITS.ID_MAX, ''),
      recipeTitle: clampStr(input.recipeTitle, SCHEMA_LIMITS.TITLE_MAX, 'Planned Meal') || 'Planned Meal',
      servings: clampInt(input.servings, 1, 50, 2),
      ingredients: Array.isArray(input.ingredients)
        ? sanitizeIngredients(input.ingredients)
        : [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function batchAddMealPlanItems(
  uid: string,
  items: Omit<MealPlanItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>[]
): Promise<void> {
  const path = 'mealPlanItems';
  try {
    const batch = writeBatch(db);
    for (const input of items.slice(0, 28)) {
      const ref = doc(collection(db, path));
      batch.set(ref, {
        ownerId: uid,
        weekStart: clampStr(input.weekStart, 10, '2026-12-07'),
        dayOfWeek: normalizeDay(input.dayOfWeek),
        mealType: normalizeMealType(input.mealType),
        recipeId: clampStr(input.recipeId, SCHEMA_LIMITS.ID_MAX, ''),
        recipeTitle: clampStr(input.recipeTitle, SCHEMA_LIMITS.TITLE_MAX, 'Planned Meal') || 'Planned Meal',
        servings: clampInt(input.servings, 1, 50, 2),
        ingredients: Array.isArray(input.ingredients) && input.ingredients.length > 0
          ? sanitizeIngredients(input.ingredients)
          : [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteMealPlanItem(itemId: string): Promise<void> {
  const path = `mealPlanItems/${itemId}`;
  try {
    await deleteDoc(doc(db, 'mealPlanItems', itemId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Grocery List CRUD
// ---------------------------------------------------------------------------
export async function addGroceryItemsBatch(
  uid: string,
  items: {
    name: string;
    amount?: string;
    unit?: string;
    aisle?: GroceryAisle;
    source: 'meal-plan' | 'voice' | 'manual' | 'recipe';
    note?: string;
  }[]
): Promise<void> {
  const path = 'groceryItems';
  try {
    const batch = writeBatch(db);
    for (const item of items.slice(0, 40)) {
      const cleanName = clampStr(item.name, SCHEMA_LIMITS.NAME_MAX, '');
      if (!cleanName) continue;
      const ref = doc(collection(db, path));
      batch.set(ref, {
        ownerId: uid,
        name: cleanName,
        amount: clampStr(item.amount ?? '', SCHEMA_LIMITS.AMOUNT_MAX, ''),
        unit: clampStr(item.unit ?? '', SCHEMA_LIMITS.UNIT_MAX, ''),
        aisle: normalizeAisle(item.aisle),
        checked: false,
        source: item.source,
        note: clampStr(item.note ?? '', SCHEMA_LIMITS.NOTE_MAX, ''),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function toggleGroceryItem(itemId: string, checked: boolean): Promise<void> {
  const path = `groceryItems/${itemId}`;
  try {
    await updateDoc(doc(db, 'groceryItems', itemId), {
      checked,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteGroceryItem(itemId: string): Promise<void> {
  const path = `groceryItems/${itemId}`;
  try {
    await deleteDoc(doc(db, 'groceryItems', itemId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function clearCheckedGroceryItems(items: GroceryItem[]): Promise<void> {
  const path = 'groceryItems';
  try {
    const batch = writeBatch(db);
    for (const item of items.filter((i) => i.checked)) {
      batch.delete(doc(db, path, item.id));
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Pantry CRUD
// ---------------------------------------------------------------------------
export async function addPantryItemsBatch(
  uid: string,
  items: { name: string; quantity?: string; category?: PantryCategory; inStock?: boolean }[]
): Promise<void> {
  const path = 'pantryItems';
  try {
    const batch = writeBatch(db);
    for (const item of items.slice(0, 40)) {
      const cleanName = clampStr(item.name, SCHEMA_LIMITS.NAME_MAX, '');
      if (!cleanName) continue;
      const ref = doc(collection(db, path));
      batch.set(ref, {
        ownerId: uid,
        name: cleanName,
        quantity: clampStr(item.quantity ?? '', SCHEMA_LIMITS.AMOUNT_MAX, ''),
        category: normalizePantryCat(item.category),
        inStock: item.inStock ?? true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function togglePantryItemStock(itemId: string, inStock: boolean): Promise<void> {
  const path = `pantryItems/${itemId}`;
  try {
    await updateDoc(doc(db, 'pantryItems', itemId), {
      inStock,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deletePantryItem(itemId: string): Promise<void> {
  const path = `pantryItems/${itemId}`;
  try {
    await deleteDoc(doc(db, 'pantryItems', itemId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Explicit User-Triggered Starter Kitchen Seeding (<= 10 docs per collection)
// ---------------------------------------------------------------------------
export async function loadStarterKitchen(uid: string): Promise<void> {
  const starterRecipes: Omit<Recipe, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>[] = [
    {
      title: 'Herb-Crusted Pan-Seared Salmon & Asparagus',
      description: 'Crisp skin Atlantic salmon finished with fresh dill, parsley, charred lemon, and tender asparagus spears.',
      category: 'Dinner',
      cuisine: 'Coastal Bistro',
      prepTimeMinutes: 10,
      cookTimeMinutes: 14,
      servings: 2,
      imageUrl: '/src/assets/images/recipe_salmon_herb_1796915424584.jpg',
      isFavorite: true,
      ingredients: [
        { name: 'Salmon fillets', amount: '2', unit: 'fillets', aisle: 'Meat & Seafood' },
        { name: 'Asparagus', amount: '1', unit: 'bunch', aisle: 'Produce' },
        { name: 'Lemon', amount: '1', unit: 'whole', aisle: 'Produce' },
        { name: 'Fresh parsley & dill', amount: '3', unit: 'tbsp', aisle: 'Produce' },
        { name: 'Olive oil', amount: '2', unit: 'tbsp', aisle: 'Spices & Oils' },
        { name: 'Garlic cloves', amount: '2', unit: 'cloves', aisle: 'Produce' },
      ],
      steps: [
        {
          stepNumber: 1,
          instruction: 'Pat the salmon fillets completely dry with paper towels and season generously with salt, black pepper, and finely chopped parsley and dill.',
          durationSeconds: 0,
          tip: 'Dry skin is the secret to a crisp golden sear without sticking.',
        },
        {
          stepNumber: 2,
          instruction: 'Heat olive oil in a heavy skillet over medium-high heat. Place salmon skin-side down and press gently for 10 seconds. Sear undisturbed for 4 minutes.',
          durationSeconds: 240,
          tip: 'Listen for a steady gentle sizzle rather than loud popping.',
        },
        {
          stepNumber: 3,
          instruction: 'Add trimmed asparagus, smashed garlic cloves, and halved lemon cut-side down around the salmon. Flip salmon and cook 3 more minutes until flaky.',
          durationSeconds: 180,
          tip: 'Squeeze the charred lemon over the fish right before plating.',
        },
      ],
    },
    {
      title: 'Wild Mushroom & Thyme Risotto',
      description: 'Velvety Arborio rice slowly simmered with roasted cremini and chanterelle mushrooms, fresh thyme, and aged parmesan.',
      category: 'Dinner',
      cuisine: 'Italian',
      prepTimeMinutes: 15,
      cookTimeMinutes: 28,
      servings: 4,
      imageUrl: '/src/assets/images/recipe_mushroom_risotto_1796915426017.jpg',
      isFavorite: true,
      ingredients: [
        { name: 'Arborio rice', amount: '1.5', unit: 'cups', aisle: 'Pantry & Dry Goods' },
        { name: 'Mixed wild mushrooms', amount: '12', unit: 'oz', aisle: 'Produce' },
        { name: 'Vegetable or chicken broth', amount: '5', unit: 'cups', aisle: 'Pantry & Dry Goods' },
        { name: 'Shallots', amount: '2', unit: 'whole', aisle: 'Produce' },
        { name: 'Parmesan cheese', amount: '0.75', unit: 'cup', aisle: 'Dairy & Eggs' },
        { name: 'Fresh thyme', amount: '4', unit: 'sprigs', aisle: 'Produce' },
        { name: 'Unsalted butter', amount: '2', unit: 'tbsp', aisle: 'Dairy & Eggs' },
      ],
      steps: [
        {
          stepNumber: 1,
          instruction: 'Warm the broth in a saucepan over low heat. In a wide Dutch oven, sauté sliced mushrooms in butter until deeply browned, about 6 minutes, then set aside.',
          durationSeconds: 360,
          tip: 'Let the mushrooms sit undisturbed for the first 3 minutes so they brown instead of steaming.',
        },
        {
          stepNumber: 2,
          instruction: 'Cook finely diced shallots and thyme leaves for 2 minutes, then stir in Arborio rice for 1 minute until the edges look translucent.',
          durationSeconds: 180,
          tip: 'Toasting the rice locks in structure for a creamy yet al dente bite.',
        },
        {
          stepNumber: 3,
          instruction: 'Add warm broth one ladle at a time, stirring gently and waiting until absorbed before adding the next ladle, for about 18 minutes.',
          durationSeconds: 1080,
          tip: 'Finish off the heat with cold butter and grated parmesan for a glossy emulsion.',
        },
      ],
    },
    {
      title: 'Spiced Cast-Iron Tomato Shakshuka',
      description: 'Poached eggs nestled in a smoky cumin and paprika tomato-pepper sauce, topped with crumbled feta and cilantro.',
      category: 'Breakfast',
      cuisine: 'Mediterranean',
      prepTimeMinutes: 10,
      cookTimeMinutes: 18,
      servings: 3,
      imageUrl: '/src/assets/images/recipe_shakshuka_skillet_1796915426238.jpg',
      isFavorite: true,
      ingredients: [
        { name: 'Crushed tomatoes', amount: '28', unit: 'oz can', aisle: 'Pantry & Dry Goods' },
        { name: 'Eggs', amount: '4', unit: 'large', aisle: 'Dairy & Eggs' },
        { name: 'Red bell pepper', amount: '1', unit: 'whole', aisle: 'Produce' },
        { name: 'Yellow onion', amount: '1', unit: 'medium', aisle: 'Produce' },
        { name: 'Feta cheese', amount: '0.5', unit: 'cup', aisle: 'Dairy & Eggs' },
        { name: 'Ground cumin & smoked paprika', amount: '2', unit: 'tsp', aisle: 'Spices & Oils' },
        { name: 'Fresh cilantro', amount: '0.25', unit: 'cup', aisle: 'Produce' },
      ],
      steps: [
        {
          stepNumber: 1,
          instruction: 'Sauté diced onion and red bell pepper in olive oil over medium heat until softened, about 6 minutes. Stir in garlic, cumin, and smoked paprika for 30 seconds.',
          durationSeconds: 360,
          tip: 'Blooming the spices in oil wakes up their aroma before adding tomatoes.',
        },
        {
          stepNumber: 2,
          instruction: 'Pour in crushed tomatoes and simmer for 8 minutes until thickened. Make 4 small wells with the back of a spoon and crack an egg into each.',
          durationSeconds: 480,
          tip: 'Keep the simmer gentle so the bottom does not scorch.',
        },
        {
          stepNumber: 3,
          instruction: 'Cover the skillet and cook 4 to 5 minutes until egg whites are set and yolks remain runny. Top with feta and cilantro.',
          durationSeconds: 270,
          tip: 'Serve straight from the skillet with warm crusty sourdough.',
        },
      ],
    },
    {
      title: 'Caramelized Banana & Toasted Pecan Oats',
      description: 'Comforting morning rolled oats topped with pan-seared cinnamon bananas, crunchy toasted pecans, and maple drizzle.',
      category: 'Breakfast',
      cuisine: 'Modern American',
      prepTimeMinutes: 5,
      cookTimeMinutes: 10,
      servings: 2,
      imageUrl: '/src/assets/images/recipe_pecan_oats_1796915425462.jpg',
      isFavorite: false,
      ingredients: [
        { name: 'Rolled oats', amount: '1', unit: 'cup', aisle: 'Pantry & Dry Goods' },
        { name: 'Ripe bananas', amount: '2', unit: 'medium', aisle: 'Produce' },
        { name: 'Pecan halves', amount: '0.5', unit: 'cup', aisle: 'Pantry & Dry Goods' },
        { name: 'Milk or oat milk', amount: '2', unit: 'cups', aisle: 'Dairy & Eggs' },
        { name: 'Maple syrup', amount: '2', unit: 'tbsp', aisle: 'Pantry & Dry Goods' },
        { name: 'Ground cinnamon', amount: '0.5', unit: 'tsp', aisle: 'Spices & Oils' },
      ],
      steps: [
        {
          stepNumber: 1,
          instruction: 'Toast pecan halves in a dry skillet over medium heat for 3 minutes until fragrant, then transfer to a small bowl.',
          durationSeconds: 180,
          tip: 'Watch pecans closely—they toast quickly once warm.',
        },
        {
          stepNumber: 2,
          instruction: 'Simmer rolled oats with milk, cinnamon, and a pinch of salt for 5 minutes until creamy.',
          durationSeconds: 300,
          tip: 'Adding a pinch of salt brings out the natural sweetness of oats.',
        },
        {
          stepNumber: 3,
          instruction: 'Sear sliced bananas in a touch of butter or oil with maple syrup for 2 minutes until golden, then spoon over the warm oats with toasted pecans.',
          durationSeconds: 120,
          tip: 'Serve immediately while bananas are warm and caramelized.',
        },
      ],
    },
  ];

  const batch = writeBatch(db);
  for (const r of starterRecipes) {
    const ref = doc(collection(db, 'recipes'));
    batch.set(ref, {
      ownerId: uid,
      ...r,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const starterPantry: { name: string; quantity: string; category: PantryCategory }[] = [
    { name: 'Eggs', quantity: '8 large', category: 'Dairy' },
    { name: 'Rolled oats', quantity: '2 cups', category: 'Grains & Pasta' },
    { name: 'Arborio rice', quantity: '1 bag', category: 'Grains & Pasta' },
    { name: 'Crushed tomatoes', quantity: '1 can (28 oz)', category: 'Canned & Jarred' },
    { name: 'Garlic', quantity: '1 bulb', category: 'Produce' },
    { name: 'Yellow onion', quantity: '2 whole', category: 'Produce' },
    { name: 'Extra virgin olive oil', quantity: '1 bottle', category: 'Spices & Condiments' },
    { name: 'Smoked paprika', quantity: '1 jar', category: 'Spices & Condiments' },
    { name: 'Ground cumin', quantity: '1 jar', category: 'Spices & Condiments' },
    { name: 'Parmesan cheese', quantity: '1 wedge', category: 'Dairy' },
  ];

  for (const p of starterPantry) {
    const ref = doc(collection(db, 'pantryItems'));
    batch.set(ref, {
      ownerId: uid,
      name: p.name,
      quantity: p.quantity,
      category: p.category,
      inStock: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'recipes/pantryItems');
  }
}
