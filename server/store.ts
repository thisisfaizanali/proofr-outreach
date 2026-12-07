import type { UserProfile } from '../src/types.js'

// An outreach record as the client keeps it. The API validates the full shape;
// the store only needs these fields and keeps the rest as given.
export type StoredRecord = { founderId: string; status: string; updatedAt: string } & Record<string, unknown>

export interface Workspace {
  profile: UserProfile | null
  records: Record<string, StoredRecord>
  // When the profile was last saved (the client's clock), null before the first save.
  updatedAt: string | null
}

export interface Store {
  kind: 'memory' | 'postgres'
  createWorkspace(tokenHash: string): Promise<string>
  findByTokenHash(tokenHash: string): Promise<string | null>
  getWorkspace(id: string): Promise<Workspace>
  putProfile(id: string, profile: UserProfile, updatedAt: string): Promise<void>
  putRecord(id: string, founderId: string, record: StoredRecord): Promise<void>
  deleteRecord(id: string, founderId: string): Promise<void>
}

// For tests and local development. Data lives as long as the process.
export class MemoryStore implements Store {
  kind = 'memory' as const
  private byHash = new Map<string, string>()
  private spaces = new Map<string, Workspace>()

  async createWorkspace(tokenHash: string) {
    const id = crypto.randomUUID()
    this.byHash.set(tokenHash, id)
    this.spaces.set(id, { profile: null, records: {}, updatedAt: null })
    return id
  }

  async findByTokenHash(tokenHash: string) {
    return this.byHash.get(tokenHash) ?? null
  }

  async getWorkspace(id: string) {
    const w = this.space(id)
    return structuredClone(w)
  }

  async putProfile(id: string, profile: UserProfile, updatedAt: string) {
    const w = this.space(id)
    w.profile = structuredClone(profile)
    w.updatedAt = updatedAt
  }

  async putRecord(id: string, founderId: string, record: StoredRecord) {
    this.space(id).records[founderId] = structuredClone(record)
  }

  async deleteRecord(id: string, founderId: string) {
    delete this.space(id).records[founderId]
  }

  private space(id: string) {
    const w = this.spaces.get(id)
    if (!w) throw new Error('Unknown workspace')
    return w
  }
}
