import { DurableObject, WorkerEntrypoint } from 'cloudflare:workers';
import { initBudget, reserve, authorize, type Kind } from '../../limits/budget.ts';
import worker, { recoverUploads, moderate, type Env } from './index.ts';

interface Runtime extends Env {
  PAUSE?: string;
  BUDGET: DurableObjectNamespace<GuestBudget>;
}
export class GuestBudget extends DurableObject<Runtime> {
  private budget = initBudget(this.ctx.storage.sql);
  take(kind:Kind):boolean {return reserve(this.budget,kind,Date.now());}
}
export class GuestAdmin extends WorkerEntrypoint<Runtime> {
  async fetch(req: Request): Promise<Response> {
    if (this.env.PAUSE === '1') return new Response(null, {status:503});
    const path = new URL(req.url).pathname;
    const kind = path === '/drawings' && req.method === 'POST' ? 'post' : path === '/portfolio' ? (req.method === 'GET' ? 'preview' : 'portfolio') : path === '/settings' ? 'settings' : req.method !== 'GET' ? 'remove' : path === '/status' ? 'status' : path === '/drawings' ? 'review' : 'preview';
    const budget = this.env.BUDGET;
    const denied = await authorize(() => budget.get(budget.idFromName('guest')).take(kind));
    return denied ?? moderate(req, this.env);
  }
}
export default {
  async fetch(req,env,ctx){
    if(env.PAUSE==='1') return new Response(null,{status:503});
    return worker.fetch(req,env,ctx);
  },
  async scheduled(_c,env){
    if(env.PAUSE==='1') return;
    await env.DB.batch([
      env.DB.prepare("DELETE FROM quota WHERE day < date('now')"),
      env.DB.prepare("DELETE FROM restrictions WHERE expires<=unixepoch()"),
      env.DB.prepare("UPDATE drawings SET moderation_key=NULL WHERE moderation_key IS NOT NULL AND unixepoch(created_at)<=unixepoch()-2592000")
    ]);
    await recoverUploads(env);
  }
} satisfies ExportedHandler<Runtime>;
