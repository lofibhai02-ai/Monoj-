import React, { useMemo, useState } from 'react';
import { ChefHat, Heart, Plus, Search, CalendarPlus, Loader2, Utensils } from 'lucide-react';
import type { Recipe } from '../types';

interface RecipesViewProps {
  recipes: Recipe[];
  loading: boolean;
  onCreateNew: () => void;
  onOpenRecipe: (recipe: Recipe) => void;
  onToggleFavorite: (recipe: Recipe) => Promise<void>;
  onStartCooking: (recipe: Recipe) => void;
  onQuickSchedule: (recipe: Recipe) => void;
  onLoadStarter: () => Promise<void>;
}

const FILTER_TABS = ['All', 'Favorites', 'Breakfast', 'Lunch', 'Dinner'] as const;

export const RecipesView: React.FC<RecipesViewProps> = ({
  recipes,
  loading,
  onCreateNew,
  onOpenRecipe,
  onToggleFavorite,
  onStartCooking,
  onQuickSchedule,
  onLoadStarter,
}) => {
  const [filter, setFilter] = useState<(typeof FILTER_TABS)[number]>('All');
  const [search, setSearch] = useState('');
  const [seeding, setSeeding] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return recipes.filter((r) => {
      if (filter === 'Favorites' && !r.isFavorite) return false;
      if (filter !== 'All' && filter !== 'Favorites' && r.category !== filter) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.cuisine.toLowerCase().includes(q) ||
        r.ingredients.some((i) => i.name.toLowerCase().includes(q))
      );
    });
  }, [recipes, filter, search]);

  async function handleStarter() {
    setSeeding(true);
    try {
      await onLoadStarter();
    } finally {
      setSeeding(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Editorial Hero Banner */}
      <section className="relative rounded-xl overflow-hidden border border-neutral-200 bg-neutral-900">
        <img
          src="/src/assets/images/culinary_hero_prep_1796915425581.jpg"
          alt="Fresh kitchen ingredients arranged on slate stone"
          referrerPolicy="no-referrer"
          className="w-full h-56 sm:h-64 object-cover opacity-80"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/15" />
        <div className="absolute inset-0 p-6 sm:p-8 flex flex-col justify-end">
          <div className="max-w-2xl space-y-2">
            <h1 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
              Your Favorite Recipes &amp; Daily Mise en Place
            </h1>
            <p className="text-sm text-neutral-200 leading-relaxed">
              Save dishes you love, build weekly meal plans with AI-consolidated grocery lists, and cook step by step with hands-free audio guidance.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onCreateNew}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-600 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Recipe</span>
              </button>
              {recipes.length === 0 && !loading && (
                <button
                  type="button"
                  onClick={handleStarter}
                  disabled={seeding}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-neutral-900 bg-white hover:bg-neutral-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  {seeding && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Load Starter Recipes &amp; Pantry</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-neutral-100 rounded-lg overflow-x-auto">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === tab
                  ? 'bg-white text-neutral-900 shadow-xs'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search recipes or ingredients..."
            className="w-full pl-9 pr-3.5 py-2 text-sm bg-white border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
          />
        </div>
      </div>

      {/* Recipe Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="bg-white border border-neutral-200 rounded-xl overflow-hidden animate-pulse">
              <div className="aspect-[4/3] bg-neutral-100" />
              <div className="p-5 space-y-3">
                <div className="h-4 bg-neutral-100 rounded w-3/4" />
                <div className="h-3 bg-neutral-100 rounded w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-neutral-200 rounded-xl p-10 text-center space-y-3">
          <Utensils className="w-8 h-8 text-neutral-400 mx-auto" />
          <h2 className="text-base font-semibold text-neutral-900">
            {recipes.length === 0 ? 'Your recipe collection is empty' : 'No matching recipes found'}
          </h2>
          <p className="text-sm text-neutral-500 max-w-md mx-auto">
            {recipes.length === 0
              ? 'Add your own favorite dishes, draft one with AI, or load our 4 starter kitchen recipes to explore.'
              : 'Try clearing your search or switching category filters.'}
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onCreateNew}
              className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer"
            >
              Create First Recipe
            </button>
            {recipes.length === 0 && (
              <button
                type="button"
                onClick={handleStarter}
                disabled={seeding}
                className="px-4 py-2 text-xs font-medium text-neutral-700 border border-neutral-200 hover:bg-neutral-50 rounded-lg transition-colors cursor-pointer"
              >
                {seeding ? 'Loading...' : 'Load Starter Kitchen'}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((recipe) => {
            const totalMin = recipe.prepTimeMinutes + recipe.cookTimeMinutes;
            return (
              <article
                key={recipe.id}
                className="bg-white border border-neutral-200 rounded-xl overflow-hidden flex flex-col transition-colors hover:border-neutral-300"
              >
                <div
                  onClick={() => onOpenRecipe(recipe)}
                  className="aspect-[4/3] bg-neutral-100 relative overflow-hidden cursor-pointer group"
                >
                  {recipe.imageUrl ? (
                    <img
                      src={recipe.imageUrl}
                      alt={recipe.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-neutral-100 to-neutral-200 flex flex-col items-center justify-center text-neutral-400 p-4 text-center">
                      <ChefHat className="w-8 h-8 mb-2" />
                      <span className="text-xs font-medium text-neutral-500">{recipe.cuisine}</span>
                    </div>
                  )}
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h2
                        onClick={() => onOpenRecipe(recipe)}
                        className="text-base font-semibold text-neutral-900 leading-snug cursor-pointer hover:text-emerald-800 transition-colors"
                      >
                        {recipe.title}
                      </h2>
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(recipe)}
                        aria-label={recipe.isFavorite ? 'Remove from favorites' : 'Mark as favorite'}
                        className="p-1 text-neutral-400 hover:text-red-600 transition-colors shrink-0 cursor-pointer"
                      >
                        <Heart
                          className={`w-4 h-4 ${
                            recipe.isFavorite ? 'fill-red-600 text-red-600' : ''
                          }`}
                        />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-neutral-500 tabular-nums">
                      <span>{recipe.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{totalMin} min</span>
                      <span aria-hidden="true">·</span>
                      <span>{recipe.servings} servings</span>
                    </div>

                    {recipe.description && (
                      <p className="text-xs text-neutral-600 line-clamp-2 leading-relaxed pt-1">
                        {recipe.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-neutral-100">
                    <button
                      type="button"
                      onClick={() => onStartCooking(recipe)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <ChefHat className="w-3.5 h-3.5" />
                      <span>Cook Mode</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onQuickSchedule(recipe)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <CalendarPlus className="w-3.5 h-3.5" />
                      <span>Plan</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
