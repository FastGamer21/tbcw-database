// --- TBCW DATA LAYER ---
// Глобальный массив досье; основной источник данных — PocketBase (js/db.js).

let dossiers = [];

const dataReady = Promise.resolve(dossiers);
