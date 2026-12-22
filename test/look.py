# Снимки оформления: экран запуска, главная, меню
import os
from playwright.sync_api import sync_playwright
B='http://localhost:8787'; O='/tmp/look'; os.makedirs(O,exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    for w,h in [(390,844),(320,568),(844,390),(1440,900)]:
        g=b.new_context(viewport={'width':w,'height':h}).new_page(); g.on('pageerror',lambda e:errs.append(str(e)[:200]))
        g.goto(B); g.wait_for_timeout(500); g.screenshot(path=f'{O}/splash-{w}.png'); g.wait_for_timeout(2600); g.screenshot(path=f'{O}/home-{w}.png')
        print(w,'ширина лишняя',g.evaluate('document.documentElement.scrollWidth-innerWidth'),'экран запуска погас',g.evaluate("getComputedStyle(document.querySelector('.splash')).visibility"))
        r=g.evaluate("(()=>{const h=document.querySelector('h1').getBoundingClientRect(),x=document.querySelector('header').getBoundingClientRect();return [Math.round(h.top-x.bottom),Math.round(h.right-innerWidth)]})()"); print('  название ниже шапки / за краем',r)
        g.screenshot(path=f'{O}/full-{w}.png',full_page=True); g.reload(); g.wait_for_timeout(300); print('  второй раз не показывает',g.evaluate("getComputedStyle(document.querySelector('.splash')).display")); print('  телеграм',g.get_attribute('header a','href'))
    print('ошибки',errs)
