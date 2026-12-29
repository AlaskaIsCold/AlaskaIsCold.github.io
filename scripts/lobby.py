"""Apsidal one-shot weather snapshot collector; Python standard library only."""
import argparse
import concurrent.futures as cf
import hashlib
from email.utils import parsedate_to_datetime
import json
import math
import os
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'weather' / 'assets'
STATIONS = json.loads((ASSETS / 'stations.json').read_text())
NWS = 'https://api.weather.gov'
ROADS = 'https://services1.arcgis.com/fBc8EJBxQRMcHlei/arcgis/rest/services/DEVA_Trans_Road_Status_WebsiteView_ln/FeatureServer/0'
CRN = 'https://www.ncei.noaa.gov/pub/data/uscrn/products/subhourly01'
RADAR = 'https://radar.weather.gov/ridge/standard/PACSOUTHWEST_loop.gif'
LODGE = '36.606,-117.147'
AREA_ZONE = 'CAZ522'  # NWS Las Vegas: Death Valley National Park
FIELDS = {'temperature':'temperature','humidity':'relativeHumidity','wind':'windSpeed','gust':'windGust'}
FRESH = 60 * 60
CACHE = ROOT / '.weather-cache'
AGENT = os.getenv('LOBBY_USER_AGENT') or 'ApsidalWeather/0.8 (https://apsidal.space/weather/)'

def stamp(t=None):
    return datetime.fromtimestamp(time.time() if t is None else t, timezone.utc).isoformat()

def epoch(s):
    try:
        d = datetime.fromisoformat(s.replace('Z','+00:00'))
        return d.timestamp() if d.tzinfo else 0
    except (ValueError, AttributeError, TypeError, OverflowError):
        return 0

def get(url, *, extra=None, limit=10_000_000, progress=False):
    headers = {'User-Agent':AGENT, 'Accept':'application/geo+json, application/json, */*'}
    headers.update(extra or {})
    with urlopen(Request(url, headers=headers), timeout=16) as f:
        chunks=[]; total=0; started=time.monotonic(); last=started
        while True:
            if time.monotonic()-started>120: raise TimeoutError('Download deadline exceeded')
            chunk=f.read1(262144)
            if not chunk: break
            chunks.append(chunk); total+=len(chunk)
            if total>limit: raise ValueError('Upstream response exceeds size limit')
            if progress and time.monotonic()-last>=3:
                print(f'  downloaded {total/1e6:.1f} MB ({time.monotonic()-started:.0f}s)',flush=True); last=time.monotonic()
        data=b''.join(chunks)
        if progress: print(f'  download complete: {total/1e6:.1f} MB',flush=True)
        if len(data) > limit:
            raise ValueError('Upstream response exceeds size limit')
        return data, f.status

def api(url, *, extra=None):
    return json.loads(get(url, extra=extra)[0])

def fc(j):
    if j.get('type') != 'FeatureCollection' or not isinstance(j.get('features'),list):
        raise ValueError('Expected a GeoJSON feature collection')
    return j['features']

def clean(key, v):
    limits = {'temperature':(-100,160), 'humidity':(0,100), 'wind':(0,250), 'gust':(0,300)}
    if isinstance(v,(int,float)) and math.isfinite(v) and limits[key][0] <= v <= limits[key][1]:
        return round(v,1)
    return None

def nws_value(key, q):
    q = q or {}
    v, unit = q.get('value'), str(q.get('unitCode','')).split(':')[-1]
    if not isinstance(v,(int,float)) or q.get('qualityControl') in {'Q','X','B','Z'}:
        return None
    factors = {'m_s-1':2.236936,'km_h-1':0.621371,'mi_h-1':1,'kt':1.150779}
    if key == 'temperature':
        v = {'degC': lambda: v*1.8+32, 'degF':lambda:v, 'K':lambda:(v-273.15)*1.8+32}.get(unit,lambda:None)()
    elif key == 'humidity':
        v = v if unit == 'percent' else None
    else:
        v = v*factors[unit] if unit in factors else None
    return clean(key,v)

def put(fields,key,value,t,source,now=None):
    now = time.time() if now is None else now
    ts = epoch(t)
    if value is not None and 0 < ts <= now + 300 and ts > epoch(fields.get(key,{}).get('time')):
        fields[key] = {'value':value,'time':t,'source':source}

def nws_obs(s):
    until = time.time()
    url = NWS + '/stations/' + s['id'] + '/observations?' + urlencode({'start':stamp(until-8*3600),'limit':80})
    out = {}
    for f in fc(api(url)):
        p = f['properties']
        for k, sensor in FIELDS.items():
            put(out,k,nws_value(k,p.get(sensor)),p.get('timestamp'),'NWS ' + s['id'])
    return out

def crn_rows(data):
    out = {}
    for line in data.decode('ascii', errors='ignore').splitlines():
        p = line.split()
        if len(p) != 23 or p[0] != '53139':
            continue
        try:
            t = datetime.strptime(p[1]+p[2],'%Y%m%d%H%M').replace(tzinfo=timezone.utc).isoformat()
            for k,v in [('temperature',float(p[8])*1.8+32),
                        ('humidity',float(p[15]) if p[16]=='0' else None),
                        ('wind',float(p[21])*2.236936 if p[22]=='0' else None)]:
                put(out,k,clean(k,v),t,'NOAA USCRN' + (' · 1.5 m' if k=='wind' else ''))
        except ValueError:
            continue
    return out

def crn_obs():
    year = datetime.now(timezone.utc).year
    u = f'{CRN}/{year}/CRNS0101-05-{year}-CA_Stovepipe_Wells_1_SW.txt'
    data, status = get(u, extra={'Range':'bytes=-8192','Accept-Encoding':'identity'},limit=20_000_000)
    out = crn_rows(data[-8192:])
    if not out:
        raise ValueError('No valid USCRN samples')
    return out

def weather():
    requests = [(s['id'],s['id'],lambda s=s:nws_obs(s)) for s in STATIONS]
    requests.append(('USCRN','ISWC1',crn_obs))
    data={'stations':{},'failed':[],'source_checks':{},'total':len(requests)}
    with cf.ThreadPoolExecutor(max_workers=5) as pool:
        jobs={pool.submit(fn):(source,sid) for source,sid,fn in requests}
        for job in cf.as_completed(jobs):
            source,sid=jobs[job]
            try:
                fields=job.result()
                if not fields: raise ValueError('No usable observations')
                for k,v in fields.items():
                    put(data['stations'].setdefault(sid,{}),k,v['value'],v['time'],v['source'])
                data['source_checks'][source]=stamp()
            except Exception as e:
                data['failed'].append(source)
                print(f'weather {source}: {type(e).__name__}',flush=True)
    if len(data['failed'])==len(requests):
        raise RuntimeError('All observation queries failed')
    data['failed'].sort()
    return data

def forecast():
    props = api(NWS + '/points/' + LODGE)['properties']
    p = api(props['forecast'])['properties']
    cards = [{k:c.get(k) for k in ('name','startTime','endTime','temperature','temperatureUnit','windSpeed','shortForecast','detailedForecast')} for c in p['periods'][:8]]
    if not cards:
        raise RuntimeError('No forecast periods')
    return {'issued':p.get('updateTime') or p.get('generatedAt'),'periods':cards}

def parse_area_forecast(props):
    expected = NWS + '/zones/forecast/' + AREA_ZONE
    if str(props.get('zone','')).rstrip('/') != expected:
        raise ValueError('Area forecast response has the wrong zone')
    issued = props.get('updated')
    if not epoch(issued) or epoch(issued)>time.time()+300:
        raise ValueError('Missing or invalid area forecast issue time')
    periods = [
        {'name':c['name'].strip(),'detailedForecast':c['detailedForecast'].strip()}
        for c in props.get('periods',[])
        if isinstance(c.get('name'),str) and c['name'].strip() and
           isinstance(c.get('detailedForecast'),str) and c['detailedForecast'].strip()
    ]
    if not periods:
        raise ValueError('No usable area forecast periods')
    return {'zone':AREA_ZONE,'issued':issued,'periods':periods[:8]}

def area_forecast():
    return parse_area_forecast(api(NWS+'/zones/forecast/'+AREA_ZONE+'/forecast')['properties'])

# Point-sampled warning coverage. No claim about unsampled stretches of road.
ALERT_POINTS = tuple(dict.fromkeys([LODGE] + [f"{s['lat']:.4f},{s['lon']:.4f}" for s in STATIONS]))

def alert_point(point):
    return fc(api(NWS+'/alerts/active?'+urlencode({'point':point})))

def alerts():
    found, failed = {}, 0
    with cf.ThreadPoolExecutor(max_workers=5) as pool:
        for j in cf.as_completed([pool.submit(alert_point,p) for p in ALERT_POINTS]):
            try: features=j.result()
            except Exception:
                failed += 1
                continue
            for f in features:
                p=f['properties']
                key=p.get('id') or f.get('id')
                if key:
                    found[key]={k:p.get(k) for k in ('event','headline','areaDesc','severity','expires','ends','instruction')}
    if failed == len(ALERT_POINTS):
        raise RuntimeError('All warning queries failed')
    items=sorted(found.values(), key=lambda a:({'Extreme':0,'Severe':1,'Moderate':2,'Minor':3}.get(a['severity'],4),str(a['event'])))
    return {'items':items,'failed':failed,'checked':len(ALERT_POINTS)}

def road_kind(status):
    return {'closed':'closed','admin':'restricted','open':'open'}.get(str(status).strip().lower(),'unknown')

def roads():
    # Check count separately to detect truncated ArcGIS responses.
    query=ROADS+'/query?'
    count=api(query+urlencode({'where':'1=1','returnCountOnly':'true','f':'json'}))['count']
    items=fc(api(query+urlencode({'where':'1=1','outFields':'OBJECTID,RoadName,RoadStatus,Notes',
                                 'outSR':4326,'f':'geojson'})))
    if not count or len(items) != count or any('RoadStatus' not in f['properties'] for f in items):
        raise RuntimeError('Road layer was empty, changed schema, or was incomplete')
    segments=[]
    for f in items:
        g=f.get('geometry') or {}
        if g.get('type') not in {'LineString','MultiLineString'}:
            continue
        p=f['properties']
        kind=road_kind(p['RoadStatus'])
        if kind in ('closed','restricted','open'):
            segments.append({'kind':kind,'name':p.get('RoadName'),'geometry':g})
    meta=api(ROADS+'?f=json').get('editingInfo',{}).get('lastEditDate')
    return {'segments':segments,'count':count,'edited':stamp(meta/1000) if meta else None}

def park_alerts():
    key=os.getenv('NPS_API_KEY')
    if not key:
        return {'configured':False,'items':[]}
    j=api('https://developer.nps.gov/api/v1/alerts?parkCode=deva&limit=50',extra={'X-Api-Key':key})
    return {'configured':True,'items':[{k:p.get(k) for k in ('title','category','description')} for p in j['data']]}

def gif_ok(data):
    return len(data) > 1024 and data[:6] in (b'GIF87a',b'GIF89a') and data[-1:] == b';'

SATELLITE='https://cdn.star.nesdis.noaa.gov/GOES18/ABI/SECTOR/psw/GEOCOLOR/GOES18-PSW-GEOCOLOR-600x600.gif'

def satellite():
    return radar(SATELLITE,'satellite')

def read_image(f):
    chunks=[]; total=0; start=time.monotonic()
    while True:
        if time.monotonic()-start>120: raise TimeoutError('Image deadline exceeded')
        chunk=f.read1(262144)
        if not chunk: break
        total+=len(chunk)
        if total>40_000_000: raise ValueError('Image too large')
        chunks.append(chunk)
    return b''.join(chunks)

def radar(url=RADAR, product='radar'):
    req=Request(url,headers={'User-Agent':AGENT,'Accept':'image/gif','Cache-Control':'no-cache'})
    with urlopen(req,timeout=18) as f:
        data=read_image(f)
        if len(data)>40_000_000 or f.headers.get_content_type()!='image/gif' or not gif_ok(data):
            raise ValueError('Invalid radar image')
        source_time=parsedate_to_datetime(f.headers['Last-Modified'])
        if source_time.tzinfo is None or source_time.timestamp()>time.time()+300:
            raise ValueError('Invalid radar timestamp')
    rev=hashlib.sha256(data).hexdigest()[:16]
    with LOCK:
        RADAR_IMAGES[rev]=data
        while len(RADAR_IMAGES)>8:
            del RADAR_IMAGES[next(iter(RADAR_IMAGES))]
    CACHE.mkdir(exist_ok=True)
    tmp=CACHE/(product+'.tmp'); tmp.write_bytes(data); tmp.replace(CACHE/(product+'.gif'))
    return {'modified':source_time.isoformat(),'revision':rev}

JOBS={'weather':(300,weather),'forecast':(900,forecast),'area':(900,area_forecast),'alerts':(300,alerts),'roads':(300,roads),'park':(600,park_alerts),'radar':(300,radar),'satellite':(300,satellite)}
LOCK=threading.Lock()
STATE={}
RADAR_IMAGES={}
def cache_read():
    STATE.clear()
    for k in JOBS:
        try:
            j=json.loads((CACHE/(k+'.json')).read_text())
            if k=='weather':
                allowed={s['id'] for s in STATIONS}
                j['data']['stations']={sid:fs for sid,fs in j['data']['stations'].items() if sid in allowed}
            STATE[k]={**j,'error':'Saved data, awaiting live refresh'}
            if k in ('radar','satellite'):
                raw=(CACHE/(k+'.gif')).read_bytes()
                if gif_ok(raw) and hashlib.sha256(raw).hexdigest()[:16]==j['data']['revision']: RADAR_IMAGES[j['data']['revision']]=raw
        except (OSError,ValueError,KeyError):
            pass

def cache_write(key,val):
    CACHE.mkdir(exist_ok=True)
    dest=CACHE/(key+'.json')
    tmp=dest.with_suffix('.tmp')
    tmp.write_text(json.dumps(val,allow_nan=False))
    tmp.replace(dest)

def refresh(key, fetch):
    try:
        data=fetch()
        t=stamp()
        with LOCK:
            # Preserve last valid field through transient nulls or failed station fetches.
            if key=='weather':
                for sid, fields in STATE.get(key,{}).get('data',{}).get('stations',{}).items():
                    for k,v in fields.items():
                        if epoch(v['time']) > 0:
                            put(data['stations'].setdefault(sid,{}),k,v['value'],v['time'],v['source'])
            val={'data':data,'ok_at':t,'checked_at':t,'error':None}
            STATE[key]=val
        try:
            cache_write(key,val)
        except OSError:
            print(f'{key}: could not save disk cache; live display still updated',flush=True)
        return True
    except Exception as e:
        # Log class/status only, never request headers or credentials.
        reason=f"HTTP {e.code}" if hasattr(e,'code') else type(e).__name__
        with LOCK:
            STATE[key]={**STATE.get(key,{}),'checked_at':stamp(),'error':reason}
        print(f'{key}: {reason}',flush=True)
        return False


def snapshot(dest):
    dest.mkdir(parents=True,exist_ok=True)
    feeds=json.loads(json.dumps(STATE))
    for name in ('radar','satellite'):
        path=dest/(name+'.gif')
        f=feeds.get(name,{})
        try:
            raw=(CACHE/(name+'.gif')).read_bytes()
            if not gif_ok(raw) or hashlib.sha256(raw).hexdigest()[:16]!=f['data']['revision']:
                raise ValueError('Image revision mismatch')
            tmp=path.with_suffix('.tmp')
            tmp.write_bytes(raw)
            tmp.replace(path)
        except (OSError, ValueError, KeyError, TypeError):
            path.unlink(missing_ok=True)
            feeds[name]={**f,'data':None,'error':f.get('error') or 'Image unavailable'}
    tmp=dest/'state.tmp'
    tmp.write_text(json.dumps({'feeds':feeds,'serverTime':stamp(),'freshSeconds':1800,'demo':False},allow_nan=False))
    tmp.replace(dest/'state.json')

def main():
    cache_read()
    with cf.ThreadPoolExecutor(max_workers=len(JOBS)) as pool:
        results={k:pool.submit(refresh,k,fn) for k,(_,fn) in JOBS.items()}
        for name,job in results.items():
            print(name, 'OK' if job.result() else 'unavailable',flush=True)
    snapshot(ROOT/'weather'/'data')

if __name__=='__main__':
    main()
