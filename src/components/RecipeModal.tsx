import React, { useState } from 'react';
import {
  X,
  Plus,
  Trash2,
  Loader2,
  ChefHat,
  Heart,
  CalendarPlus,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import {
  GROCERY_AISLES,
  RECIPE_CATEGORIES,
  type GroceryAisle,
  type Recipe,
  type RecipeCategory,
  type RecipeIngredient,
  type RecipeStep,
} from '../types';

interface RecipeModalProps {
  recipe: Recipe | null;
  mode: 'view' | 'edit' | 'create';
  onClose: () => void;
  onSave: (
    data: Omit<Recipe, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
  onStartCooking?: (recipe: Recipe) => void;
  onAddIngredientsToGrocery?: (recipe: Recipe) => Promise<void>;
  onQuickSchedule?: (recipe: Recipe) => void;
  onToggleFavorite?: (recipe: Recipe) => Promise<void>;
}

const EMPTY_FORM = {
  title: '',
  description: '',
  category: 'Dinner' as RecipeCategory,
  cuisine: 'Home Kitchen',
  prepTimeMinutes: 15,
  cookTimeMinutes: 20,
  servings: 2,
  imageUrl: '',
  isFavorite: true,
  ingredients: [{ name: '', amount: '', unit: '', aisle: 'Produce' as GroceryAisle }],
  steps: [{ stepNumber: 1, instruction: '', durationSeconds: 0, tip: '' }],
};

export const RecipeModal: React.FC<RecipeModalProps> = ({
  recipe,
  mode: initialMode,
  onClose,
  onSave,
  onDelete,
  onStartCooking,
  onAddIngredientsToGrocery,
  onQuickSchedule,
  onToggleFavorite,
}) => {
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>(initialMode);
  const [aiIdea, setAiIdea] = useState('');
  const [isDrafting, setIsDrafting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [addedFeedback, setAddedFeedback] = useState('');

  const [form, setForm] = useState(() => {
    if (recipe) {
      return {
        title: recipe.title,
        description: recipe.description,
        category: recipe.category,
        cuisine: recipe.cuisine,
        prepTimeMinutes: recipe.prepTimeMinutes,
        cookTimeMinutes: recipe.cookTimeMinutes,
        servings: recipe.servings,
        imageUrl: recipe.imageUrl,
        isFavorite: recipe.isFavorite,
        ingredients: recipe.ingredients.length > 0 ? recipe.ingredients : EMPTY_FORM.ingredients,
        steps: recipe.steps.length > 0 ? recipe.steps : EMPTY_FORM.steps,
      };
    }
    return EMPTY_FORM;
  });

  async function handleAiDraft() {
    if (!aiIdea.trim() || isDrafting) return;
    setIsDrafting(true);
    setErrorMsg('');
    try {
      const resp = await fetch('/api/ai/draft-recipe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idea: aiIdea }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || 'Could not structure recipe.');
      const r = data.recipe;
      setForm((prev) => ({
        ...prev,
        title: r.title || prev.title,
        description: r.description || '',
        category: r.category || 'Dinner',
        cuisine: r.cuisine || 'Home Kitchen',
        prepTimeMinutes: Number(r.prepTimeMinutes) || 15,
        cookTimeMinutes: Number(r.cookTimeMinutes) || 20,
        servings: Number(r.servings) || 2,
        ingredients: Array.isArray(r.ingredients) && r.ingredients.length > 0 ? r.ingredients : prev.ingredients,
        steps: Array.isArray(r.steps) && r.steps.length > 0 ? r.steps : prev.steps,
      }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to draft recipe.');
    } finally {
      setIsDrafting(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim()) {
      setErrorMsg('Please enter a recipe title.');
      return;
    }
    const cleanIngredients: RecipeIngredient[] = form.ingredients
      .filter((i) => i.name.trim())
      .map((i) => ({
        name: i.name.trim(),
        amount: i.amount.trim(),
        unit: i.unit.trim(),
        aisle: i.aisle,
      }));
    const cleanSteps: RecipeStep[] = form.steps
      .filter((s) => s.instruction.trim())
      .map((s, idx) => ({
        stepNumber: idx + 1,
        instruction: s.instruction.trim(),
        durationSeconds: Math.max(0, Math.round(Number(s.durationSeconds) || 0)),
        tip: s.tip.trim(),
      }));

    if (cleanIngredients.length === 0 || cleanSteps.length === 0) {
      setErrorMsg('Please add at least one ingredient and one cooking step.');
      return;
    }

    setIsSaving(true);
    setErrorMsg('');
    try {
      await onSave(
        {
          ...form,
          title: form.title.trim(),
          description: form.description.trim(),
          cuisine: form.cuisine.trim() || 'Home Kitchen',
          prepTimeMinutes: Math.max(0, Math.round(Number(form.prepTimeMinutes) || 0)),
          cookTimeMinutes: Math.max(0, Math.round(Number(form.cookTimeMinutes) || 0)),
          servings: Math.max(1, Math.round(Number(form.servings) || 2)),
          ingredients: cleanIngredients,
          steps: cleanSteps,
        },
        mode === 'edit' && recipe ? recipe.id : undefined
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save recipe.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-neutral-950/45 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-neutral-200 rounded-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-neutral-200">
          <h2 className="text-lg font-semibold text-neutral-900 truncate">
            {mode === 'create' ? 'New Recipe' : mode === 'edit' ? `Edit: ${recipe?.title}` : recipe?.title}
          </h2>
          <div className="flex items-center gap-2 shrink-0">
            {mode === 'view' && recipe && (
              <>
                {onToggleFavorite && (
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(recipe)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-neutral-200 rounded-lg hover:bg-neutral-50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Heart
                      className={`w-3.5 h-3.5 ${
                        recipe.isFavorite ? 'fill-red-600 text-red-600' : 'text-neutral-500'
                      }`}
                    />
                    <span>{recipe.isFavorite ? 'Saved' : 'Favorite'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMode('edit')}
                  className="px-3 py-1.5 text-xs font-medium text-neutral-700 border border-neutral-200 rounded-lg hover:bg-neutral-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Edit
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="p-1.5 text-neutral-500 hover:text-neutral-900 rounded-lg hover:bg-neutral-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {mode === 'view' && recipe ? (
            <>
              <div className="flex flex-col sm:flex-row gap-6">
                <div className="w-full sm:w-56 aspect-[4/3] rounded-lg overflow-hidden bg-neutral-100 border border-neutral-200 shrink-0">
                  {recipe.imageUrl ? (
                    <img
                      src={recipe.imageUrl}
                      alt={recipe.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-neutral-400">
                      <ChefHat className="w-10 h-10" />
                    </div>
                  )}
                </div>
                <div className="flex-1 space-y-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 tabular-nums">
                    <span className="font-medium text-neutral-700">{recipe.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{recipe.cuisine}</span>
                    <span aria-hidden="true">·</span>
                    <span>{recipe.prepTimeMinutes}m prep</span>
                    <span aria-hidden="true">·</span>
                    <span>{recipe.cookTimeMinutes}m cook</span>
                    <span aria-hidden="true">·</span>
                    <span>{recipe.servings} servings</span>
                  </div>
                  <p className="text-sm text-neutral-700 leading-relaxed">{recipe.description}</p>
                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    {onStartCooking && (
                      <button
                        type="button"
                        onClick={() => {
                          onStartCooking(recipe);
                          onClose();
                        }}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <ChefHat className="w-4 h-4" />
                        <span>Start Audio Cooking</span>
                      </button>
                    )}
                    {onQuickSchedule && (
                      <button
                        type="button"
                        onClick={() => {
                          onQuickSchedule(recipe);
                          onClose();
                        }}
                        className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-neutral-700 border border-neutral-200 hover:bg-neutral-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <CalendarPlus className="w-4 h-4" />
                        <span>Add to Meal Plan</span>
                      </button>
                    )}
                    {onAddIngredientsToGrocery && (
                      <button
                        type="button"
                        onClick={async () => {
                          await onAddIngredientsToGrocery(recipe);
                          setAddedFeedback('Ingredients added to your grocery list.');
                        }}
                        className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-neutral-700 border border-neutral-200 hover:bg-neutral-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <ShoppingBag className="w-4 h-4" />
                        <span>Send to Groceries</span>
                      </button>
                    )}
                  </div>
                  {addedFeedback && <p className="text-xs text-emerald-700 font-medium">{addedFeedback}</p>}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4 border-t border-neutral-200">
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-neutral-900">Ingredients</h3>
                  <ul className="space-y-2 text-sm">
                    {recipe.ingredients.map((ing, idx) => (
                      <li key={idx} className="flex items-baseline justify-between gap-2 py-1 border-b border-neutral-100">
                        <span className="text-neutral-800">{ing.name}</span>
                        <span className="text-xs font-mono tabular-nums text-neutral-500 shrink-0">
                          {[ing.amount, ing.unit].filter(Boolean).join(' ')}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="md:col-span-2 space-y-3">
                  <h3 className="text-sm font-semibold text-neutral-900">Preparation Steps</h3>
                  <ol className="space-y-4">
                    {recipe.steps.map((step, idx) => (
                      <li key={idx} className="flex gap-3">
                        <span className="font-mono text-xs font-semibold text-emerald-700 tabular-nums pt-0.5 shrink-0">
                          {String(idx + 1).padStart(2, '0')}.
                        </span>
                        <div className="space-y-1">
                          <p className="text-sm text-neutral-800 leading-relaxed">{step.instruction}</p>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-neutral-500">
                            {step.durationSeconds > 0 && (
                              <span className="font-mono tabular-nums">
                                Timer: {Math.round(step.durationSeconds / 60)} min
                              </span>
                            )}
                            {step.tip && <span>Tip: {step.tip}</span>}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            </>
          ) : (
            <form id="recipe-form" onSubmit={handleSubmit} className="space-y-6">
              {mode === 'create' && (
                <div className="bg-neutral-50 border border-neutral-200 rounded-lg p-4 space-y-2.5">
                  <label className="block text-xs font-semibold text-neutral-800">
                    Structure from dish idea or pasted recipe text (Optional)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={aiIdea}
                      onChange={(e) => setAiIdea(e.target.value)}
                      placeholder="e.g. Crispy miso butter salmon bowl with cucumber and jasmine rice for 2"
                      className="flex-1 px-3 py-2 text-sm bg-white border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
                    />
                    <button
                      type="button"
                      onClick={handleAiDraft}
                      disabled={isDrafting || !aiIdea.trim()}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
                    >
                      {isDrafting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                      <span>Auto-Format</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-neutral-700 mb-1">Recipe Title</label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
                    placeholder="Herb-Crusted Salmon"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-neutral-700 mb-1">Description</label>
                  <textarea
                    rows={2}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
                    placeholder="Short culinary note about flavors or occasion..."
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value as RecipeCategory })}
                    className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg bg-white"
                  >
                    {RECIPE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">Cuisine</label>
                  <input
                    type="text"
                    value={form.cuisine}
                    onChange={(e) => setForm({ ...form, cuisine: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2 sm:col-span-2">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">Prep (min)</label>
                    <input
                      type="number"
                      min={0}
                      max={1440}
                      value={form.prepTimeMinutes}
                      onChange={(e) => setForm({ ...form, prepTimeMinutes: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">Cook (min)</label>
                    <input
                      type="number"
                      min={0}
                      max={1440}
                      value={form.cookTimeMinutes}
                      onChange={(e) => setForm({ ...form, cookTimeMinutes: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">Servings</label>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={form.servings}
                      onChange={(e) => setForm({ ...form, servings: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg font-mono tabular-nums"
                    />
                  </div>
                </div>
              </div>

              {/* Ingredients Editor */}
              <div className="space-y-2.5 pt-2 border-t border-neutral-200">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-neutral-900">Ingredients</h3>
                  <button
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        ingredients: [
                          ...form.ingredients,
                          { name: '', amount: '', unit: '', aisle: 'Produce' },
                        ],
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Ingredient</span>
                  </button>
                </div>
                <div className="space-y-2">
                  {form.ingredients.map((ing, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        placeholder="Ingredient"
                        value={ing.name}
                        onChange={(e) => {
                          const next = [...form.ingredients];
                          next[idx] = { ...ing, name: e.target.value };
                          setForm({ ...form, ingredients: next });
                        }}
                        className="col-span-5 px-2.5 py-1.5 text-sm border border-neutral-200 rounded-lg"
                      />
                      <input
                        type="text"
                        placeholder="Amt"
                        value={ing.amount}
                        onChange={(e) => {
                          const next = [...form.ingredients];
                          next[idx] = { ...ing, amount: e.target.value };
                          setForm({ ...form, ingredients: next });
                        }}
                        className="col-span-2 px-2.5 py-1.5 text-sm border border-neutral-200 rounded-lg font-mono tabular-nums"
                      />
                      <input
                        type="text"
                        placeholder="Unit"
                        value={ing.unit}
                        onChange={(e) => {
                          const next = [...form.ingredients];
                          next[idx] = { ...ing, unit: e.target.value };
                          setForm({ ...form, ingredients: next });
                        }}
                        className="col-span-2 px-2.5 py-1.5 text-sm border border-neutral-200 rounded-lg"
                      />
                      <select
                        value={ing.aisle}
                        onChange={(e) => {
                          const next = [...form.ingredients];
                          next[idx] = { ...ing, aisle: e.target.value as GroceryAisle };
                          setForm({ ...form, ingredients: next });
                        }}
                        className="col-span-2 px-2 py-1.5 text-xs border border-neutral-200 rounded-lg bg-white"
                      >
                        {GROCERY_AISLES.map((a) => (
                          <option key={a} value={a}>
                            {a}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          if (form.ingredients.length <= 1) return;
                          setForm({
                            ...form,
                            ingredients: form.ingredients.filter((_, i) => i !== idx),
                          });
                        }}
                        className="col-span-1 p-1.5 text-neutral-400 hover:text-red-600 cursor-pointer"
                        aria-label="Remove ingredient"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Steps Editor */}
              <div className="space-y-2.5 pt-2 border-t border-neutral-200">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-neutral-900">Steps &amp; Timers</h3>
                  <button
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        steps: [
                          ...form.steps,
                          {
                            stepNumber: form.steps.length + 1,
                            instruction: '',
                            durationSeconds: 0,
                            tip: '',
                          },
                        ],
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Step</span>
                  </button>
                </div>
                <div className="space-y-3">
                  {form.steps.map((step, idx) => (
                    <div key={idx} className="p-3 bg-neutral-50 border border-neutral-200 rounded-lg space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-mono font-semibold text-neutral-600">
                          Step {idx + 1}
                        </span>
                        <div className="flex items-center gap-3">
                          <label className="flex items-center gap-1.5 text-xs text-neutral-600">
                            <span>Timer (sec):</span>
                            <input
                              type="number"
                              min={0}
                              value={step.durationSeconds}
                              onChange={(e) => {
                                const next = [...form.steps];
                                next[idx] = { ...step, durationSeconds: Number(e.target.value) };
                                setForm({ ...form, steps: next });
                              }}
                              className="w-20 px-2 py-1 text-xs bg-white border border-neutral-200 rounded font-mono tabular-nums"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              if (form.steps.length <= 1) return;
                              setForm({
                                ...form,
                                steps: form.steps.filter((_, i) => i !== idx),
                              });
                            }}
                            className="p-1 text-neutral-400 hover:text-red-600 cursor-pointer"
                            aria-label="Remove step"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      <textarea
                        rows={2}
                        placeholder="Clear instruction for this step..."
                        value={step.instruction}
                        onChange={(e) => {
                          const next = [...form.steps];
                          next[idx] = { ...step, instruction: e.target.value };
                          setForm({ ...form, steps: next });
                        }}
                        className="w-full px-3 py-1.5 text-sm bg-white border border-neutral-200 rounded-lg"
                      />
                      <input
                        type="text"
                        placeholder="Optional spoken tip (e.g. Watch for golden edges)"
                        value={step.tip}
                        onChange={(e) => {
                          const next = [...form.steps];
                          next[idx] = { ...step, tip: e.target.value };
                          setForm({ ...form, steps: next });
                        }}
                        className="w-full px-3 py-1.5 text-xs bg-white border border-neutral-200 rounded-lg"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {errorMsg && <p className="text-sm text-red-700 font-medium">{errorMsg}</p>}
            </form>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-t border-neutral-200 bg-neutral-50">
          {mode === 'edit' && recipe && onDelete ? (
            <button
              type="button"
              onClick={async () => {
                await onDelete(recipe.id);
                onClose();
              }}
              className="px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
            >
              Delete Recipe
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-200/60 rounded-lg transition-colors cursor-pointer"
            >
              Close
            </button>
            {(mode === 'create' || mode === 'edit') && (
              <button
                type="submit"
                form="recipe-form"
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
              >
                {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{mode === 'edit' ? 'Save Changes' : 'Save Recipe'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
