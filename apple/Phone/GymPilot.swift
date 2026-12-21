import SwiftUI
import HealthKit
import ActivityKit
import UniformTypeIdentifiers

@MainActor final class Pilot: ObservableObject {
    @Published var rest: Rest.ContentState?
    @Published var incoming: Finished?
    @Published var notice = ""
    @Published var sending = false
    private let store = HKHealthStore()
    private var activity: Activity<Rest>? = Activity<Rest>.activities.first

    init() { rest = activity?.content.state }
    func start(_ seconds: Int) async {
        await stop()
        guard ActivityAuthorizationInfo().areActivitiesEnabled else {
            notice = "Schakel liveactiviteiten in voor GymPilot."
            return
        }
        let state = Rest.ContentState(deadline: Date().addingTimeInterval(Double(seconds)))
        do {
            activity = try Activity<Rest>.request(attributes: Rest(),
              content: ActivityContent(state: state, staleDate: state.deadline))
            rest = state
        } catch { notice = "Kon geen timer starten." }
    }
    func toggle() async {
        guard var value = rest, value.left > 0 else { return }
        if let n = value.paused {
            value.deadline = Date().addingTimeInterval(Double(n))
            value.paused = nil
        } else { value.paused = value.left }
        rest = value
        await activity?.update(ActivityContent(state: value, staleDate: value.paused == nil ? value.deadline : nil))
    }
    func stop() async {
        for a in Activity<Rest>.activities { await a.end(nil, dismissalPolicy: .immediate) }
        activity = nil
        rest = nil
    }
    func load(_ file: URL) {
        incoming = nil
        let scope = file.startAccessingSecurityScopedResource()
        defer { if scope { file.stopAccessingSecurityScopedResource() } }
        guard file.isFileURL, file.pathExtension.lowercased() == "gymworkout",
              let size = try? file.resourceValues(forKeys: [.fileSizeKey]).fileSize, size < 4096,
              let data = try? Data(contentsOf: file),
              let f = try? JSONDecoder().decode(Finished.self, from: data), f.valid else {
            notice = "Kies een geldig bestand van een afgeronde training."
            return
        }
        incoming = f
        notice = ""
    }
    func write() async {
        guard !sending, let f = incoming, f.valid, HKHealthStore.isHealthDataAvailable() else {
            notice = "Gezondheid is niet beschikbaar."
            return
        }
        sending = true
        defer { sending = false }
        let type = HKObjectType.workoutType()
        do {
            try await store.requestAuthorization(toShare: [type], read: [])
            guard store.authorizationStatus(for: type) == .sharingAuthorized else {
                notice = "Geen toestemming. Controleer Gezondheid en probeer opnieuw."
                return
            }
            guard !UserDefaults.standard.bool(forKey: f.syncID) else {
                notice = "Deze training is al geëxporteerd."
                return
            }
            let config = HKWorkoutConfiguration()
            config.activityType = .traditionalStrengthTraining
            let builder = HKWorkoutBuilder(healthStore: store, configuration: config, device: nil)
            let start = Date(timeIntervalSince1970: f.start)
            try await builder.beginCollection(at: start)
            try await builder.addMetadata([HKMetadataKeySyncIdentifier: f.syncID, HKMetadataKeySyncVersion: 1])
            try await builder.endCollection(at: start.addingTimeInterval(Double(f.seconds)))
            guard try await builder.finishWorkout() != nil else {
                notice = "Opslag niet bevestigd."
                return
            }
            UserDefaults.standard.set(true, forKey: f.syncID)
            if incoming?.id == f.id { incoming = nil }
            notice = "Bewaard in Gezondheid."
        } catch { notice = "Opslag niet bevestigd. Controleer je toestemming en Gezondheid." }
    }
}

struct ExportLog: View {
    let log: WatchLog
    @State private var exporting = false
    @State private var error = false
    var body: some View {
        VStack(alignment: .leading) {
            Text(log.start.formatted())
            Text("Bench press · \(log.sets.count) sets")
            Button("Bewaar CSV") { exporting = true }
            if error { Text("Geen bestand bewaard") }
        }.fileExporter(isPresented: $exporting, document: CSV(data: Data(log.csv.utf8)),
          contentType: .commaSeparatedText, defaultFilename: "GymApp-\(log.id.uuidString)") {
            if case .failure = $0 { error = true } else { error = false }
        }
    }
}
struct CSV: FileDocument {
    static var readableContentTypes: [UTType] { [.commaSeparatedText] }
    let data: Data
    init(data: Data) { self.data = data }
    init(configuration: ReadConfiguration) throws { data = configuration.file.regularFileContents ?? Data() }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper { FileWrapper(regularFileWithContents: data) }
}

@main struct GymPilotApp: App {
    @StateObject private var pilot = Pilot()
    @StateObject private var inbox = Inbox()
    var body: some Scene {
        WindowGroup {
            NavigationStack {
                List {
                    Section("Rusttimer") {
                        if let rest = pilot.rest {
                            TimelineView(.periodic(from: .now, by: 1)) { _ in
                                Text("\(rest.left) s").font(.largeTitle.monospacedDigit())
                            }
                            Button(rest.paused == nil ? "Pauze" : "Hervat") { Task { await pilot.toggle() } }
                            Button("Stop", role: .destructive) { Task { await pilot.stop() } }
                        } else {
                            ForEach([60,90,120,180],id: \.self) { n in
                                Button("\(n) seconden") { Task { await pilot.start(n) } }
                            }
                        }
                    }
                    Section("Apple Gezondheid") {
                        if let f = pilot.incoming {
                            Text(Date(timeIntervalSince1970: f.start).formatted())
                            Text("Krachttraining · \(f.seconds) seconden")
                            Button("Bewaar in Gezondheid") { Task { await pilot.write() } }.disabled(pilot.sending)
                            Button("Annuleren") { pilot.incoming = nil }.disabled(pilot.sending)
                        } else { Text("Open een .gymworkout-bestand uit je trainingshistoriek.") }
                        if !pilot.notice.isEmpty { Text(pilot.notice) }
                    }
                    Section("Apple Watch") {
                        Text("Bewaar je CSV. Importeer die daarna in GymApp bij Jouw gegevens.")
                        ForEach(inbox.archive.logs) { log in ExportLog(log: log) }
                        if !inbox.notice.isEmpty { Text(inbox.notice) }
                    }
                }.navigationTitle("GymApp Pilot")
            }.onOpenURL { url in pilot.load(url) }
        }
    }
}
