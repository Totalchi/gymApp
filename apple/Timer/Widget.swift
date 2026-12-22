import ActivityKit
import AppIntents
import WidgetKit
import SwiftUI

struct Remaining: View {
    let state: Rest.ContentState
    var body: some View {
        if let n = state.paused {
            Text(String(format: "%d:%02d", n / 60, n % 60)).monospacedDigit()
        } else if state.deadline > Date.now {
            Text(timerInterval: Date.now.addingTimeInterval(-1)...state.deadline,
                 countsDown: true).monospacedDigit()
        } else { Text("0:00") }
    }
}
@main struct RestWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: Rest.self) { c in
            HStack {
                Label(c.state.paused == nil ? "Rust" : "Gepauzeerd", systemImage: "timer")
                Spacer()
                if c.state.paused != nil || !c.isStale {
                    Button(intent: ToggleRest(c.activityID)) {
                        Image(systemName: c.state.paused == nil ? "pause.fill" : "play.fill")
                            .frame(width: 44, height: 44)
                    }.buttonStyle(.plain)
                     .accessibilityLabel(c.state.paused == nil ? "Pauzeer rust" : "Hervat rust")
                }
                Remaining(state: c.state).font(.title.bold()).frame(width: 105)
            }.padding().activityBackgroundTint(.black).foregroundStyle(.white)
        } dynamicIsland: { c in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) { Text("GymApp") }
                DynamicIslandExpandedRegion(.trailing) { Remaining(state: c.state) }
            } compactLeading: { Image(systemName: "timer") }
              compactTrailing: { Remaining(state: c.state).frame(width: 48) }
              minimal: { Image(systemName: "timer") }
        }
    }
}
