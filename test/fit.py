# Экран iPhone должен целиком помещаться на любом размере и ни в одном состоянии не обрезать содержимое.
import urllib.request, json, os, sys
from playwright.sync_api import sync_playwright
B='http://localhost:8787'; M='http://localhost:8899'; O='/tmp/fit'; os.makedirs(O,exist_ok=True)
get=lambda u: json.load(urllib.request.urlopen(M+u))
SIZES=[(932,430),(844,390),(667,375),(568,320),(390,844),(360,640),(430,932),(768,1024),(1024,768),(1180,820),(1440,900),(1920,1080)]
JS='''()=>{const v={w:innerWidth,h:innerHeight},out=[];
for(const im of document.querySelectorAll('img[src="/iphone.png"]')){const r=im.getBoundingClientRect();if(!r.width)continue;const s=im.previousElementSibling,inner=s.firstElementChild,q=s.getBoundingClientRect();
 if(r.left<-1||r.top<-1||r.right>v.w+1||r.bottom>v.h+1)out.push('телефон за краем '+[r.left,r.top,r.right,r.bottom].map(Math.round));
 for(const p of (function up(e){const a=[];while(e=e.parentElement)a.push(e);return a})(im)){const c=getComputedStyle(p),b=p.getBoundingClientRect();if(/hidden|auto|scroll/.test(c.overflow)&&(r.bottom>b.bottom+1||r.right>b.right+1||r.top<b.top-1)){out.push('телефон обрезан родителем');break}}
 for(const e of inner.querySelectorAll('p,button,video')){const x=e.getBoundingClientRect();if(x.width&&(x.left<q.left-1||x.right>q.right+1||x.top<q.top-1||x.bottom>q.bottom+1))out.push('обрезано: '+(e.innerText||e.tagName).slice(0,30))}
 out.w=Math.round(r.width)}
if(document.documentElement.scrollWidth>v.w)out.push('страница шире экрана');return [out.w||0,out]}'''
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); c=b.new_context(viewport={'width':1440,'height':900}); g=c.new_page(); errs=[]
    g.on('pageerror',lambda e:errs.append(str(e)[:300]))
    g.goto(B+'/setup'); st=g.get_attribute('form','action').split('state=')[1]; g.goto(f'{B}/setup/done?code=x&state={st}'); g.wait_for_selector('text=Откройте первый проект')
    pid=c.request.post(B+'/api/projects',headers={'origin':B},data={'repo':'broot-ai/dalia','name':'Далия','mode':'xcode','root':'ios'}).json()['id']; url=f'{B}/studio/?p={pid}'
    bad=0
    def sweep(state):
        global bad
        for w,h in SIZES:
            g.set_viewport_size({'width':w,'height':h}); g.wait_for_timeout(260); W,l=g.evaluate(JS); bad+=len(l); print(f'{state:9} {w}x{h} телефон {W}px',' | '.join(l)); g.screenshot(path=f'{O}/{state}-{w}x{h}.png')
    g.goto(url); g.wait_for_selector('text=Здесь появится ваше'); sweep('пусто')
    get('/_set?s=hold'); g.set_viewport_size({'width':1440,'height':900}); g.click('header >> text=Запустить'); g.wait_for_selector('text=Mac собирает проект',timeout=30000); sweep('идёт')
    get('/_set?s=bad'); g.set_viewport_size({'width':1440,'height':900}); g.wait_for_selector('text=Код использует то',timeout=40000); sweep('ошибка')
    get('/_set?s=ok'); g.click('button:has-text("Сценарий")'); g.click('text=Добавить шаг'); g.fill('[aria-label="Текст на кнопке"]','Нажми меня'); g.click('text=Добавить шаг'); g.select_option('dialog select >> nth=1','see'); g.fill('[aria-label="Текст на экране"]','Привет'); g.set_viewport_size({'width':390,'height':844}); g.screenshot(path=O+'/flow.png'); g.click('dialog >> text=Запустить')
    g.set_viewport_size({'width':1440,'height':900}); g.wait_for_selector('text=Сценарий не прошёл',timeout=50000); g.wait_for_timeout(500); sweep('готово')
    g.set_viewport_size({'width':390,'height':844}); g.click('nav >> text=iPhone'); g.click('button:has-text("Установить на iPhone")'); g.wait_for_selector('dialog >> text=Выберите способ')
    for t in ('Без компьютера','AltStore','SideStore','Кабелем'):
        q=g.locator('dialog section > button',has_text=t).first
        if q.get_attribute('aria-expanded')!='true': q.click()
        g.wait_for_timeout(400); g.locator('dialog').screenshot(path=f'{O}/install-{t}.png'); print('установка',t,g.evaluate("[document.documentElement.scrollWidth-innerWidth, document.querySelector('dialog').scrollWidth-document.querySelector('dialog').clientWidth]"))
    g.keyboard.press('Escape')
    g.set_viewport_size({'width':932,'height':430}); g.click('nav >> text=Код'); g.wait_for_selector('.cm-content'); g.wait_for_timeout(300); print('код на боку',g.evaluate(JS)); g.screenshot(path=O+'/side-code.png'); g.click('nav >> text=ИИ'); g.wait_for_timeout(200); g.screenshot(path=O+'/side-ai.png')
    for w,h in [(390,844),(1440,900)]:
        g.set_viewport_size({'width':w,'height':h}); g.goto(B+'/agents/'); g.wait_for_selector('text=Подключённые'); g.wait_for_timeout(500); g.screenshot(path=f'{O}/agents-{w}.png',full_page=True); print('агенты',w,g.evaluate('document.documentElement.scrollWidth-innerWidth'))
        g.goto(f'{B}/builds/?id='+c.request.get(B+'/api/builds').json()[0]['id']); g.wait_for_selector('img[src="/iphone.png"]'); g.wait_for_timeout(600); print('запуск',w,g.evaluate(JS))
    for w,h in [(320,640),(390,844),(1440,900)]:
        g.set_viewport_size({'width':w,'height':h}); g.goto(B+'/install/'); g.wait_for_selector('text=Скачать IPA'); g.evaluate("localStorage.removeItem('install-done')"); g.reload(); g.wait_for_selector('text=Скачать IPA')
        for i in range(8):
            q=g.locator('ol > li > button').nth(i)
            if q.get_attribute('aria-expanded')!='true': q.click()
            g.evaluate("document.querySelectorAll('img').forEach(i=>i.loading='eager')"); g.wait_for_timeout(250); broken=g.evaluate("[...document.images].filter(i=>!i.complete||!i.naturalWidth).map(i=>i.src)"); over=g.evaluate('document.documentElement.scrollWidth-innerWidth')
            if broken or over>0: bad+=1; print('установка-раздел',w,i,broken,over)
            if w!=320: g.screenshot(path=f'{O}/sec-{w}-{i}.png',full_page=True)
        g.locator('ol > li > button').nth(0).click(); g.click('text=Сделано, дальше'); g.reload(); g.wait_for_selector('[aria-label="Готово"]'); print('отметки помнит',w)
    k=b.new_context().new_page()
    for w,h in [(390,844),(932,430),(1440,900)]: k.set_viewport_size({'width':w,'height':h}); k.goto(B); k.wait_for_selector('img[src="/iphone.png"]'); k.wait_for_timeout(300); k.screenshot(path=f'{O}/guest-{w}.png'); print('главная',w,k.evaluate('document.documentElement.scrollWidth-innerWidth'))
    print('ПРОБЛЕМ',bad,'ошибки',errs)
