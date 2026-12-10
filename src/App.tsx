import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BookOpen,
  Calendar,
  ChefHat,
  LogOut,
  Menu,
  Package,
  Plus,
  ShoppingCart,
  X,
} from 'lucide-react';
import { auth, signInWithGoogle, signOutUser } from './lib/firebase';
import {
  addGroceryItemsBatch,
  addMealPlanItem,
  addPantryItemsBatch,
  batchAddMealPlanItems,
  clearCheckedGroceryItems,
  createRecipe,
  deleteGroceryItem,
  deleteMealPlanItem,
  deletePantryItem,
  deleteRecipe,
  loadStarterKitchen,
  subscribeGroceryItems,
  subscribeMealPlans,
  subscribePantryItems,
  subscribeRecipes,
  toggleGroceryItem,
  togglePantryItemStock,
  toggleRecipeFavorite,
  updateRecipe,
} from './lib/store';
import {
  DAYS_OF_WEEK,
  MEAL_TYPES,
  type AppSection,
  type DayOfWeek,
  type GroceryItem,
  type MealPlanItem,
  type MealType,
  type PantryItem,
  type PantryRecipeSuggestion,
  type Recipe,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { RecipesView } from './components/RecipesView';
import { RecipeModal } from './components/RecipeModal';
import { MealPlannerView } from './components/MealPlannerView';
import { GroceryListView } from './components/GroceryListView';
import { PantryView } from './components/PantryView';
import { CookingSessionView } from './components/CookingSessionView';

function getMondayISO(offsetWeeks = 0): string {
  const now = new Date();
  const day = now.getDay();
  const diff = (day === 0 ? -6 : 1) - day + offsetWeeks * 7;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diff);
  const y = monday.getFullYear();
  const m = String(monday.getMonth() + 1).padStart(2, '0');
  const d = String(monday.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const NAV_ITEMS: { id: AppSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'recipes', label: 'Recipes', icon: BookOpen },
  { id: 'planner', label: 'Meal Planner', icon: Calendar },
  { id: 'groceries', label: 'Grocery List', icon: ShoppingCart },
  { id: 'pantry', label: 'Pantry Chef', icon: Package },
  { id: 'cook', label: 'Cook Mode', icon: ChefHat },
];

function MiseWorkspace() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState('');

  const [section, setSection] = useState<AppSection>('recipes');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [recipesLoading, setRecipesLoading] = useState(true);
  const [weekOffset, setWeekOffset] = useState(0);
  const weekStart = useMemo(() => getMondayISO(weekOffset), [weekOffset]);
  const [mealPlanItems, setMealPlanItems] = useState<MealPlanItem[]>([]);
  const [groceryItems, setGroceryItems] = useState<GroceryItem[]>([]);
  const [pantryItems, setPantryItems] = useState<PantryItem[]>([]);

  // Modal & Cooking Session states
  const [modalState, setModalState] = useState<{
    open: boolean;
    mode: 'view' | 'edit' | 'create';
    recipe: Recipe | null;
  }>({ open: false, mode: 'view', recipe: null });

  const [activeCookRecipe, setActiveCookRecipe] = useState<Recipe | null>(null);
  const [scheduleTarget, setScheduleTarget] = useState<Recipe | null>(null);
  const [scheduleDay, setScheduleDay] = useState<DayOfWeek>('Mon');
  const [scheduleMeal, setScheduleMeal] = useState<MealType>('Dinner');

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      if (!u) {
        setRecipes([]);
        setMealPlanItems([]);
        setGroceryItems([]);
        setPantryItems([]);
        setRecipesLoading(false);
      }
    });
    return unsub;
  }, []);

  const uid = user?.uid;

  useEffect(() => {
    if (!authReady || !uid) return;
    setRecipesLoading(true);
    const unsubRecipes = subscribeRecipes(uid, (data) => {
      setRecipes(data);
      setRecipesLoading(false);
    });
    const unsubGroceries = subscribeGroceryItems(uid, setGroceryItems);
    const unsubPantry = subscribePantryItems(uid, setPantryItems);
    return () => {
      unsubRecipes();
      unsubGroceries();
      unsubPantry();
    };
  }, [authReady, uid]);

  useEffect(() => {
    if (!authReady || !uid) return;
    return subscribeMealPlans(uid, weekStart, setMealPlanItems);
  }, [authReady, uid, weekStart]);

  async function handleSignIn() {
    setAuthError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in cancelled or failed.');
    }
  }

  function handleStartCooking(recipe: Recipe) {
    setActiveCookRecipe(recipe);
    setSection('cook');
  }

  async function handleSaveRecipe(
    data: Omit<Recipe, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) {
    if (!uid) return;
    if (existingId) {
      await updateRecipe(existingId, data);
    } else {
      await createRecipe(uid, data);
    }
  }

  async function handleSavePantrySuggestion(sug: PantryRecipeSuggestion): Promise<Recipe> {
    if (!uid) throw new Error('Not signed in');
    const payload: Omit<Recipe, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> = {
      title: sug.title,
      description: sug.description,
      category: sug.category,
      cuisine: sug.cuisine,
      prepTimeMinutes: sug.prepTimeMinutes,
      cookTimeMinutes: sug.cookTimeMinutes,
      servings: sug.servings,
      imageUrl: '',
      isFavorite: true,
      ingredients: sug.ingredients,
      steps: sug.steps,
    };
    const id = await createRecipe(uid, payload);
    return {
      id,
      ownerId: uid,
      ...payload,
    };
  }

  async function handleQuickScheduleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!uid || !scheduleTarget) return;
    await addMealPlanItem(uid, {
      weekStart,
      dayOfWeek: scheduleDay,
      mealType: scheduleMeal,
      recipeId: scheduleTarget.id,
      recipeTitle: scheduleTarget.title,
      servings: scheduleTarget.servings,
      ingredients: scheduleTarget.ingredients,
    });
    setScheduleTarget(null);
    setSection('planner');
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-neutral-50 flex items-center justify-center">
        <p className="text-sm text-neutral-500">Loading kitchen workspace...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-neutral-50 flex items-center justify-center p-6">
        <div className="max-w-4xl w-full bg-white border border-neutral-200 rounded-xl overflow-hidden grid grid-cols-1 md:grid-cols-2 items-stretch">
          <div className="relative min-h-[260px] bg-neutral-900">
            <img
              src="/src/assets/images/culinary_hero_prep_1796915425581.jpg"
              alt="Fresh kitchen ingredients on slate"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-8 sm:p-10 flex flex-col justify-center space-y-6">
            <div className="space-y-2">
              <h1 className="text-2xl font-semibold text-neutral-900 tracking-tight">Mise</h1>
              <p className="text-sm text-neutral-600 leading-relaxed">
                Save your favorite recipes, plan weekly meals, build pantry-aware grocery lists with AI, and cook hands-free with step-by-step audio guidance.
              </p>
            </div>
            <ul className="space-y-2 text-xs text-neutral-600">
              <li>Saved personal recipe library &amp; AI formatter</li>
              <li>Weekly meal planner &amp; smart grocery list generator</li>
              <li>Hands-free voice ingredient adding &amp; step audio guidance</li>
              <li>Cook-from-pantry recipe suggestions</li>
            </ul>
            {authError && <p className="text-xs text-red-700 font-medium">{authError}</p>}
            <button
              type="button"
              onClick={handleSignIn}
              className="w-full py-2.5 px-4 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer"
            >
              Sign in with Google
            </button>
          </div>
        </div>
      </div>
    );
  }

  const currentNavLabel = NAV_ITEMS.find((n) => n.id === section)?.label ?? 'Recipes';
  const remainingGroceries = groceryItems.filter((i) => !i.checked).length;

  return (
    <div className="min-h-screen bg-neutral-50 flex">
      {/* Sidebar Navigation (Desktop) */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-white border-r border-neutral-200 shrink-0">
        <div className="h-16 px-6 flex items-center border-b border-neutral-200">
          <span className="text-lg font-bold tracking-tight text-neutral-900 whitespace-nowrap">
            Mise
          </span>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-50'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.id === 'groceries' && remainingGroceries > 0 && (
                  <span className="text-xs font-mono tabular-nums text-neutral-500">
                    {remainingGroceries}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-neutral-200 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-medium text-neutral-900 truncate">
              {user.displayName || 'Kitchen Account'}
            </p>
            <p className="text-[11px] text-neutral-500 truncate">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={() => signOutUser()}
            title="Sign out"
            aria-label="Sign out"
            className="p-2 text-neutral-400 hover:text-neutral-800 rounded-lg hover:bg-neutral-100 transition-colors shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-neutral-950/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-64 bg-white h-full border-r border-neutral-200 flex flex-col z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-neutral-200">
              <span className="text-lg font-bold text-neutral-900">Mise</span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 text-neutral-500"
                aria-label="Close navigation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSection(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg ${
                      active ? 'bg-emerald-50 text-emerald-800' : 'text-neutral-600'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-neutral-200 flex items-center justify-between">
              <span className="text-xs text-neutral-600 truncate">{user.email}</span>
              <button
                type="button"
                onClick={() => signOutUser()}
                className="p-1.5 text-neutral-500"
                aria-label="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb Left — Primary Action Right */}
        <header className="h-16 bg-white border-b border-neutral-200 px-6 flex items-center justify-between gap-8 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 -ml-1.5 text-neutral-600 hover:text-neutral-900"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm whitespace-nowrap truncate">
              <span className="text-neutral-400 font-medium">Mise</span>
              <span className="text-neutral-300">/</span>
              <span className="font-semibold text-neutral-900">{currentNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setModalState({ open: true, mode: 'create', recipe: null })}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Recipe</span>
            </button>
          </div>
        </header>

        {/* Viewport Content */}
        <main className="flex-1 p-6 lg:p-8 max-w-6xl w-full mx-auto">
          {section === 'recipes' && (
            <RecipesView
              recipes={recipes}
              loading={recipesLoading}
              onCreateNew={() => setModalState({ open: true, mode: 'create', recipe: null })}
              onOpenRecipe={(r) => setModalState({ open: true, mode: 'view', recipe: r })}
              onToggleFavorite={(r) => toggleRecipeFavorite(r.id, !r.isFavorite)}
              onStartCooking={handleStartCooking}
              onQuickSchedule={(r) => setScheduleTarget(r)}
              onLoadStarter={() => loadStarterKitchen(uid!)}
            />
          )}

          {section === 'planner' && (
            <MealPlannerView
              weekStart={weekStart}
              onChangeWeek={(delta) => setWeekOffset((w) => w + delta)}
              mealPlanItems={mealPlanItems}
              recipes={recipes}
              pantryItems={pantryItems}
              onAddSlot={async (item) => {
                await addMealPlanItem(uid!, item);
              }}
              onBatchAddSlots={(items) => batchAddMealPlanItems(uid!, items)}
              onDeleteSlot={(id) => deleteMealPlanItem(id)}
              onAddGroceries={(items) => addGroceryItemsBatch(uid!, items)}
              onNavigateToGroceries={() => setSection('groceries')}
            />
          )}

          {section === 'groceries' && (
            <GroceryListView
              items={groceryItems}
              onAddItems={(items) => addGroceryItemsBatch(uid!, items)}
              onToggleChecked={(id, checked) => toggleGroceryItem(id, checked)}
              onDeleteItem={(id) => deleteGroceryItem(id)}
              onClearChecked={(items) => clearCheckedGroceryItems(items)}
              onMoveCheckedToPantry={(pItems) => addPantryItemsBatch(uid!, pItems)}
            />
          )}

          {section === 'pantry' && (
            <PantryView
              items={pantryItems}
              onAddItems={(items) => addPantryItemsBatch(uid!, items)}
              onToggleStock={(id, inStock) => togglePantryItemStock(id, inStock)}
              onDeleteItem={(id) => deletePantryItem(id)}
              onSaveSuggestionAsRecipe={handleSavePantrySuggestion}
              onStartCookingRecipe={handleStartCooking}
            />
          )}

          {section === 'cook' && (
            <CookingSessionView
              recipe={activeCookRecipe ?? recipes[0] ?? null}
              recipes={recipes}
              onSelectRecipe={(r) => setActiveCookRecipe(r)}
              onAddGroceries={(items) => addGroceryItemsBatch(uid!, items)}
              onAddPantryItems={(items) => addPantryItemsBatch(uid!, items)}
            />
          )}
        </main>
      </div>

      {/* Recipe View / Create / Edit Modal */}
      {modalState.open && (
        <RecipeModal
          recipe={modalState.recipe}
          mode={modalState.mode}
          onClose={() => setModalState({ open: false, mode: 'view', recipe: null })}
          onSave={handleSaveRecipe}
          onDelete={(id) => deleteRecipe(id)}
          onStartCooking={handleStartCooking}
          onQuickSchedule={(r) => setScheduleTarget(r)}
          onToggleFavorite={(r) => toggleRecipeFavorite(r.id, !r.isFavorite)}
          onAddIngredientsToGrocery={(r) =>
            addGroceryItemsBatch(
              uid!,
              r.ingredients.map((i) => ({
                name: i.name,
                amount: i.amount,
                unit: i.unit,
                aisle: i.aisle,
                source: 'recipe',
                note: `From ${r.title}`,
              }))
            )
          }
        />
      )}

      {/* Quick Schedule Recipe Modal */}
      {scheduleTarget && (
        <div
          className="fixed inset-0 z-50 bg-neutral-950/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleQuickScheduleSubmit}
            className="bg-white border border-neutral-200 rounded-xl w-full max-w-sm p-5 space-y-4"
          >
            <h3 className="text-base font-semibold text-neutral-900">Schedule Recipe</h3>
            <p className="text-xs text-neutral-600 font-medium">{scheduleTarget.title}</p>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">Day</label>
                <select
                  value={scheduleDay}
                  onChange={(e) => setScheduleDay(e.target.value as DayOfWeek)}
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg bg-white"
                >
                  {DAYS_OF_WEEK.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">Meal</label>
                <select
                  value={scheduleMeal}
                  onChange={(e) => setScheduleMeal(e.target.value as MealType)}
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg bg-white"
                >
                  {MEAL_TYPES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setScheduleTarget(null)}
                className="px-3.5 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
              >
                Add to Plan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MiseWorkspace />
    </ErrorBoundary>
  );
}
