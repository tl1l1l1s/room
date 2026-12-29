const channels: Record<string,string[]> = {
  github:['github.com','github.io'], google:['google.com','google.co.kr','google.co.jp'],
  naver:['naver.com'], linkedin:['linkedin.com','lnkd.in'], x:['twitter.com','x.com','t.co'],
  instagram:['instagram.com'], blog:['velog.io','tistory.com','blog.naver.com'],
  search:['bing.com','duckduckgo.com','daum.net'], youtube:['youtube.com','youtu.be']
};
export function referral(url:string, ref:string):string {
  const here=new URL(url);
  const tag=here.searchParams.get('utm_source')?.toLowerCase();
  if(tag && Object.hasOwn(channels,tag))return tag;
  if(!ref)return 'direct';
  try {
    const from=new URL(ref);
    if(from.origin===here.origin)return 'direct';
    const host=from.hostname;
    if(host==='blog.naver.com'||host.endsWith('.blog.naver.com'))return 'blog';
    for(const [key,domains] of Object.entries(channels)){
      if(domains.some(d=>host===d||host.endsWith('.'+d)))return key;
    }
    return 'other';
  } catch {return 'direct'}
}
