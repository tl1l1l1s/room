// Per UTC day. A single SQLite Durable Object per Worker owns its partition.
// No visitor identifiers. A denied attempt never increments the counter.
export const caps = { character: 24000, hit: 12000, admin: 12, review: 100, status: 40, remove: 300, preview: 2200, media: 12000, list: 600, post: 400 } as const;
export type Kind = keyof typeof caps;
type SQL = { exec(query:string,...args:(number|string)[]): Iterable<unknown> };
export function reserve(sql:SQL, kind:Kind, now:number): boolean {
  if (!Object.hasOwn(caps,kind)) return false;
  const day = Math.floor(now / 86400000);
  sql.exec('CREATE TABLE IF NOT EXISTS budget (kind TEXT PRIMARY KEY, day INTEGER NOT NULL, used INTEGER NOT NULL) WITHOUT ROWID');
  const rows=sql.exec(`INSERT INTO budget VALUES (?, ?, 1)
    ON CONFLICT(kind) DO UPDATE SET day=excluded.day,
    used=CASE WHEN day<excluded.day THEN 1 ELSE used+1 END
    WHERE day<excluded.day OR (day=excluded.day AND used<?)
    RETURNING used`,kind,day,caps[kind]);
  return Array.from(rows).length===1;
}

export async function authorize(take:()=>Promise<boolean>):Promise<Response|null>{
  try {
    if (await take()) return null;
    return new Response(null,{status:429,headers:{'Cache-Control':'no-store','Retry-After':String(Math.ceil((86400000-Date.now()%86400000)/1000))}});
  } catch {
    return new Response(null,{status:503,headers:{'Cache-Control':'no-store'}});
  }
}
