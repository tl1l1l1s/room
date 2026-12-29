import { readFileSync, writeFileSync, unlinkSync, existsSync, realpathSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { resolve } from 'node:path';

// Only the generated dist copies are packed. Source assets remain usable by editors.
export function packedModels() {
  let out;
  return {
    name: 'room-packed-models',
    apply: 'build',
    configResolved(config) {
      out = resolve(config.root,config.build.outDir);
      if (config.publicDir && resolve(config.publicDir) === out) throw new Error('Output must differ from publicDir');
    },
    writeBundle() {
      for (const name of ['room.glb','room-plain.glb','extras.glb']) {
        const file=resolve(out,name);
        if (!existsSync(file)) continue;
        if (realpathSync(file)!==resolve(realpathSync(out),name)) throw new Error('Unexpected model link');
        const bytes=readFileSync(file);
        const packed=file+'.pack';
        writeFileSync(packed,gzipSync(bytes,{level:9}));
        if (!gunzipSync(readFileSync(packed)).equals(bytes)) throw new Error('Model mismatch: '+name);
        unlinkSync(file);
      }
    }
  };
}
