import Foundation
var log = WatchLog()
log.start = Date(timeIntervalSince1970: 1797895800)
log.sets = [Lift(reps: 8, kg: 55.5)]
var inbox = Archive()
precondition(!inbox.receive(log))
log.end = log.start.addingTimeInterval(120)
let copy = try JSONDecoder().decode(WatchLog.self, from: JSONEncoder().encode(log))
precondition(inbox.receive(copy))
precondition(inbox.receive(log) && inbox.logs.count == 1)
var change = log
change.sets = [Lift(reps: 6, kg: 65)]
precondition(!inbox.receive(change) && inbox.logs[0] == log)
precondition(log.csv.contains("55.5") && log.csv.contains("Barbell_Bench_Press_-_Medium_Grip"))
let event = Finished(id: log.id, start: 1700000000, seconds: 600)
let retry = try JSONDecoder().decode(Finished.self, from: JSONEncoder().encode(event))
precondition(retry.valid && event.syncID == retry.syncID)
precondition(!Finished(id: log.id, start: 0, seconds: -10).valid)
print("Local queue, duplicate, conflict, CSV and Health identifier passed")
