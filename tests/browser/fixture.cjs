const http = require("http");
const user = { id: "test-user", email: "test@example.invalid", role: "authenticated" };
const days = [
  { id: "push", name: "Borst & triceps", day_type: "push", weekday: 5, day_order: 0 },
  { id: "pull", name: "Rug & biceps", day_type: "pull", weekday: 0, day_order: 1 },
  { id: "legs", name: "Benen", day_type: "legs", weekday: 2, day_order: 2 },
];
const ex = ["Barbell Bench Press", "Incline Dumbbell Press", "Cable Fly", "Triceps Extension"].map(
  (name, i) => ({
    name,
    id: "ex" + i,
    image_urls: [],
    primary_muscles: ["chest"],
    equipment: "barbell",
    instructions: [],
    secondary_muscles: [],
  }),
);
const sets = ex.flatMap((e, i) =>
  [1, 2, 3].map((n) => ({
    exercise_id: e.id,
    exercise_name: e.name,
    set_number: n,
    reps: 8,
    weight: [80, 30, 15, 20][i],
    position: i,
    completed: false,
    set_type: "normal",
    rir: null,
    one_rep_max: null,
    unilateral: false,
  })),
);
const dates = [1, 3, 5, 8, 10, 14, 20].map((n, i) => ({
  id: "s" + i,
  user_id: user.id,
  performed_at: new Date(Date.now() - n * 86400000).toISOString(),
  day_name: days[i % 3].name,
  day_id: days[i % 3].id,
  completed_at: "yes",
  duration_seconds: 3150,
  workout_sets: sets.slice(0, 6).map((s) => ({ ...s, completed: true })),
}));
let active = {
  id: "live",
  user_id: user.id,
  day_name: days[0].name,
  day_id: "push",
  performed_at: new Date(Date.now() - 1224000).toISOString(),
  completed_at: null,
};
let saved = sets,
  failures = 0;
const synced = new Map();
for (const day of days)
  day.routine_exercises = ex.slice(0, 2).map((e, i) => ({
    exercise_id: e.id,
    position: i,
    sets: 3,
    reps: 8,
    reps_max: 12,
    warmup_sets: 0,
    rest: "90 sec",
    weight: 50,
    unilateral: false,
  }));
http
  .createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1"),
      q = url.searchParams;
    const endpoint = url.pathname.split("/").pop();
    const single = req.headers.accept?.includes("object+json");
    const rows = (a) => (single ? (a[0] ?? null) : a);
    let body = "";
    for await (const chunk of req) body += chunk;
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "*");
    res.setHeader("Access-Control-Expose-Headers", "*");
    res.setHeader("Content-Type", "application/json");
    if (req.method === "OPTIONS") {
      res.end();
      return;
    }
    let response = [];
    switch (endpoint) {
      case "user":
        response = user;
        break;
      case "profiles":
        if (req.method === "PATCH") {
          const payload = JSON.parse(body);
          if (payload.username === "taken") {
            res.statusCode = 409;
            response = { code: "23505", message: "duplicate" };
            break;
          }
          if (q.get("id") !== "eq.test-user") {
            res.statusCode = 400;
            break;
          }
          response = rows([{ id: user.id }]);
          break;
        }
        response = rows([{ display_name: "Test User", role: "coach" }]);
        break;
      case "routines":
        response = rows([
          {
            id: "r1",
            name: "Push / Pull / Legs",
            description: "Kracht en spieropbouw",
            user_id: user.id,
            routine_days: days,
          },
          {
            id: "r2",
            name: "Full body",
            description: "Korte training met dumbbells",
            routine_days: [{ ...days[0], id: "d4", weekday: null, day_type: "full_body" }],
          },
        ]);
        break;
      case "routine_days":
        response = days.map((d) => ({ ...d, routine_exercises: [] }));
        break;
      case "workout_sessions":
        if (q.has("workout_sets.exercise_id")) {
          response = rows(
            dates
              .slice(0, Number(q.get("limit") || 3))
              .map((d) => ({ ...d, workout_sets: sets.slice(0, 3) })),
          );
          break;
        }
        response = rows(
          q.has("id")
            ? [active]
            : q.get("completed_at") === "is.null"
              ? active.completed_at
                ? []
                : [active]
              : dates,
        );
        break;
      case "workout_sets":
        if (q.get("select")?.startsWith("session_id,position,unilateral")) {
          const from = Number(q.get("offset") ?? 0),
            limit = Math.min(500, Number(q.get("limit") ?? 500));
          response = Array.from({ length: Math.min(limit, Math.max(0, 2501 - from)) }, (_, j) => ({
            ...sets[0],
            session_id: "s1",
            session: {
              day_name: "Leg day",
              performed_at: "2026-07-14T22:15:00Z",
              duration_seconds: 3900,
            },
            set_number: from + j + 1,
            weight: from + j === 2500 ? 150 : 60,
            completed: true,
          }));
          break;
        }
        response = q.has("session.user_id")
          ? dates.flatMap((session, i) =>
              sets.map((s) => ({ ...s, session, weight: s.weight - i * 1.25, completed: true })),
            )
          : saved;
        break;
      case "exercises":
        response = rows(ex);
        break;
      case "user_workout_totals":
        response = [{ workouts: 67, volume: 241635, sets: 854 }];
        break;
      case "routine_exercises":
        response = ex.map((e) => ({
          exercise_id: e.id,
          sets: 3,
          rest: "90 sec",
          reps: 8,
          reps_max: 12,
        }));
        break;
      case "finish_training_once": {
        const data = JSON.parse(body);
        if (synced.has(data.p_session)) {
          response =
            synced.get(data.p_session).p_receipt === data.p_receipt ? "replay" : "conflict";
          break;
        }
        synced.set(data.p_session, data);
        saved = data.p_sets;
        active.notes = data.p_notes;
        active.completed_at = data.p_finished;
        active.duration_seconds = data.p_seconds;
        console.log("SYNC", data.p_session, data.p_sets.length, data.p_sets[0]?.reps);
        response = "saved";
        break;
      }
      case "synced":
        response = Array.from(synced.values());
        break;
      case "store_training": {
        const data = JSON.parse(body);
        if (data.p_finish && failures-- > 0) {
          res.statusCode = 400;
          response = { code: "test", message: "Simulated connection failure" };
          break;
        }
        saved = data.p_sets;
        active.notes = data.p_notes;
        if (data.p_finish) {
          active.completed_at = new Date().toISOString();
          active.duration_seconds = data.p_seconds;
        }
        console.log(data.p_finish ? "FINISH" : "DRAFT", saved.length, saved[0]?.reps);
        response = null;
        break;
      }
      case "reset-test":
        saved = sets;
        active.completed_at = null;
        failures = 0;
        active.notes = null;
        break;
    }
    res.end(JSON.stringify(response));
  })
  .listen(55321, "127.0.0.1");
