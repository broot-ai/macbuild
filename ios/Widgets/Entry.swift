import SwiftUI
import WidgetKit

@main struct Entry { static func main() { if #available(iOS 18, *) { Many.main() } else if #available(iOS 16.2, *) { Few.main() } else { Old.main() } } }
struct Old: WidgetBundle { var body: some Widget { BuildsWidget(); SignsWidget() } }
@available(iOS 16.2, *) struct Few: WidgetBundle { var body: some Widget { BuildsWidget(); SignsWidget(); IslandWidget() } }
@available(iOS 18, *) struct Many: WidgetBundle { var body: some Widget { BuildsWidget(); SignsWidget(); IslandWidget(); BuildControl() } }
