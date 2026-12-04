/**
 * 인월드 라벨/패널 9-slice 스킨.
 * HUD·모달·결산 DOM은 건드리지 않고, 월드 좌표 라벨에만 사용한다.
 * 캔버스 생성은 지연 실행되어 모듈 import 시점에 DOM을 요구하지 않는다.
 */
import { NineSliceSprite } from "melonjs";

let cachedTexture: HTMLCanvasElement | null = null;

/** 둥근 모서리의 어두운 패널 텍스처(64x64, inset 8). */
export function createPanelTexture(): HTMLCanvasElement {
  if (cachedTexture) {
    return cachedTexture;
  }
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const radius = 10;
    ctx.clearRect(0, 0, 64, 64);
    ctx.beginPath();
    ctx.moveTo(radius, 0);
    ctx.lineTo(64 - radius, 0);
    ctx.quadraticCurveTo(64, 0, 64, radius);
    ctx.lineTo(64, 64 - radius);
    ctx.quadraticCurveTo(64, 64, 64 - radius, 64);
    ctx.lineTo(radius, 64);
    ctx.quadraticCurveTo(0, 64, 0, 64 - radius);
    ctx.lineTo(0, radius);
    ctx.quadraticCurveTo(0, 0, radius, 0);
    ctx.closePath();
    ctx.fillStyle = "rgba(8, 15, 30, 0.82)";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
    ctx.stroke();

    // 상단 액센트 라인
    ctx.fillStyle = "rgba(125, 211, 252, 0.7)";
    ctx.fillRect(8, 2, 48, 2);
  }
  cachedTexture = canvas;
  return canvas;
}

/** 월드 좌표 라벨 뒤에 까는 9-slice 패널. */
export function createLabelPanel(x: number, y: number, w: number, h: number): NineSliceSprite {
  const sprite = new NineSliceSprite(x, y, {
    image: createPanelTexture(),
    width: w,
    height: h,
    insetx: 8,
    insety: 8,
  });
  sprite.anchorPoint.set(0, 0);
  return sprite;
}
