import SwiftUI
import WidgetKit

@main struct Entry { static func main() { if #available(iOS 18, *) { Many.main() } else { Few.main() } } }
struct Few: WidgetBundle { var body: some Widget { BuildsWidget(); SignsWidget(); IslandWidget() } }
@available(iOS 18, *) struct Many: WidgetBundle { var body: some Widget { BuildsWidget(); SignsWidget(); IslandWidget(); BuildControl() } }
