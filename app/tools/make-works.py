#!/usr/bin/env python3
"""Writes works.json (the portfolio cards) from the card files in PORTFOLIO_DIR.
usage: python3 tools/make-works.py PORTFOLIO_DIR [OUT]   (OUT defaults to PORTFOLIO_DIR/works.json)
reads cards.json (Korean), cards.en.json (English), links.json, and optionally media.json, matched by "sort":
  [{"sort": 10, "youtube_url": "https://youtu.be/...", "icon": "icon.png", "image": "thumb.png",
    "images": ["shot-1.png", {"src": "shot-2.png", "caption": "...", "caption_en": "..."}]}]
  A picture is a file name in PORTFOLIO_DIR/media or a whole https address.
OUT holds the cards' text: keep it out of the repository. Upload it to R2 as site/works.json, or build with WORKS_JSON=OUT."""
import json, os, re, struct, sys
if len(sys.argv) < 2: sys.exit('usage: python3 tools/make-works.py PORTFOLIO_DIR [OUT]')
P = sys.argv[1]
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(P, 'works.json')
ko = json.load(open(os.path.join(P, 'cards.json'), encoding='utf-8'))
en = {c['sort']: c for c in json.load(open(os.path.join(P, 'cards.en.json'), encoding='utf-8'))}
ln = {c['sort']: c.get('links', []) for c in json.load(open(os.path.join(P, 'links.json'), encoding='utf-8'))}
old = json.load(open(OUT, encoding='utf-8')) if os.path.exists(OUT) else []
keep = {c['sort']: c['image'] for c in old if isinstance(c, dict) and isinstance(c.get('image'), str)}
md_path = os.path.join(P, 'media.json')
media = {c['sort']: c for c in json.load(open(md_path, encoding='utf-8'))} if os.path.exists(md_path) else {}
NAME = re.compile(r'^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}\.(png|jpe?g|webp|gif)$', re.I)
HTTPS = re.compile(r'^https://[^\s"\'<>]+$')
YT = re.compile(r'^https://(?:(?:www\.|m\.)?youtube\.com/(?:watch\?(?:[^#\s]*&)?v=|shorts/|embed/|live/)|youtu\.be/)([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])')
files, problems = [], []
def size(path):
    """(width, height) of a png, jpeg, gif or webp file, or None"""
    try:
        with open(path, 'rb') as f: b = f.read(64); f.seek(0); whole = None
        if b[:8] == b'\x89PNG\r\n\x1a\n': return struct.unpack('>II', b[16:24])
        if b[:6] in (b'GIF87a', b'GIF89a'): return struct.unpack('<HH', b[6:10])
        if b[:4] == b'RIFF' and b[8:12] == b'WEBP':
            if b[12:16] == b'VP8X': return (1 + int.from_bytes(b[24:27], 'little'), 1 + int.from_bytes(b[27:30], 'little'))
            if b[12:16] == b'VP8 ': return (struct.unpack('<H', b[26:28])[0] & 0x3fff, struct.unpack('<H', b[28:30])[0] & 0x3fff)
            if b[12:16] == b'VP8L': v = int.from_bytes(b[21:25], 'little'); return ((v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1)
        if b[:2] == b'\xff\xd8':
            whole = open(path, 'rb').read(); i = 2
            while i + 9 < len(whole):
                if whole[i] != 0xff: i += 1; continue
                m = whole[i + 1]
                if 0xc0 <= m <= 0xcf and m not in (0xc4, 0xc8, 0xcc): h, w = struct.unpack('>HH', whole[i + 5:i + 9]); return (w, h)
                i += 2 + (struct.unpack('>H', whole[i + 2:i + 4])[0] if m not in (0xd8, 0x01) and not 0xd0 <= m <= 0xd7 else 0)
    except (OSError, struct.error): pass
    return None
def facts(c):
    f = c.get('facts') if isinstance(c, dict) else None
    out = {k: f[k].strip()[:60] for k in ('role', 'team', 'period', 'award') if isinstance(f, dict) and isinstance(f.get(k), str) and f[k].strip()}
    return out or None
def tagline(c):
    """the few words under a project's name in the narrow list (60 characters at most)"""
    t = c.get('tagline') if isinstance(c, dict) else None
    return t.strip()[:60] if isinstance(t, str) and t.strip() else None
def pic(v, where):
    """a picture's name or address as the page takes it, or None (and a line in problems)"""
    if not isinstance(v, str) or not v.strip(): return None
    v = v.strip()
    if v.startswith('./work/'): v = v[7:]
    if '..' not in v and len(v) <= 400 and NAME.match(v):
        if not os.path.exists(os.path.join(P, 'media', v)): problems.append(where + ': no file media/' + v)
        elif v not in files: files.append(v)
        return v
    if '..' not in v and len(v) <= 400 and HTTPS.match(v): return v
    problems.append(where + ': not a picture file name or https address: ' + v[:80]); return None
rows, slugs = [], set()
for c in sorted(ko, key=lambda c: c['sort']):
    r = {'sort': c['sort'], 'title': c['title'], 'category': c['category'], 'body_md': c['body_md']}
    slug = c.get('slug') if isinstance(c.get('slug'), str) else re.sub(r'^\d+-', '', os.path.splitext(os.path.basename(c.get('body_file') or ''))[0])
    slug = slug.strip().lower()
    if re.match(r'^[a-z0-9][a-z0-9-]{0,40}$', slug):
        if slug in slugs: problems.append('card ' + str(c['sort']) + ': slug ' + slug + ' is used twice')
        slugs.add(slug); r['slug'] = slug
    elif slug: problems.append('card ' + str(c['sort']) + ': slug must be lower-case letters, digits and hyphens: ' + slug[:60])
    if tagline(c): r['tagline'] = tagline(c)
    if facts(c): r['facts'] = facts(c)
    e = en.get(c['sort'])
    if e:
        r['en'] = {'title': e['title'], 'category': e['category'], 'body_md': e['body_md']}
        if facts(e): r['en']['facts'] = facts(e)
        if tagline(e): r['en']['tagline'] = tagline(e)
    links = [{'label': l['label'], 'label_en': l.get('label_en') or l['label'], **({'short': l['short'].strip()[:12]} if isinstance(l.get('short'), str) and l['short'].strip() else {}), 'url': l['url']} for l in ln.get(c['sort'], [])
             if l.get('kind') in ('repository', 'organization') and re.match(r'^https://github\.com/[A-Za-z0-9_.-]+(/[A-Za-z0-9_.-]+)?$', l.get('url', ''))]
    if links: r['links'] = links
    m = media.get(c['sort'])
    if m is None:
        m = {'image': c.get('image_path'), 'youtube_url': c.get('youtube_url')}
        if not m['image'] and c['sort'] in keep: r['image'] = keep[c['sort']]
    where = 'card ' + str(c['sort'])
    icon = pic(m.get('icon'), where + ' icon')
    if icon: r['icon'] = icon
    thumb = pic(m.get('image'), where + ' image')
    if thumb: r['image'] = thumb
    shots = []
    for i in m.get('images') or []:
        o = {'src': i} if isinstance(i, str) else (i if isinstance(i, dict) else {})
        src = pic(o.get('src'), where + ' images')
        if not src: continue
        shot = {'src': src}
        wh = size(os.path.join(P, 'media', src)) if NAME.match(src) else None
        if wh: shot['w'], shot['h'] = int(wh[0]), int(wh[1])
        for k in ('name', 'name_en'):
            if isinstance(o.get(k), str) and o[k].strip(): shot[k] = o[k].strip()[:40]
        for k in ('caption', 'caption_en'):
            if isinstance(o.get(k), str) and o[k].strip(): shot[k] = o[k].strip()[:200]
        shots.append(shot)
    if len(shots) > 12: problems.append(where + ': more than 12 pictures, the page shows the first 12')
    if shots: r['images'] = shots
    y = m.get('youtube_url')
    if isinstance(y, str) and y.strip():
        if YT.match(y.strip()): r['youtube_url'] = y.strip()
        else: problems.append(where + ' youtube_url: not a YouTube address the page knows (watch?v=, youtu.be/, shorts/, embed/, live/): ' + y.strip()[:80])
    rows.append(r)
text = json.dumps(rows, ensure_ascii=False, indent=2)
if re.search(r'01[016789][-. ]?\d{3,4}[-. ]?\d{4}', text): sys.exit('stopped: something that looks like a phone number is in the cards')
if problems: sys.exit('stopped, nothing written:\n  ' + '\n  '.join(problems))
unknown = sorted(set(media) - {c['sort'] for c in ko})
if unknown: sys.exit('stopped, nothing written: media.json has sort values with no card: ' + str(unknown))
open(OUT, 'w', encoding='utf-8').write(text + '\n')
print('wrote', OUT + ':', len(rows), 'cards;', sum(1 for r in rows if 'en' in r), 'with English;', sum(len(r.get('links', [])) for r in rows), 'links;',
      sum(len(r.get('images', [])) for r in rows), 'pictures;', sum(1 for r in rows if 'youtube_url' in r), 'videos')
if files:
    print('picture files to put in R2 (run where wrangler is set up, from ' + os.path.join(P, 'media') + '):')
    for f in files:
        ext = f.rsplit('.', 1)[1].lower()
        print('  npx wrangler r2 object put room-guestbook/site/img/' + f + ' --file=' + f + ' --content-type="image/' + ('jpeg' if ext in ('jpg', 'jpeg') else ext) + '" --remote')
