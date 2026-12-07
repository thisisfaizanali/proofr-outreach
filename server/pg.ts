import { neon } from '@neondatabase/serverless'
import type { NeonQueryFunction } from '@neondatabase/serverless'
import type { UserProfile } from '../src/types.js'
import type { Store, StoredRecord, Workspace } from './store.js'

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS workspaces (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    token_hash text UNIQUE NOT NULL,
    profile jsonb,
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS records (
    workspace_id uuid REFERENCES workspaces(id) ON DELETE CASCADE,
    founder_id text,
    record jsonb NOT NULL,
    status text NOT NULL,
    updated_at timestamptz DEFAULT now(),
    PRIMARY KEY (workspace_id, founder_id)
  )`,
]

// Postgres on Neon over HTTP. Every query is parameterized through the tagged template.
export class PgStore implements Store {
  kind = 'postgres' as const
  private sql: NeonQueryFunction<false, false>
  private ready: Promise<void> | null = null

  constructor(url: string) {
    this.sql = neon(url)
  }

  // Runs the CREATE TABLE IF NOT EXISTS statements once per cold start.
  private schema() {
    this.ready ??= (async () => {
      for (const q of SCHEMA) await this.sql.query(q)
    })().catch((e: unknown) => {
      this.ready = null
      throw e
    })
    return this.ready
  }

  async createWorkspace(tokenHash: string) {
    await this.schema()
    const rows = await this.sql`INSERT INTO workspaces (token_hash) VALUES (${tokenHash}) RETURNING id`
    return rows[0].id as string
  }

  async findByTokenHash(tokenHash: string) {
    await this.schema()
    const rows = await this.sql`SELECT id FROM workspaces WHERE token_hash = ${tokenHash}`
    return rows.length ? (rows[0].id as string) : null
  }

  async getWorkspace(id: string): Promise<Workspace> {
    await this.schema()
    const [ws, recs] = await Promise.all([
      this.sql`SELECT profile, updated_at FROM workspaces WHERE id = ${id}`,
      this.sql`SELECT founder_id, record FROM records WHERE workspace_id = ${id}`,
    ])
    const w = ws[0]
    return {
      profile: (w?.profile as UserProfile | null) ?? null,
      updatedAt: w?.profile ? new Date(w.updated_at as string).toISOString() : null,
      records: Object.fromEntries(recs.map((r) => [r.founder_id as string, r.record as StoredRecord])),
    }
  }

  async putProfile(id: string, profile: UserProfile, updatedAt: string) {
    await this.schema()
    await this.sql`UPDATE workspaces SET profile = ${JSON.stringify(profile)}::jsonb, updated_at = ${updatedAt} WHERE id = ${id}`
  }

  async putRecord(id: string, founderId: string, record: StoredRecord) {
    await this.schema()
    await this.sql`
      INSERT INTO records (workspace_id, founder_id, record, status, updated_at)
      VALUES (${id}, ${founderId}, ${JSON.stringify(record)}::jsonb, ${record.status}, now())
      ON CONFLICT (workspace_id, founder_id)
      DO UPDATE SET record = EXCLUDED.record, status = EXCLUDED.status, updated_at = now()`
  }

  async deleteRecord(id: string, founderId: string) {
    await this.schema()
    await this.sql`DELETE FROM records WHERE workspace_id = ${id} AND founder_id = ${founderId}`
  }
}
