// Vuelos guardados en este navegador (IndexedDB). No se envían a ningún sitio.
let bd = null;
const abrir = () => bd ??= new Promise((ok, no) => { const r = indexedDB.open('aviones', 1); r.onupgradeneeded = () => { r.result.createObjectStore('fichas', { keyPath: 'id' }); r.result.createObjectStore('datos'); }; r.onsuccess = () => ok(r.result); r.onerror = () => { bd = null; no(r.error); }; });
const tarea = async (modo, f) => { const b = await abrir(); return new Promise((ok, no) => { const t = b.transaction(['fichas', 'datos'], modo), r = f(t.objectStore('fichas'), t.objectStore('datos')); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }); };
export const fichas = () => tarea('readonly', a => a.getAll());
export const datos = id => tarea('readonly', (_, d) => d.get(id));
export const guardar = (ficha, v) => tarea('readwrite', (a, d) => { a.put(ficha); if (v) d.put(v, ficha.id); });
export const borrar = id => tarea('readwrite', (a, d) => { a.delete(id); d.delete(id); });
