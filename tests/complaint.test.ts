import { describe, expect, it } from "vitest";
import {
  GENERIC_COMPLAINT_CONTEXT,
  activateNext,
  applyComplaintContext,
  createComplaintQueue,
  maybeSpawn,
  resolveComplaint,
} from "../src/systems/complaintSystem";
import { COMPLAINTS } from "../src/data/patrons";
import type { Complaint, DayConfig } from "../src/types/game";

const cfg: DayConfig = {
  day: 1,
  durationSec: 120,
  targetTasks: 8,
  complaintIntervalSec: [10, 20],
};

describe("createComplaintQueue", () => {
  it("초기에는 대기·활성 민원이 없고 첫 스폰 시각을 예약한다", () => {
    const queue = createComplaintQueue(cfg, () => 0);
    expect(queue.active).toBeNull();
    expect(queue.pending).toEqual([]);
    expect(queue.nextSpawnAtMs).toBe(10_000);
  });

  it("rand가 상한이면 최대 간격으로 예약한다", () => {
    const queue = createComplaintQueue(cfg, () => 1);
    expect(queue.nextSpawnAtMs).toBe(20_000);
  });
});

describe("maybeSpawn", () => {
  it("예약 시각 전에는 스폰하지 않는다", () => {
    const queue = createComplaintQueue(cfg, () => 0);
    expect(maybeSpawn(queue, 9_999, () => 0)).toBe(queue);
  });

  it("예약 시각에 도달하면 대기열에 1건 추가한다", () => {
    const queue = createComplaintQueue(cfg, () => 0);
    const spawned = maybeSpawn(queue, 10_000, () => 0);
    expect(spawned.pending).toHaveLength(1);
    expect(spawned.active).toBeNull();
    expect(spawned.nextSpawnAtMs).toBe(20_000);
  });

  it("활성 민원이 있으면 재스폰하지 않는다(중복 팝업 0)", () => {
    const queue = createComplaintQueue(cfg, () => 0);
    const spawned = maybeSpawn(queue, 10_000, () => 0);
    const active = activateNext(spawned);
    expect(active.active).not.toBeNull();
    expect(maybeSpawn(active, 999_999, () => 0)).toBe(active);
  });

  it("대기 중인 민원이 있으면 추가 스폰하지 않는다", () => {
    const queue = createComplaintQueue(cfg, () => 0);
    const spawned = maybeSpawn(queue, 10_000, () => 0);
    expect(maybeSpawn(spawned, 999_999, () => 0)).toBe(spawned);
  });
});

describe("activateNext", () => {
  it("대기열의 첫 민원을 활성화한다", () => {
    const queue = maybeSpawn(
      createComplaintQueue(cfg, () => 0),
      10_000,
      () => 0,
    );
    const active = activateNext(queue);
    expect(active.pending).toHaveLength(0);
    expect(active.active?.id).toBe(queue.pending[0]?.id);
  });

  it("대기열이 비어 있으면 그대로 반환한다", () => {
    const queue = createComplaintQueue(cfg, () => 0);
    expect(activateNext(queue)).toBe(queue);
  });
});

describe("resolveComplaint", () => {
  it("활성 민원의 선택지를 확정하고 큐를 비운다", () => {
    const queue = maybeSpawn(
      createComplaintQueue(cfg, () => 0),
      10_000,
      () => 0,
    );
    const active = activateNext(queue);
    const choiceId = active.active!.complaint.choices[0]!.id;
    const { queue: next, result } = resolveComplaint(active, choiceId);

    expect(result).not.toBeNull();
    expect(result?.choiceId).toBe(choiceId);
    expect(next.active).toBeNull();
    expect(next.resolved).toHaveLength(1);
    expect(next.lastComplaintId).toBe(active.active!.complaint.id);
  });

  it("존재하지 않는 선택지·활성 민원 없음은 null 결과로 무시한다", () => {
    const queue = maybeSpawn(
      createComplaintQueue(cfg, () => 0),
      10_000,
      () => 0,
    );
    const active = activateNext(queue);

    expect(resolveComplaint(active, "not-a-choice").result).toBeNull();
    expect(
      resolveComplaint(
        createComplaintQueue(cfg, () => 0),
        "a",
      ).result,
    ).toBeNull();
  });

  it("온순형 함정 선택지는 오답으로 판정된다", () => {
    const gentle = COMPLAINTS.find((complaint) => complaint.patronTypeId === "gentle");
    expect(gentle).toBeDefined();
    const trap = gentle!.choices.find(
      (choice) =>
        !choice.isRecommended &&
        /(침묵|무응답|해결된 것으로|종결)/u.test(choice.text + choice.feedback),
    );
    expect(trap).toBeDefined();

    const base = createComplaintQueue(cfg, () => 0);
    const queue = {
      ...base,
      active: { id: "gentle-1", complaint: gentle!, spawnedAtMs: 0 },
    };
    const { result } = resolveComplaint(queue, trap!.id);
    expect(result?.isRecommended).toBe(false);
    expect(result?.satisfactionDelta).toBeLessThan(0);
  });

  it("해결 후 예약 시각이 지나면 다음 민원을 스폰할 수 있다", () => {
    const queue = maybeSpawn(
      createComplaintQueue(cfg, () => 0),
      10_000,
      () => 0,
    );
    const active = activateNext(queue);
    const { queue: resolved } = resolveComplaint(active, active.active!.complaint.choices[0]!.id);
    const next = maybeSpawn(resolved, 20_000, () => 0);
    expect(next.pending).toHaveLength(1);
  });
});

describe("applyComplaintContext", () => {
  const template: Complaint = {
    id: "ctx-1",
    patronTypeId: "skeptical",
    situation: "『{{bookname}}』({{classNo}} {{className}})이 어디 있나요?",
    choices: [
      {
        id: "a",
        text: "{{classNo}} 서가에 있습니다. 저자는 {{authors}}, 출판사는 {{publisher}}입니다.",
        isRecommended: true,
        satisfactionDelta: 7,
        feedback: "{{bookname}}의 서지 정보를 근거로 안내합니다.",
      },
      {
        id: "b",
        text: "{{unknown}} 토큰은 그대로 둡니다.",
        isRecommended: false,
        satisfactionDelta: -3,
        feedback: "근거가 부족합니다.",
      },
    ],
  };

  it("서지 토큰을 실제 장서 정보로 치환한다", () => {
    const filled = applyComplaintContext(template, {
      bookname: "걱정탕",
      authors: "임태리",
      className: "한국문학",
      classNo: "813.8",
      publisher: "노란돼지",
    });

    expect(filled.situation).toBe("『걱정탕』(813.8 한국문학)이 어디 있나요?");
    expect(filled.choices[0]?.text).toBe(
      "813.8 서가에 있습니다. 저자는 임태리, 출판사는 노란돼지입니다.",
    );
    expect(filled.choices[0]?.feedback).toBe("걱정탕의 서지 정보를 근거로 안내합니다.");
    expect(filled.choices[1]?.text).toBe("{{unknown}} 토큰은 그대로 둡니다.");
    expect(template.situation).toContain("{{bookname}}");
  });

  it("컨텍스트가 없거나 값이 비면 원문을 유지한다", () => {
    expect(applyComplaintContext(template, {})).toBe(template);
    expect(applyComplaintContext(template, { bookname: "  " }).situation).toContain("{{bookname}}");
  });

  it("일반 문구 컨텍스트는 알려진 서지 토큰을 모두 채운다", () => {
    const filled = applyComplaintContext(template, GENERIC_COMPLAINT_CONTEXT);
    const combined = [filled.situation, ...filled.choices.map((choice) => choice.text)].join(" ");
    expect(combined).not.toMatch(/\{\{(bookname|authors|className|classNo|publisher)\}\}/);
    expect(filled.situation).toContain("요청하신 도서");
    expect(filled.situation).toContain("해당 분류");
  });
});
