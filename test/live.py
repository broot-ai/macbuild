# Живой iPhone: подпись Mac, картинка с настоящего симулятора, касания, замена устройства, доступ чужих (Mac здесь ненастоящий, кадры настоящие)
import json,os,subprocess,time,urllib.request,urllib.parse
from playwright.sync_api import sync_playwright
B='http://localhost:8787'; M='http://localhost:8899'; X='http://localhost:8898'; O='/tmp/look'; os.makedirs(O,exist_ok=True); bad=[]
get=lambda u: json.load(urllib.request.urlopen(u)); q=urllib.parse.quote
def ok(name,v):
    print('да ' if v else 'НЕТ',name)
    if not v: bad.append(name)
mac=subprocess.Popen(['node','test/mac.mjs']); time.sleep(2)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); V=dict(viewport={'width':390,'height':844},device_scale_factor=2,has_touch=True); c=b.new_context(**V); g=c.new_page(); g.on('pageerror',lambda e:bad.append(str(e)[:300]))
    shot=lambda n,g=None:((g or G[0]).wait_for_timeout(300),(g or G[0]).screenshot(path=f'{O}/l-{n}.png'),ok(f'{n}: не шире экрана',(g or G[0]).evaluate('document.documentElement.scrollWidth-innerWidth')<=0)); G=[g]
    post=lambda u,d,c=c:c.request.post(B+u,headers={'origin':B},data=d); got=lambda t:[m for m in get(X+'/got')['got'] if m['t']==t]
    g.goto(B+'/setup'); st=g.get_attribute('form','action').split('state=')[1]; g.goto(f'{B}/setup/done?code=x&state={st}'); g.wait_for_selector('text=Откройте первый проект')
    d=post('/api/projects',{'repo':'broot-ai/dalia','name':'Далия','mode':'xcode','root':'ios'}).json()['id']; get(M+'/_set?s=live')
    g.goto(f'{B}/studio/?p={d}'); g.wait_for_selector('text=Живой iPhone'); shot('studio'); g.click('button:has-text("Живой iPhone")'); g.wait_for_url('**/live/?id=*'); i=g.url.split('id=')[1]; g.wait_for_selector('text=Подключаемся к iPhone',timeout=15000); shot('wait')
    sim=json.loads(get(M+'/_seen')['runs'][0]['inputs']['sim']); ok('адрес сервиса ушёл на Mac',sim['live']=='https://vibemac.brootai.workers.dev'); run=get(M+'/_seen')['runs'][0]['id']
    J=lambda **k: get(X+'/join?id='+k.pop('id',i)+('&bad='+q(k['bad'] if isinstance(k['bad'],str) else json.dumps({'run_id':str(run),**k['bad']})) if 'bad' in k else ''))
    for n,x in (('подпись','sign'),('чужой репозиторий',{'repository':'evil/x'}),('другой запуск',{'run_id':'1'}),('не тот файл',{'job_workflow_ref':'broot-ai/dalia/.github/workflows/evil.yml@refs/heads/main'}),('старая',{'exp':5}),('другой адресат',{'aud':'x'}),('push',{'event_name':'push'})): J(bad=x); ok('отказ: '+n,get(X+'/got')['code']==4003 and got('no'))
    ok('до подписи никто не смотрит',not got('go'))
    J(bad={}); g.wait_for_selector('nav >> button:has-text("Домой"):enabled',timeout=10000); g.wait_for_timeout(1500); a=g.evaluate('(()=>{const c=document.querySelector("canvas"),d=c.getContext("2d").getImageData(0,0,c.width,c.height).data;let s=new Set();for(let i=0;i<d.length;i+=4001*4)s.add(d[i]+","+d[i+1]+","+d[i+2]);return [c.width,c.height,s.size]})()'); print('экран',a); ok('видно картинку',a[1]>a[0]>300 and a[2]>3); shot('on'); ok('телефон отвечает о кадрах',len(got('ack'))>3)
    r=g.locator('canvas').bounding_box(); g.mouse.click(r['x']+r['width']/2,r['y']+r['height']/2); g.wait_for_timeout(300); t=got('touch'); ok('касание по центру',[x['k'] for x in t][-2:]==['begin','end'] and abs(t[-1]['x']-.5)<.01 and abs(t[-1]['y']-.5)<.01)
    g.mouse.move(r['x']+r['width']/2,r['y']+r['height']*.99); g.mouse.down(); g.mouse.move(r['x']+r['width']/2,r['y']+r['height']*.5,steps=5); g.mouse.up(); g.wait_for_timeout(300); ok('смахивание снизу',any(x.get('e')==3 for x in got('touch')))
    g.click('text=Домой'); g.click('nav >> text=Текст'); g.fill('dialog textarea','Привет 👋'); shot('text'); g.click('dialog >> text=Вставить'); g.wait_for_timeout(300); ok('текст и домой',got('text')[-1]['s']=='Привет 👋' and got('home'))
    g.click('nav >> text=Ещё'); g.click('dialog >> text=Тёмная тема'); g.click('dialog >> text=Токио'); shot('more'); g.fill('dialog input','myapp://x'); g.click('dialog button:has-text("Открыть")'); g.wait_for_timeout(300); ok('тема, место, ссылка',got('dark')[-1]['on'] is True and got('place')[-1]['a']>35 and got('link')[-1]['u']=='myapp://x')
    g.click('nav >> text=Весь экран'); g.wait_for_selector('button[aria-label="Управление экраном"]'); g.wait_for_timeout(500); r=g.locator('canvas').bounding_box(); vw=g.viewport_size; print('на весь экран',r,vw); ok('экран на всю ширину и высоту',abs(r['width']-vw['width'])<=1 and abs(r['height']-vw['height'])<=1); shot('full')
    g.mouse.click(r['x']+r['width']*.25,r['y']+r['height']*.75); g.wait_for_timeout(300); t=got('touch')[-1]; ok('касание на весь экран',abs(t['x']-.25)<.01 and abs(t['y']-.75)<.01)
    g.click('button[aria-label="Управление экраном"]'); g.wait_for_selector('text=Обычный вид'); shot('full-menu'); g.click('text=Напечатать текст'); g.fill('dialog textarea','А'); g.click('dialog >> text=Вставить'); g.wait_for_timeout(200); ok('текст на весь экран',got('text')[-1]['s']=='А')
    g.click('button[aria-label="Управление экраном"]'); g.click('text=Обычный вид'); g.wait_for_timeout(400); ok('обычный вид вернулся',g.locator('canvas').bounding_box()['width']<vw['width'] and g.locator('img[src="/iphone.png"]').count()==1)
    get(X+'/say?m='+q(json.dumps({'t':'log','l':['Нажали 1','<b>x</b>']}))); g.click('nav >> text=Журнал'); g.wait_for_selector('dialog >> text=Нажали 1'); shot('log'); g.keyboard.press('Escape')
    with g.expect_download() as dn: g.click('nav >> text=Снимок')
    ok('снимок',os.path.getsize(dn.value.path())>5000)
    get(X+'/say?m='+q('{"t":"closed"}')); g.wait_for_selector('text=Приложение закрылось.'); shot('closed'); g.click('text=Приложение закрылось.'); g.wait_for_timeout(200); ok('перезапуск',bool(got('again')))
    # второе устройство забирает показ, Mac переподключается
    c2=b.new_context(storage_state=c.storage_state(),viewport={'width':1440,'height':900}); g2=c2.new_page(); g2.on('pageerror',lambda e:bad.append('2 '+str(e)[:300])); g2.goto(f'{B}/live/?id={i}'); g.wait_for_selector('text=Показ открыт на другом устройстве'); g2.wait_for_selector('nav >> button:has-text("Домой"):enabled'); g2.wait_for_timeout(1200); shot('desk',g2)
    get(X+'/drop'); g2.wait_for_selector('nav >> button:has-text("Домой"):disabled'); J(bad={}); g2.wait_for_selector('nav >> button:has-text("Домой"):enabled'); ok('Mac вернулся после обрыва',True)
    ev=b.new_context(); ok('чужой не входит',ev.request.get(B+'/api/live/'+i,headers={'upgrade':'websocket','origin':B}).status==401); ok('чужой сайт не входит',c.request.get(B+'/api/live/'+i,headers={'upgrade':'websocket','origin':'https://evil.x'}).status==400)
    ok('пока идёт показ, второй не создаётся',post('/api/builds',{'project':d,'live':True}).json().get('id')==i)
    n=len(got('stop')); g2.close(); time.sleep(.6); ok('без зрителя Mac узнаёт',len(got('stop'))==n+1)
    g.goto(f'{B}/live/?id={i}'); g.wait_for_selector('nav >> button:has-text("Домой"):enabled'); g.click('text=Закончить'); g.wait_for_selector('text=Показ закончен'); ok('закончить',bool(got('end'))); get(X+'/drop'); get(M+'/_set?s=ok'); time.sleep(1)
    for _ in range(4): c.request.get(B+'/api/builds/'+i)
    J(bad={}); ok('законченный запуск не пускает',get(X+'/got')['code']==4003); g.goto(f'{B}/live/?id={i}'); g.wait_for_selector('text=Включить снова'); shot('over'); g.goto(f'{B}/builds/?id={i}'); g.wait_for_selector('text=Это был живой показ'); g.goto(B+'/builds/'); g.wait_for_selector('text=живой iPhone')
    get(M+'/_set?s=hold'); k=post('/api/builds',{'project':d}).json()['id']; ok('во время сборки показ не включить',post('/api/builds',{'project':d,'live':True}).status==409); ok('обычная сборка не показ',c.request.get(B+'/api/live/'+k,headers={'upgrade':'websocket','origin':B}).status==409)
    for w in (320,1440):
        g.set_viewport_size({'width':w,'height':700}); g.goto(f'{B}/live/?id={i}'); g.wait_for_timeout(900); ok(f'ширина {w}',g.evaluate('document.documentElement.scrollWidth-innerWidth')<=0)
    print('ПРОБЛЕМ',len(bad),bad)
finally: mac.kill()
