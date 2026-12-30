// A tiny in-memory stand-in for the parts of supabase-js the Edge Functions use, for unit tests.
type Row = Record<string, any>;

class Query implements PromiseLike<any> {
  private filters: ((r: Row) => boolean)[] = [];
  private op: "select" | "insert" | "delete" = "select";
  private headCount = false;
  private rows: Row[] = [];
  private returning = false;
  constructor(private db: FakeDb, private table: string) {}
  select(_cols?: string, opts?: { count?: string; head?: boolean }) {
    if (this.op === "insert") { this.returning = true; return this; }
    this.headCount = !!opts?.head;
    return this;
  }
  insert(row: Row | Row[]) { this.op = "insert"; this.rows = Array.isArray(row) ? row : [row]; return this; }
  private upsertKey: string | null = null;
  upsert(row: Row | Row[], opts: { onConflict: string }) { this.insert(row); this.upsertKey = opts.onConflict; return this; }
  delete() { this.op = "delete"; return this; }
  eq(c: string, v: any) { this.filters.push((r) => r[c] === v); return this; }
  ilike(c: string, v: string) { this.filters.push((r) => String(r[c]).toLowerCase() === String(v).toLowerCase()); return this; }
  gte(c: string, v: any) { this.filters.push((r) => r[c] >= v); return this; }
  lt(c: string, v: any) { this.filters.push((r) => r[c] < v); return this; }
  private run() {
    const t = (this.db.tables[this.table] ??= []);
    if (this.op === "insert") {
      if (this.db.failInsert === this.table) return { data: null, error: { message: "insert failed" } };
      if (this.upsertKey) {
        const k = this.upsertKey;
        this.db.tables[this.table] = t.filter((r) => !this.rows.some((n) => n[k] === r[k]));
        (this.db.tables[this.table]).push(...this.rows);
        return { data: null, error: null };
      }
      const added = this.rows.map((r) => ({ id: crypto.randomUUID(), at: new Date().toISOString(), ...r }));
      t.push(...added);
      return { data: this.returning ? added : null, error: null };
    }
    const hit = t.filter((r) => this.filters.every((f) => f(r)));
    if (this.op === "delete") { this.db.tables[this.table] = t.filter((r) => !hit.includes(r)); return { data: null, error: null }; }
    return { data: this.headCount ? null : hit, count: hit.length, error: null };
  }
  maybeSingle() { const r = this.run(); return Promise.resolve({ data: r.data?.[0] ?? null, error: r.error }); }
  single() { const r = this.run(); return Promise.resolve({ data: r.data?.[0] ?? null, error: r.data?.length ? r.error : r.error ?? { message: "no rows" } }); }
  then<A, B>(ok?: (v: any) => A | PromiseLike<A>, bad?: (e: any) => B | PromiseLike<B>) { return Promise.resolve(this.run()).then(ok, bad); }
}

export class FakeDb {
  tables: Record<string, Row[]> = {};
  users: Record<string, { id: string; email: string; password: string; app_metadata: Row }> = {};
  failInsert: string | null = null;
  from(table: string) { return new Query(this, table); }
  auth = {
    admin: {
      createUser: async (o: { email: string; password: string; app_metadata: Row }) => {
        const id = crypto.randomUUID();
        this.users[id] = { id, email: o.email, password: o.password, app_metadata: o.app_metadata };
        // like Supabase: the sign-up trigger runs before the app_metadata marker is saved
        (this.tables.profiles ??= []).push({ id, role: "teacher_pending", display_name: "Teacher", class_id: null });
        return { data: { user: { id, email: o.email } }, error: null };
      },
      deleteUser: async (id: string) => {
        delete this.users[id];
        // mimic "on delete cascade"
        for (const t of ["profiles"]) this.tables[t] = (this.tables[t] ?? []).filter((r) => r.id !== id);
        this.tables.creations = (this.tables.creations ?? []).filter((r) => r.author_id !== id);
        return { data: {}, error: null };
      },
      getUserById: async (id: string) => ({ data: { user: this.users[id] ?? null }, error: null }),
      updateUserById: async (id: string, o: { password: string }) => { this.users[id].password = o.password; return { data: {}, error: null }; },
    },
  };
}
