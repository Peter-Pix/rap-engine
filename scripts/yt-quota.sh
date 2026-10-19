#!/usr/bin/env bash
# Rychlý test, které YouTube API endpointy dnes ještě jdou (kvóta je per-endpoint).
# Používá 3 unity (channels 1, playlistItems 1, videos 1). search = 100 units, NEPOUŠTĚT bez potřeby.
cd "$(dirname "$0")/.." || exit 1
python3 - <<'PY'
import json, urllib.request, urllib.parse
key=[l.split('=',1)[1].strip().strip('"').strip("'") for l in open('.env.local',encoding='utf-8') if l.startswith('YOUTUBE_API_KEY=')][0]
tests=[
 ("channels.list (1 unit)", 'channels', {'part':'snippet','id':'UCUpGfUV-Hc2M6nab4eVhu_A'}),
 ("playlistItems.list (1 unit)", 'playlistItems', {'part':'snippet','maxResults':'1','playlistId':'UUUpGfUV-Hc2M6nab4eVhu_A'}),
 ("videos.list (1 unit/50)", 'videos', {'part':'snippet','id':'StI5h2vJb3g'}),
 ("search.list (100 units!)", 'search', {'part':'snippet','q':'test','type':'channel','maxResults':'1'}),
]
for label,path,p in tests:
    try:
        json.load(urllib.request.urlopen('https://www.googleapis.com/youtube/v3/'+path+'?'+urllib.parse.urlencode({**p,'key':key}),timeout=20))
        print(f'  OK    {label}')
    except urllib.error.HTTPError as e:
        body=e.read().decode()
        reason='quota' if e.code==429 or 'quota' in body.lower() else str(e.code)
        print(f'  BLOK  {label}  → {reason}')
PY
