const http = require("http");
const user = {
  id: "test-user",
  email: "test@example.invalid",
  role: "authenticated",
};
let profile = { weight_unit: "kg", legacy_kg_confirmed: false };
let moves = 0;
let planned = null;
let program = null,
  starter = null,
  changes = null;
const goals = [];
let quality = false,
  reminder = null;
// Koppelt de eerste twee oefeningen als superset (alleen voor superset.cjs).
let linked = false;
let coaching = false;
// Genoeg trainingen om de historie in delen te laden (alleen voor session.cjs).
let longHistory = false;
let discarded = null;
const coachLinks = [
  {
    id: "mentor",
    coach_id: "guide",
    client_id: user.id,
    status: "active",
    share_metrics: false,
    share_photos: false,
  },
  {
    id: "athlete",
    coach_id: user.id,
    client_id: "client",
    status: "active",
    share_metrics: false,
    share_photos: false,
  },
];
const reviews = [
  {
    session_id: "completed",
    relation_id: "athlete",
    client_id: "client",
    comment: "Controleer mijn techniek",
    wants_reply: true,
    feeling: "heavy",
    updated_at: new Date().toISOString(),
  },
];
const tips = [
  {
    id: "old",
    relation_id: "mentor",
    session_id: "past",
    exercise_position: 0,
    exercise_id: "ex0",
    exercise_name: "Barbell Bench Press",
    set_number: 1,
    body: "Houd je polsen recht",
    created_at: new Date().toISOString(),
    seen: false,
  },
];
const planEvents = [
  {
    id: "change",
    routine_name: "Push",
    day_name: "Maandag",
    exercise_name: "Bench",
    changed_at: new Date().toISOString(),
    prior: { sets: 3, reps: 8, weight: 75, position: 0 },
    current_plan: { sets: 3, reps: 8, weight: 80, position: 0 },
    seen: false,
  },
];
let clips = [],
  checked = [];

let contexts = [];
const sections = [
  "exercises",
  "routine_folders",
  "routines",
  "routine_days",
  "routine_exercises",
  "routine_calendar",
  "routine_programs",
  "workout_sessions",
  "workout_sets",
  "workout_targets",
  "exercise_aliases",
  "exercise_favorites",
  "exercise_contexts",
  "goals",
  "body_metrics",
  "nutrition_logs",
  "progress_photos",
];
const archive = {
  format: "gymapp-v1",
  account: user.id,
  preferences: { lang: "nl" },
  created: "2026-03-15",
  ...Object.fromEntries(sections.map((t) => [t, []])),
  goals: [{ id: "goal1" }],
  progress_photos: [{ id: "old", path: "test-user/abc.jpg", taken_on: "2026-03-15" }],
};
let csvSaved = false;
let labels = [{ exercise_id: "ex0", alias: "Rood toestel 8" }];
let calendar = null;
const yesterdayWeekday =
  (new Date(
    new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Brussels" }).format(new Date()),
  ).getUTCDay() +
    5) %
  7;
let lastPhoto = null;
const progressPhotos = [];
const files = new Map();
let rotating = false;
const days = [
  {
    id: "push",
    name: "Borst & triceps",
    day_type: "push",
    weekday: 5,
    day_order: 0,
  },
  {
    id: "pull",
    name: "Rug & biceps",
    day_type: "pull",
    weekday: 0,
    day_order: 1,
  },
  { id: "legs", name: "Benen", day_type: "legs", weekday: 2, day_order: 2 },
];
const ex = ["Barbell Bench Press", "Incline Dumbbell Press", "Cable Fly", "Triceps Extension"].map(
  (name, i) => ({
    name,
    id: i === 1 ? "Incline_Dumbbell_Press" : "ex" + i,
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
    id: day.id + "-" + i,
    day_id: day.id,
    exercise: e,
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
    const parts = [];
    for await (const chunk of req) parts.push(chunk);
    const raw = Buffer.concat(parts);
    const body = raw.toString();
    if (req.method === "GET" && files.has(url.pathname)) {
      res.setHeader("Content-Type", "image/jpeg");
      res.end(files.get(url.pathname));
      return;
    }
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "*");
    res.setHeader("Access-Control-Expose-Headers", "*");
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
    if (req.method === "OPTIONS") {
      res.end();
      return;
    }
    let response = [];
    if (
      url.pathname.startsWith("/storage/v1/object/gym-progress-private/test-user/") &&
      req.method === "POST"
    ) {
      // Return the JPEG part of the test multipart request on authenticated reads.
      const start = raw.indexOf(Buffer.from([255, 216]));
      const end = raw.lastIndexOf(Buffer.from([255, 217]));
      if (start >= 0 && end > start) files.set(url.pathname, raw.subarray(start, end + 2));
      lastPhoto = {
        bytes: Number(req.headers["content-length"]),
        jpeg: body.includes("image/jpeg"),
        original: body.includes("test-private-marker"),
      };
      res.end(JSON.stringify({ Key: url.pathname }));
      return;
    }
    const matching = (list) =>
      list.filter((r) =>
        ["id", "session_id", "relation_id", "coach_id", "client_id"].every((k) => {
          const f = q.get(k);
          return !f || (f.startsWith("eq.") ? f.slice(3) === r[k] : f.includes(r[k]));
        }),
      );
    switch (endpoint) {
      case "quality-mode":
        quality = true;
        profile.weight_unit = "kg";
        saved = sets;
        active.completed_at = null;
        break;
      case "superset-mode":
        linked = q.get("on") !== "0";
        profile.weight_unit = "kg";
        saved = sets;
        active.completed_at = null;
        synced.delete("live");
        break;
      case "reminder_plans":
        if (req.method === "POST") reminder = JSON.parse(body);
        response = rows(reminder ? [reminder] : []);
        break;
      case "notifications": {
        if (!quality || req.method !== "GET") break;
        const from = Number(q.get("offset") ?? 0);
        response = Array.from({ length: Math.min(51, Math.max(0, 2501 - from)) }, (_, j) => ({
          id: "note" + (j + from),
          type: "pr",
          data: { exercise: "Oefening " + (j + from + 1), e1rm: "120" },
          created_at: new Date().toISOString(),
          read_at: null,
        }));
        break;
      }
      case "long-history":
        longHistory = q.get("on") !== "0";
        break;
      case "coach-mode":
        coaching = true;
        saved = sets;
        active.completed_at = null;
        break;
      case "coach_clients":
        if (req.method === "PATCH") Object.assign(coachLinks[0], JSON.parse(body));
        response = rows(coaching ? matching(coachLinks) : []);
        break;
      case "training_reviews": {
        if (req.method === "POST") {
          const input = JSON.parse(body);
          const i = reviews.findIndex((r) => r.session_id === input.session_id);
          const next = {
            ...input,
            client_id: user.id,
            updated_at: new Date().toISOString(),
          };
          if (i === -1) reviews.push(next);
          else reviews[i] = next;
          response = rows([next]);
          break;
        }
        if (req.method === "PATCH") Object.assign(matching(reviews)[0], JSON.parse(body));
        response = rows(coaching ? matching(reviews) : []);
        break;
      }
      case "coach_feedback": {
        if (req.method === "POST") {
          const item = JSON.parse(body);
          tips.push({
            ...item,
            id: "new-" + tips.length,
            exercise_name: "Bench",
            created_at: new Date().toISOString(),
            seen: false,
          });
          break;
        }
        if (req.method === "PATCH") matching(tips)[0].seen = true;
        response = rows(coaching ? matching(tips) : []);
        break;
      }
      case "coach_changes":
        if (req.method === "PATCH") planEvents[0].seen = true;
        response = rows(coaching ? planEvents : []);
        break;
      case "coach_clips":
        if (req.method === "POST") {
          clips = [
            {
              ...JSON.parse(body),
              id: "clip",
              client_id: user.id,
              created_at: new Date().toISOString(),
              expires_at: new Date(Date.now() + 604800000).toISOString(),
            },
          ];
          response = rows(clips);
          break;
        }
        if (req.method === "DELETE") {
          response = rows(clips);
          clips = [];
          break;
        }
        response = rows(matching(clips));
        break;
      case "coach_checks":
        if (req.method === "POST")
          checked = [{ ...JSON.parse(body), checked_at: new Date().toISOString() }];
        if (req.method === "DELETE") checked = [];
        response = rows(matching(checked));
        break;

      case "progress_photos":
        if (req.method === "POST") progressPhotos.push(JSON.parse(body));
        response = rows(progressPhotos.filter((p) => !q.has("id") || q.get("id") === "eq." + p.id));
        break;
      case "photo-check":
        response = { lastPhoto, progressPhotos };
        break;
      case "token":
        response = {
          access_token: "local-test-only",
          refresh_token: "fixture-next",
          token_type: "bearer",
          expires_in: 3600,
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          user,
        };
        break;
      case "user":
        response = user;
        break;
      case "profiles":
        if (coaching && !q.get("id")?.includes("test-user")) {
          response = rows(
            matching([
              { id: "guide", display_name: "Milan" },
              { id: "client", display_name: "Noor" },
            ]),
          );
          break;
        }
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
          profile = { ...profile, ...payload };
          response = rows([{ id: user.id }]);
          break;
        }
        response = rows([{ display_name: "Test User", role: "coach", ...profile }]);
        break;
      case "goals":
        if (quality) {
          response = [
            {
              id: "g",
              kind: "load_reps",
              target: 125,
              target_reps: 8,
              exercise_id: "ex0",
            },
          ];
          break;
        }
        if (req.method === "POST") {
          goals.push({ ...JSON.parse(body), id: "target" + goals.length });
        }
        response = rows(goals);
        break;
      case "routine_programs":
        if (req.method === "POST" || req.method === "PATCH") {
          const payload = JSON.parse(body);
          if (req.method === "POST" ? !!program : q.get("revision") !== "eq." + program?.revision) {
            res.statusCode = 409;
            response = { message: "Stale program" };
            break;
          }
          program = payload;
        }
        response = rows(program ? [program] : []);
        break;
      case "create_starter_plan":
        starter = JSON.parse(body);
        response = starter.p_id;
        break;
      case "program-state":
        response = { program, starter, changes, discarded };
        break;
      case "begin_program_session": {
        const payload = JSON.parse(body);
        active.routine_id = "r1";
        active.day_id = payload.p_day;
        active.workout_targets = { plan: payload.p_targets };
        active.completed_at = null;
        saved = payload.p_sets;
        synced.delete("live");
        response = "live";
        break;
      }
      case "apply_training_changes":
        changes = JSON.parse(body).p_changes;
        response = null;
        break;
      case "routine_calendar":
        if (req.method === "POST" || req.method === "PATCH") {
          if (
            req.method === "POST" ? !!calendar : q.get("revision") !== "eq." + calendar?.revision
          ) {
            res.statusCode = 409;
            response = { message: "Conflict" };
            break;
          }
          calendar = JSON.parse(body);
        }
        response = rows(calendar ? [calendar] : []);
        break;
      case "routines":
        if (req.method === "PATCH") {
          rotating = JSON.parse(body).rotate_days;
          response = rows([{ id: "r1", rotate_days: rotating }]);
          break;
        }
        response = rows([
          {
            id: "r1",
            rotate_days: rotating,
            routine_programs: program,
            name: "Push / Pull / Legs",
            description: "Kracht en spieropbouw",
            user_id: user.id,
            routine_days: days,
          },
          {
            id: "r2",
            name: "Full body",
            description: "Korte training met dumbbells",
            routine_days: [
              {
                ...days[0],
                id: "d4",
                name: "Full body test",
                weekday: yesterdayWeekday,
                day_type: "full_body",
              },
            ],
          },
        ]);
        break;
      case "routine_days":
        response = days;
        break;
      case "plan_from_session": {
        planned = JSON.parse(body);
        response = planned.p_new;
        break;
      }
      case "planned":
        response = planned;
        break;
      case "arrange_routine": {
        const data = JSON.parse(body);
        if (++moves === 1) {
          res.statusCode = 409;
          response = { message: "Stale list" };
          break;
        }
        const key = data.p_day ? "position" : "day_order";
        const list = data.p_day ? days.find((d) => d.id === data.p_day).routine_exercises : days;
        list.forEach((r) => (r[key] = data.p_ids.indexOf(r.id)));
        list.sort((a, b) => a[key] - b[key]);
        response = null;
        break;
      }
      case "body_metrics":
        response = rows([
          { id: "b1", weight: 80, waist: 82, measured_at: "2026-03-05" },
          { id: "b2", weight: 82, waist: 85, measured_at: "2026-02-02" },
        ]);
        break;
      case "workout_sessions":
        if (req.method === "DELETE") {
          discarded = q.get("id");
          break;
        }
        if (coaching && q.get("id") === "eq.completed") {
          response = rows([
            {
              ...dates[0],
              id: "completed",
              user_id: "client",
              notes: "Training note",
            },
          ]);
          break;
        }
        if (coaching && q.get("id") === "eq.past") {
          response = rows([{ ...dates[0], id: "past" }]);
          break;
        }
        if (longHistory && q.get("select")?.includes("shared")) {
          const from = Number(q.get("offset") ?? 0);
          response = Array.from({ length: 35 }, (_, i) => ({
            ...dates[0],
            id: "long" + i,
            day_name: "Training nr " + i + ".",
          })).slice(from, from + Number(q.get("limit") ?? 35));
          break;
        }
        if (q.has("workout_sets.exercise_id")) {
          response = rows(
            dates.slice(0, Number(q.get("limit") || 3)).map((d) => ({
              ...d,
              workout_sets: sets.filter(
                (s) => "eq." + s.exercise_id === q.get("workout_sets.exercise_id"),
              ),
            })),
          );
          break;
        }
        response = rows(
          q.has("id")
            ? [active]
            : q.get("completed_at") === "is.null"
              ? active.completed_at
                ? []
                : [{ ...active, workout_sets: saved }]
              : dates,
        );
        break;
      case "workout_sets":
        if (
          quality &&
          q.has("session.user_id") &&
          q.get("select")?.startsWith("session_id,exercise_id,exercise_name,weight,reps,rir")
        ) {
          const from = Number(q.get("offset") ?? 0);
          response = Array.from({ length: Math.min(500, Math.max(0, 2501 - from)) }, (_, i) => ({
            ...sets[0],
            exercise_id: "ex0",
            reps: 8,
            set_type: "normal",
            weight: from + i === 2500 ? 150 : 60,
            completed: true,
          }));
          break;
        }
        if (
          q.get("exercise_id") === "eq.ex0" &&
          q.get("select")?.includes("elapsed_s") &&
          saved.some((s) => s.measurement === "time")
        ) {
          response = dates.slice(0, 2).flatMap((session, i) =>
            saved
              .filter((s) => s.exercise_id === "ex0")
              .map((s) => ({
                ...s,
                session,
                elapsed_s: s.elapsed_s
                  ? s.elapsed_s + (s.measurement === "time" ? -10 : 10) * i
                  : null,
              })),
          );
          break;
        }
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
              sets
                .filter(
                  (s) =>
                    !q.get("exercise_id")?.startsWith("eq.") ||
                    q.get("exercise_id") === "eq." + s.exercise_id,
                )
                .map((s) => ({
                  ...s,
                  session,
                  session_id: session.id,
                  weight: s.weight - i * 1.25,
                  completed: true,
                })),
            )
          : saved;
        break;
      case "exercise_aliases":
        if (req.method === "POST") {
          const row = JSON.parse(body);
          labels = [...labels.filter((r) => r.exercise_id !== row.exercise_id), row];
        }
        if (req.method === "DELETE")
          labels = labels.filter((r) => "eq." + r.exercise_id !== q.get("exercise_id"));
        response = labels;
        break;
      case "exercise_contexts":
        if (req.method === "POST") contexts = [JSON.parse(body)];
        if (req.method === "DELETE") contexts = [];
        response = contexts;
        break;
      case "training_archive":
        response = archive;
        break;
      case "restore_training_archive": {
        const value = JSON.parse(body).p_data;
        response = Object.fromEntries(sections.map((t) => [t, value[t].length]));
        break;
      }
      case "import_training_csv": {
        const save = JSON.parse(body).p_save;
        response = {
          duplicates: csvSaved ? [0] : [],
          saved: save && !csvSaved ? 1 : 0,
        };
        if (save) csvSaved = true;
        break;
      }
      case "training_summary":
        response = {
          sessions: 4,
          days: 3,
          duration: 4500,
          sets: 22,
          reps: 112,
          volume: 4070,
          distance: 2500,
          timer: 180,
          moves: [
            {
              exercise_id: "ex0",
              name: "Barbell Bench Press",
              sets: 8,
              sessions: 3,
            },
          ],
        };
        break;
      case "exercises": {
        let list = ex;
        if (q.get("name")?.includes("Toestel") || q.get("name")?.includes("roze")) list = [];
        if (q.get("id")?.startsWith("in.")) list = list.filter((e) => q.get("id").includes(e.id));
        if (q.get("select")?.includes("instructions"))
          list = list.map((e) =>
            e.id === "Incline_Dumbbell_Press"
              ? {
                  ...e,
                  image_urls: [0, 1].map(
                    (n) =>
                      "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/" +
                      e.id +
                      "/" +
                      n +
                      ".jpg",
                  ),
                }
              : e,
          );
        response = rows(list);
        break;
      }
      case "user_workout_totals":
        response = [{ workouts: 67, volume: 241635, sets: 854 }];
        break;
      case "routine_exercises":
        if (program) {
          response = days.find((d) => "eq." + d.id === q.get("day_id"))?.routine_exercises ?? [];
          break;
        }
        response = ex.map((e, i) => ({
          exercise_id: e.id,
          superset_group: linked && i < 2 ? 1 : null,
          position: i,
          sets: 3,
          rest: "90 sec",
          reps: 8,
          reps_max: 12,
        }));
        break;
      case "finish_planned_once":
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
      case "reset-measurements":
        profile.weight_unit = "kg";
        saved = sets;
        active.completed_at = null;
        synced.delete("live");
        failures = 0;
        active.notes = null;
        break;
      case "reset-test":
        synced.delete("live");
        saved = sets;
        active.completed_at = null;
        failures = 0;
        active.notes = null;
        break;
    }
    res.end(JSON.stringify(response));
  })
  .listen(55321, "127.0.0.1");
