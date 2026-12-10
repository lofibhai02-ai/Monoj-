import React, { useMemo, useState } from 'react';
import { Check, Plus, Trash2, ArchiveRestore } from 'lucide-react';
import { VoiceControlWidget } from './VoiceControlWidget';
import {
  GROCERY_AISLES,
  type GroceryAisle,
  type GroceryItem,
  type PantryCategory,
  type VoiceCommandResult,
} from '../types';

interface GroceryListViewProps {
  items: GroceryItem[];
  onAddItems: (
    items: {
      name: string;
      amount?: string;
      unit?: string;
      aisle?: GroceryAisle;
      source: 'meal-plan' | 'voice' | 'manual' | 'recipe';
      note?: string;
    }[]
  ) => Promise<void>;
  onToggleChecked: (id: string, checked: boolean) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
  onClearChecked: (items: GroceryItem[]) => Promise<void>;
  onMoveCheckedToPantry: (
    items: { name: string; quantity: string; category: PantryCategory }[]
  ) => Promise<void>;
}

function mapAisleToPantry(aisle: GroceryAisle): PantryCategory {
  switch (aisle) {
    case 'Produce':
      return 'Produce';
    case 'Meat & Seafood':
      return 'Proteins';
    case 'Dairy & Eggs':
      return 'Dairy';
    case 'Pantry & Dry Goods':
      return 'Grains & Pasta';
    case 'Spices & Oils':
      return 'Spices & Condiments';
    default:
      return 'Other';
  }
}

export const GroceryListView: React.FC<GroceryListViewProps> = ({
  items,
  onAddItems,
  onToggleChecked,
  onDeleteItem,
  onClearChecked,
  onMoveCheckedToPantry,
}) => {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [unit, setUnit] = useState('');
  const [aisle, setAisle] = useState<GroceryAisle>('Produce');
  const [moveNotice, setMoveNotice] = useState('');

  const grouped = useMemo(() => {
    const map = new Map<GroceryAisle, GroceryItem[]>();
    for (const a of GROCERY_AISLES) map.set(a, []);
    for (const it of items) {
      const bucket = map.get(it.aisle) || map.get('Other')!;
      bucket.push(it);
    }
    return Array.from(map.entries()).filter(([, list]) => list.length > 0);
  }, [items]);

  const checkedCount = useMemo(() => items.filter((i) => i.checked).length, [items]);
  const remainingCount = items.length - checkedCount;

  async function handleManualAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    await onAddItems([
      {
        name: name.trim(),
        amount: amount.trim(),
        unit: unit.trim(),
        aisle,
        source: 'manual',
      },
    ]);
    setName('');
    setAmount('');
    setUnit('');
  }

  async function handleVoiceResult(result: VoiceCommandResult) {
    if (result.groceryItems && result.groceryItems.length > 0) {
      await onAddItems(
        result.groceryItems.map((g) => ({
          name: g.name,
          amount: g.amount,
          unit: g.unit,
          aisle: g.aisle,
          source: 'voice',
          note: 'Added via voice',
        }))
      );
    }
  }

  async function handleMoveToPantry() {
    const checked = items.filter((i) => i.checked);
    if (checked.length === 0) return;
    await onMoveCheckedToPantry(
      checked.map((c) => ({
        name: c.name,
        quantity: [c.amount, c.unit].filter(Boolean).join(' '),
        category: mapAisleToPantry(c.aisle),
      }))
    );
    await onClearChecked(items);
    setMoveNotice(`Moved ${checked.length} purchased item${checked.length === 1 ? '' : 's'} into your pantry.`);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-neutral-200 rounded-xl p-5">
        <div>
          <h1 className="text-xl font-semibold text-neutral-900">Grocery List</h1>
          <p className="text-xs text-neutral-500 tabular-nums mt-0.5">
            {remainingCount} remaining · {checkedCount} checked
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {checkedCount > 0 && (
            <>
              <button
                type="button"
                onClick={handleMoveToPantry}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArchiveRestore className="w-3.5 h-3.5" />
                <span>Restock Checked to Pantry</span>
              </button>
              <button
                type="button"
                onClick={() => onClearChecked(items)}
                className="px-3.5 py-2 text-xs font-medium text-neutral-700 border border-neutral-200 hover:bg-neutral-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Clear Checked
              </button>
            </>
          )}
        </div>
      </div>

      {moveNotice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-3 text-xs font-medium">
          {moveNotice}
        </div>
      )}

      {/* Hands-Free Voice Add */}
      <VoiceControlWidget
        context="grocery"
        placeholder='Speak or type: "Add 2 avocados, fresh basil, and olive oil"'
        onResult={handleVoiceResult}
      />

      {/* Manual Quick Add */}
      <form
        onSubmit={handleManualAdd}
        className="bg-white border border-neutral-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
      >
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Add item manually..."
          className="sm:col-span-5 px-3 py-2 text-sm border border-neutral-200 rounded-lg"
        />
        <input
          type="text"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="Qty"
          className="sm:col-span-2 px-3 py-2 text-sm border border-neutral-200 rounded-lg font-mono tabular-nums"
        />
        <input
          type="text"
          value={unit}
          onChange={(e) => setUnit(e.target.value)}
          placeholder="Unit"
          className="sm:col-span-2 px-3 py-2 text-sm border border-neutral-200 rounded-lg"
        />
        <select
          value={aisle}
          onChange={(e) => setAisle(e.target.value as GroceryAisle)}
          className="sm:col-span-2 px-2.5 py-2 text-xs border border-neutral-200 rounded-lg bg-white"
        >
          {GROCERY_AISLES.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={!name.trim()}
          className="sm:col-span-1 inline-flex items-center justify-center px-3 py-2 text-xs font-medium text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
          aria-label="Add grocery item"
        >
          <Plus className="w-4 h-4" />
        </button>
      </form>

      {/* Aisle Groups */}
      {grouped.length === 0 ? (
        <div className="bg-white border border-neutral-200 rounded-xl p-10 text-center space-y-2">
          <h2 className="text-base font-semibold text-neutral-900">Your grocery list is clear</h2>
          <p className="text-sm text-neutral-500">
            Generate a list from your weekly meal plan or use Voice Command above to add ingredients hands-free.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {grouped.map(([groupAisle, list]) => (
            <section
              key={groupAisle}
              className="bg-white border border-neutral-200 rounded-xl overflow-hidden"
            >
              <div className="px-4 py-3 bg-neutral-50 border-b border-neutral-200 flex items-center justify-between">
                <h2 className="text-xs font-semibold text-neutral-800">{groupAisle}</h2>
                <span className="text-xs font-mono tabular-nums text-neutral-500">{list.length}</span>
              </div>
              <ul className="divide-y divide-neutral-100">
                {list.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-neutral-50/70 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onToggleChecked(item.id, !item.checked)}
                      className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <span
                        className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                          item.checked
                            ? 'bg-emerald-700 border-emerald-700 text-white'
                            : 'border-neutral-300 bg-white'
                        }`}
                      >
                        {item.checked && <Check className="w-3.5 h-3.5" />}
                      </span>
                      <div className="min-w-0">
                        <p
                          className={`text-sm truncate ${
                            item.checked ? 'line-through text-neutral-400' : 'text-neutral-900 font-medium'
                          }`}
                        >
                          {item.name}
                        </p>
                        {(item.note || item.source === 'voice') && (
                          <p className="text-[11px] text-neutral-500 truncate">
                            {item.source === 'voice' ? 'Voice added' : ''}
                            {item.source === 'voice' && item.note && item.note !== 'Added via voice' ? ' · ' : ''}
                            {item.note !== 'Added via voice' ? item.note : ''}
                          </p>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-3 shrink-0">
                      {(item.amount || item.unit) && (
                        <span className="text-xs font-mono tabular-nums text-neutral-500">
                          {[item.amount, item.unit].filter(Boolean).join(' ')}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteItem(item.id)}
                        className="p-1 text-neutral-400 hover:text-red-600 transition-colors cursor-pointer"
                        aria-label={`Delete ${item.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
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
