import ActivityKit
import Foundation

struct Rest: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var deadline: Date
        var paused: Int?
        var left: Int { paused ?? max(0, Int(ceil(deadline.timeIntervalSinceNow))) }
    }
}
