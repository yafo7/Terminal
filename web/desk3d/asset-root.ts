// Match Vite's JS/CSS base for files loaded later by Three, fetch or Web Audio.
// Node also consumes the path helpers directly in tests without a Vite runtime.
export const assetRoot=import.meta.env?.BASE_URL??'./';
