/**
 * Security Rules Contract Verification Matrix for Mise Kitchen
 * Documents expected ALLOW vs PERMISSION_DENIED outcomes across the Dirty Dozen payloads.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: 'recipes' | 'mealPlanItems' | 'groceryItems' | 'pantryItems';
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  expected: 'PERMISSION_DENIED' | 'ALLOW';
  invariantViolated: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Spoofed ownerId on Recipe create',
    collection: 'recipes',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    invariantViolated: 'Identity Integrity (ownerId == request.auth.uid)',
  },
  {
    id: 2,
    name: 'Unverified email token creating GroceryItem',
    collection: 'groceryItems',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    invariantViolated: 'Verified Users (email_verified == true)',
  },
  {
    id: 3,
    name: 'Ghost field isAdmin on PantryItem create',
    collection: 'pantryItems',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    invariantViolated: 'Strict Keys (keys().hasOnly)',
  },
  {
    id: 4,
    name: 'Shadow field on Recipe favorite toggle update',
    collection: 'recipes',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    invariantViolated: 'Action-Based affectedKeys().hasOnly',
  },
  {
    id: 5,
    name: 'Oversized 2000-char string value poisoning on GroceryItem update',
    collection: 'groceryItems',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    invariantViolated: 'Validation Blueprint size limits wrapped on update',
  },
  {
    id: 6,
    name: 'Owner reassignment on MealPlanItem update',
    collection: 'mealPlanItems',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    invariantViolated: 'Immutability (incoming().ownerId == existing().ownerId)',
  },
  {
    id: 7,
    name: 'Client-forged createdAt timestamp on Recipe create',
    collection: 'recipes',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    invariantViolated: 'Temporal Integrity (createdAt == request.time)',
  },
  {
    id: 8,
    name: 'Mutating createdAt on PantryItem update',
    collection: 'pantryItems',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    invariantViolated: 'Immortal Field (incoming().createdAt == existing().createdAt)',
  },
  {
    id: 9,
    name: 'Invalid document ID path poisoning',
    collection: 'recipes',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    invariantViolated: 'Path Variable Hardening (isValidId)',
  },
  {
    id: 10,
    name: 'Unbounded 45-element ingredients array on Recipe create',
    collection: 'recipes',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    invariantViolated: 'Total Array Guarding (ingredients.size() <= 40)',
  },
  {
    id: 11,
    name: 'Unscoped list query across other users recipes',
    collection: 'recipes',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    invariantViolated: 'Secure List Queries (existing().ownerId == request.auth.uid)',
  },
  {
    id: 12,
    name: 'Cross-user delete on GroceryItem',
    collection: 'groceryItems',
    operation: 'delete',
    expected: 'PERMISSION_DENIED',
    invariantViolated: 'Owner-only delete gate',
  },
];
