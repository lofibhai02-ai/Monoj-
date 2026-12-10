import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '15mb' }));

// Module-scope Gemini clients
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('API key not valid')) {
    return {
      status: 403,
      message: 'Gemini API key is missing or invalid. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Gemini API rate limit or quota reached. Please wait a moment and try again.',
    };
  }
  return {
    status: 500,
    message: raw || 'Failed to process AI request.',
  };
}

// ---------------------------------------------------------------------------
// 1. AI Weekly Meal Plan Generator
// ---------------------------------------------------------------------------
app.post('/api/ai/meal-plan', async (req: Request, res: Response) => {
  try {
    const {
      dietaryFocus = 'Balanced whole foods',
      servings = 2,
      days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      mealTypes = ['Breakfast', 'Dinner'],
      favoriteRecipes = [],
      pantryNames = [],
    } = req.body ?? {};

    const prompt = [
      `Create a practical, appetizing meal plan for these days: ${days.join(', ')} and meal slots: ${mealTypes.join(', ')}.`,
      `Target servings per meal: ${servings}.`,
      `Dietary focus / notes: ${dietaryFocus}.`,
      favoriteRecipes.length > 0
        ? `Prioritize reusing or weaving in these saved user recipes (include their exact recipeId when matched, otherwise empty string ""): ${JSON.stringify(
            favoriteRecipes.slice(0, 15)
          )}.`
        : 'Create varied, approachable home-cooked dishes.',
      pantryNames.length > 0
        ? `Take advantage of ingredients currently in the user's pantry where natural: ${pantryNames.slice(0, 35).join(', ')}.`
        : '',
      'For every planned meal slot, include a clean ingredient list with realistic quantities and aisles.',
    ]
      .filter(Boolean)
      .join('\n');

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'You are a pragmatic culinary meal planner. Output concise, realistic meals with accurate ingredient quantities and store aisles. Keep recipeTitle under 90 characters.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              dayOfWeek: {
                type: Type.STRING,
                enum: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
              },
              mealType: {
                type: Type.STRING,
                enum: ['Breakfast', 'Lunch', 'Dinner', 'Snack'],
              },
              recipeId: { type: Type.STRING },
              recipeTitle: { type: Type.STRING },
              servings: { type: Type.INTEGER },
              ingredients: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    amount: { type: Type.STRING },
                    unit: { type: Type.STRING },
                    aisle: {
                      type: Type.STRING,
                      enum: [
                        'Produce',
                        'Meat & Seafood',
                        'Dairy & Eggs',
                        'Pantry & Dry Goods',
                        'Spices & Oils',
                        'Bakery',
                        'Frozen',
                        'Other',
                      ],
                    },
                  },
                  required: ['name', 'amount', 'unit', 'aisle'],
                },
              },
            },
            required: ['dayOfWeek', 'mealType', 'recipeId', 'recipeTitle', 'servings', 'ingredients'],
          },
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '[]').trim());
    res.json({ meals: parsed });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// ---------------------------------------------------------------------------
// 2. AI Smart Grocery List Builder from Meal Plans (Pantry-Aware)
// ---------------------------------------------------------------------------
app.post('/api/ai/grocery-list', async (req: Request, res: Response) => {
  try {
    const { plannedMeals = [], pantryItems = [], subtractPantry = true } = req.body ?? {};

    if (!Array.isArray(plannedMeals) || plannedMeals.length === 0) {
      res.status(400).json({ error: 'Add at least one meal to your weekly plan before generating a grocery list.' });
      return;
    }

    const prompt = [
      'Consolidate and deduplicate the ingredients from these planned meals into a clean, shoppable grocery list.',
      'Merge identical ingredients across meals by summing quantities sensibly (e.g., 2 cloves garlic + 4 cloves garlic = 6 cloves garlic).',
      subtractPantry && pantryItems.length > 0
        ? `Exclude or reduce items already stocked in the pantry unless the needed amount clearly exceeds standard home stock, and mention any partial pantry adjustment in the note field. Pantry stock: ${JSON.stringify(
            pantryItems.slice(0, 60)
          )}`
        : 'Include all ingredients needed for the planned meals.',
      `Planned meals: ${JSON.stringify(plannedMeals.slice(0, 28))}`,
    ].join('\n');

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'You are a precision grocery list assistant. Produce consolidated, easy-to-shop grocery items grouped by accurate store aisle. Never invent ingredients not implied by the meal plan.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              amount: { type: Type.STRING },
              unit: { type: Type.STRING },
              aisle: {
                type: Type.STRING,
                enum: [
                  'Produce',
                  'Meat & Seafood',
                  'Dairy & Eggs',
                  'Pantry & Dry Goods',
                  'Spices & Oils',
                  'Bakery',
                  'Frozen',
                  'Other',
                ],
              },
              note: { type: Type.STRING },
            },
            required: ['name', 'amount', 'unit', 'aisle', 'note'],
          },
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '[]').trim());
    res.json({ items: parsed });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// ---------------------------------------------------------------------------
// 3. AI Pantry-to-Recipe Chef
// ---------------------------------------------------------------------------
app.post('/api/ai/pantry-recipes', async (req: Request, res: Response) => {
  try {
    const {
      pantryItems = [],
      preference = 'Any quick and flavorful home dish',
      maxMinutes = 40,
      servings = 2,
    } = req.body ?? {};

    if (!Array.isArray(pantryItems) || pantryItems.length === 0) {
      res.status(400).json({ error: 'Add at least a few ingredients to your pantry first.' });
      return;
    }

    const prompt = [
      `Design 3 distinct, delicious recipes that maximize the ingredients currently in this pantry: ${JSON.stringify(
        pantryItems.slice(0, 60)
      )}.`,
      `Cooking preference: ${preference}.`,
      `Target total time: under ${maxMinutes} minutes if possible. Servings: ${servings}.`,
      'Make every step clear, concise, and easy to read aloud in step-by-step audio guidance mode. Include realistic durationSeconds (0 if no active timer needed) and a practical audio tip.',
    ].join('\n');

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'You are an inventive chef specializing in cooking from what is already in the kitchen. Prioritize pantry ingredients and only assume basic salt, pepper, and water unless listed. Write crisp steps suitable for spoken audio guidance.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              description: { type: Type.STRING },
              category: {
                type: Type.STRING,
                enum: ['Breakfast', 'Lunch', 'Dinner', 'Dessert', 'Snack', 'Side'],
              },
              cuisine: { type: Type.STRING },
              prepTimeMinutes: { type: Type.INTEGER },
              cookTimeMinutes: { type: Type.INTEGER },
              servings: { type: Type.INTEGER },
              missingIngredients: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              ingredients: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    amount: { type: Type.STRING },
                    unit: { type: Type.STRING },
                    aisle: {
                      type: Type.STRING,
                      enum: [
                        'Produce',
                        'Meat & Seafood',
                        'Dairy & Eggs',
                        'Pantry & Dry Goods',
                        'Spices & Oils',
                        'Bakery',
                        'Frozen',
                        'Other',
                      ],
                    },
                  },
                  required: ['name', 'amount', 'unit', 'aisle'],
                },
              },
              steps: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    stepNumber: { type: Type.INTEGER },
                    instruction: { type: Type.STRING },
                    durationSeconds: { type: Type.INTEGER },
                    tip: { type: Type.STRING },
                  },
                  required: ['stepNumber', 'instruction', 'durationSeconds', 'tip'],
                },
              },
            },
            required: [
              'title',
              'description',
              'category',
              'cuisine',
              'prepTimeMinutes',
              'cookTimeMinutes',
              'servings',
              'missingIngredients',
              'ingredients',
              'steps',
            ],
          },
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '[]').trim());
    res.json({ recipes: parsed });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// ---------------------------------------------------------------------------
// 4. AI Quick Recipe Draft / Structurer
// ---------------------------------------------------------------------------
app.post('/api/ai/draft-recipe', async (req: Request, res: Response) => {
  try {
    const { idea = '' } = req.body ?? {};
    if (!idea || typeof idea !== 'string' || idea.trim().length < 3) {
      res.status(400).json({ error: 'Please describe the dish or paste recipe notes.' });
      return;
    }

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Turn this dish idea or raw recipe text into a structured, reliable home recipe with clear audio-friendly steps:\n\n${idea.trim()}`,
      config: {
        systemInstruction:
          'You are a culinary recipe editor. Format recipes cleanly with realistic quantities, accurate store aisles, and clear step-by-step instructions.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            description: { type: Type.STRING },
            category: {
              type: Type.STRING,
              enum: ['Breakfast', 'Lunch', 'Dinner', 'Dessert', 'Snack', 'Side'],
            },
            cuisine: { type: Type.STRING },
            prepTimeMinutes: { type: Type.INTEGER },
            cookTimeMinutes: { type: Type.INTEGER },
            servings: { type: Type.INTEGER },
            ingredients: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  amount: { type: Type.STRING },
                  unit: { type: Type.STRING },
                  aisle: {
                    type: Type.STRING,
                    enum: [
                      'Produce',
                      'Meat & Seafood',
                      'Dairy & Eggs',
                      'Pantry & Dry Goods',
                      'Spices & Oils',
                      'Bakery',
                      'Frozen',
                      'Other',
                    ],
                  },
                },
                required: ['name', 'amount', 'unit', 'aisle'],
              },
            },
            steps: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  stepNumber: { type: Type.INTEGER },
                  instruction: { type: Type.STRING },
                  durationSeconds: { type: Type.INTEGER },
                  tip: { type: Type.STRING },
                },
                required: ['stepNumber', 'instruction', 'durationSeconds', 'tip'],
              },
            },
          },
          required: [
            'title',
            'description',
            'category',
            'cuisine',
            'prepTimeMinutes',
            'cookTimeMinutes',
            'servings',
            'ingredients',
            'steps',
          ],
        },
      },
    });

    const recipe = JSON.parse((response.text ?? '{}').trim());
    res.json({ recipe });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// ---------------------------------------------------------------------------
// 5. Hands-Free Voice Command Parser (supports raw audio + text transcript)
// ---------------------------------------------------------------------------
app.post('/api/ai/voice-command', async (req: Request, res: Response) => {
  try {
    const {
      transcript = '',
      audioBase64 = '',
      mimeType = 'audio/webm',
      context = 'cooking',
      activeRecipeTitle = '',
      currentStepText = '',
    } = req.body ?? {};

    let resolvedTranscript = typeof transcript === 'string' ? transcript.trim() : '';

    if (!resolvedTranscript && audioBase64) {
      const transcribeResp = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: audioBase64,
              },
            },
            { text: 'Transcribe this kitchen voice command accurately.' },
          ],
        },
      });
      resolvedTranscript = (transcribeResp.text ?? '').trim();
    }

    if (!resolvedTranscript) {
      res.status(400).json({ error: 'No speech detected. Try speaking closer to the microphone.' });
      return;
    }

    const prompt = [
      `Spoken kitchen command: "${resolvedTranscript}"`,
      `Current context mode: ${context}`,
      activeRecipeTitle ? `Active recipe being cooked: ${activeRecipeTitle}` : '',
      currentStepText ? `Current cooking step: ${currentStepText}` : '',
      'Determine the user intent cleanly:',
      '- If they want to add ingredients to their grocery/shopping list (e.g. "add 2 lemons and olive oil", "we are out of garlic", "put butter on the list"), choose intent "add_grocery" and extract every ingredient with amount, unit, and aisle.',
      '- If they want to add ingredients to their pantry inventory (e.g. "add rice to my pantry", "I have eggs and spinach"), choose intent "add_pantry".',
      '- If they are navigating cooking steps ("next step", "go back", "previous", "repeat", "read ingredients", "start timer for 5 minutes", "pause timer"), choose intent "cooking_nav".',
      '- If they are asking a cooking question ("how long do I sear salmon?", "substitute for shallots?"), choose intent "cooking_question" and provide a concise, spoken-friendly 1-2 sentence reply in spokenResponse.',
    ]
      .filter(Boolean)
      .join('\n');

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'You are Mise, a fast, accurate hands-free voice kitchen assistant. Always respond with valid JSON matching the schema. Keep spokenResponse brief, natural, and clear for audio playback.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            intent: {
              type: Type.STRING,
              enum: ['add_grocery', 'add_pantry', 'cooking_nav', 'cooking_question', 'unknown'],
            },
            navAction: {
              type: Type.STRING,
              enum: ['none', 'next', 'prev', 'repeat', 'ingredients', 'start_timer', 'pause_timer'],
            },
            timerSeconds: { type: Type.INTEGER },
            groceryItems: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  amount: { type: Type.STRING },
                  unit: { type: Type.STRING },
                  aisle: {
                    type: Type.STRING,
                    enum: [
                      'Produce',
                      'Meat & Seafood',
                      'Dairy & Eggs',
                      'Pantry & Dry Goods',
                      'Spices & Oils',
                      'Bakery',
                      'Frozen',
                      'Other',
                    ],
                  },
                },
                required: ['name', 'amount', 'unit', 'aisle'],
              },
            },
            pantryItems: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  quantity: { type: Type.STRING },
                  category: {
                    type: Type.STRING,
                    enum: [
                      'Produce',
                      'Proteins',
                      'Dairy',
                      'Grains & Pasta',
                      'Spices & Condiments',
                      'Canned & Jarred',
                      'Other',
                    ],
                  },
                },
                required: ['name', 'quantity', 'category'],
              },
            },
            spokenResponse: { type: Type.STRING },
          },
          required: ['intent', 'navAction', 'timerSeconds', 'groceryItems', 'pantryItems', 'spokenResponse'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json({
      transcript: resolvedTranscript,
      ...parsed,
    });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// ---------------------------------------------------------------------------
// 6. Step-by-Step Audio Guidance (Gemini 3.8 Flash Lite TTS)
// ---------------------------------------------------------------------------
app.post('/api/ai/tts', async (req: Request, res: Response) => {
  try {
    const { text = '', style = 'Warm, calm, articulate culinary instructor guiding a cook hands-free' } = req.body ?? {};
    if (!text || typeof text !== 'string' || text.trim().length === 0) {
      res.status(400).json({ error: 'Text is required for audio guidance.' });
      return;
    }

    const response = await ttsAi.models.generateContent({
      model: 'gemini-3.8-flash-lite-tts',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: text.trim().slice(0, 1200),
              speechMetadata: {
                style,
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Kore' },
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      res.status(502).json({ error: 'Audio synthesis did not return audio data.' });
      return;
    }

    res.json({
      audioBase64: base64Audio,
      mimeType: 'audio/wav',
    });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// ---------------------------------------------------------------------------
// Vite Middleware (Dev) & Static Serving (Production)
// ---------------------------------------------------------------------------
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Mise server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
