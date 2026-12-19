export interface Snapshot {
  text: string
  draft?: string
}
export interface StorageAdapter {
  load(): Snapshot | null
  save(snapshot: Snapshot): void
}
const key = 'dag-planner.v1'
export const localStore: StorageAdapter = {
  load() {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const data = JSON.parse(raw)
    if (typeof data?.text !== 'string' || (data.draft !== undefined && typeof data.draft !== 'string'))
      throw Error('Unreadable local project.')
    return data
  },
  save(snapshot) {
    localStorage.setItem(key, JSON.stringify(snapshot))
  },
}
