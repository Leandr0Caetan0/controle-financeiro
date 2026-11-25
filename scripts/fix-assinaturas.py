import urllib.request, json

BASE = 'http://localhost:5148/api/cycles/2026-12/obligations'

def patch(obl_id, body):
    url = f'{BASE}/{obl_id}'
    data = json.dumps(body).encode()
    req = urllib.request.Request(url, data=data, headers={'Content-Type': 'application/json'}, method='PATCH')
    try:
        with urllib.request.urlopen(req, timeout=5) as r:
            result = json.loads(r.read())
            paid = result.get('paid')
            stfi = result.get('subtractFromUltraInvoice')
            title = result.get('title', '')[:40]
            print(f'OK id={obl_id:3} | {title:40} | paid={str(paid):5} | stfi={stfi}')
    except Exception as e:
        print(f'ERRO id={obl_id}: {e}')

print('=== Ativando Disney+ (subtractFromUltraInvoice=true) ===')
patch(76, {'subtractFromUltraInvoice': True})

print('\n=== Marcando demais assinaturas como Paid=true ===')
for oid in [73, 74, 75, 77, 78, 79]:
    patch(oid, {'paid': True})

print('\n=== Estado final ===')
r = urllib.request.urlopen('http://localhost:5148/api/cycles/2026-12', timeout=5)
d = json.loads(r.read())
for o in d['cycle']['fixedObligations']:
    if o['source'] == 'NubankUltra' and o.get('subtractFromUltraInvoice'):
        paid = o.get('paid', False)
        title = o.get('title', '')[:40]
        print(f'  id={o["id"]:3} | {title:40} | paid={str(paid):5}')
