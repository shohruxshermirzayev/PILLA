// Baza sxemasi sohalarga bo'lingan (docs/08-malumotlar-bazasi.md).
// Yangi jadval qo'shilganda: fayl → shu yerga eksport → `pnpm db:generate` → migratsiyani ko'rib chiqish.
export * from './identity.js';
export * from './access.js';
export * from './audit.js';
