export const gear = ["body", "dumbbells", "gym"] as const;
export type Gear = (typeof gear)[number];
export type Preferences = { equipment: Gear; minutes: number; days: number[] };
const choices = {
  body: [
    "Bodyweight_Squat",
    "Pushups",
    "Butt_Lift_Bridge",
    "Superman",
    "Reverse_Crunch",
    "Bodyweight_Walking_Lunge",
    "Crunches",
  ],
  dumbbells: [
    "Dumbbell_Squat",
    "Dumbbell_Floor_Press",
    "Bent_Over_Two-Dumbbell_Row",
    "Butt_Lift_Bridge",
    "Dumbbell_Shoulder_Press",
    "Dumbbell_Bicep_Curl",
    "Reverse_Crunch",
  ],
  gym: [
    "Leg_Press",
    "Machine_Bench_Press",
    "Seated_Cable_Rows",
    "Seated_Leg_Curl",
    "Wide-Grip_Lat_Pulldown",
    "Leg_Extensions",
    "Crunches",
  ],
};
export function starter({ equipment, days, minutes }: Preferences) {
  if (
    !gear.includes(equipment) ||
    ![20, 35, 60].includes(minutes) ||
    !Array.isArray(days) ||
    days.length < 1 ||
    days.length > 4 ||
    new Set(days).size !== days.length ||
    days.some((d) => !Number.isInteger(d) || d < 0 || d > 6)
  )
    throw new Error("Invalid preferences");
  const ids = choices[equipment];
  return [...days]
    .sort((a, b) => a - b)
    .map((weekday, i) => {
      const order = i % 2 ? [3, 2, 1, 0, 6, 5] : [0, 1, 2, 3, 4, 6];
      const n = minutes === 20 ? 3 : minutes === 35 ? 4 : 6;
      return {
        weekday,
        name: "Full body " + String.fromCharCode(65 + i),
        items: order.slice(0, n).map((j, k) => ({
          id: ids[j],
          sets: minutes === 20 || (minutes === 35 && k > 1) ? 2 : 3,
          reps: 8,
        })),
      };
    });
}
export function starterTitle(p: Preferences, en: boolean) {
  return (
    (p.equipment === "body"
      ? en
        ? "Bodyweight"
        : "Lichaamsgewicht"
      : p.equipment === "gym"
        ? "Gym"
        : "Dumbbells") +
    " · " +
    p.days.length +
    "× " +
    p.minutes +
    " min"
  );
}
