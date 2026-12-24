import Foundation

struct Finished: Codable {
    let id: UUID
    let start: Double
    let seconds: Int

    var valid: Bool {
        start.isFinite && start > 0 && seconds > 0 && seconds <= 86400 &&
            start + Double(seconds) <= Date().timeIntervalSince1970 + 60
    }
    var syncID: String { "be.totalchi.gym." + id.uuidString }
}
struct Lift: Codable, Equatable {
    let reps: Int
    let kg: Double
}
struct WatchLog: Codable, Identifiable, Equatable {
    var id = UUID()
    var start = Date()
    var sets: [Lift] = []
    var end: Date?
    var valid: Bool {
        guard let end, end >= start, end.timeIntervalSince(start) <= 86400,
              end <= Date().addingTimeInterval(60), start.timeIntervalSince1970 > 0,
              (1...200).contains(sets.count) else { return false }
        return sets.allSatisfy { (1...100).contains($0.reps) && (0...500).contains($0.kg) }
    }
    var csv: String {
        let local = DateFormatter()
        local.locale = Locale(identifier: "en_US_POSIX")
        local.timeZone = TimeZone(identifier: "Europe/Brussels")
        local.dateFormat = "yyyy-MM-dd"
        let time = ISO8601DateFormatter().string(from: start)
        let duration = max(1, Int((end ?? start).timeIntervalSince(start)))
        let header = "datum,dag,oefening,set,reps,gewicht,training_id,tijdstip,duur_seconden,oefening_id"
        return ([header] + sets.enumerated().map { n,s in
            "\(local.string(from: start)),Apple Watch,Bench Press,\(n+1),\(s.reps),\(s.kg),\(id.uuidString.lowercased()),\(time),\(duration),Barbell_Bench_Press_-_Medium_Grip"
        }).joined(separator: "\n")
    }
}
struct Archive: Codable {
    var logs: [WatchLog] = []
    mutating func receive(_ log: WatchLog) -> Bool {
        guard log.valid else { return false }
        if let prior = logs.first(where: { $0.id == log.id }) { return prior == log }
        logs.insert(log, at: 0)
        return true
    }
}


enum HealthDecision: Equatable {
    case deny, duplicate, write
    static func evaluate(_ f: Finished, authorized: Bool, alreadyWritten: Bool) -> Self {
        guard authorized && f.valid else { return .deny }
        return alreadyWritten ? .duplicate : .write
    }
}

enum RestLink {
    static func deadline(_ url: URL, now: Date) -> Date? {
        guard let c = URLComponents(url: url, resolvingAgainstBaseURL: false),
              c.scheme == "gympilot", c.host == "rest", c.path.isEmpty, c.port == nil,
              c.user == nil, c.password == nil, c.fragment == nil,
              c.queryItems?.count == 1, let q = c.queryItems?.first, q.name == "until",
              let raw = q.value, let seconds = Int(raw) else { return nil }
        let end = Date(timeIntervalSince1970: Double(seconds))
        guard end > now, end.timeIntervalSince(now) <= 3600 else { return nil }
        return end
    }
}
