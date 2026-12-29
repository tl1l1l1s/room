import fs from 'node:fs'
import {gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
const [input,out]=process.argv.slice(2)
const b=fs.readFileSync(input)
assert(b.toString('ascii',0,4)==='glTF' && b.length===b.readUInt32LE(8))
const end=20+b.readUInt32LE(12), g=JSON.parse(b.toString('utf8',20,end)), bin=b.subarray(end+8)
const vr=g.extensions.VRMC_vrm
assert(!g.animations && g.buffers.length===2 && g.nodes.every(n=>!n.weights))
delete vr.firstPerson
delete g.asset.generator
const keep=[1,2,3,4,5,6,9,11,13]
for (const m of g.meshes) if(m.primitives[0].targets){
 assert(m.primitives[0].targets.length===14 && !m.weights)
 for(const p of m.primitives)p.targets=keep.map(i=>p.targets[i])
 delete m.extras.targetNames
}
for (const [name,exp] of Object.entries(vr.expressions.preset)){
 const binds=exp.morphTargetBinds??[]
 if(binds.some(e=>!keep.includes(e.index)))delete vr.expressions.preset[name]
 else for(const e of binds)e.index=keep.indexOf(e.index)
}
for(const key of ['blink','aa','relaxed','happy','angry','surprised','sad','oh','ou'])assert(vr.expressions.preset[key])
function prune(key,refs){
 const used=[...new Set(refs.map(([obj,k])=>obj[k]))].sort((a,b)=>a-b)
 const list=used.map(i=>{assert(g[key][i]);return g[key][i]})
 for(const [obj,k] of refs)obj[k]=used.indexOf(obj[k])
 g[key]=list
}
const prim=g.meshes.flatMap(m=>m.primitives)
prune('materials',prim.map(p=>[p,'material']))
let refs=[]
function textures(o){
 for(const [k,v] of Object.entries(o))if(v&&typeof v==='object'){
 if(/texture$/i.test(k)&&Number.isInteger(v.index))refs.push([v,'index'])
 else textures(v)
 }}
textures(g.materials)
prune('textures',refs)
prune('images',g.textures.flatMap(t=>[t,t.extensions?.EXT_texture_webp].filter(x=>Number.isInteger(x?.source)).map(x=>[x,'source'])))
refs=g.skins.map(s=>[s,'inverseBindMatrices'])
for(const p of prim){
 refs.push([p,'indices'])
 for(const a of [p.attributes,...(p.targets??[])])for(const k of Object.keys(a))refs.push([a,k])
}
prune('accessors',refs)
assert(g.accessors.every(a=>!a.sparse))
prune('bufferViews',[...g.accessors,...g.images].filter(v=>v.bufferView!=null).map(v=>[v,'bufferView']))
const chunks=[[],[],[]],pos=[0,0,0]
for(const v of g.bufferViews){
 const ext=v.extensions?.EXT_meshopt_compression
 const a=ext||v, i=ext?0:2
 assert.equal(a.buffer,0)
 const start=a.byteOffset||0, bytes=bin.subarray(start,start+a.byteLength)
 assert.equal(bytes.length,a.byteLength)
 const pad=(-bytes.length)&3
 chunks[i].push(bytes,Buffer.alloc(pad))
 a.buffer=i;a.byteOffset=pos[i];pos[i]+=bytes.length+pad
 if(ext){v.byteOffset=pos[1];pos[1]+=(v.byteLength+3)&~3}
}
g.buffers=[{byteLength:pos[0]}, {byteLength:pos[1],extensions:{EXT_meshopt_compression:{fallback:true}}},{byteLength:pos[2]}]
const tri=prim.reduce((n,p)=>n+g.accessors[p.indices].count/3,0)
assert.equal(tri,143222)
fs.mkdirSync(out,{recursive:true})
const parts=[Buffer.from(JSON.stringify(g)),Buffer.concat(chunks[0]),Buffer.concat(chunks[2])]
let total=0
for(const [i,name] of ['rig','mesh','maps'].entries()){
 const packed=gzipSync(parts[i],{level:9})
 fs.writeFileSync(out+'/'+name+'.bin',packed)
 total+=packed.length
 console.log(name,packed.length)
}
console.log({total,tri,images:g.images.length,materials:g.materials.length})
