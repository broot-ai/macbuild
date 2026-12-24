"""The engine speaks English inside; people read Russian. Each message is a
pattern with %s and %d, and what filled them is translated too."""

import re

PAIRS = """
Developer Mode is off.|Режим разработчика выключен.
This iPhone isn't paired yet. Pair it in Tools › Pairing.|iPhone ещё не связан. Начните со связки.
iOS %s can't pair with itself: that needs iOS 27. Import a pairing file made on a computer in Tools › Pairing.|iOS %s не умеет связываться сама с собой, это появилось только в iOS 27. Нужен файл связки с компьютера. Он делается один раз.
This iPhone doesn't take the pairing file you imported (%s): it's for another iPhone, or this one was erased or its computers' trust reset since. Make a new one on a computer and import it.|iPhone не принял файл связки (%s). Он от другого iPhone, или доверие компьютерам было сброшено. Сделайте новый файл.
Import a pairing file|Добавьте файл связки
Open Tools › Pairing|Открыть связку
On a computer, open idevice_pair with this iPhone plugged in and unlocked.|Подключите iPhone к компьютеру кабелем, разблокируйте и откройте idevice_pair.
Choose “Remote pairing” (iOS 26.4 and later need it; “Lockdown” works below), click “Create”, then “Save to file…”. A jitterbugpair or StikDebug pairing file works below iOS 26.4 too.|Выберите Remote pairing (для iOS 26.4 и новее) или Lockdown (для более старых), нажмите Create, потом Save to file.
Put the file in Files on this iPhone (AirDrop, iCloud Drive).|Передайте файл на iPhone, в «Файлы».
In siboot, open Tools › Pairing and tap Import pairing file.|Нажмите «Выбрать файл связки».
siboot is busy. Try again when it’s done.|Подождите, предыдущее действие ещё идёт.
Pairing needs Wi-Fi: siboot shows itself to Settings over Wi-Fi. Join Wi-Fi and pair once; after that, Mobile Data Mode (beta) works on mobile data.|Для связки нужен Wi-Fi. Подключитесь и попробуйте ещё раз.
Pairing needs Wi-Fi: join Wi-Fi and try again.|Для связки нужен Wi-Fi. Подключитесь и попробуйте ещё раз.
Pairing needs Wi-Fi|Нужен Wi-Fi
Waiting for Loopback…|Ждём Loopback
Join Wi-Fi: WireGuard stops in Airplane Mode, so Mobile Data Mode can't use it.|Подключитесь к Wi-Fi.
Join Wi-Fi and keep Loopback on.|Подключитесь к Wi-Fi и не выключайте Loopback.
Join Wi-Fi.|Подключитесь к Wi-Fi.
Join Wi-Fi|Подключитесь к Wi-Fi
Try again. siboot pairs this iPhone once; after that, Mobile Data Mode (beta) works on mobile data.|Попробуйте ещё раз. Связка нужна только один раз.
Close the other app|Закройте другое приложение
Swipe SideStore and SideInstaller away in the App Switcher.|Закройте a-Shell, SideStore и SideInstaller: смахните их вверх в списке открытых программ.
Set up Loopback|Настроить Loopback
Turn on Loopback in WireGuard.|Включите Loopback в WireGuard.
Turn on Loopback|Включите Loopback
Tap Install again.|Нажмите «Установить» ещё раз.
siboot failed: %s: %s|Внутренняя ошибка: %s: %s
Connect the VPN|Loopback
Get pairing file|Связка с iPhone
Open the device link|Подключение к iPhone
Sign in to Apple ID|Вход в Apple ID
Use your imported IPA|Файл IPA
Sign the app|Подпись
Install it|Установка
Finish setup|Завершение
Out of App IDs|Закончились App ID
A free Apple ID gets 10 App IDs a week, one per app.|Бесплатный Apple ID даёт 10 App ID в неделю, по одному на приложение.
Wait for one to expire, or use another Apple ID.|Подождите, пока один освободится, или войдите с другим Apple ID.
Apple won't sign for this Apple ID|Apple не подписывает с этим Apple ID
Apple's developer services aren't available to this Apple ID.|Службы разработчика для этого Apple ID недоступны.
Use another Apple ID.|Войдите с другим Apple ID.
Verify the Apple ID's email|Подтвердите почту Apple ID
Verify your email at account.apple.com.|Подтвердите почту на account.apple.com.
Then install again.|Потом установите ещё раз.
Apple wouldn't register this iPhone (%s).|Apple не зарегистрировала этот iPhone (%s).
Apple wouldn't register this iPhone|Apple не зарегистрировала этот iPhone
A team can register 100 devices a year.|В одном аккаунте можно зарегистрировать 100 устройств в год.
Try again later, or use another Apple ID.|Попробуйте позже или войдите с другим Apple ID.
%s iOS stopped %s for %d s meanwhile. %s|%s Система остановила приложение на %d с.
Keep %s open until siboot is done.|Не закрывайте приложение, пока установка не закончится.
Pair this iPhone|Свяжите iPhone
Start pairing|Начать
Tap Start pairing, then open Settings › Privacy & Security › Developer Mode.|Нажмите «Начать» и откройте «Настройки», «Конфиденциальность и безопасность», «Режим разработчика».
Tap Pair with siboot at the bottom.|Внизу нажмите Pair with Coder Verifure.
Enter your passcode, then siboot's code.|Введите код-пароль iPhone, потом код от нас.
Come back to %s.|Вернитесь в приложение.
No Developer Mode in Settings? It appears once pairing starts.|Нет «Режима разработчика»? Он появится, когда нажмёте «Начать».
A Picture in Picture keeps siboot running while you're in Settings, and shows the code.|Код будет виден в Dynamic Island, на экране блокировки и в уведомлении.
Pairing cancelled.|Связка отменена.
Waiting for Settings|Ждём, когда вы откроете «Настройки»
Enter the code in Settings|Введите код в «Настройках»
Enter the new code in Settings|Введите новый код в «Настройках»
Wrong code. Tap Pair with siboot again for a new one (%d tries left).|Код не подошёл. Нажмите Pair with Coder Verifure ещё раз, осталось попыток: %d.
Paired with %s.|Связка с %s готова.
Paired with %s|Связка с %s готова
Settings did not connect within 10 minutes|За 10 минут «Настройки» не подключились. Попробуйте ещё раз.
Pairing failed after three tries|Три неверных кода подряд. Начните связку заново.
%s may not use the local network: turn it on in Settings › Privacy & Security › Local Network.|Нет доступа к локальной сети. Включите его: «Настройки», «Конфиденциальность и безопасность», «Локальная сеть», Coder Verifure.
Signing in with the saved sign-in|Входим в Apple ID
Sign in with your Apple ID|Вход в Apple ID
Your password goes only to Apple and is never saved.|Пароль уходит только в Apple и нигде не сохраняется.
Sign-in cancelled.|Вход отменён.
Verification code|Код подтверждения
Signed in, but the sign-in couldn't be kept: %s|Вход выполнен, но не сохранился: %s
Reading your developer teams|Проверяем аккаунт
This Apple ID has no developer team.|У этого Apple ID нет доступа разработчика. Войдите с ним на developer.apple.com и примите условия.
Which team signs?|Какой командой подписывать?
Free teams' apps last 7 days, paid teams' a year.|С бесплатной приложения работают 7 дней, с платной год.
Downloading %d of %d MB|Скачано %d из %d МБ
That link isn't an IPA.|По этой ссылке не IPA.
Paste the IPA's full https:// link.|Вставьте полную ссылку на IPA, с https://
%s is ready to install.|«%s» готово к установке.
Choose an IPA first.|Сначала выберите IPA.
Install cancelled.|Установка отменена.
Cancelled.|Отменено.
Checking Wi-Fi and Loopback|Проверяем Wi-Fi и Loopback
Opening the device link|Подключаемся к iPhone
Couldn't reach this iPhone (%s). Check Loopback and try again.|Не получилось подключиться к iPhone (%s). Проверьте Loopback и попробуйте ещё раз.
Turn on Developer Mode|Включите режим разработчика
Show Developer Mode in Settings|Показать его в «Настройках»
Turn on Settings › Privacy & Security › Developer Mode.|Откройте «Настройки», «Конфиденциальность и безопасность» и включите «Режим разработчика».
The iPhone restarts. Unlock it and tap Turn On.|iPhone перезагрузится. Разблокируйте его и нажмите «Включить».
Type siboot in %s and install again.|Вернитесь сюда и установите ещё раз.
%s uses %d of your %d App IDs left this week.%s|«%s» займёт App ID: %d. На этой неделе осталось: %d.%s
Another frees up on %s.|Следующий освободится %s.
Use an App ID?|Потратить App ID?
Handing over the pairing|Завершаем
Its Apple Watch app was left out: a sideloaded app can't put one on the Watch.|Часть для Apple Watch пропущена: так её поставить нельзя.
%s is installed|«%s» установлено
Reading the iPhone's apps and profiles|Читаем список приложений
siboot didn't install this app, so it has no IPA to sign it again from.|Это приложение ставили не мы, поэтому IPA для продления нет.
siboot hasn't installed an app yet: there's nothing to refresh.|Пока ничего не установлено, продлевать нечего.
Refreshing %s|Продлеваем «%s»
%s: its IPA is gone; install it again from the Install tab|«%s»: файл IPA удалён, установите приложение заново
Refreshed %s.|Подпись продлена: %s.
Refreshed %d of %d. %s|Продлено %d из %d. %s
Deleting the app|Удаляем приложение
Deleted.|Удалено.
Reading the certificates|Читаем сертификаты
Checking the certificate|Проверяем сертификат
That certificate isn't on this Apple ID. It may be revoked, or SideStore may use another Apple ID.|Этого сертификата нет у вашего Apple ID. Возможно, он отозван или сделан с другим Apple ID.
siboot already uses “%s”.|Этот сертификат уже используется: «%s».
Use SideStore's certificate?|Подписывать этим сертификатом?
siboot will sign with “%s” (…%s). Nothing is revoked.|Будем подписывать сертификатом «%s» (…%s). Ничего не отзываем.
Nothing changed.|Ничего не изменилось.
siboot now signs with “%s”.|Теперь подписываем сертификатом «%s».
Use it|Использовать
Revoking|Отзываем
Revoked.|Отозван.
siboot has no certificate on this Apple ID yet: install an app first, which makes it.|Сертификата ещё нет: он появится после первой установки.
The file wasn't received whole.|Файл прочитан не полностью.
Imported %s. siboot connects with it from now on.|Файл «%s» добавлен.
Imported %s. siboot connects with it from now on. It holds only a lockdown record, which iOS %s refuses through Loopback: make a remote pairing file instead (idevice_pair › Remote pairing).|Файл «%s» добавлен, но для iOS %s он не подойдёт. Сделайте в idevice_pair файл вида Remote pairing.
%s isn't a pairing file. Pick the file a computer made: a .mobiledevicepairing or .plist holding this iPhone's pairing (jitterbugpair, idevice_pair, pymobiledevice3).|«%s» не файл связки. Нужен файл .mobiledevicepairing или .plist из idevice_pair.
Reading the App IDs|Читаем App ID
That App ID is gone.|Этого App ID уже нет.
Developer Mode is already on.|Режим разработчика уже включён.
iOS only allows this without a passcode (%s). Show it in Settings instead.|С код-паролем iOS не даёт включить его за вас (%s). Включите в «Настройках».
The iPhone is restarting. Unlock it and tap Turn On.|iPhone перезагружается. Разблокируйте его и нажмите «Включить».
Developer Mode is now in Settings › Privacy & Security.|«Режим разработчика» теперь виден в «Настройках», «Конфиденциальность и безопасность».
Loopback isn't on. Turn it on in WireGuard, then try again.|Loopback выключен. Включите его в WireGuard и попробуйте ещё раз.
No connection to the device. Join Wi-Fi and turn on Loopback in WireGuard.|Нет связи с iPhone. Подключитесь к Wi-Fi и включите Loopback в WireGuard.
WireGuard is on, but another app answers it (SideStore or SideInstaller), so siboot can't. Close that app: swipe it away in the App Switcher. Then try again.|Loopback занят другой программой. Закройте a-Shell, SideStore или SideInstaller (смахните вверх) и попробуйте ещё раз.
This iPhone is on mobile data, not Wi-Fi, and iOS doesn't accept new connections through the loopback then. Join Wi-Fi, or try Mobile Data Mode (beta) from siboot's page.|Через мобильный интернет iOS не принимает такое подключение. Подключитесь к Wi-Fi.
This iPhone is on mobile data, not Wi-Fi, and iOS doesn't accept new connections through the loopback then. Join Wi-Fi: WireGuard stops in Airplane Mode, so Mobile Data Mode can't use it.|Через мобильный интернет iOS не принимает такое подключение. Подключитесь к Wi-Fi.
This iPhone is on mobile data, and iOS keeps its pairing port closed then, so %s:%d refused the connection. Turn on Airplane Mode, keep Loopback on, then try again.|Через мобильный интернет iOS не принимает такое подключение (%s:%d). Подключитесь к Wi-Fi.
The device stopped answering. Turn Loopback off and on, then try again.|iPhone перестал отвечать. Выключите и включите Loopback, потом попробуйте ещё раз.
The device's pairing service doesn't answer. Restart the device, then try again.|Служба связки iPhone не отвечает. Перезагрузите iPhone и попробуйте ещё раз.
The device's pairing service moved. Try again.|Служба связки сменила адрес. Попробуйте ещё раз.
Looking for the device's pairing service (%d%).|Ищем службу связки: %d %
This iPhone hung up on the connection as soon as it opened. From iOS 26.4 on it does that to lockdown pairing files, like this one, when they come through Loopback, so a new one of the same kind won't help. A remote pairing file works: on a computer, open idevice_pair, choose “Remote pairing”, click “Create”, then “Save to file…”, and import that file in siboot.|Начиная с iOS 26.4 такой файл связки не подходит. Сделайте в idevice_pair файл вида Remote pairing и добавьте его.
lockdownd refused the connection: %s|iPhone отклонил подключение: %s
this device no longer accepts siboot's pairing; pair again|iPhone больше не принимает эту связку. Свяжите его заново.
this pairing has no lockdown record|в файле связки нет записи Lockdown, нужной этой версии iOS
this pairing has no RemotePairing record|в файле связки нет записи Remote pairing, нужной этой версии iOS
the tunnel closed: %s|соединение закрылось: %s
the connection closed|соединение закрылось
the device does not offer %s (Developer Mode off?)|iPhone не открыл службу %s. Проверьте режим разработчика.
Don't revoke anything|Ничего не отзывать
Revoke %s, until %s (…%s)|Отозвать %s, до %s (…%s)
Revoke %s (…%s)|Отозвать %s (…%s)
No room for another certificate|Нет места для сертификата
Revoke one so siboot can make its own? Apps signed with it stop opening until they're signed again.|Apple не даёт сделать ещё один. Отозвать старый? Приложения с ним перестанут открываться, пока их не подпишут заново. Если раньше ставили через siboot, лучше перенести его сертификат.
Stopped. Nothing was revoked.|Остановлено, ничего не отозвано.
Revoking the certificate|Отзываем сертификат
Registering this iPhone and getting the certificate|Регистрируем iPhone и получаем сертификат
Reading the app|Читаем приложение
This Apple Account has used all %d App IDs for this week.%s|На этой неделе App ID закончились (%d).%s
Registering an App ID for %s|Регистрируем App ID для «%s»
Apple has no App ID left for %s this week (%s). Wait for one to expire.|На этой неделе для «%s» не осталось App ID (%s). Подождите, пока один освободится.
Apple refused the App ID %s (%s).|Apple не приняла App ID %s (%s).
Turning on Increased Memory Limit|Настраиваем память
Setting up the app group|Настраиваем общую группу
Getting the profile for %s|Получаем профиль для «%s»
Apple wouldn't issue a provisioning profile for %s (%s).|Apple не выдала профиль для «%s» (%s).
Signing %d of %d|Подписано %d из %d
Signing|Подписываем
Packing the app|Упаковываем приложение
Uploading %d%|Передаём на iPhone: %d %
Installing %d%|Устанавливаем: %d %
A free Apple Account can have 3 apps at once. Delete one, then try again.|С бесплатным Apple ID можно держать только 3 таких приложения. Удалите одно и попробуйте ещё раз.
iOS refused the app's signature (%s). Try again.|iOS не приняла подпись (%s). Попробуйте ещё раз.
iOS wouldn't install the app (%s).|iOS не установила приложение (%s).
%s (Apple code %d)|%s (код Apple %d)
developer services: %s|служба Apple: %s
Apple issued a certificate but does not list it yet; try again in a minute|Apple ещё готовит сертификат. Попробуйте через минуту.
Apple rejected the email or password (%s). If they are right, Apple may be limiting sign-ins: wait a while|Apple не приняла почту или пароль (%s). Проверьте вход на account.apple.com. Там пускает, а здесь нет? Подождите час: Apple ограничивает частые попытки.
Apple refused the sign-in identity (%s)|Apple не приняла вход (%s). Попробуйте позже.
Apple's sign-in server refused every client siboot can claim to be (%s). Try again later or update siboot|Сервер Apple не принял вход (%s). Попробуйте позже.
Apple could not send a verification code (%s). Add a trusted phone number at account.apple.com, or wait a while and try again|Apple не смогла отправить код (%s). Добавьте номер на account.apple.com или попробуйте позже.
Apple locked this Apple Account for security reasons (%s); unlock it at iforgot.apple.com|Apple заблокировала этот Apple ID (%s). Разблокируйте его на iforgot.apple.com.
Apple is limiting sign-ins for this account or network. Wait a while: every attempt can extend the wait|Apple ограничила входы. Подождите: каждая попытка увеличивает ожидание.
Enter the code Apple sent to your Apple devices.|Введите код, который пришёл на ваши устройства Apple.
Apple is calling %s: enter the code it reads out.|Apple звонит на %s, введите код из звонка.
Enter the code Apple texted to %s.|Введите код из SMS на %s.
Send it to my Apple devices|Отправить на мои устройства
Send the code again|Отправить код ещё раз
Text %s|Отправить SMS на %s
Call %s|Позвонить на %s
your trusted number|ваш номер
this Apple ID has no trusted phone number or Apple device|У этого Apple ID нет ни номера, ни устройства для кода.
Apple did not send it that way (%s): choose another.|Так отправить не получилось (%s). Выберите другой способ.
That code was wrong. Try again.|Код не подошёл. Попробуйте ещё раз.
The code has 6 digits.|В коде 6 цифр.
too many tries for the verification code|Слишком много попыток ввода кода.
no anisette server answered|Не ответил ни один сервер проверки устройства. Проверьте интернет или включите VPN.
no anisette server answered (%s)|Не ответил ни один сервер проверки устройства (%s). Проверьте интернет или VPN.
Signing in to Apple (attempt %d)|Входим в Apple ID, попытка %d
Signing in to Apple|Входим в Apple ID
This file is not an IPA.|Это не IPA.
That file isn't an IPA.|Это не IPA.
This IPA has no app in Payload/.|В этом IPA нет приложения.
The app's Info.plist cannot be read.|Не читается Info.plist приложения.
The app has no bundle identifier.|У приложения нет идентификатора.
The app's executable is missing.|В IPA нет самой программы: скорее всего, сборка не закончилась.
The app's executable is cut short.|Файл IPA обрезан. Скачайте его заново.
this IPA contains a 32-bit binary; iOS 27 cannot run it|Приложение слишком старое, на этой iOS не запустится.
Wrong password.|Неверный пароль.
not a .p12 file siboot can read|Этот файл .p12 не читается.
The .p12 holds no private key.|В .p12 нет ключа.
DNS lookup failed (%s)|не найден адрес сервера (%s)
it did not answer in time|сервер не ответил вовремя
connection refused|подключение отклонено
connection reset|подключение прервано
%s: no answer|%s: нет ответа
Try Mobile Data Mode?|Попробовать без Wi-Fi?
This iPhone is on mobile data, not Wi-Fi, and iOS doesn't accept new connections through the loopback then.|Через мобильный интернет iOS не принимает такое подключение.
Reading the iPhone|Приложения на iPhone
Refreshing|Продление подписи
Running on mobile data|Через мобильный интернет
Deleting|Удаление
Pairing|Связка
Reading %s|Читаем «%s»
Downloading the IPA|Скачиваем IPA
Install|Установить
OK|Понятно
""".strip().splitlines()


def _compile():
    exact, patterns = {}, []
    for line in PAIRS:
        en, ru = line.split("|", 1)
        if "%s" not in en and "%d" not in en:
            exact[en] = ru
            continue
        rx = re.escape(en).replace(re.escape("%s"), "(.*?)").replace(re.escape("%d"), r"(-?\d+)")
        rx = rx.replace("%s", "(.*?)").replace("%d", r"(-?\d+)")
        # The words without the holes: the more of them, the surer the match.
        patterns.append((len(re.sub("%[sd]", "", en)), re.compile(rx, re.S), ru))
    patterns.sort(key=lambda p: -p[0])
    return exact, patterns


EXACT, PATTERNS = _compile()


def ru(text, depth=0):
    """`text` in Russian, or as it is when it isn't known."""
    if not isinstance(text, str) or not text or depth > 3:
        return text
    lead = text[:len(text) - len(text.lstrip())]
    t = text.strip()
    if t in EXACT:
        return lead + EXACT[t]
    for size, rx, out in PATTERNS:
        if size < 3:
            continue
        m = rx.fullmatch(t)
        if m:
            parts = iter([ru(g, depth + 1) for g in m.groups()])
            return lead + re.sub("%[sd]", lambda _: next(parts, ""), out)
    return text
