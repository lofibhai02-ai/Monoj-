import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  ShoppingBag,
  Square,
  Timer,
  Volume2,
  ChefHat,
  Plus,
} from 'lucide-react';
import { VoiceControlWidget } from './VoiceControlWidget';
import { playTimerChime, speakWithGuidance, stopSpeaking } from '../lib/audio';
import type { GroceryAisle, PantryCategory, Recipe, VoiceCommandResult } from '../types';

interface CookingSessionViewProps {
  recipe: Recipe | null;
  recipes: Recipe[];
  onSelectRecipe: (recipe: Recipe) => void;
  onAddGroceries: (
    items: {
      name: string;
      amount?: string;
      unit?: string;
      aisle?: GroceryAisle;
      source: 'voice' | 'recipe';
      note?: string;
    }[]
  ) => Promise<void>;
  onAddPantryItems: (
    items: { name: string; quantity?: string; category?: PantryCategory; inStock?: boolean }[]
  ) => Promise<void>;
}

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const CookingSessionView: React.FC<CookingSessionViewProps> = ({
  recipe,
  recipes,
  onSelectRecipe,
  onAddGroceries,
  onAddPantryItems,
}) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const [timerRemaining, setTimerRemaining] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const [voiceLog, setVoiceLog] = useState<string[]>([]);

  const currentStep = recipe?.steps[stepIdx] ?? null;

  // Reset step & timer when recipe changes
  useEffect(() => {
    setStepIdx(0);
    setTimerRunning(false);
    setTimerRemaining(recipe?.steps[0]?.durationSeconds ?? 0);
    setVoiceLog([]);
    stopSpeaking();
    return () => stopSpeaking();
  }, [recipe?.id]);

  // Update timer preset & optionally speak when step changes
  useEffect(() => {
    if (!recipe || !currentStep) return;
    setTimerRunning(false);
    setTimerRemaining(currentStep.durationSeconds || 0);
    if (autoSpeak) {
      const spoken = `Step ${stepIdx + 1} of ${recipe.steps.length}. ${currentStep.instruction}${
        currentStep.tip ? ` Chef tip: ${currentStep.tip}` : ''
      }`;
      void speakWithGuidance(spoken, {
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
      });
    }
  }, [stepIdx, recipe?.id]);

  // Countdown tick
  useEffect(() => {
    if (!timerRunning) return;
    if (timerRemaining <= 0) {
      setTimerRunning(false);
      playTimerChime();
      void speakWithGuidance('Timer finished! Ready for the next step.', {
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
      });
      return;
    }
    const id = window.setInterval(() => {
      setTimerRemaining((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, timerRemaining]);

  function speakCurrentStep() {
    if (!recipe || !currentStep) return;
    const spoken = `Step ${stepIdx + 1}. ${currentStep.instruction}${
      currentStep.tip ? ` Tip: ${currentStep.tip}` : ''
    }`;
    void speakWithGuidance(spoken, {
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
    });
  }

  function speakIngredients() {
    if (!recipe) return;
    const listText = recipe.ingredients
      .map((i) => `${[i.amount, i.unit].filter(Boolean).join(' ')} ${i.name}`.trim())
      .join(', ');
    void speakWithGuidance(`Ingredients for ${recipe.title}: ${listText}`, {
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
    });
  }

  async function handleVoiceResult(result: VoiceCommandResult) {
    if (result.intent === 'add_grocery' && result.groceryItems.length > 0) {
      await onAddGroceries(
        result.groceryItems.map((g) => ({
          name: g.name,
          amount: g.amount,
          unit: g.unit,
          aisle: g.aisle,
          source: 'voice',
          note: recipe ? `Added while cooking ${recipe.title}` : 'Added via voice',
        }))
      );
      setVoiceLog((prev) => [
        `Added to Groceries: ${result.groceryItems.map((i) => i.name).join(', ')}`,
        ...prev.slice(0, 4),
      ]);
      return;
    }

    if (result.intent === 'add_pantry' && result.pantryItems.length > 0) {
      await onAddPantryItems(
        result.pantryItems.map((p) => ({
          name: p.name,
          quantity: p.quantity,
          category: p.category,
          inStock: true,
        }))
      );
      setVoiceLog((prev) => [
        `Added to Pantry: ${result.pantryItems.map((i) => i.name).join(', ')}`,
        ...prev.slice(0, 4),
      ]);
      return;
    }

    if (result.intent === 'cooking_nav' && recipe) {
      switch (result.navAction) {
        case 'next':
          setStepIdx((i) => Math.min(recipe.steps.length - 1, i + 1));
          break;
        case 'prev':
          setStepIdx((i) => Math.max(0, i - 1));
          break;
        case 'repeat':
          speakCurrentStep();
          break;
        case 'ingredients':
          speakIngredients();
          break;
        case 'start_timer': {
          const secs = result.timerSeconds > 0 ? result.timerSeconds : currentStep?.durationSeconds || 300;
          setTimerRemaining(secs);
          setTimerRunning(true);
          void speakWithGuidance(`Timer started for ${Math.round(secs / 60)} minutes.`);
          break;
        }
        case 'pause_timer':
          setTimerRunning(false);
          void speakWithGuidance('Timer paused.');
          break;
        default:
          break;
      }
      return;
    }

    if (result.intent === 'cooking_question' && result.spokenResponse) {
      void speakWithGuidance(result.spokenResponse, {
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
      });
    }
  }

  if (!recipe) {
    return (
      <div className="bg-white border border-neutral-200 rounded-xl p-8 space-y-6">
        <div className="max-w-xl space-y-2">
          <ChefHat className="w-8 h-8 text-emerald-700" />
          <h1 className="text-xl font-semibold text-neutral-900">Guided Cooking Mode</h1>
          <p className="text-sm text-neutral-600">
            Select a recipe below to launch step-by-step audio guidance, built-in countdown timers, and hands-free voice grocery adding while your hands are busy.
          </p>
        </div>

        {recipes.length === 0 ? (
          <p className="text-sm text-neutral-500">Save a recipe first to start a guided cooking session.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {recipes.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => onSelectRecipe(r)}
                className="text-left p-4 border border-neutral-200 rounded-xl hover:border-emerald-700 transition-colors cursor-pointer space-y-1.5"
              >
                <p className="text-sm font-semibold text-neutral-900">{r.title}</p>
                <p className="text-xs text-neutral-500 tabular-nums">
                  {r.steps.length} steps · {r.prepTimeMinutes + r.cookTimeMinutes} min
                </p>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Session Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white border border-neutral-200 rounded-xl p-5">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold text-neutral-900">{recipe.title}</h1>
          <p className="text-xs text-neutral-500 tabular-nums">
            Step {stepIdx + 1} of {recipe.steps.length} · {recipe.servings} servings · {recipe.cuisine}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs font-medium text-neutral-700 cursor-pointer">
            <input
              type="checkbox"
              checked={autoSpeak}
              onChange={(e) => setAutoSpeak(e.target.checked)}
              className="rounded border-neutral-300 text-emerald-700 focus:ring-emerald-700"
            />
            <span className="whitespace-nowrap">Auto-read steps</span>
          </label>

          <button
            type="button"
            onClick={speakIngredients}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-neutral-700 border border-neutral-200 hover:bg-neutral-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>Read Ingredients</span>
          </button>

          {isSpeaking && (
            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                setIsSpeaking(false);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg whitespace-nowrap cursor-pointer"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>Stop Audio</span>
            </button>
          )}
        </div>
      </div>

      {/* Hands-Free Continuous Voice Command Bar */}
      <VoiceControlWidget
        context="cooking"
        activeRecipeTitle={recipe.title}
        currentStepText={currentStep?.instruction}
        continuous={true}
        placeholder='Say "Next step", "Add garlic and olive oil to grocery list", or ask a substitution question...'
        onResult={handleVoiceResult}
      />

      {voiceLog.length > 0 && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-emerald-900">
          <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
          {voiceLog.map((entry, idx) => (
            <span key={idx} className="font-medium">
              {entry}
            </span>
          ))}
        </div>
      )}

      {/* Main Split: Active Step Spotlight + Ingredients/Steps Rail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Step Spotlight */}
        <div className="lg:col-span-8 bg-white border border-neutral-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between gap-4">
            <span className="font-mono text-sm font-semibold text-emerald-700 tabular-nums">
              Step {String(stepIdx + 1).padStart(2, '0')} / {String(recipe.steps.length).padStart(2, '0')}
            </span>

            <button
              type="button"
              onClick={speakCurrentStep}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Speak Step</span>
            </button>
          </div>

          <p className="font-serif text-xl sm:text-2xl text-neutral-900 leading-relaxed">
            {currentStep?.instruction}
          </p>

          {currentStep?.tip && (
            <div className="p-4 bg-neutral-50 border border-neutral-200 rounded-lg text-sm text-neutral-700">
              <span className="font-semibold text-neutral-900">Chef Tip: </span>
              {currentStep.tip}
            </div>
          )}

          {/* Step Timer Console */}
          <div className="pt-4 border-t border-neutral-200 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Timer className={`w-5 h-5 ${timerRunning ? 'text-amber-600' : 'text-neutral-500'}`} />
              <span className="font-mono text-2xl font-semibold tabular-nums text-neutral-900">
                {formatSeconds(timerRemaining)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (timerRemaining === 0) {
                    setTimerRemaining(currentStep?.durationSeconds || 300);
                  }
                  setTimerRunning((r) => !r);
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  timerRunning
                    ? 'bg-amber-600 text-white hover:bg-amber-700'
                    : 'bg-neutral-900 text-white hover:bg-neutral-800'
                }`}
              >
                {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{timerRunning ? 'Pause' : 'Start Timer'}</span>
              </button>
              <button
                type="button"
                onClick={() => setTimerRemaining((t) => t + 60)}
                className="px-3 py-2 text-xs font-medium text-neutral-700 border border-neutral-200 hover:bg-neutral-50 rounded-lg font-mono tabular-nums cursor-pointer"
              >
                +1m
              </button>
              <button
                type="button"
                onClick={() => {
                  setTimerRunning(false);
                  setTimerRemaining(currentStep?.durationSeconds || 0);
                }}
                className="p-2 text-neutral-500 hover:text-neutral-900 border border-neutral-200 rounded-lg cursor-pointer"
                aria-label="Reset timer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Step Navigation */}
          <div className="flex items-center justify-between gap-4 pt-4 border-t border-neutral-200">
            <button
              type="button"
              disabled={stepIdx === 0}
              onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-neutral-700 border border-neutral-200 hover:bg-neutral-50 rounded-lg transition-colors disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Previous Step</span>
            </button>

            <button
              type="button"
              disabled={stepIdx >= recipe.steps.length - 1}
              onClick={() => setStepIdx((i) => Math.min(recipe.steps.length - 1, i + 1))}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors disabled:opacity-40 cursor-pointer"
            >
              <span>Next Step</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Ingredients & Step Index Rail */}
        <div className="lg:col-span-4 space-y-5">
          <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-neutral-900">Ingredients</h2>
              <span className="text-xs text-neutral-500">Tap + to add to groceries</span>
            </div>
            <ul className="divide-y divide-neutral-100 text-sm">
              {recipe.ingredients.map((ing, idx) => (
                <li key={idx} className="py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-neutral-900 truncate">{ing.name}</p>
                    <p className="text-xs font-mono tabular-nums text-neutral-500">
                      {[ing.amount, ing.unit].filter(Boolean).join(' ')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await onAddGroceries([
                        {
                          name: ing.name,
                          amount: ing.amount,
                          unit: ing.unit,
                          aisle: ing.aisle,
                          source: 'recipe',
                          note: `From ${recipe.title}`,
                        },
                      ]);
                      setVoiceLog((prev) => [`Added ${ing.name} to groceries`, ...prev.slice(0, 4)]);
                    }}
                    className="p-1.5 text-neutral-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors shrink-0 cursor-pointer"
                    aria-label={`Add ${ing.name} to grocery list`}
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-neutral-900">All Steps</h2>
            <div className="space-y-1.5">
              {recipe.steps.map((s, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setStepIdx(idx)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-start gap-2 cursor-pointer ${
                    idx === stepIdx
                      ? 'bg-emerald-50 text-emerald-900 font-medium border border-emerald-200'
                      : 'text-neutral-600 hover:bg-neutral-50'
                  }`}
                >
                  <span className="font-mono tabular-nums shrink-0">{idx + 1}.</span>
                  <span className="line-clamp-2">{s.instruction}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
