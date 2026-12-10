import React, { useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  DAYS_OF_WEEK,
  type DayOfWeek,
  type GroceryAisle,
  type MealPlanItem,
  type MealType,
  type PantryItem,
  type Recipe,
} from '../types';

interface MealPlannerViewProps {
  weekStart: string;
  onChangeWeek: (deltaWeeks: number) => void;
  mealPlanItems: MealPlanItem[];
  recipes: Recipe[];
  pantryItems: PantryItem[];
  onAddSlot: (item: Omit<MealPlanItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onBatchAddSlots: (items: Omit<MealPlanItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>[]) => Promise<void>;
  onDeleteSlot: (id: string) => Promise<void>;
  onAddGroceries: (
    items: { name: string; amount: string; unit: string; aisle: GroceryAisle; source: 'meal-plan'; note: string }[]
  ) => Promise<void>;
  onNavigateToGroceries: () => void;
}

const PLANNER_SLOTS: MealType[] = ['Breakfast', 'Lunch', 'Dinner'];

export const MealPlannerView: React.FC<MealPlannerViewProps> = ({
  weekStart,
  onChangeWeek,
  mealPlanItems,
  recipes,
  pantryItems,
  onAddSlot,
  onBatchAddSlots,
  onDeleteSlot,
  onAddGroceries,
  onNavigateToGroceries,
}) => {
  const [showGenerator, setShowGenerator] = useState(false);
  const [dietaryFocus, setDietaryFocus] = useState('Balanced home cooking with fresh vegetables and proteins');
  const [servings, setServings] = useState(2);
  const [selectedMealTypes, setSelectedMealTypes] = useState<MealType[]>(['Breakfast', 'Dinner']);
  const [isGeneratingPlan, setIsGeneratingPlan] = useState(false);

  const [subtractPantry, setSubtractPantry] = useState(true);
  const [isGeneratingGroceries, setIsGeneratingGroceries] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Inline slot assignment modal state
  const [editingCell, setEditingCell] = useState<{ day: DayOfWeek; mealType: MealType } | null>(null);
  const [selectedRecipeId, setSelectedRecipeId] = useState('');
  const [customTitle, setCustomTitle] = useState('');

  async function handleGenerateAiPlan(e: React.FormEvent) {
    e.preventDefault();
    if (selectedMealTypes.length === 0) {
      setErrorMsg('Select at least one meal slot type.');
      return;
    }
    setIsGeneratingPlan(true);
    setErrorMsg('');
    setStatusMessage('');
    try {
      const resp = await fetch('/api/ai/meal-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dietaryFocus,
          servings,
          days: DAYS_OF_WEEK,
          mealTypes: selectedMealTypes,
          favoriteRecipes: recipes
            .filter((r) => r.isFavorite)
            .map((r) => ({ recipeId: r.id, title: r.title, category: r.category })),
          pantryNames: pantryItems.filter((p) => p.inStock).map((p) => p.name),
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || 'Could not generate meal plan.');

      const generated = (data.meals || []).map(
        (m: {
          dayOfWeek: DayOfWeek;
          mealType: MealType;
          recipeId?: string;
          recipeTitle: string;
          servings?: number;
          ingredients?: { name: string; amount: string; unit: string; aisle: GroceryAisle }[];
        }) => ({
          weekStart,
          dayOfWeek: m.dayOfWeek,
          mealType: m.mealType,
          recipeId: m.recipeId || '',
          recipeTitle: m.recipeTitle,
          servings: Number(m.servings) || servings,
          ingredients: Array.isArray(m.ingredients) ? m.ingredients : [],
        })
      );

      await onBatchAddSlots(generated);
      setStatusMessage(`Added ${generated.length} planned meals to week of ${weekStart}.`);
      setShowGenerator(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate meal plan.');
    } finally {
      setIsGeneratingPlan(false);
    }
  }

  async function handleBuildGroceryList() {
    if (mealPlanItems.length === 0) {
      setErrorMsg('Schedule or generate at least one meal before building a grocery list.');
      return;
    }
    setIsGeneratingGroceries(true);
    setErrorMsg('');
    setStatusMessage('');
    try {
      const resp = await fetch('/api/ai/grocery-list', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plannedMeals: mealPlanItems.map((m) => ({
            recipeTitle: m.recipeTitle,
            servings: m.servings,
            ingredients: m.ingredients,
          })),
          pantryItems: pantryItems
            .filter((p) => p.inStock)
            .map((p) => ({ name: p.name, quantity: p.quantity })),
          subtractPantry,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || 'Could not build grocery list.');

      const items = (data.items || []).map(
        (it: { name: string; amount: string; unit: string; aisle: GroceryAisle; note?: string }) => ({
          name: it.name,
          amount: it.amount || '',
          unit: it.unit || '',
          aisle: it.aisle || 'Other',
          source: 'meal-plan' as const,
          note: it.note || '',
        })
      );

      await onAddGroceries(items);
      setStatusMessage(`Added ${items.length} consolidated items to your grocery list.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to build grocery list.');
    } finally {
      setIsGeneratingGroceries(false);
    }
  }

  async function handleAssignCell(e: React.FormEvent) {
    e.preventDefault();
    if (!editingCell) return;
    const matched = recipes.find((r) => r.id === selectedRecipeId);
    const title = matched ? matched.title : customTitle.trim();
    if (!title) return;

    await onAddSlot({
      weekStart,
      dayOfWeek: editingCell.day,
      mealType: editingCell.mealType,
      recipeId: matched?.id || '',
      recipeTitle: title,
      servings: matched?.servings || servings,
      ingredients: matched?.ingredients || [],
    });

    setEditingCell(null);
    setSelectedRecipeId('');
    setCustomTitle('');
  }

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white border border-neutral-200 rounded-xl p-5">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-semibold text-neutral-900">Weekly Meal Plan</h1>
            <div className="flex items-center gap-1 border border-neutral-200 rounded-lg p-0.5 bg-neutral-50">
              <button
                type="button"
                onClick={() => onChangeWeek(-1)}
                className="p-1 text-neutral-600 hover:text-neutral-900 rounded cursor-pointer"
                aria-label="Previous week"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 text-xs font-mono tabular-nums text-neutral-700 whitespace-nowrap">
                Week of {weekStart}
              </span>
              <button
                type="button"
                onClick={() => onChangeWeek(1)}
                className="p-1 text-neutral-600 hover:text-neutral-900 rounded cursor-pointer"
                aria-label="Next week"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
          <p className="text-xs text-neutral-500">
            Assign saved recipes to any day or let AI draft your week and consolidate groceries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-neutral-700 cursor-pointer">
            <input
              type="checkbox"
              checked={subtractPantry}
              onChange={(e) => setSubtractPantry(e.target.checked)}
              className="rounded border-neutral-300 text-emerald-700 focus:ring-emerald-700"
            />
            <span className="whitespace-nowrap">Exclude pantry stock</span>
          </label>

          <button
            type="button"
            onClick={() => setShowGenerator((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-neutral-800 border border-neutral-200 bg-white hover:bg-neutral-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Meal Plan</span>
          </button>

          <button
            type="button"
            onClick={handleBuildGroceryList}
            disabled={isGeneratingGroceries || mealPlanItems.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
          >
            {isGeneratingGroceries ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ShoppingBag className="w-3.5 h-3.5" />
            )}
            <span>Create Grocery List</span>
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="flex items-center justify-between gap-4 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-3 text-xs font-medium">
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={onNavigateToGroceries}
            className="underline hover:no-underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open Grocery List
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-xs font-medium">
          {errorMsg}
        </div>
      )}

      {/* AI Meal Plan Generator Drawer */}
      {showGenerator && (
        <form
          onSubmit={handleGenerateAiPlan}
          className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-neutral-900">Generate Weekly Plan</h2>
            <span className="text-xs text-neutral-500">Uses your saved favorites &amp; pantry</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-neutral-700 mb-1">
                Dietary Focus &amp; Preferences
              </label>
              <input
                type="text"
                value={dietaryFocus}
                onChange={(e) => setDietaryFocus(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg"
                placeholder="High-protein Mediterranean, 30-min weeknights..."
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">Servings</label>
              <input
                type="number"
                min={1}
                max={12}
                value={servings}
                onChange={(e) => setServings(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg font-mono tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">Meals to Plan</label>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {PLANNER_SLOTS.map((slot) => {
                  const active = selectedMealTypes.includes(slot);
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() =>
                        setSelectedMealTypes((prev) =>
                          prev.includes(slot) ? prev.filter((s) => s !== slot) : [...prev, slot]
                        )
                      }
                      className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'
                      }`}
                    >
                      {slot}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowGenerator(false)}
              className="px-3.5 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-100 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isGeneratingPlan}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              {isGeneratingPlan && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Generate Week</span>
            </button>
          </div>
        </form>
      )}

      {/* 7-Day Planner Matrix */}
      <div className="bg-white border border-neutral-200 rounded-xl overflow-x-auto">
        <div className="min-w-[860px] divide-y divide-neutral-200">
          {/* Day Headers */}
          <div className="grid grid-cols-8 bg-neutral-50">
            <div className="p-3 text-xs font-semibold text-neutral-500 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              <span>Meal</span>
            </div>
            {DAYS_OF_WEEK.map((day) => (
              <div key={day} className="p-3 text-xs font-semibold text-neutral-800 border-l border-neutral-200">
                {day}
              </div>
            ))}
          </div>

          {PLANNER_SLOTS.map((mealType) => (
            <div key={mealType} className="grid grid-cols-8">
              <div className="p-3 text-xs font-medium text-neutral-600 bg-neutral-50/50 flex items-start">
                {mealType}
              </div>
              {DAYS_OF_WEEK.map((day) => {
                const cellItems = mealPlanItems.filter(
                  (item) => item.dayOfWeek === day && item.mealType === mealType
                );
                return (
                  <div
                    key={`${day}-${mealType}`}
                    className="p-2.5 border-l border-neutral-200 min-h-[104px] flex flex-col justify-between gap-2 hover:bg-neutral-50/50 transition-colors"
                  >
                    <div className="space-y-1.5">
                      {cellItems.map((item) => (
                        <div
                          key={item.id}
                          className="group p-2 rounded-lg bg-neutral-50 border border-neutral-200 space-y-1"
                        >
                          <div className="flex items-start justify-between gap-1">
                            <p className="text-xs font-medium text-neutral-900 leading-snug line-clamp-2">
                              {item.recipeTitle}
                            </p>
                            <button
                              type="button"
                              onClick={() => onDeleteSlot(item.id)}
                              aria-label="Remove meal"
                              className="opacity-0 group-hover:opacity-100 text-neutral-400 hover:text-red-600 transition-opacity shrink-0 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                          <p className="text-[11px] font-mono tabular-nums text-neutral-500">
                            {item.servings} serv
                          </p>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setEditingCell({ day, mealType });
                        setSelectedRecipeId(recipes[0]?.id || '');
                        setCustomTitle('');
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-neutral-400 hover:text-emerald-700 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Assign</span>
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Quick Assign Dialog */}
      {editingCell && (
        <div
          className="fixed inset-0 z-50 bg-neutral-950/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAssignCell}
            className="bg-white border border-neutral-200 rounded-xl w-full max-w-md p-5 space-y-4"
          >
            <h3 className="text-base font-semibold text-neutral-900">
              Schedule {editingCell.mealType} — {editingCell.day}
            </h3>

            {recipes.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Pick from Saved Recipes
                </label>
                <select
                  value={selectedRecipeId}
                  onChange={(e) => setSelectedRecipeId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg bg-white"
                >
                  <option value="">-- Or type a custom dish below --</option>
                  {recipes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {!selectedRecipeId && (
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Custom Meal Name
                </label>
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="e.g. Avocado toast with poached eggs"
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg"
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingCell(null)}
                className="px-3.5 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
              >
                Save to Plan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
