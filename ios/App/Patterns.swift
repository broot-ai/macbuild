import SwiftUI

/// Приёмы интерфейса: название, живой пример и тот самый код, на котором пример работает
struct Pattern: Identifiable { let id, name, en, use, avoid, ask: String
    var code: String { Bundle.main.url(forResource: "p-\(id)", withExtension: "txt").flatMap { try? String(contentsOf: $0, encoding: .utf8) } ?? "" }
    @ViewBuilder var demo: some View { switch id { case "tabs": TabBarDemo(); case "sheet": SheetDemo(); case "swipe": SwipeDemo(); case "refresh": RefreshDemo(); case "carousel": CarouselDemo(); case "skeleton": SkeletonDemo(); case "toast": ToastDemo(); case "steps": StepsDemo(); default: DialDemo() } }
    static let all: [Pattern] = [
        .init(id: "tabs", name: "Вкладки", en: "Tab Bar", use: "Для 3–5 главных разделов, между которыми часто переходят.", avoid: "Не прячьте туда действия вроде «Создать»: вкладка открывает раздел.", ask: "Сделай нижние вкладки через TabView с tabItem, у каждой свой NavigationStack."),
        .init(id: "sheet", name: "Нижняя панель", en: "Bottom Sheet", use: "Для фильтров, выбора и деталей, когда экран под панелью ещё нужен.", avoid: "Не открывайте одну панель из другой.", ask: "Покажи фильтры в .sheet с presentationDetents([.medium, .large]) и полоской сверху."),
        .init(id: "swipe", name: "Смахивание", en: "Swipe Actions", use: "Для быстрых действий со строкой: удалить, отметить, ответить.", avoid: "Дублируйте действие в меню: о смахивании знают не все.", ask: "Добавь строкам List действия swipeActions: справа «Удалить» и «Флажок», слева «Прочитано»."),
        .init(id: "refresh", name: "Потянуть и обновить", en: "Pull to Refresh", use: "Для лент и списков, которые меняются на сервере.", avoid: "Не заставляйте тянуть каждый раз: при открытии обновляйте сами.", ask: "Добавь списку .refreshable с async-загрузкой, старые строки не убирай до ответа."),
        .init(id: "carousel", name: "Карусель", en: "Carousel", use: "Для нескольких крупных карточек, которые приятно листать.", avoid: "Не прячьте важное дальше первой карточки: до конца листают немногие.", ask: "Сделай карусель карточек через TabView с tabViewStyle(.page) и точками снизу."),
        .init(id: "skeleton", name: "Заглушка загрузки", en: "Skeleton", use: "Когда вид экрана известен, а данные ещё идут.", avoid: "Для загрузки быстрее половины секунды она только мигает.", ask: "На время загрузки покажи экран с .redacted(reason: .placeholder) и бегущим бликом."),
        .init(id: "toast", name: "Короткое сообщение", en: "Toast", use: "Чтобы подтвердить действие и не останавливать человека.", avoid: "Ошибки, где нужно решение, показывайте через alert.", ask: "Покажи сверху капсулу с сообщением на 2 секунды, озвучь её для VoiceOver."),
        .init(id: "steps", name: "Форма по шагам", en: "Stepper", use: "Для длинной анкеты: один вопрос на экран и видно, сколько осталось.", avoid: "Два поля делить на шаги не нужно.", ask: "Разбей форму на 3 шага с полоской прогресса, кнопками «Назад» и «Дальше» и проверкой полей."),
        .init(id: "dial", name: "Раскрывающийся плюс", en: "Speed Dial", use: "Для одного главного действия с несколькими вариантами.", avoid: "В iOS чаще берут обычное меню Menu в шапке. Такой плюс оставьте для творческих приложений.", ask: "Сделай круглую кнопку «плюс» справа внизу, из которой раскрываются 3 подписанных действия.")]
}
struct Patterns: View {
    var body: some View { ScrollView { LazyVGrid(columns: [GridItem(.adaptive(minimum: 158), spacing: 14)], spacing: 14) { ForEach(Pattern.all) { p in
        NavigationLink(value: Route.pattern(p.id)) { VStack(spacing: 12) { Mini(id: p.id); VStack(spacing: 2) { Text(p.name).font(.headline).multilineTextAlignment(.center).lineLimit(2).minimumScaleFactor(0.8); Text(p.en).font(.subheadline).foregroundStyle(Color(.secondaryLabel)) } }.frame(maxWidth: .infinity).padding(.top, 18).padding(.bottom, 16).padding(.horizontal, 8).background(Color.card, in: RoundedRectangle(cornerRadius: 26, style: .continuous)) }.buttonStyle(.plain).accessibilityElement(children: .combine)
    } }.padding(18).frame(maxWidth: 900).frame(maxWidth: .infinity) }.background(Color.ground).navigationTitle("Приёмы интерфейса").navigationBarTitleDisplayMode(.inline) }
}
struct PatternPage: View { let id: String; @State private var full = false
    var body: some View { let p = Pattern.all.first { $0.id == id }!, code = p.code
        ScrollView { VStack(alignment: .leading, spacing: 22) {
            Text("Это работает, попробуйте").font(.subheadline).foregroundStyle(Color(.secondaryLabel)).frame(maxWidth: .infinity)
            p.demo.frame(width: 300, height: 540).background(Color(.systemBackground)).clipShape(RoundedRectangle(cornerRadius: 40, style: .continuous)).overlay { RoundedRectangle(cornerRadius: 40, style: .continuous).strokeBorder(Color(.systemGray3), lineWidth: 2) }.frame(maxWidth: .infinity)
            Button { full = true } label: { Label("На весь экран", systemImage: "arrow.up.left.and.arrow.down.right") }.softButton().frame(maxWidth: .infinity)
            VStack(alignment: .leading, spacing: 14) { note("checkmark.circle.fill", .green, "Когда брать", p.use); Divider(); note("exclamationmark.circle.fill", .orange, "Осторожно", p.avoid) }.panel()
            VStack(alignment: .leading, spacing: 12) { Text("Просьба для ИИ").font(.headline); Text(p.ask).textSelection(.enabled); CopyButton(text: p.ask) }.panel()
            HStack { Text("Код").font(.title3.bold()); Spacer(); CopyButton(text: code, title: "Скопировать код") }
            ScrollView(.horizontal) { Text(code).font(.footnote.monospaced()).textSelection(.enabled).padding(16) }.background(Color.card, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        }.padding(18).frame(maxWidth: 700).frame(maxWidth: .infinity) }.background(Color.ground).navigationTitle(p.name).navigationBarTitleDisplayMode(.inline)
            .fullScreenCover(isPresented: $full) { NavigationStack { p.demo.navigationTitle(p.name).navigationBarTitleDisplayMode(.inline).toolbar { ToolbarItem(placement: .cancellationAction) { Button("Закрыть") { full = false } } } } } }
    private func note(_ i: String, _ c: Color, _ t: String, _ s: String) -> some View { HStack(alignment: .top, spacing: 12) { Image(systemName: i).foregroundStyle(c).accessibilityHidden(true); VStack(alignment: .leading, spacing: 3) { Text(t).fontWeight(.semibold); Text(s).foregroundStyle(Color(.secondaryLabel)) } } }
}

/// Маленький iPhone, на котором приём показывает себя сам
struct Mini: View {
    let id: String; @State private var t = 0; @Environment(\.accessibilityReduceMotion) private var still
    private let grey = Color(.systemGray5), dark = Color(.systemGray3)
    var body: some View {
        ZStack { screen }.frame(width: 126, height: 214).background(Color(.systemBackground)).clipShape(RoundedRectangle(cornerRadius: 27, style: .continuous))
            .overlay(alignment: .top) { Capsule().fill(.black).frame(width: 34, height: 10).padding(.top, 7) }.overlay { RoundedRectangle(cornerRadius: 27, style: .continuous).strokeBorder(Color(.systemGray2), lineWidth: 2.5) }.accessibilityHidden(true)
            .task { t = still ? 1 : 0; while !still, !Task.isCancelled { try? await Task.sleep(for: .seconds(1.35)); if Task.isCancelled { return }; withAnimation(.spring(response: 0.5, dampingFraction: 0.82)) { t += 1 } } }
    }
    private func bar(_ w: CGFloat, _ h: CGFloat = 6, _ c: Color? = nil) -> some View { Capsule().fill(c ?? dark).frame(width: w, height: h) }
    private func row(_ c: Color = .blue, _ w: CGFloat = 52) -> some View { HStack(spacing: 7) { Circle().fill(c.gradient).frame(width: 18, height: 18); VStack(alignment: .leading, spacing: 4) { bar(w, 5); bar(w * 0.62, 4, grey) }; Spacer(minLength: 0) }.padding(.horizontal, 9).frame(height: 32) }
    private func art(_ c: Color, _ i: String, _ h: CGFloat) -> some View { RoundedRectangle(cornerRadius: 13, style: .continuous).fill(c.gradient).frame(height: h).overlay { Image(systemName: i).font(.system(size: 22, weight: .semibold)).foregroundStyle(.white) } }
    private func button(_ c: Color = .blue) -> some View { Capsule().fill(c).frame(height: 24).overlay { bar(34, 5, .white) } }
    private func page<C: View>(@ViewBuilder _ c: () -> C) -> some View { VStack(alignment: .leading, spacing: 9) { c() }.padding(.horizontal, 11).padding(.top, 28).padding(.bottom, 12).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top) }
    @ViewBuilder private var screen: some View {
        switch id {
        case "tabs":
            let k = t % 3, c: [Color] = [.blue, .orange, .green], ic = ["house.fill", "magnifyingglass", "person.fill"]
            page { bar(48, 8); art(c[k], ic[k], 66); HStack(spacing: 8) { RoundedRectangle(cornerRadius: 10).fill(grey); RoundedRectangle(cornerRadius: 10).fill(grey) }.frame(height: 40) }
            HStack(spacing: 0) { ForEach(0..<3, id: \.self) { i in Image(systemName: ic[i]).font(.system(size: 13, weight: .semibold)).foregroundStyle(i == k ? c[i] : Color(.systemGray)).frame(maxWidth: .infinity, maxHeight: .infinity).background { if i == k { Capsule().fill(c[i].opacity(0.16)) } } } }.padding(3).frame(width: 104, height: 32).background(.regularMaterial, in: Capsule()).frame(maxHeight: .infinity, alignment: .bottom).padding(.bottom, 10)
        case "sheet":
            let up = t % 2 == 1
            page { art(.blue, "headphones", 78); bar(62, 7); bar(88, 5, grey); Spacer(); button() }
            Color.black.opacity(up ? 0.22 : 0)
            VStack(spacing: 11) { bar(24, 4); HStack { bar(44); Spacer(); Capsule().fill(.green).frame(width: 24, height: 14).overlay(alignment: .trailing) { Circle().fill(.white).padding(2) } }; HStack { bar(56); Spacer(); Capsule().fill(grey).frame(width: 24, height: 14).overlay(alignment: .leading) { Circle().fill(.white).padding(2) } }; button() }.padding(12).padding(.bottom, 8).background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 22, style: .continuous)).padding(4).frame(maxHeight: .infinity, alignment: .bottom).offset(y: up ? 0 : 140)
        case "swipe":
            let on = t % 2 == 1
            VStack(spacing: 5) { row(.purple); ZStack(alignment: .trailing) { HStack(spacing: 4) { icon("flag.fill", .orange); icon("trash.fill", .red) }.padding(.trailing, 7).opacity(on ? 1 : 0).scaleEffect(on ? 1 : 0.5, anchor: .trailing); row(.blue).background(Color(.systemBackground)).offset(x: on ? -62 : 0) }; row(.green, 46); row(.orange, 56) }.padding(.top, 34).frame(maxHeight: .infinity, alignment: .top)
        case "refresh":
            let k = t % 3
            ZStack(alignment: .top) { Image(systemName: "arrow.clockwise").font(.system(size: 15, weight: .bold)).foregroundStyle(.blue).rotationEffect(.degrees(Double(t) * 200)).opacity(k == 1 ? 1 : 0).padding(.top, 30)
                VStack(spacing: 5) { if k == 2 { row(.blue, 58).background(Color.blue.opacity(0.12), in: RoundedRectangle(cornerRadius: 10)).padding(.horizontal, 5).transition(.move(edge: .top).combined(with: .opacity)) }; row(.gray); row(.gray, 44); row(.gray, 56) }.padding(.top, k == 1 ? 58 : 32) }.frame(maxHeight: .infinity, alignment: .top)
        case "carousel":
            let k = t % 3, c: [Color] = [.indigo, .teal, .green], ic = ["mountain.2.fill", "water.waves", "tree.fill"]
            HStack(spacing: 8) { ForEach(0..<3, id: \.self) { i in art(c[i], ic[i], 112).frame(width: 88).scaleEffect(i == k ? 1 : 0.9) } }.offset(x: CGFloat(1 - k) * 96).frame(width: 126).padding(.top, 40).frame(maxHeight: .infinity, alignment: .top)
            HStack(spacing: 4) { ForEach(0..<3, id: \.self) { i in bar(i == k ? 14 : 5, 5, i == k ? .blue : grey) } }.frame(maxHeight: .infinity, alignment: .bottom).padding(.bottom, 32)
        case "skeleton":
            let ok = t % 3 == 2
            page { HStack(spacing: 7) { Circle().fill(ok ? AnyShapeStyle(Color.blue.gradient) : AnyShapeStyle(grey)).frame(width: 24, height: 24); VStack(alignment: .leading, spacing: 4) { bar(50, 6, ok ? dark : grey); bar(32, 5, grey) } }; RoundedRectangle(cornerRadius: 13, style: .continuous).fill(ok ? AnyShapeStyle(Color.orange.gradient) : AnyShapeStyle(grey)).frame(height: 78).overlay { if ok { Image(systemName: "photo").font(.system(size: 22, weight: .semibold)).foregroundStyle(.white) } }; bar(98, 6, ok ? dark : grey); bar(74, 6, ok ? dark : grey) }
            if !ok { LinearGradient(colors: [.clear, Color(.systemBackground).opacity(0.75), .clear], startPoint: .leading, endPoint: .trailing).frame(width: 60).offset(x: t % 3 == 0 ? -90 : 90) }
        case "toast":
            let on = t % 2 == 1
            page { art(.pink, "photo", 94).padding(.top, 14); bar(66, 7); bar(90, 5, grey); Spacer(); button(on ? .green : .blue) }
            HStack(spacing: 6) { Image(systemName: "checkmark.circle.fill").font(.system(size: 13)).foregroundStyle(.green); bar(48, 6) }.padding(.horizontal, 10).frame(height: 26).background(Color(.systemBackground), in: Capsule()).shadow(color: .black.opacity(0.22), radius: 6, y: 2).frame(maxHeight: .infinity, alignment: .top).padding(.top, 24).offset(y: on ? 0 : -60)
        case "steps":
            let k = t % 3
            page { HStack(spacing: 4) { ForEach(0..<3, id: \.self) { i in Capsule().fill(i <= k ? Color.blue : grey).frame(height: 5) } }; bar([66, 48, 58][k], 8); ForEach(0..<(3 - k), id: \.self) { _ in RoundedRectangle(cornerRadius: 9).fill(grey).frame(height: 24).overlay(alignment: .leading) { bar(36, 5).padding(.leading, 9) } }; Spacer(); button(k == 2 ? .green : .blue) }
        default:
            let on = t % 2 == 1
            VStack(spacing: 5) { row(.gray); row(.gray, 44); row(.gray, 56) }.padding(.top, 34).frame(maxHeight: .infinity, alignment: .top).opacity(on ? 0.35 : 1)
            VStack(alignment: .trailing, spacing: 7) { ForEach(["photo", "pencil", "mappin"], id: \.self) { i in HStack(spacing: 6) { Image(systemName: i).font(.system(size: 11, weight: .bold)).foregroundStyle(.blue).frame(width: 12); bar(28, 5) }.padding(.horizontal, 9).frame(height: 24).background(Color(.secondarySystemBackground), in: Capsule()) }.opacity(on ? 1 : 0).scaleEffect(on ? 1 : 0.4, anchor: .bottomTrailing)
                Image(systemName: "plus").font(.system(size: 16, weight: .bold)).foregroundStyle(.white).rotationEffect(.degrees(on ? 45 : 0)).frame(width: 36, height: 36).background(.blue, in: Circle()) }.padding(11).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing)
        }
    }
    private func icon(_ i: String, _ c: Color) -> some View { Image(systemName: i).font(.system(size: 11, weight: .bold)).foregroundStyle(.white).frame(width: 27, height: 27).background(c, in: Circle()) }
}
