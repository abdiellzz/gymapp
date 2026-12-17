// PDFs are stored as blobs in this browser, not in localStorage or on a server.
export type Attachment = { id: string; sessionId: string; name: string; size: number; addedAt: number; file: Blob }
export type AttachmentInfo = Omit<Attachment, 'file'>

const DB_NAME = 'aulalista-attachments'
const STORE = 'pdfs'
const MAX_PDF_SIZE = 15 * 1024 * 1024

const openDb = (): Promise<IDBDatabase> => new Promise((resolve, reject) => {
  if (!('indexedDB' in window)) { reject(new Error('Este navegador no permite guardar archivos.')); return }
  const request = indexedDB.open(DB_NAME, 1)
  request.onupgradeneeded = () => {
    const store = request.result.createObjectStore(STORE, { keyPath: 'id' })
    store.createIndex('sessionId', 'sessionId')
  }
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})

const transaction = async <T>(mode: IDBTransactionMode, run: (store: IDBObjectStore, resolve: (value: T) => void, reject: (reason?: unknown) => void) => void): Promise<T> => {
  const db = await openDb()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode)
      tx.oncomplete = () => db.close()
      tx.onabort = () => { db.close(); reject(tx.error ?? new Error('No se pudo guardar el PDF.')) }
      tx.onerror = () => { /* onabort reports the error */ }
      run(tx.objectStore(STORE), resolve, reject)
    })
  } catch (error) { db.close(); throw error }
}

export const listAttachments = (sessionId: string): Promise<AttachmentInfo[]> => transaction('readonly', (store, resolve, reject) => {
  const request = store.index('sessionId').getAll(sessionId)
  request.onsuccess = () => resolve((request.result as Attachment[]).map(({ file: _file, ...info }) => info).sort((a, b) => b.addedAt - a.addedAt))
  request.onerror = () => reject(request.error)
})

export const getAttachment = (id: string): Promise<Attachment | undefined> => transaction('readonly', (store, resolve, reject) => {
  const request = store.get(id)
  request.onsuccess = () => resolve(request.result as Attachment | undefined)
  request.onerror = () => reject(request.error)
})

export const saveAttachment = async (sessionId: string, file: File): Promise<void> => {
  if (file.size === 0 || file.size > MAX_PDF_SIZE) throw new Error('Cada PDF debe tener entre 1 byte y 15 MB.')
  if (!file.name.toLowerCase().endsWith('.pdf') || (file.type && file.type !== 'application/pdf') || await file.slice(0, 5).text() !== '%PDF-') throw new Error('Selecciona un archivo PDF válido.')
  await transaction<void>('readwrite', (store, resolve) => {
    const tx = store.transaction
    tx.oncomplete = () => { tx.db.close(); resolve() }
    store.add({ id: crypto.randomUUID(), sessionId, name: file.name.slice(0, 180), size: file.size, addedAt: Date.now(), file })
  })
}

export const removeAttachment = (id: string): Promise<void> => transaction('readwrite', (store, resolve) => {
  const tx = store.transaction
  tx.oncomplete = () => { tx.db.close(); resolve() }
  store.delete(id)
})

export const removeSessionAttachments = async (sessionId: string): Promise<void> => {
  const records = await listAttachments(sessionId)
  await transaction<void>('readwrite', (store, resolve) => {
    const tx = store.transaction
    tx.oncomplete = () => { tx.db.close(); resolve() }
    records.forEach(record => store.delete(record.id))
  })
}

export const clearAttachments = (): Promise<void> => transaction('readwrite', (store, resolve) => {
  const tx = store.transaction
  tx.oncomplete = () => { tx.db.close(); resolve() }
  store.clear()
})
