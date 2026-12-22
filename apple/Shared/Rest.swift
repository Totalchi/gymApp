import ActivityKit
import AppIntents
import Foundation

struct Rest: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var deadline: Date
        var paused: Int?
        var left: Int { remaining(at: Date()) }
        func remaining(at now: Date) -> Int {
            paused ?? max(0, Int(ceil(deadline.timeIntervalSince(now))))
        }
        mutating func toggle(at now: Date) {
            guard remaining(at: now) > 0 else { return }
            if let n = paused {
                deadline = now.addingTimeInterval(Double(n))
                paused = nil
            } else { paused = remaining(at: now) }
        }
    }
    static func change(_ activity: Activity<Rest>) async -> ContentState {
        var value = activity.content.state
        value.toggle(at: Date())
        await activity.update(ActivityContent(state: value, staleDate: value.paused == nil ? value.deadline : nil))
        return value
    }
}

struct ToggleRest: LiveActivityIntent {
    static var title: LocalizedStringResource = "Rust pauzeren of hervatten"
    static var openAppWhenRun = false
    @Parameter(title: "Timer") var timerID: String
    init() {}
    init(_ id: String) { timerID = id }
    func perform() async throws -> some IntentResult {
        if let activity = Activity<Rest>.activities.first(where: { $0.id == timerID }) {
            _ = await Rest.change(activity)
        }
        return .result()
    }
}
