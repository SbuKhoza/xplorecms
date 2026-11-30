const cfg = () => (typeof window !== 'undefined' && window.__mock) || {}
const log = (s) => { const c = cfg(); c.calls = [...(c.calls || []), s] }
export const getFirestore = () => ({})
export const collection = (db, name) => ({ __col: name }); export const doc = (db, ...p) => ({ __doc: (p.length ? p : [db]).join('/') })
export const query = (c) => c; export const where = () => ({}); export const orderBy = () => ({}); export const limit = () => ({})
export const serverTimestamp = () => ({ __ts: true })
const col = (q) => q?.__col
export const getDoc = async (ref) => { log('getDoc ' + ref.__doc); const c = cfg(); const rec = ref.__doc.startsWith('super-admin/') ? ('superAdminRecord' in c ? c.superAdminRecord : { active: true, role: 'super_admin' }) : null; return { exists: () => !!rec, data: () => rec } }
export const getDocs = async (q) => { log('getDocs ' + col(q)); const rows = (cfg().collections || {})[col(q)] || []; return { size: rows.length, docs: rows.map((r) => ({ id: r.id, data: () => r })) } }
export const getCountFromServer = async () => ({ data: () => ({ count: 0 }) })
export const onSnapshot = (q, ok) => { const rows = (cfg().collections || {})[col(q)] || []; setTimeout(() => ok({ docs: rows.map((r) => ({ id: r.id, data: () => r })) }), 0); return () => {} }
export const setDoc = async (ref) => log('setDoc ' + ref.__doc); export const addDoc = async () => { log('addDoc'); return { id: 'x' } }
export const writeBatch = () => ({ set: () => {}, commit: async () => log('batch.commit') })
export const runTransaction = async (_db, fn) => { const tx = { get: async () => ({ exists: () => false }), set: () => {} }; const r = await fn(tx); log('batch.commit'); return r }
export const updateDoc = async (ref) => log('updateDoc ' + ref.__doc); export const deleteDoc = async (ref) => log('deleteDoc ' + ref.__doc)
export const Timestamp = { fromDate: (d) => ({ __ts: true, toMillis: () => d.getTime(), toDate: () => d }), fromMillis: (ms) => ({ __ts: true, toMillis: () => ms, toDate: () => new Date(ms) }), now: () => ({ __ts: true, toMillis: () => Date.now() }) }
