/**
 * 10개 이용자 유형 및 랜덤 민원 데이터.
 * `이용자유형별응대지침.jpeg`의 특징·대응 요령을 그대로 반영한다. (순수 모듈)
 */
import type { Complaint, PatronTypeId } from "../types/game";

export interface PatronType {
  id: PatronTypeId;
  name: string;
  trait: string;
  guidance: string;
  /** 선택 전에 관찰할 수 있는 외형·행동 단서(최소 2개). */
  clues: readonly [string, string];
}

export const PATRON_TYPES: readonly PatronType[] = [
  {
    id: "expert",
    name: "전문가형",
    trait: "과시형",
    guidance: "칭찬·감탄, 반론 금지",
    clues: ["전문 서적을 들고 있다", "설명을 이어가며 확인을 기다린다"],
  },
  {
    id: "indecisive",
    name: "우유부단형",
    trait: "빙빙 돌림",
    guidance: "솔직한 생각 유도, 해결방안 제시",
    clues: ["질문을 여러 번 바꾼다", "고개를 갸웃하며 망설인다"],
  },
  {
    id: "impatient",
    name: "빨리빨리형",
    trait: "재촉 심함",
    guidance: "시원시원한 말·빠른 행동, 지연 사유 언급 후 양해",
    clues: ["발을 구르며 시계를 본다", "말끝을 빠르게 맺는다"],
  },
  {
    id: "nitpicker",
    name: "트집형",
    trait: "사사건건 불평",
    guidance: "경청·사과",
    clues: ["팔짱을 끼고 있다", "작은 안내문도 지적한다"],
  },
  {
    id: "arrogant",
    name: "거만형",
    trait: "뽐냄·큰소리",
    guidance: "칭찬·맞장구, 장소 전환·낮은 목소리",
    clues: ["턱을 치켜들고 있다", "목소리가 크고 주변을 둘러본다"],
  },
  {
    id: "cheerful",
    name: "쾌활형(명랑형)",
    trait: "무난함",
    guidance: "Yes/No 분명히, 예의 유지",
    clues: ["밝게 웃으며 인사한다", "대화에 리듬이 있다"],
  },
  {
    id: "gentle",
    name: "온순형",
    trait: "저자세·속으로 날카롭게 관찰",
    guidance: "정중·온화, 빈틈없는 처리, 무응답을 해결로 착각 금지",
    clues: ["고개를 숙이고 조용히 기다린다", "눈동자로 안내를 유심히 살핀다"],
  },
  {
    id: "skeptical",
    name: "의심형",
    trait: "재차 확인",
    guidance: "분명한 증거·근거 제시, 필요 시 책임자 응대",
    clues: ["안내문을 사진으로 남긴다", "같은 질문을 다시 확인한다"],
  },
  {
    id: "demanding",
    name: "무조건 요구형",
    trait: "무리한 부탁",
    guidance: "입장 이해 표현 후 차근차근 납득 설명",
    clues: ["요구 사항을 종이에 적어 온다", "양보 없는 표정이다"],
  },
  {
    id: "with_child",
    name: "어린이 동반이용자",
    trait: "어린이 관심을 본인 관심으로 여김",
    guidance: "어린이 배려 행동",
    clues: ["어린이의 손을 잡고 있다", "아이 눈높이로 말한다"],
  },
];

/**
 * 유형별 1~2건, 총 13건. 각 민원은 3~4개 선택지 중 정답(isRecommended) 정확히 1개를 가진다.
 */
export const COMPLAINTS: readonly Complaint[] = [
  {
    id: "c-expert-1",
    patronTypeId: "expert",
    situation:
      '한 이용자가 다가와 "요즘 대학생들은 KDC를 잘 모르더라고요. 제가 분류학을 오래 공부했는데…"라며 지식을 자랑하기 시작합니다.',
    choices: [
      {
        id: "a",
        text: '"정말 박식하시네요. 말씀해 주신 관점이 큰 도움이 됩니다."라고 감탄하며 경청한다.',
        isRecommended: true,
        satisfactionDelta: 6,
        feedback: "전문가형은 과시욕이 강하므로 칭찬·감탄으로 존중해 주는 것이 정답입니다.",
      },
      {
        id: "b",
        text: '"그 분류법은 최신 기준과 달라요."라며 반론을 제기한다.',
        isRecommended: false,
        satisfactionDelta: -8,
        feedback: "전문가형에게 반론을 제기하면 자존심이 상해 민원으로 번질 수 있습니다.",
      },
      {
        id: "c",
        text: "고개만 끄덕이고 다른 업무를 계속한다.",
        isRecommended: false,
        satisfactionDelta: -5,
        feedback: "무성의한 반응은 과시형 이용자에게 무시로 비칩니다. 칭찬과 감탄으로 화답하세요.",
      },
    ],
  },
  {
    id: "c-indecisive-1",
    patronTypeId: "indecisive",
    situation:
      '이용자가 "음… 소설을 읽고 싶긴 한데, 아니 역사도 재밌을 것 같고… 그냥 아무거나 추천해 주시면 안 될까요?"라며 빙빙 돌려 말합니다.',
    choices: [
      {
        id: "a",
        text: '"지금 가장 끌리는 쪽이 어느 쪽인가요? 두 권을 비교해 드릴 테니 편하게 골라 보세요."라며 솔직한 생각을 유도하고 해결안을 제시한다.',
        isRecommended: true,
        satisfactionDelta: 6,
        feedback: "우유부단형은 선택지를 좁혀 주며 솔직한 생각을 이끌어내는 것이 정답입니다.",
      },
      {
        id: "b",
        text: '"그럼 아무거나 골라 드릴게요."라며 눈에 띄는 책을 건넨다.',
        isRecommended: false,
        satisfactionDelta: -5,
        feedback: "임의로 정해 주면 만족도가 떨어집니다. 비교 선택지를 주고 스스로 고르게 하세요.",
      },
      {
        id: "c",
        text: '"정하실 때까지 기다릴게요."라며 자리를 비운다.',
        isRecommended: false,
        satisfactionDelta: -6,
        feedback: "우유부단형을 방치하면 결정을 못 합니다. 해결방안을 함께 제시해야 합니다.",
      },
    ],
  },
  {
    id: "c-impatient-1",
    patronTypeId: "impatient",
    situation:
      '이용자가 발을 구르며 "아직도요? 저 3시에 약속이 있는데 빨리 좀 해주세요!"라며 크게 재촉합니다.',
    choices: [
      {
        id: "a",
        text: '"네, 바로 확인하겠습니다. 처리에 2분 정도 걸리는 점 양해 부탁드려요."라며 시원하게 안내하고 즉시 움직인다.',
        isRecommended: true,
        satisfactionDelta: 7,
        feedback: "빨리빨리형은 빠른 행동과 지연 사유를 먼저 알려 양해를 구하는 것이 정답입니다.",
      },
      {
        id: "b",
        text: '"조금만 기다려 주세요. 순서가 있으니까요."라며 느긋하게 다른 일을 마친다.',
        isRecommended: false,
        satisfactionDelta: -7,
        feedback:
          "재촉하는 이용자에게 대기만 요구하면 불만이 커집니다. 사유와 예상 시간을 알리세요.",
      },
      {
        id: "c",
        text: '"그렇게 재촉하시면 저도 못 해요."라며 불편한 기색을 보인다.',
        isRecommended: false,
        satisfactionDelta: -9,
        feedback: "감정적으로 맞서면 민원이 악화됩니다. 시원시원한 말과 빠른 행동이 필요합니다.",
      },
    ],
  },
  {
    id: "c-nitpicker-1",
    patronTypeId: "nitpicker",
    situation:
      '이용자가 "『{{bookname}}』 표지가 왜 이렇게 더럽죠? 관리가 안 되는 거 아니에요? 지난번에도 그랬어요."라며 사사건건 불평합니다.',
    choices: [
      {
        id: "a",
        text: '"불편을 드려 죄송합니다. 바로 상태를 확인하고 깨끗한 책으로 교체해 드릴게요."라며 끝까지 경청한다.',
        isRecommended: true,
        satisfactionDelta: 6,
        feedback: "트집형은 불평을 끝까지 경청하고 사과하는 태도가 정답입니다.",
      },
      {
        id: "b",
        text: '"원래 좀 그럴 수 있어요."라며 대수롭지 않게 넘긴다.',
        isRecommended: false,
        satisfactionDelta: -7,
        feedback: "불평을 축소하면 트집형의 불만이 커집니다. 경청과 사과가 먼저입니다.",
      },
      {
        id: "c",
        text: '"지난번 일은 제가 근무한 게 아니에요."라며 책임을 회피한다.',
        isRecommended: false,
        satisfactionDelta: -6,
        feedback: "책임 회피는 역효과입니다. 사과 후 개선 행동을 보여 주세요.",
      },
    ],
  },
  {
    id: "c-nitpicker-2",
    patronTypeId: "nitpicker",
    situation:
      '이용자가 "여기 안내문 오타 있잖아요. 이런 것도 못 고치고 도서관이 맞아요?"라며 계속 트집을 잡습니다.',
    choices: [
      {
        id: "a",
        text: '"꼼꼼히 봐 주셔서 감사합니다. 바로 수정 요청하겠습니다."라며 메모해 사과한다.',
        isRecommended: true,
        satisfactionDelta: 5,
        feedback: "지적을 인정하고 개선 의지를 보이면 트집형의 불만이 누그러집니다.",
      },
      {
        id: "b",
        text: '"별거 아니잖아요."라며 웃어넘긴다.',
        isRecommended: false,
        satisfactionDelta: -6,
        feedback: "사소하다고 무시하면 트집형은 더 집요해집니다.",
      },
      {
        id: "c",
        text: "다른 이용자 응대를 위해 자리를 뜬다.",
        isRecommended: false,
        satisfactionDelta: -5,
        feedback: "경청 없이 회피하면 불평이 반복됩니다.",
      },
    ],
  },
  {
    id: "c-arrogant-1",
    patronTypeId: "arrogant",
    situation:
      '이용자가 큰 목소리로 "나는 이 동네에서 이 도서관을 제일 많이 이용하는 사람이오. 나를 좀 특별히 대우해 주시오."라며 뽐냅니다.',
    choices: [
      {
        id: "a",
        text: '"그렇게 많이 이용해 주셔서 감사합니다. 조용한 자리로 안내해 드릴게요."라며 맞장구치고 낮은 목소리로 안내한다.',
        isRecommended: true,
        satisfactionDelta: 6,
        feedback: "거만형은 칭찬·맞장구 후 장소를 전환하고 낮은 목소리로 응대하는 것이 정답입니다.",
      },
      {
        id: "b",
        text: '"모든 이용자는 똑같이 대우합니다."라며 큰 목소리로 맞선다.',
        isRecommended: false,
        satisfactionDelta: -8,
        feedback: "공개적으로 맞서면 거만형은 체면 때문에 더 강하게 나옵니다.",
      },
      {
        id: "c",
        text: "무시하고 하던 일을 계속한다.",
        isRecommended: false,
        satisfactionDelta: -6,
        feedback: "무시는 거만형의 자존심을 자극합니다. 맞장구와 장소 전환이 필요합니다.",
      },
    ],
  },
  {
    id: "c-cheerful-1",
    patronTypeId: "cheerful",
    situation:
      '밝은 목소리의 이용자가 "안녕하세요! 혹시 『{{bookname}}』 대출되나요? 되면 바로 빌릴 거예요!"라며 활기차게 묻습니다.',
    choices: [
      {
        id: "a",
        text: '"네, 지금 대출 가능합니다. 바로 처리해 드릴게요."라며 분명하게 답한다.',
        isRecommended: true,
        satisfactionDelta: 4,
        feedback: "쾌활형은 Yes/No를 분명히 답하고 예의를 유지하는 것이 정답입니다.",
      },
      {
        id: "b",
        text: '"아마 될 거예요."라며 애매하게 답한다.',
        isRecommended: false,
        satisfactionDelta: -4,
        feedback: "애매한 답은 쾌활형의 기대를 흔듭니다. 가능 여부를 분명히 알려 주세요.",
      },
      {
        id: "c",
        text: '"조용히 해 주세요."라며 과하게 조용히 하라고 한다.',
        isRecommended: false,
        satisfactionDelta: -5,
        feedback: "지나친 제지는 명랑한 이용자의 기분을 상하게 합니다. 예의를 지키며 답하세요.",
      },
    ],
  },
  {
    id: "c-gentle-1",
    patronTypeId: "gentle",
    situation:
      '이용자가 고개를 숙이며 "괜찮습니다… 제가 그냥 찾아볼게요. 바쁘실 텐데 죄송합니다."라며 저자세로 물러섭니다. 하지만 눈치를 살피고 있습니다.',
    choices: [
      {
        id: "a",
        text: '"아니에요, 제가 정확히 찾아 드릴게요. 원하시는 책 제목을 말씀해 주세요."라며 정중하고 빈틈없이 처리한다.',
        isRecommended: true,
        satisfactionDelta: 7,
        feedback:
          "온순형은 저자세 뒤에 날카로운 관찰이 있습니다. 정중·온화하되 빈틈없이 처리해야 합니다.",
      },
      {
        id: "b",
        text: '"네, 그럼 찾아보세요."라며 돌아간다.',
        isRecommended: false,
        satisfactionDelta: -7,
        feedback:
          "겉으로 괜찮다고 해도 실제로는 도움을 원합니다. 무응답을 해결로 착각하면 안 됩니다.",
      },
      {
        id: "c",
        text: '"괜찮다고 하셨으니 해결된 것으로 처리하겠습니다."라며 민원을 종결한다.',
        isRecommended: false,
        satisfactionDelta: -9,
        feedback:
          "온순형의 침묵·양보를 '해결'로 처리하는 것은 대표적 함정입니다. 먼저 다가가 도와주세요.",
      },
    ],
  },
  {
    id: "c-gentle-2",
    patronTypeId: "gentle",
    situation:
      '이용자가 작은 목소리로 "혹시… 『{{bookname}}』이 어디 있는지 아세요? 아, 아니면 그냥 제가 다시 찾아볼게요."라며 금방 물러설 태세입니다.',
    choices: [
      {
        id: "a",
        text: '"제가 서가까지 안내해 드릴게요. 천천히 따라오세요."라며 온화하게 안내한다.',
        isRecommended: true,
        satisfactionDelta: 6,
        feedback: "온순형에게는 먼저 손을 내미는 온화하고 정확한 응대가 정답입니다.",
      },
      {
        id: "b",
        text: '"네, 서가 표시를 보고 찾아가세요."라며 손가락으로만 가리킨다.',
        isRecommended: false,
        satisfactionDelta: -5,
        feedback: "최소한의 안내만 하면 온순형은 속으로 실망합니다. 빈틈없는 처리가 필요합니다.",
      },
      {
        id: "c",
        text: "대답 없이 다른 업무를 본다.",
        isRecommended: false,
        satisfactionDelta: -8,
        feedback: "무응답은 온순형의 침묵을 해결로 오인하게 만듭니다. 반드시 응대해야 합니다.",
      },
    ],
  },
  {
    id: "c-skeptical-1",
    patronTypeId: "skeptical",
    situation:
      '이용자가 "정말 이 책이 여기 있다고요? 아까 다른 직원은 없다고 했는데, 다시 확인해 주실 수 있나요?"라며 의심스러운 눈으로 재차 확인합니다.',
    choices: [
      {
        id: "a",
        text: '청구기호와 서가 위치를 화면으로 함께 보여 주며 "여기 {{classNo}} 서가({{className}})에 있습니다. 같이 가서 확인해 드릴게요."라고 근거를 제시한다.',
        isRecommended: true,
        satisfactionDelta: 7,
        feedback:
          "의심형은 분명한 증거·근거를 제시하고 필요하면 책임자와 함께 응대하는 것이 정답입니다.",
      },
      {
        id: "b",
        text: '"제가 맞습니다. 믿으세요."라며 확인 없이 주장만 한다.',
        isRecommended: false,
        satisfactionDelta: -6,
        feedback: "근거 없는 확신은 의심을 키웁니다. 화면·청구기호 등 증거를 보여 주세요.",
      },
      {
        id: "c",
        text: '"아까 다른 직원이 그랬다면 없나 보네요."라며 책임을 넘긴다.',
        isRecommended: false,
        satisfactionDelta: -7,
        feedback: "책임 전가는 신뢰를 떨어뜨립니다. 직접 확인해 근거를 제시하세요.",
      },
    ],
  },
  {
    id: "c-demanding-1",
    patronTypeId: "demanding",
    situation:
      '이용자가 "다른 도서관 책인데 여기서 바로 빌릴 수 있게 해 주세요. 그 정도는 되어야죠."라며 무리한 요구를 합니다.',
    choices: [
      {
        id: "a",
        text: '"빨리 빌리고 싶으신 마음 충분히 이해합니다. 다만 소장 도서만 대출이 가능해서, 상호대차로 도와드릴 수 있어요."라며 차근차근 설명한다.',
        isRecommended: true,
        satisfactionDelta: 6,
        feedback: "무조건 요구형은 입장을 이해한다는 표현 후 차근차근 납득시키는 것이 정답입니다.",
      },
      {
        id: "b",
        text: '"규정상 안 됩니다."라며 한 문장으로 거절한다.',
        isRecommended: false,
        satisfactionDelta: -7,
        feedback: "일방적 거절은 요구형의 반발을 삽니다. 이해 표현과 대안 설명이 필요합니다.",
      },
      {
        id: "c",
        text: "규정을 어기고 다른 도서관 책을 억지로 대출 처리한다.",
        isRecommended: false,
        satisfactionDelta: -10,
        feedback: "규정 위반은 절대 안 됩니다. 가능한 대안(상호대차)을 안내하세요.",
      },
    ],
  },
  {
    id: "c-with_child-1",
    patronTypeId: "with_child",
    situation:
      '어린이와 함께 온 보호자가 "애가 그림책을 좋아해서 왔어요. 근데 저는 사실 소설이 보고 싶네요."라며 이야기합니다. 어린이는 서가 사이를 기웃거립니다.',
    choices: [
      {
        id: "a",
        text: '어린이 눈높이로 "그림책 서가는 이쪽이란다. 같이 골라 볼까?"라며 먼저 배려하고, 보호자에게도 소설 위치를 안내한다.',
        isRecommended: true,
        satisfactionDelta: 7,
        feedback: "어린이 동반이용자는 어린이의 관심을 배려하는 행동이 핵심 정답입니다.",
      },
      {
        id: "b",
        text: "보호자에게만 소설 위치를 안내하고 어린이는 무시한다.",
        isRecommended: false,
        satisfactionDelta: -7,
        feedback: "어린이를 무시하면 동반이용자는 불만을 느낍니다. 어린이를 먼저 배려하세요.",
      },
      {
        id: "c",
        text: '"어린이는 조용히 있어야 해요."라며 제지한다.',
        isRecommended: false,
        satisfactionDelta: -6,
        feedback: "어린이를 제지하기보다 흥미를 존중하며 함께 안내하는 것이 좋습니다.",
      },
    ],
  },
  {
    id: "c-with_child-2",
    patronTypeId: "with_child",
    situation:
      '어린이가 큰 소리로 "나 『{{bookname}}』 읽을래!"라며 책을 흔듭니다. 보호자가 "조용히 하라"고 하며 난처해합니다.',
    choices: [
      {
        id: "a",
        text: '"책을 좋아하는구나! 이 책은 여기 앉아서 읽을 수 있어. 같이 자리 안내해 줄게."라며 어린이를 배려해 안내한다.',
        isRecommended: true,
        satisfactionDelta: 6,
        feedback: "어린이의 관심을 인정하고 함께 해결하는 배려가 정답입니다.",
      },
      {
        id: "b",
        text: '"도서관에서는 조용히 해야 합니다."라며 어린이만 나무란다.',
        isRecommended: false,
        satisfactionDelta: -6,
        feedback: "어린이만 탓하면 보호자도 불편해집니다. 배려하는 안내가 필요합니다.",
      },
      {
        id: "c",
        text: '보호자에게만 "죄송하지만 조용히 해 주세요."라고 전한다.',
        isRecommended: false,
        satisfactionDelta: -5,
        feedback: "어린이 동반이용자의 핵심은 어린이 배려입니다. 어린이에게도 다정하게 안내하세요.",
      },
    ],
  },
];

/** 랜덤 민원 1건 선택. excludeId로 직전 민원 반복을 피한다. */
export function pickComplaint(rand: () => number, excludeId?: string): Complaint {
  const pool = excludeId
    ? COMPLAINTS.filter((complaint) => complaint.id !== excludeId)
    : COMPLAINTS;
  const source = pool.length > 0 ? pool : COMPLAINTS;
  const index = Math.min(source.length - 1, Math.max(0, Math.floor(rand() * source.length)));
  return source[index]!;
}
