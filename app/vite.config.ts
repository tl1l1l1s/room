import { standaloneCat } from './tools/brand.mjs';
import { inlinePreferences } from './tools/preferences.mjs';
import {handle} from './tools/character-server.mjs';
import { packedModels } from './tools/packed-models.mjs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { worksDefine, worksMedia } from './tools/works-define.mjs';
import { siteMeta } from './tools/site-meta.mjs';
import { publicConfig } from './tools/public-config.mjs';

/** src/room/assets.ts의 places()와 같은 주소여야 미리 받은 파일을 쓴다 */
const preload = (packed: boolean) => ({
  name: 'room-preload',
  transformIndexHtml: { order: 'pre' as const, handler: (html: string): string => inlinePreferences(html).replace('%PRELOAD%', JSON.stringify(['room.glb'].map(n => [n, './' + n + (packed ? '.pack' : '')]))) }
});

/** 동적 묶음도 첫 묶음의 실행을 기다리지 않고 받기 시작하게 한다 */
const preloadUi = () => ({
  name: 'room-preload-ui',
  transformIndexHtml: {
    order: 'post' as const,
    handler: (html: string, ctx: { bundle?: Record<string, { type: string; fileName: string; isDynamicEntry?: boolean; facadeModuleId?: string | null; imports?: string[] }> }): string => {
      const files = new Set<string>();
      for (const c of Object.values(ctx.bundle ?? {})) if (c.type === 'chunk' && c.isDynamicEntry && /[\\/]ui[\\/]mount\.tsx$/.test(c.facadeModuleId ?? '')) { files.add(c.fileName); for (const i of c.imports ?? []) files.add(i); }
      const tags = [...files].filter(f => !html.includes(f)).map(f => `<link rel="modulepreload" crossorigin href="./${f}">`).join('\n');
      return tags ? html.replace('</head>', tags + '\n</head>') : html;
    }
  }
});

// 어느 폴더에 올려도 같은 폴더의 파일을 찾도록 상대 경로를 쓴다
export default defineConfig(({command}) => ({
  base: './',
  plugins: [{
    name: 'room-brand',
    configureServer(server) {
      server.middlewares.use('/room-cat.js', (_req, res) => {
        res.setHeader('Content-Type', 'text/javascript');
        res.end(standaloneCat());
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'room-cat.js', source: standaloneCat() });
    }
  }, {name:'room-character', configureServer(s){s.middlewares.use(handle)}, configurePreviewServer(s){s.middlewares.use(handle)}},react(), publicConfig(), siteMeta(), preload(command === "build"), preloadUi(), worksMedia(), packedModels()],
  /* WORKS_JSON=<works.json 경로>를 주면 카드 글을 페이지에 넣는다. 공개 빌드에는 주지 않는다 */
  define: { __WORKS__: worksDefine() },
  /* 자주 바뀌지 않는 three를 따로 묶어 다시 방문할 때 캐시를 쓰게 한다 */
  build: { target: 'es2022', sourcemap: false, chunkSizeWarningLimit: 1200, rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'vendor', test: (id: string) => /node_modules[\\/](three|@pixiv)[\\/]/.test(id) && !/fflate/.test(id) },
    /* WebGL이 없어 방의 묶음이 멈춰도 화면 속 묶음을 쓸 수 있도록, 함께 쓰는 모듈을 따로 묶는다 */
    { name: 'shared', test: (id: string) => /[\\/]src[\\/](core[\\/](env|net|fail|plain|route|stats)|ui[\\/](store|toast|wallpaper|ink)|data[\\/](site|markdown|works|guestbook|drawings))\.ts$/.test(id) || /vite[\\/]preload-helper/.test(id) }] } } } },
  server: { fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/private-character/**','**/*.vrm*']}, port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true }
}));
