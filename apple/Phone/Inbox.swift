import Foundation
import WatchConnectivity
import Combine

final class Inbox: NSObject, ObservableObject, WCSessionDelegate {
    @Published var archive = Archive()
    @Published var notice = ""
    private let file = URL.documentsDirectory.appending(path: "inbox.json")
    private var locked = false
    override init() {
        super.init()
        if FileManager.default.fileExists(atPath: file.path) {
            do { archive = try JSONDecoder().decode(Archive.self, from: Data(contentsOf: file)) }
            catch { locked = true; notice = "Kan de inbox niet lezen" }
        }
        if WCSession.isSupported() {
            WCSession.default.delegate = self
            WCSession.default.activate()
        }
    }
    func sessionDidBecomeInactive(_ session: WCSession) {}
    func sessionDidDeactivate(_ session: WCSession) { session.activate() }
    func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {}
    func session(_ session: WCSession, didReceiveUserInfo info: [String:Any]) {
        guard let data = info["workout"] as? Data, data.count < 50000,
              let workout = try? JSONDecoder().decode(WatchLog.self, from: data) else { return }
        DispatchQueue.main.async {
            guard !self.locked else { return }
            var next = self.archive
            guard next.receive(workout) else { self.notice = "Conflict. Beide versies blijven bewaard."; return }
            do {
                try JSONEncoder().encode(next).write(to: self.file, options: [.atomic,.completeFileProtectionUntilFirstUserAuthentication])
                self.archive = next
                session.transferUserInfo(["received": workout.id.uuidString])
            } catch { self.notice = "Opslaan mislukt. Probeer opnieuw vanaf je horloge." }
        }
    }
}
