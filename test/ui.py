import urllib.request, json, os
from playwright.sync_api import sync_playwright
B='http://localhost:8787'; M='http://localhost:8899'; O='/tmp/shots'; os.makedirs(O,exist_ok=True)
get=lambda u: json.load(urllib.request.urlopen(u))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    c=b.new_context(viewport={'width':390,'height':844},accept_downloads=True); g=c.new_page()
    errs=[]; g.on('pageerror',lambda e:errs.append(str(e))); g.on('console',lambda m:m.type=='error' and errs.append(m.text))
    shot=lambda n:(g.wait_for_timeout(300),g.screenshot(path=f'{O}/{n}.png',full_page=True), print(n,'overflow',g.evaluate('document.documentElement.scrollWidth-innerWidth')))
    g.goto(B); g.wait_for_selector('.hero'); shot('home')
    g.click('text=Запустить сервис'); g.wait_for_selector('form'); shot('setup')
    st=g.get_attribute('form','action').split('state=')[1]
    g.goto(f'{B}/setup/done?code=x&state=wrong'); print('bad state:',g.inner_text('main')[:60].replace('\n',' '))
    g.goto(f'{B}/setup/done?code=x&state={st}'); g.wait_for_selector('#list a'); shot('repos')
    g.click('text=dalia'); g.wait_for_selector('form'); g.fill('[name=name]','Dália'); shot('new')
    g.click('button:has-text("Собрать")'); g.wait_for_selector('.now',timeout=20000); shot('live')
    g.wait_for_selector('.shots img',timeout=30000); shot('done')
    with g.expect_download() as d: g.click('#ipa')
    f=d.value; f.save_as('/tmp/a.ipa'); print('ipa',f.suggested_filename, open('/tmp/a.ipa','rb').read()==open('/tmp/mk/App.ipa','rb').read())
    get(M+'/_set?s=bad'); g.goto(B+'/#/new/broot-ai/dalia'); g.wait_for_selector('form'); g.click('text=По адресу сайта'); g.fill('[name=url]','https://a.ru'); g.click('button:has-text("Собрать")')
    g.wait_for_selector('.log',timeout=40000); shot('bad')
    for n in ['builds','admin','privacy']:
        g.goto(f'{B}/#/{n}'); g.wait_for_selector('h1'); g.wait_for_timeout(400); shot(n)
    # чужой сайт, гость, подмена
    print('csrf',c.request.post(B+'/api/logout',headers={'origin':'https://evil.ru'}).status)
    print('evil root',c.request.post(B+'/api/builds',headers={'origin':B},data={'repo':'broot-ai/dalia','name':'a','root':'../x'}).status)
    print('evil repo',c.request.post(B+'/api/builds',headers={'origin':B},data={'repo':'a/..','name':'a'}).status)
    print('guest',b.new_context().request.get(B+'/api/repos').status, b.new_context().request.get(B+'/api/admin').status)
    s=get(M+'/_seen'); print('file',s['file'],'puts',sum(x.startswith('PUT') for x in s['seen']),[r['inputs'] for r in s['runs']])
    d=b.new_context(viewport={'width':1200,'height':800},color_scheme='dark').new_page(); d.goto(B); d.wait_for_selector('.hero'); d.screenshot(path=O+'/desk.png')
    print('errors',errs)
