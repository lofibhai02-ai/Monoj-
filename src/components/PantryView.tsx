import React, { useMemo, useState } from 'react';
import { ChefHat, Heart, Loader2, Plus, Sparkles, Trash2 } from 'lucide-react';
import { VoiceControlWidget } from './VoiceControlWidget';
import {
  PANTRY_CATEGORIES,
  type PantryCategory,
  type PantryItem,
  type PantryRecipeSuggestion,
  type Recipe,
  type VoiceCommandResult,
} from '../types';

interface PantryViewProps {
  items: PantryItem[];
  onAddItems: (
    items: { name: string; quantity?: string; category?: PantryCategory; inStock?: boolean }[]
  ) => Promise<void>;
  onToggleStock: (id: string, inStock: boolean) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
  onSaveSuggestionAsRecipe: (
    suggestion: PantryRecipeSuggestion
  ) => Promise<Recipe>;
  onStartCookingRecipe: (recipe: Recipe) => void;
}

export const PantryView: React.FC<PantryViewProps> = ({
  items,
  onAddItems,
  onToggleStock,
  onDeleteItem,
  onSaveSuggestionAsRecipe,
  onStartCookingRecipe,
}) => {
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('');
  const [category, setCategory] = useState<PantryCategory>('Produce');

  const [preference, setPreference] = useState('Quick, flavorful weeknight meal');
  const [maxMinutes, setMaxMinutes] = useState(35);
  const [isGenerating, setIsGenerating] = useState(false);
  const [suggestions, setSuggestions] = useState<PantryRecipeSuggestion[]>([]);
  const [savedTitles, setSavedTitles] = useState<Set<string>>(new Set());
  const [errorMsg, setErrorMsg] = useState('');

  const inStockItems = useMemo(() => items.filter((i) => i.inStock), [items]);

  const grouped = useMemo(() => {
    const map = new Map<PantryCategory, PantryItem[]>();
    for (const c of PANTRY_CATEGORIES) map.set(c, []);
    for (const it of items) {
      const bucket = map.get(it.category) || map.get('Other')!;
      bucket.push(it);
    }
    return Array.from(map.entries()).filter(([, list]) => list.length > 0);
  }, [items]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    await onAddItems([
      {
        name: name.trim(),
        quantity: quantity.trim(),
        category,
        inStock: true,
      },
    ]);
    setName('');
    setQuantity('');
  }

  async function handleVoiceResult(result: VoiceCommandResult) {
    if (result.pantryItems && result.pantryItems.length > 0) {
      await onAddItems(
        result.pantryItems.map((p) => ({
          name: p.name,
          quantity: p.quantity,
          category: p.category,
          inStock: true,
        }))
      );
    }
  }

  async function handleGenerateFromPantry(e: React.FormEvent) {
    e.preventDefault();
    if (inStockItems.length === 0) {
      setErrorMsg('Mark at least one pantry ingredient as in stock first.');
      return;
    }
    setIsGenerating(true);
    setErrorMsg('');
    try {
      const resp = await fetch('/api/ai/pantry-recipes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pantryItems: inStockItems.map((i) => ({ name: i.name, quantity: i.quantity })),
          preference,
          maxMinutes,
          servings: 2,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || 'Could not generate pantry recipes.');
      setSuggestions(data.recipes || []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate recipes.');
    } finally {
      setIsGenerating(false);
    }
  }

  async function handleSaveAndOptionalCook(suggestion: PantryRecipeSuggestion, startCook: boolean) {
    const saved = await onSaveSuggestionAsRecipe(suggestion);
    setSavedTitles((prev) => new Set(prev).add(suggestion.title));
    if (startCook) {
      onStartCookingRecipe(saved);
    }
  }

  return (
    <div className="space-y-8">
      {/* Pantry-to-Recipe Chef */}
      <section className="bg-white border border-neutral-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-xl font-semibold text-neutral-900">Cook from Your Pantry</h1>
            <p className="text-xs text-neutral-500 tabular-nums">
              {inStockItems.length} ingredients currently in stock · AI creates dishes using what you have right now
            </p>
          </div>
        </div>

        <form onSubmit={handleGenerateFromPantry} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-6">
            <label className="block text-xs font-medium text-neutral-700 mb-1">
              Craving, Style, or Dietary Note
            </label>
            <input
              type="text"
              value={preference}
              onChange={(e) => setPreference(e.target.value)}
              placeholder="e.g. Comforting pasta, high-protein breakfast, spicy stir-fry"
              className="w-full px-3.5 py-2 text-sm border border-neutral-200 rounded-lg"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-neutral-700 mb-1">Max Time (min)</label>
            <input
              type="number"
              min={10}
              max={180}
              value={maxMinutes}
              onChange={(e) => setMaxMinutes(Number(e.target.value))}
              className="w-full px-3.5 py-2 text-sm border border-neutral-200 rounded-lg font-mono tabular-nums"
            />
          </div>
          <div className="md:col-span-3">
            <button
              type="submit"
              disabled={isGenerating || inStockItems.length === 0}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer"
            >
              {isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>Suggest Recipes</span>
            </button>
          </div>
        </form>

        {errorMsg && <p className="text-xs font-medium text-red-700">{errorMsg}</p>}

        {suggestions.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 pt-4 border-t border-neutral-200">
            {suggestions.map((sug, idx) => {
              const isSaved = savedTitles.has(sug.title);
              return (
                <article
                  key={idx}
                  className="border border-neutral-200 rounded-xl p-5 flex flex-col justify-between space-y-4 bg-neutral-50/50"
                >
                  <div className="space-y-2">
                    <h2 className="text-base font-semibold text-neutral-900 leading-snug">{sug.title}</h2>
                    <div className="text-xs text-neutral-500 tabular-nums">
                      <span>{sug.cuisine}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{sug.prepTimeMinutes + sug.cookTimeMinutes} min</span>
                      <span aria-hidden="true"> · </span>
                      <span>{sug.servings} servings</span>
                    </div>
                    <p className="text-xs text-neutral-600 leading-relaxed">{sug.description}</p>

                    <div className="pt-2 space-y-1">
                      <p className="text-[11px] font-semibold text-neutral-700">
                        Ingredients ({sug.ingredients.length})
                      </p>
                      <p className="text-xs text-neutral-600 leading-relaxed">
                        {sug.ingredients.map((i) => i.name).join(', ')}
                      </p>
                      {sug.missingIngredients.length > 0 && (
                        <p className="text-[11px] text-amber-800 pt-1">
                          Optional missing: {sug.missingIngredients.join(', ')}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-3 border-t border-neutral-200">
                    <button
                      type="button"
                      onClick={() => handleSaveAndOptionalCook(sug, true)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <ChefHat className="w-3.5 h-3.5" />
                      <span>Cook Now</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveAndOptionalCook(sug, false)}
                      disabled={isSaved}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-neutral-700 bg-white border border-neutral-200 hover:bg-neutral-50 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
                    >
                      <Heart className={`w-3.5 h-3.5 ${isSaved ? 'fill-red-600 text-red-600' : ''}`} />
                      <span>{isSaved ? 'Saved' : 'Save'}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Voice Add to Pantry */}
      <VoiceControlWidget
        context="pantry"
        placeholder='Speak or type: "Add 6 eggs, spinach, and arborio rice to my pantry"'
        onResult={handleVoiceResult}
      />

      {/* Manual Add Pantry Item */}
      <form
        onSubmit={handleAdd}
        className="bg-white border border-neutral-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
      >
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Add pantry ingredient..."
          className="sm:col-span-5 px-3 py-2 text-sm border border-neutral-200 rounded-lg"
        />
        <input
          type="text"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          placeholder="Approx quantity (e.g. 1 bag)"
          className="sm:col-span-3 px-3 py-2 text-sm border border-neutral-200 rounded-lg"
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as PantryCategory)}
          className="sm:col-span-3 px-2.5 py-2 text-xs border border-neutral-200 rounded-lg bg-white"
        >
          {PANTRY_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={!name.trim()}
          className="sm:col-span-1 inline-flex items-center justify-center px-3 py-2 text-xs font-medium text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
          aria-label="Add pantry item"
        >
          <Plus className="w-4 h-4" />
        </button>
      </form>

      {/* Pantry Inventory Grid */}
      {grouped.length === 0 ? (
        <div className="bg-white border border-neutral-200 rounded-xl p-10 text-center space-y-2">
          <h2 className="text-base font-semibold text-neutral-900">Your pantry inventory is empty</h2>
          <p className="text-sm text-neutral-500">
            Add ingredients you currently have at home so AI can craft recipes around them.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {grouped.map(([cat, list]) => (
            <section key={cat} className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 bg-neutral-50 border-b border-neutral-200 flex items-center justify-between">
                <h2 className="text-xs font-semibold text-neutral-800">{cat}</h2>
                <span className="text-xs font-mono tabular-nums text-neutral-500">{list.length}</span>
              </div>
              <ul className="divide-y divide-neutral-100">
                {list.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                    <button
                      type="button"
                      onClick={() => onToggleStock(item.id, !item.inStock)}
                      className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <span
                        className={`text-xs font-medium px-1.5 py-0.5 rounded border shrink-0 ${
                          item.inStock
                            ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
                            : 'text-neutral-400 bg-neutral-50 border-neutral-200'
                        }`}
                      >
                        {item.inStock ? 'In' : 'Out'}
                      </span>
                      <span
                        className={`text-sm truncate ${
                          item.inStock ? 'text-neutral-900 font-medium' : 'text-neutral-400 line-through'
                        }`}
                      >
                        {item.name}
                      </span>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      {item.quantity && (
                        <span className="text-xs font-mono tabular-nums text-neutral-500">
                          {item.quantity}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteItem(item.id)}
                        className="p-1 text-neutral-400 hover:text-red-600 transition-colors cursor-pointer"
                        aria-label={`Delete ${item.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
