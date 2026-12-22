'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useMe } from '@/lib/me';
import { Ask, Btn, LinkBtn, Modal, Page, Section, Skeleton, Toggle, useToast } from '@/components/ui';
export default function Settings() {
  const me = useMe(), toast = useToast(), [on, setOn] = useState(false), [del, setDel] = useState(false), [busy, setBusy] = useState(false);
  useEffect(() => { try { setOn(localStorage.getItem('vm-notify') === '1' && 'Notification' in window && Notification.permission === 'granted'); } catch {} }, []);
  const notify = async (v: boolean) => {
    if (v && !('Notification' in window)) return toast('Этот браузер не умеет показывать уведомления. На iPhone добавьте сайт на экран «Домой».', true);
    if (v && (await Notification.requestPermission()) !== 'granted') return toast('Уведомления запрещены в настройках браузера.', true);
    try { localStorage.setItem('vm-notify', v ? '1' : '0'); } catch {} setOn(v);
  };
  if (!me) return <Skeleton />;
  return <Page title="Настройки"><div className="grid gap-8 max-w-2xl">
    <Section title="Профиль"><div className="card p-4 flex flex-wrap items-center gap-4">{me.user ? <>{me.user.avatar && <img src={me.user.avatar} alt="" width={44} height={44} className="rounded-full" />}<div className="flex-1 min-w-40"><p className="font-medium">{me.user.login}</p><p className="text-dim">Имя и фото берутся из GitHub</p></div><Btn onClick={async () => { await api('/logout', {}).catch(() => {}); location.href = '/'; }}>Выйти</Btn></> : <><p className="text-dim flex-1">Вы не вошли.</p><LinkBtn kind="main" href={me.ready ? '/login' : '/setup'}>Войти через GitHub</LinkBtn></>}</div></Section>
    {me.user && <Section title="Доступ к GitHub"><div className="card p-4 grid gap-3 justify-items-start"><p>Сервис видит только репозитории, которые вы отметили сами. В них он меняет один файл: .github/workflows/vibemac.yml.</p><div className="flex flex-wrap gap-2"><LinkBtn href={me.install!}>Изменить список</LinkBtn><LinkBtn href="https://github.com/settings/applications">Отключить доступ</LinkBtn></div></div></Section>}
    <Section title="Вопросы и помощь"><div className="card p-4 grid gap-3 justify-items-start"><p>По всем вопросам пишите в Telegram: @verifure.</p><Ask /></div></Section>
    <Section title="Оплата"><div className="card p-4"><p>Coder Verifure бесплатный, тарифов нет.</p><p className="text-dim mt-1">Минуты Mac даёт GitHub. Для открытых репозиториев они бесплатны, для закрытых тратится ваш месячный лимит.</p><a className="underline inline-block mt-2" href="https://github.com/settings/billing" target="_blank" rel="noopener">Посмотреть остаток на GitHub</a></div></Section>
    <Section title="Уведомления"><div className="card p-4"><Toggle label="Сообщать, когда сборка закончилась" on={on} set={notify} /><p className="text-dim text-[13px]">Работает, пока открыта вкладка Coder Verifure.</p></div></Section>
    <Section title="Данные и безопасность"><div className="card p-4 grid gap-3"><p><b className="font-medium">Храним:</b> логин, ссылку на фото, названия проектов и репозиториев, настройки, время и итог сборок.</p><p><b className="font-medium">Не храним:</b> код, IPA и скриншоты. IPA Inspector и инструменты разбирают файлы прямо в браузере, никуда их не отправляя.</p><p><b className="font-medium">Ключ GitHub</b> лежит в вашем браузере в зашифрованном виде и действует до 8 часов. Если вы подключили ИИ-агента, для него хранится отдельный доступ: он зашифрован ключом, который есть только у самого агента, и удаляется при отключении.</p><p><b className="font-medium">Владелец сервиса видит</b> логины и итоги сборок. Названия закрытых репозиториев скрыты.</p>{me.user && <div><Btn kind="danger" onClick={() => setDel(true)}>Удалить мои данные</Btn></div>}</div></Section></div>
    {del && <Modal title="Удалить данные?" close={() => setDel(false)}><p className="text-dim">Удалим ваши проекты и историю сборок из Coder Verifure. Вернуть их нельзя. Код и файлы на GitHub останутся.</p><Btn kind="danger" busy={busy} onClick={async () => { setBusy(true); try { await api('/account/delete', {}); location.href = '/'; } catch (e) { toast((e as Error).message, true); setBusy(false); } }}>Удалить навсегда</Btn></Modal>}</Page>;
}
