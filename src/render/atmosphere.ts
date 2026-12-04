/**
 * 시간대(Day 페이즈) 분위기 순수 상태.
 * DOM/melonJS에 의존하지 않으며 그림자·틴트·비네트 강도를 노출한다.
 */
import type { DayPhase } from "../types/game";

let currentPhase: DayPhase = "opening";
let reduced = false;

export function setPhase(phase: DayPhase): void {
  currentPhase = phase;
}

export function setReducedMotion(value: boolean): void {
  reduced = value;
}

export function atmospherePhase(): DayPhase {
  return currentPhase;
}

/** 접지 그림자 불투명도(마감으로 갈수록 짙어진다). */
export function shadowAlpha(): number {
  const base = currentPhase === "opening" ? 0.34 : currentPhase === "closing" ? 0.44 : 0.28;
  return Number((base * (reduced ? 0.7 : 1)).toFixed(3));
}

/** 배경/월드 위에 얹는 색온도 틴트(개관=따뜻함, 피크=중립, 마감=차가움). */
export function phaseTint(): string {
  switch (currentPhase) {
    case "opening":
      return "rgba(255, 190, 110, 0.12)";
    case "closing":
      return "rgba(40, 60, 130, 0.18)";
    default:
      return "rgba(120, 170, 255, 0.07)";
  }
}

/** 화면 가장자리 비네트 불투명도. */
export function vignetteAlpha(): number {
  const base = currentPhase === "opening" ? 0.14 : currentPhase === "closing" ? 0.28 : 0.18;
  return reduced ? Number((base * 0.5).toFixed(3)) : base;
}
