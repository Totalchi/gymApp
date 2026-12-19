"use client";
import type { Muscle, Region } from "@/lib/insights";
import { useId } from "react";

// Half profiles in a common coordinate system. Reflect around the spine.
type Shapes = Partial<Record<Muscle, string>>;
const front: Shapes = {
  neck: "M81 36Q82 51 77 53L88 60L89 47Z",
  traps: "M78 47L60 55L83 57L77 53Z",
  shoulders: "M64 54C48 50 38 60 39 85L48 79L57 77Q60 63 72 56Z",
  chest: "M88 62Q83 58 73 58Q62 64 58 79Q72 93 88 84Z",
  biceps: "M54 80Q41 81 39 91Q36 102 36 115Q51 111 54 80Z",
  triceps: "M40 86Q35 90 32 111L35 115Q35 98 40 86Z",
  forearms:
    "M33 115Q23 121 18 153L12 174L21 177Q34 151 42 138L45 115Q40 122 34 134L38 116Z M44 111L48 108L46 134L40 146L45 129Z",
  abdominals:
    "M89 87L78 89L76 99L89 98Z M89 100L76 101L76 112L89 111Z M89 113L76 114L77 125L89 126Z M89 128L77 127Q80 146 89 152Z M61 90L73 96L74 109L63 102Z M63 105L74 112L75 125L63 119Z M63 122L75 128L79 141L60 132Z",
  abductors: "M59 137Q51 145 52 178L59 166L65 145Z",
  adductors: "M69 149L88 165L87 194Z M78 177L87 199L85 221Z",
  quadriceps:
    "M66 150Q51 177 54 202Q56 223 65 235L63 203Z M68 153Q79 180 76 205L71 230Q65 215 65 198Z M78 193Q83 218 85 239Q77 241 74 228Z",
  calves: "M61 254Q56 273 66 302L69 321L70 280Z M81 254Q88 268 81 290L76 315L76 275Z",
};
const back: Shapes = {
  neck: front.neck,
  traps: "M89 43L81 42L78 50L60 56Q72 61 78 71L90 91Z",
  shoulders: "M59 56Q38 54 39 83L54 75L68 67Z",
  "middle back": "M69 69L55 77L64 88L87 98L80 78Z",
  lats: "M55 80Q56 107 66 125L82 98L62 89Z",
  "lower back": "M89 100L83 101L68 127L87 151Z",
  triceps: "M52 78Q36 84 34 111L40 106L44 117Q54 104 52 78Z M54 84L48 114Q53 110 54 84Z",
  forearms:
    "M32 113L38 112L31 142L19 174L12 172Q17 155 21 135Z M41 116L46 121Q39 151 22 176L27 155Z",
  abductors: "M61 133Q51 147 51 174L58 151L70 140Z",
  glutes: "M71 141Q53 151 54 177Q67 187 87 176L88 154Z",
  hamstrings:
    "M54 179L65 184L73 215L63 241Q56 221 54 179Z M68 184L86 179Q89 194 82 232L77 212Z M75 218L81 244L68 242Z",
  calves:
    "M64 248Q55 261 61 285L69 291L72 260Z M75 254L81 247Q90 270 80 292L73 282Z M63 291L71 297L70 323Z M75 295L80 294L75 323Z",
};
const outline =
  "M90 3C74 3 72 16 75 28L78 36L81 40L80 47L60 54Q40 52 38 75L36 91L30 112Q19 130 17 151L11 174L6 184L4 200L8 204L11 193L12 209L17 206L20 192L23 186L22 178L40 147Q48 133 49 116L55 90L62 112L62 130L54 145Q48 166 53 198L59 230L62 243Q55 267 61 291L67 318L66 332L56 344Q53 351 58 352L78 352L79 328L80 314L86 275L83 250L87 222L90 184Z";
const head = "M90 4Q71 4 77 31L84 41L90 43Z";
const labels: Record<Muscle, [string, string]> = {
  abdominals: ["Buik", "Abs"],
  abductors: ["Heupabductoren", "Abductors"],
  adductors: ["Heupadductoren", "Adductors"],
  biceps: ["Biceps", "Biceps"],
  calves: ["Kuiten", "Calves"],
  chest: ["Borst", "Chest"],
  forearms: ["Onderarmen", "Forearms"],
  glutes: ["Billen", "Glutes"],
  hamstrings: ["Hamstrings", "Hamstrings"],
  lats: ["Brede rugspier", "Lats"],
  "lower back": ["Onderrug", "Lower back"],
  "middle back": ["Middenrug", "Middle back"],
  neck: ["Nek", "Neck"],
  quadriceps: ["Quadriceps", "Quads"],
  shoulders: ["Schouders", "Shoulders"],
  traps: ["Monnikskapspier", "Traps"],
  triceps: ["Triceps", "Triceps"],
};
export function muscleName(m: Muscle, en: boolean) {
  return labels[m][en ? 1 : 0];
}
export function shade(n: number, maximum: number) {
  if (!n) return "var(--anatomy-rest)";
  return ["#3364ba", "#2583d9", "#25aac9", "#30c8af", "#79f0bf"][
    Math.min(4, Math.ceil((n * 5) / Math.max(1, maximum)) - 1)
  ];
}
export function MuscleFigure({
  rear,
  regions,
  focus,
  choose,
  en,
}: {
  rear: boolean;
  regions: Region[];
  focus: Muscle;
  choose: (key: Muscle) => void;
  en: boolean;
}) {
  const paths = rear ? back : front;
  const peak = regions[0].count;
  const id = useId();
  const sides = ["", "translate(180 0) scale(-1 1)"];
  return (
    <svg
      className="block h-auto w-full max-w-[190px]"
      viewBox="0 0 180 360"
      role="group"
      aria-label={rear ? (en ? "Back" : "Achterkant") : en ? "Front" : "Voorkant"}
    >
      <defs>
        <linearGradient id={id} x1="0" x2="1" y1="0" y2=".3">
          <stop stopColor="white" stopOpacity=".17" />
          <stop offset=".48" stopColor="white" stopOpacity="0" />
          <stop offset="1" stopColor="#0b2041" stopOpacity=".18" />
        </linearGradient>
      </defs>
      {sides.map((side) => (
        <g key={side} transform={side} fill="var(--anatomy-base)">
          <path d={outline} />
          <path d={head} fill="var(--anatomy-rest)" />
          <path
            d="M66 246L73 241L80 245L74 256L69 254Z M66 331L77 329L76 347L60 347Z"
            fill="var(--anatomy-rest)"
          />
        </g>
      ))}
      {regions.map(({ muscle, count }) => {
        const d = paths[muscle];
        if (!d) return null;
        const name = muscleName(muscle, en);
        return (
          <g
            key={muscle}
            className="body-part"
            role="button"
            aria-label={name + " · " + count + (count === 1 ? " set" : " sets")}
            aria-pressed={focus === muscle}
            tabIndex={0}
            onClick={() => choose(muscle)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                choose(muscle);
              }
            }}
          >
            <title>{name + " · " + count + (count === 1 ? " set" : " sets")}</title>
            {sides.map((side) => (
              <g key={side} transform={side}>
                <path
                  d={d}
                  fill={shade(count, peak)}
                  stroke="var(--anatomy-edge)"
                  strokeWidth=".85"
                  strokeLinejoin="round"
                />
                <path
                  className="muscle-edge"
                  d={d}
                  fill={"url(#" + id + ")"}
                  strokeLinejoin="round"
                />
              </g>
            ))}
          </g>
        );
      })}
    </svg>
  );
}
