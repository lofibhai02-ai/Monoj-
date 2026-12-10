# Security Specification & Payload-First TDD

## 1. Data Invariants

1. **Identity Ownership**: Every document in `recipes`, `mealPlanItems`, `groceryItems`, and `pantryItems` MUST belong to a verified authenticated user (`request.auth != null && request.auth.token.email_verified == true`), and `ownerId` MUST match `request.auth.uid` on creation and remain immutable forever.
2. **Path Variable Integrity**: Single-document operations (`get`, `create`, `update`, `delete`) MUST enforce `isValidId(docId)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
3. **Strict Schema & No Ghost Fields**: Every `create` enforces exact required keys (`hasAll`) and allowed keys (`hasOnly`), strict primitive types, and upper string length limits. Every `update` invokes `isValid[Entity](incoming())` and explicit action-based `affectedKeys().hasOnly([...])`.
4. **Temporal Integrity**: `createdAt` on create and `updatedAt` on create/update MUST equal `request.time`. `createdAt` is immutable on update.
5. **Bounded Arrays**: `recipes.ingredients` (1..40), `recipes.steps` (1..30), and `mealPlanItems.ingredients` (0..40) are bounded lists whose first element type is validated.
6. **Zero Blanket List Access**: All `allow list` rules explicitly evaluate `existing().ownerId == request.auth.uid` (no client query trust).

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Spoofed Owner on Recipe Create**: `{ ownerId: "victim-uid", title: "Hack", ... }` -> `PERMISSION_DENIED`
2. **Unverified Email Write**: Authenticated token with `email_verified: false` creating a `groceryItems` doc -> `PERMISSION_DENIED`
3. **Shadow Ghost Field on Create**: Valid `PantryItem` payload plus `isAdmin: true` -> `PERMISSION_DENIED`
4. **Shadow Ghost Field on Update**: Updating `recipes/{id}` with `isFavorite: true` plus `extraTag: "x"` -> `PERMISSION_DENIED`
5. **Value Poisoning on Update**: Updating `groceryItems/{id}.name` with a `2000`-char string -> `PERMISSION_DENIED`
6. **Owner Reassignment on Update**: Updating `mealPlanItems/{id}.ownerId` to another UID -> `PERMISSION_DENIED`
7. **Forged Client Timestamp**: Creating a `Recipe` with `createdAt: "2026-01-01T00:00:00Z"` instead of `request.time` -> `PERMISSION_DENIED`
8. **Immutable `createdAt` Mutation**: Updating `pantryItems/{id}` and changing `createdAt` -> `PERMISSION_DENIED`
9. **ID Poisoning**: Creating `/recipes/bad$id..with..dots` -> `PERMISSION_DENIED`
10. **Unbounded Array Exhaustion**: Creating a `Recipe` with 45 ingredients -> `PERMISSION_DENIED`
11. **Cross-User Read/List Scrape**: Querying `collection(db, "recipes")` without matching `ownerId == request.auth.uid` -> `PERMISSION_DENIED`
12. **Cross-User Delete**: Deleting another user's `groceryItems/{id}` -> `PERMISSION_DENIED`
