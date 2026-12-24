import SwiftUI
import WatchConnectivity

struct Notebook: Codable {
    var draft = WatchLog()
    var pending: [WatchLog] = []
    var deadline: Date?
}

final class WatchStore: NSObject, ObservableObject, WCSessionDelegate {
    private let file = URL.documentsDirectory.appending(path: "notes.json")
    @Published private(set) var notes = Notebook()
    @Published var warning = ""
    private var locked = false
    override init() {
        super.init()
        if FileManager.default.fileExists(atPath: file.path) {
            do { notes = try JSONDecoder().decode(Notebook.self, from: Data(contentsOf: file)) }
            catch { warning = "Lokale data niet leesbaar"; locked = true }
        }
        WCSession.default.delegate = self
        WCSession.default.activate()
    }
    func save(_ value: Notebook) {
        guard !locked else { return }
        do {
            try JSONEncoder().encode(value).write(to: file, options: .atomic)
            notes = value
            warning = ""
        } catch { warning = "Bewaren mislukt" }
    }
    func add(_ lift: Lift) {
        var next = notes
        guard next.draft.sets.count < 200 else { return }
        if next.draft.sets.isEmpty { next.draft.start = Date() }
        next.draft.sets.append(lift)
        next.deadline = Date().addingTimeInterval(90)
        save(next)
    }
    func finish() {
        var next = notes
        next.draft.end = Date()
        guard next.draft.valid else { warning = "Controleer je sets en de duur"; return }
        next.pending.append(next.draft)
        next.draft = WatchLog()
        next.deadline = nil
        save(next)
        flush()
    }
    #if DEBUG && targetEnvironment(simulator)
    func simulatorTest() {
        add(Lift(reps: 8, kg: 55))
        guard notes.draft.sets.last == Lift(reps: 8, kg: 55), notes.deadline != nil else { return }
        finish()
        let disk = try! JSONDecoder().decode(Notebook.self, from: Data(contentsOf: file))
        precondition(disk.pending.last?.sets.last?.reps == 8 && disk.draft.sets.isEmpty)
        try! "Watch launched, logging, rest and offline queue persisted".write(
            to: URL.documentsDirectory.appending(path: "gym-result.txt"), atomically: true, encoding: .utf8)
    }
    #endif
    func flush() {
        let session = WCSession.default
        guard session.activationState == .activated else { return }
        for item in notes.pending {
            let id = item.id.uuidString
            guard !session.outstandingUserInfoTransfers.contains(where: { $0.userInfo["id"] as? String == id }),
                  let data = try? JSONEncoder().encode(item) else { continue }
            session.transferUserInfo(["id":id, "workout": data])
        }
    }
    func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {
        DispatchQueue.main.async { self.flush() }
    }
    func session(_ session: WCSession, didReceiveUserInfo info: [String: Any]) {
        guard let id = info["received"] as? String else { return }
        DispatchQueue.main.async {
            var next = self.notes
            next.pending.removeAll { $0.id.uuidString == id }
            self.save(next)
        }
    }
}
@main struct GymWatchApp: App {
    @StateObject private var store = WatchStore()
    @State private var reps = 8
    @State private var weight = 20.0
    var body: some Scene {
        WindowGroup {
            ScrollView {
                Text("Bench press").bold()
                Stepper("\(weight, specifier: "%.1f") kg", value: $weight, in: 0...500, step: 2.5)
                Stepper("\(reps) reps", value: $reps, in: 1...100)
                Button("Set \(store.notes.draft.sets.count+1) ✓") { store.add(Lift(reps: reps, kg: weight)) }
                    .tint(.blue)
                if let end = store.notes.deadline, end > Date.now {
                    Text(timerInterval: end.addingTimeInterval(-90)...end, countsDown: true)
                        .font(.title2.monospacedDigit())
                }
                if !store.notes.draft.sets.isEmpty {
                    Button("Set terug") {
                        var next = store.notes
                        next.draft.sets.removeLast()
                        next.deadline = nil
                        store.save(next)
                    }
                    Button("Afronden") { store.finish() }
                }
                if !store.notes.pending.isEmpty {
                    Button("Verstuur (\(store.notes.pending.count))") { store.flush() }
                }
                if !store.warning.isEmpty { Text(store.warning) }
            }
            .task {
                #if DEBUG && targetEnvironment(simulator)
                if ProcessInfo.processInfo.arguments.contains("--gym-smoke") {
                    store.simulatorTest()
                }
                #endif
            }
        }
    }
}
