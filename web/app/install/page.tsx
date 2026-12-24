'use client';
import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Check, Download, PackageCheck } from 'lucide-react';
import { api, ago, size } from '@/lib/api';
import { useMe } from '@/lib/me';
import { Ask, Btn, Copy, Empty, LinkBtn, Page, Problem, Section, Skeleton, cx, useLoad, useToast } from '@/components/ui';
import { NeedLogin } from '@/components/project';

type F = { id: number; kind: string; size: number; created: number; expires: number; build: string; name: string };
const RAW = 'curl -fsSL https://raw.githubusercontent.com/FrizzleM/siboot/main/ashell/install.sh | sh';
const CDN = 'curl -fsSL https://cdn.jsdelivr.net/gh/FrizzleM/siboot@main/ashell/install.sh | sh';
const AWAKE = 'curl -fsSL https://cdn.jsdelivr.net/gh/broot-ai/macbuild@86c234d/tools/siboot-awake.sh | sh';
const KEY = 'install-done', load = (): string[] => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };

const Pic = ({ n, alt, w = 300 }: { n: string; alt: string; w?: number }) => <img src={`/howto/${n}.webp`} alt={alt} loading="lazy" style={{ width: w }} className="max-w-full h-auto rounded-lg border border-line2" />;
const Do = ({ children, pic }: { children: ReactNode; pic?: ReactNode }) => <li className="pl-1"><div className="grid gap-2.5 justify-items-start"><div className="max-w-[62ch]">{children}</div>{pic}</div></li>;
const B = ({ children }: { children: ReactNode }) => <b className="font-semibold">{children}</b>;
const A = ({ href, children }: { href: string; children: ReactNode }) => <a className="underline underline-offset-2" href={href} target="_blank" rel="noopener">{children}</a>;
const Cmd = ({ text, label }: { text: string; label: string }) => <div className="w-full grid gap-2 justify-items-start"><pre className="code w-full select-all">{text}</pre><Copy text={text} label={label} /></div>;

function Files() {
  const pick = useSearchParams().get('id'), toast = useToast(), { data, error, reload } = useLoad(() => api<F[]>('/storage'), []), [busy, setBusy] = useState('');
  const get = async (id: string) => { setBusy(id); try { location.href = (await api<{ url: string }>(`/builds/${id}/link`, {})).url; toast('Подтвердите загрузку в Safari'); } catch (e) { toast((e as Error).message, true); } setTimeout(() => setBusy(''), 1500); };
  if (error) return <Problem error={error} retry={reload} />;
  if (!data) return <Skeleton n={1} h={76} />;
  const list = data.filter(f => f.kind === 'ipa').sort((a, b) => +(b.build === pick) - +(a.build === pick)).slice(0, 6);
  if (!list.length) return <Empty icon={PackageCheck} title="Готовых приложений пока нет" text="Запустите сборку проекта. Когда она закончится без ошибок, IPA появится здесь."><LinkBtn kind="main" href="/builds/">Перейти к сборкам</LinkBtn></Empty>;
  return <div className="card rows">{list.map((f, i) => <div key={f.id} className="p-4 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-center"><Link href={`/builds/?id=${f.build}`} className="min-w-0"><span className="block font-semibold truncate">{f.name}.ipa</span><span className="block text-dim text-[13px]">{size(f.size)}, собрано {ago(f.created)}, хранится ещё {Math.max(0, Math.ceil((f.expires - Date.now()) / 864e5))} дн.</span></Link><Btn kind={i ? 'plain' : 'main'} className="min-h-11" icon={Download} busy={busy === f.build} onClick={() => get(f.build)}>Скачать IPA</Btn></div>)}</div>;
}

function Signs() {
  const toast = useToast(), files = useLoad(() => api<F[]>('/storage'), []), { data, error, reload } = useLoad(() => api<{ id: string; name: string; until: number }[]>('/signs'), []), [busy, setBusy] = useState('');
  const go = async (id: string, drop = false) => { setBusy(id); try { await api('/signs', { id, drop }); reload(); if (!drop) toast('Напомним за день до конца подписи'); } catch (e) { toast((e as Error).message, true); } setBusy(''); };
  if (error) return <Problem error={error} retry={reload} />;
  if (!data) return <Skeleton n={1} />;
  const left = (t: number) => { const h = Math.ceil((t - Date.now()) / 36e5); return h <= 0 ? 'Подпись закончилась' : h < 24 ? `Осталось ${h} ч` : `Осталось ${Math.ceil(h / 24)} дн.`; }, add = [...new Map((files.data ?? []).filter(f => f.kind === 'ipa' && !data.some(d => d.id === f.build || d.name === f.name)).sort((a, b) => a.created - b.created).map(f => [f.name, f])).values()].slice(-4);
  return <div className="grid gap-3">{!!data.length && <div className="card rows">{data.map(d => <div key={d.id} className="flex flex-wrap items-center gap-2 px-4 py-3"><div className="flex-1 min-w-40"><p className="font-medium truncate">{d.name}</p><p className={d.until - Date.now() < 864e5 ? 'text-warn' : 'text-dim'}>{left(d.until)}</p></div><Btn busy={busy === d.id} onClick={() => go(d.id)}>Обновил</Btn><Btn kind="ghost" className="!px-2" onClick={() => go(d.id, true)}>Убрать</Btn></div>)}</div>}
    {!!add.length && <div className="flex flex-wrap gap-2">{add.map(f => <Btn key={f.build} busy={busy === f.build} onClick={() => go(f.build)}>Поставил «{f.name}»</Btn>)}</div>}{!data.length && !add.length && <p className="text-dim">Когда соберёте и поставите приложение, отметьте его здесь.</p>}</div>;
}
const STEPS: { id: string; title: string; body: ReactNode }[] = [
  { id: 'prep', title: 'Подготовьте iPhone', body: <>
    <Do>Проверьте версию: Настройки, «Основные», «Об этом устройстве». Нужна <B>iOS 27</B>. На более старой возьмите <A href="#other">другой способ</A>.</Do>
    <Do>Подключитесь к <B>Wi-Fi</B>. Через мобильную сеть установка не пойдёт.</Do>
    <Do>Поставьте из App Store <A href="https://apps.apple.com/app/id1543537943">a-Shell mini</A> (это окно для команд) и <A href="https://apps.apple.com/app/id1441195209">WireGuard</A> (через него установщик подключится к вашему же iPhone). В российском App Store a-Shell mini нет, нужен Apple ID другой страны.</Do>
    <Do>Выключите музыку и режим энергосбережения. С ними iPhone может усыпить a-Shell посреди установки.</Do></> },
  { id: 'file', title: 'Скачайте IPA', body: <>
    <Do>Нажмите «Скачать IPA» в начале этой страницы и подтвердите загрузку.</Do>
    <Do>Файл появится в приложении «Файлы», в папке «Загрузки». Имя такое же, как у вашего приложения.</Do>
    <Do>Скачивайте сейчас, до шага 4. Там включится WireGuard, и ваш обычный VPN отключится.</Do></> },
  { id: 'cmd', title: 'Вставьте команду в a-Shell mini', body: <>
    <Do>Скопируйте команду. Она скачает и запустит siboot, бесплатный установщик с открытым кодом.<div className="mt-2.5"><Cmd text={RAW} label="Скопировать команду" /></div></Do>
    <Do pic={<Pic n="paste" alt="Панель a-Shell mini, значок вставки четвёртый слева" w={420} />}>Откройте a-Shell mini. Вставьте команду: удерживайте палец на пустом месте и выберите «Вставить» или нажмите четвёртый значок над клавиатурой.</Do>
    <Do>Нажмите на клавиатуре <B>ввод</B> и подождите. Когда внизу появится Press Return, нажмите ввод ещё раз.</Do>
    <Do pic={<><Pic n="allow-text" alt="Вопрос о доступе a-Shell mini к локальным сетям" /><Pic n="allow-btn" alt="Кнопка «Разрешить»" /></>}>iPhone спросит про локальные сети. Нажмите <B>«Разрешить»</B>, иначе он не найдёт siboot.</Do>
    <Do>Команда не сработала совсем? Возьмите запасную, она качает с другого сервера.<div className="mt-2.5"><Cmd text={CDN} label="Скопировать запасную" /></div></Do>
    <Do>В следующий раз команда не нужна: откройте a-Shell mini, наберите <code className="code !p-1 !inline">siboot</code> и нажмите ввод.</Do></> },
  { id: 'loop', title: 'Включите Loopback', body: <>
    <Do pic={<><Pic n="loop-off" alt="Красная точка, Loopback off" w={190} /><Pic n="loop-setup" alt="Кнопка Set up Loopback" w={240} /></>}>Если под названием siboot горит красная точка, нажмите <B>Set up Loopback</B>.</Do>
    <Do pic={<Pic n="loop-save" alt="Кнопка Save Loopback.conf" w={240} />}>Нажмите <B>Save Loopback.conf</B>. Внизу появится надпись Saved in Files.</Do>
    <Do pic={<Pic n="wg-plus" alt="Плюс в правом верхнем углу WireGuard" w={260} />}>Откройте WireGuard и нажмите <B>плюс</B> справа вверху. Выберите создание из файла или архива.</Do>
    <Do>Откройте «На iPhone», a-Shell mini, siboot и выберите <B>Loopback.conf</B>.</Do>
    <Do pic={<Pic n="wg-allow" alt="WireGuard просит разрешение, нужна нижняя серая кнопка" />}>Нажмите <B>«Разрешить»</B>. Это нижняя, серая кнопка.</Do>
    <Do pic={<Pic n="loop-on" alt="Зелёная точка, Loopback on" w={190} />}>Включите переключатель Loopback и сразу вернитесь в a-Shell mini. Точка должна стать зелёной.</Do>
    <Do pic={<Pic n="check" alt="Кнопка Check again" w={260} />}>Всё ещё красная? Нажмите <B>Check again</B>. Не закрывайте a-Shell mini: без неё Loopback не работает.</Do></> },
  { id: 'clean', title: 'Удалите SideInstaller', body: <>
    <Do>Если siboot поставил вам <B>SideInstaller</B>, удалите его. Удерживайте значок на экране «Домой» и выберите «Удалить приложение». Его нет? Пропустите этот шаг.</Do>
    <Do>Дальше ставьте всё только через <B>a-Shell mini</B>. SideInstaller без второго VPN часто не входит в Apple ID и занимает одно из 3 мест для ваших приложений.</Do>
    <Do>a-Shell mini и WireGuard не удаляйте: они нужны для каждой установки и обновления.</Do></> },
  { id: 'ipa', title: 'Выберите свой IPA', body: <>
    <Do pic={<Pic n="menu" alt="Список программ в siboot, Custom .ipa в самом низу" />}>На вкладке Install нажмите на верхнюю строку. Там сначала стоит SideInstaller, его ставить не надо. Выберите последний пункт, <B>Custom .ipa</B>.</Do>
    <Do pic={<Pic n="custom" alt="Выбран Custom .ipa, ниже кнопка Choose an IPA" />}>Нажмите <B>Choose an IPA</B> и укажите файл из папки «Загрузки».</Do>
    <Do>Проверьте название. Под строкой Custom .ipa siboot пишет, какое приложение внутри. Если там чужое имя, нажмите Choose another IPA.</Do>
    <Do>Нажмите синюю кнопку <B>Install</B> внизу.</Do></> },
  { id: 'pair', title: 'Свяжите iPhone с siboot', body: <>
    <Do pic={<Pic n="pair" alt="Синяя кнопка Start pairing" />}>Нажмите <B>Start pairing</B>. Это нужно один раз.</Do>
    <Do pic={<Pic n="pip" alt="Кнопка Show Picture in Picture" />}>Появится маленькое плавающее окошко. <B>Не закрывайте его и не убирайте за край</B>: в нём будет код. Если окошка нет, нажмите Show Picture in Picture.</Do>
    <Do pic={<Pic n="pip-full" alt="Картинка siboot открылась на весь экран" />}>Картинка siboot открылась <B>на весь экран</B>? Так не сработает. Нажмите на неё один раз и выберите значок с двумя прямоугольниками: она станет маленьким окошком. Значка нет? Смахните снизу вверх, на экран «Домой»: она сожмётся сама.</Do>
    <Do>Чтобы она сжималась сама, заранее включите: Настройки, «Основные», «Картинка в картинке», автоматический запуск.</Do>
    <Do>Откройте Настройки, «Конфиденциальность и безопасность», «Режим разработчика». Если режим выключен, включите его и перезагрузите iPhone, потом повторите шаги с 4-го.</Do>
    <Do pic={<Pic n="searching" alt="Режим разработчика включён, «Другие устройства» ищет" />}>Под словами <B>«Другие устройства»</B> появится <B>Pair with siboot</B>, нажмите. Если там только крутится колёсико, а окошка на экране нет, iPhone усыпил a-Shell: вернитесь в неё и начните этот шаг заново.</Do>
    <Do>Введите код-пароль iPhone, а затем 6 цифр из плавающего окошка.</Do>
    <Do><B>Под «Другие устройства» только колёсико?</B> iPhone ищет siboot всего 2 секунды после открытия страницы. Нажмите «Назад» и откройте «Режим разработчика» снова, так 5 раз подряд.</Do>
    <Do><B>Не помогло или пишет iOS stopped a-Shell mini?</B> Закройте a-Shell mini совсем, откройте снова и вставьте эту команду. С ней a-Shell не засыпает, а сигнал идёт каждую секунду. Должна появиться строка «ГОТОВО 2». Код из 6 цифр смотрите в самой a-Shell mini.<div className="mt-2.5"><Cmd text={AWAKE} label="Скопировать команду" /></div></Do>
    <Do>Вернитесь в a-Shell mini. Установка продолжится сама.</Do></> },
  { id: 'sign', title: 'Войдите в Apple ID: тут ставится подпись', body: <>
    <Do>siboot попросит почту и пароль Apple ID. Лучше взять <B>отдельный Apple ID</B>, не основной. Вводите данные только в siboot. Coder Verifure их не видит и никогда не спросит.</Do>
    <Do>Введите код подтверждения от Apple. После этого siboot сам подпишет приложение и поставит его. Не сворачивайте a-Shell mini, пока он работает.</Do>
    <Do>Откройте Настройки, «Основные», «VPN и управление устройством». Нажмите на свой Apple ID и выберите «Доверять».</Do>
    <Do>Готово: приложение на экране «Домой». WireGuard можно выключить.</Do></> },
  { id: 'week', title: 'Обновляйте раз в 7 дней', body: <>
    <Do>Так устроен бесплатный Apple ID: через 7 дней приложение перестаёт открываться. Данные в нём остаются, удалять его не надо.</Do>
    <Do>Подключитесь к Wi-Fi и включите Loopback. Откройте a-Shell mini, наберите <code className="code !p-1 !inline">siboot</code> и обновите приложение на вкладке My apps.</Do>
    <Do>Одновременно можно держать 3 таких приложения. Больше позволяет только платный аккаунт Apple, 99 $ в год.</Do></> },
];

const ERRORS: { pic?: string; w?: number; title: string; why: string; fix: ReactNode }[] = [
  { pic: 'invalid', title: 'Safari: адрес недействителен', why: 'Кнопка открывает AltStore или SideStore, а их на iPhone нет.', fix: 'Сначала установите выбранную программу или идите по шагам выше: там она не нужна.' },
  { title: 'LocalDevVPN нет в App Store', why: 'Apple убрала его 10 декабря 2026 года во всех странах.', fix: 'Его заменяет WireGuard с файлом Loopback.conf, это шаг 4.' },
  { pic: 'curl', w: 420, title: 'curl: (35) SSL_ERROR_SYSCALL', why: 'Сеть оборвала связь с GitHub.', fix: 'Ничего не делайте: siboot сам возьмёт файл с другого сервера. Если всё остановилось, вставьте запасную команду из шага 3.' },
  { pic: 'loop-off', w: 190, title: 'Loopback off', why: 'WireGuard выключен, или его отключил другой VPN. iPhone держит только один VPN.', fix: 'Откройте WireGuard, включите Loopback, вернитесь и нажмите Check again.' },
  { title: 'Couldn’t download… TLS failed', why: 'siboot не смог сам скачать файл по ссылке: сеть оборвала соединение.', fix: 'Не вставляйте ссылку. Скачайте IPA в Safari и выберите файл через Choose an IPA.' },
  { pic: 'slept', w: 360, title: 'iOS stopped a-Shell mini', why: 'Плавающего окошка не было или его закрыли, и iPhone усыпил a-Shell.', fix: 'Выключите музыку и нажмите Show Picture in Picture. Картинка должна стать маленьким окошком поверх экрана, а не открыться целиком. Только потом идите в Настройки. Не помогает: в шаге 7 есть команда, с которой окошко не нужно.' },
  { title: 'The device’s pairing service doesn’t answer', why: 'iPhone не помнит связку с siboot. Чаще всего siboot удалили из «Режима разработчика». Поиск портов до 100% и перезагрузка тут не помогут.', fix: 'В siboot откройте Tools, Pairing и нажмите Pair again, потом повторите шаг 7. Больше не удаляйте siboot из «Режима разработчика».' },
  { title: 'Включили Loopback, и Coder Verifure не открывается', why: 'iPhone держит только один VPN. Loopback выключает обычный, а без него сайт в России может не открыться.', fix: 'Скачайте IPA заранее, с обычным VPN. Потом включите Loopback и ставьте: сайт для этого не нужен. После установки выключите Loopback и верните свой VPN.' },
  { title: 'Нет строки Pair with siboot', why: 'iPhone не видит siboot.', fix: 'Откройте «Режим разработчика» заново. Проверьте Wi-Fi и доступ: «Конфиденциальность и безопасность», «Локальная сеть», a-Shell mini. Не помогло: перезагрузите iPhone и повторите с шага 4.' },
  { title: 'Wrong code', why: 'Код введён неверно, на каждую попытку он новый.', fix: 'Снова нажмите Pair with siboot и введите свежие 6 цифр. Всего есть 3 попытки.' },
  { title: 'Couldn’t reach this iPhone', why: 'Loopback отключился по дороге.', fix: 'Выключите и включите Loopback в WireGuard, вернитесь в a-Shell mini и повторите Install.' },
  { title: 'Something at 10.7.0.1:49152 took the connection…', why: 'Включён обычный VPN вместо Loopback. SideInstaller стучится к вашему iPhone, а отвечает VPN.', fix: 'Включите Loopback в WireGuard: другой VPN отключится сам. Потом снова нажмите Install.' },
  { title: 'SideInstaller: Failed to get anisette headers или ошибка 503', why: 'SideInstaller без VPN не может получить данные для входа в Apple ID: одни серверы обрывает провайдер, через другие его не пускает Apple. Приложение тут ни при чём.', fix: <>Ставьте приложения через <B>siboot</B> в a-Shell mini, а не через SideInstaller: siboot представляется Apple иначе, и второй VPN ему не нужен. Включите Loopback, наберите <code className="code !p-1 !inline">siboot</code> и идите с шага 5: удалите SideInstaller и выберите свой IPA. Если снова попросит Apple ID и не войдёт, выберите в настройках siboot сервер <B>mac-ani.jkcoxson.com</B>.</> },
  { title: '… isn’t an IPA', why: 'Файл скачался не до конца, или вместо него сохранилась страница с ошибкой.', fix: 'Сравните размер в «Файлах» с размером на этой странице. Не совпадает: удалите файл и скачайте заново в Safari, дождитесь конца загрузки.' },
  { title: 'Не входит в Apple ID или ошибка -22406', why: 'Неверный пароль, нет кода подтверждения или сбой у Apple.', fix: 'Проверьте, что этот Apple ID входит на account.apple.com. Не повторяйте попытки подряд: Apple может временно закрыть вход. Всё верно, а входа нет? Нажмите в siboot на шестерёнку, найдите Anisette server и выберите mac-ani.jkcoxson.com.' },
  { title: 'Ненадёжный разработчик', why: 'iPhone ещё не доверяет вашей подписи.', fix: 'Настройки, «Основные», «VPN и управление устройством», ваш Apple ID, «Доверять».' },
  { title: 'Приложение перестало открываться', why: 'Прошло 7 дней, подпись закончилась.', fix: 'Обновите его в siboot, вкладка My apps. Не удаляйте: пропадут данные.' },
];

export default function InstallPage() {
  const me = useMe(), [done, setDone] = useState<string[]>([]), [open, setOpen] = useState('');
  useEffect(() => { const d = load(); setDone(d); setOpen(STEPS.find(s => !d.includes(s.id))?.id ?? ''); }, []);
  const mark = (id: string) => { const on = done.includes(id), d = on ? done.filter(x => x !== id) : [...done, id]; setDone(d); try { localStorage.setItem(KEY, JSON.stringify(d)); } catch {}
    if (!on) { const next = STEPS.find(s => !d.includes(s.id))?.id ?? ''; setOpen(next); if (next) setTimeout(() => document.getElementById(next)?.scrollIntoView({ block: 'start' }), 50); } };
  return <Page title="Установка на iPhone" text="Скачайте готовый IPA и пройдите шаги. Компьютер и платный аккаунт Apple не нужны.">
    <Section title="Готовые приложения">{!me ? <Skeleton n={1} h={76} /> : me.user ? <Files /> : <NeedLogin what="Здесь появятся IPA ваших проектов. Инструкцию можно читать без входа." />}</Section>
    <Section title="Коротко: если уже ставили"><ol className="card p-4 pl-9 grid gap-2.5 list-decimal marker:text-dim">
      <li className="pl-1">Скачайте IPA на этой странице.</li>
      <li className="pl-1">Включите <B>Loopback</B> в WireGuard. Другой VPN не включайте.</li>
      <li className="pl-1">Откройте <B>a-Shell mini</B>, наберите <code className="code !p-1 !inline">siboot</code> и нажмите ввод.</li>
      <li className="pl-1">Выберите <B>Custom .ipa</B>, затем <B>Choose an IPA</B> и свой файл.</li>
      <li className="pl-1">Нажмите <B>Install</B> и не закрывайте a-Shell mini до конца.</li></ol></Section>
    <Section title="По шагам" actions={!!done.length && <button className="text-dim underline min-h-10" onClick={() => { setDone([]); setOpen(STEPS[0].id); try { localStorage.removeItem(KEY); } catch {} }}>Начать заново</button>}>
      <p className="text-dim max-w-[62ch]">Первый раз займёт время, дальше хватит короткого списка выше. Отмечайте пройденное: страница запомнит, где вы остановились.</p>
      <ol className="card rows">{STEPS.map((s, i) => { const ok = done.includes(s.id), on = open === s.id; return <li key={s.id} id={s.id} className="scroll-mt-16"><button type="button" aria-expanded={on} onClick={() => setOpen(on ? '' : s.id)} className="w-full flex items-center gap-3 p-4 text-left"><span className={cx('size-7 shrink-0 rounded-full grid place-items-center text-[13px] font-semibold', ok ? 'bg-good text-bg' : on ? 'bg-lime text-bg' : 'border border-line2 text-dim')}>{ok ? <Check size={15} strokeWidth={3} aria-label="Готово" /> : i + 1}</span><span className="font-semibold">{s.title}</span></button>
        {on && <div className="px-4 pb-5 sm:pl-14 grid gap-5 min-w-0"><ul className="grid gap-5 list-disc pl-4 marker:text-dim min-w-0 [&>li]:min-w-0">{s.body}</ul><div><Btn kind={ok ? 'plain' : 'main'} className="min-h-11" icon={ok ? undefined : Check} onClick={() => mark(s.id)}>{ok ? 'Снять отметку' : i < STEPS.length - 1 ? 'Сделано, дальше' : 'Всё понятно'}</Btn></div></div>}</li>; })}</ol></Section>
    <Section title="Если появилась ошибка"><div className="card rows">{ERRORS.map(e => <div key={e.title} className="p-4 grid gap-2.5 justify-items-start"><h3 className="font-semibold">{e.title}</h3>{e.pic && <Pic n={e.pic} alt={`Так это выглядит: ${e.title}`} w={e.w} />}<p className="text-dim max-w-[62ch]">{e.why}</p><div className="max-w-[62ch]">{e.fix}</div></div>)}</div></Section>
    {me?.user && <Section title="Мои подписи"><p className="text-dim max-w-[62ch]">Подпись с бесплатным Apple ID работает 7 дней. Отметьте день установки, и бот напомнит обновить её вовремя.</p><Signs /></Section>}
    <Section title="Не нашли свою ошибку?"><div className="card p-4 grid gap-3 justify-items-start"><p className="max-w-[62ch]">Пришлите скриншот в Telegram, поможем. Пароль и коды на нём закройте.</p><Ask /></div></Section>
    <Section title="Другие способы"><div id="other" className="card p-4 grid gap-3 justify-items-start scroll-mt-16"><p className="max-w-[62ch]">Есть Mac или Windows? Тогда проще <B>AltStore</B> или <B>Sideloadly</B>: они работают и на старых iOS, WireGuard не нужен. Откройте готовую сборку и нажмите «Установить на iPhone».</p><LinkBtn href="/builds/">Открыть сборки</LinkBtn></div></Section></Page>;
}
