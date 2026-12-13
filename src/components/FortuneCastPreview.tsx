import chiikawaHanbok from '../assets/fortune-chiikawa-hanbok.png'
import usagiHanbok from '../assets/fortune-usagi-hanbok.png'
import hachiwareHanbok from '../assets/fortune-hachiware-hanbok.png'
import momongaHanbok from '../assets/fortune-momonga-hanbok.png'
import kurimanjuHanbok from '../assets/fortune-kurimanju-hanbok.png'
import shisaHanbok from '../assets/fortune-shisa-hanbok.png'
import chiikawaChristmas from '../assets/fortune-chiikawa-christmas.png'
import usagiChristmas from '../assets/fortune-usagi-christmas.png'
import hachiwareChristmas from '../assets/fortune-hachiware-christmas.png'
import momongaChristmas from '../assets/fortune-momonga-christmas.png'
import kurimanjuChristmas from '../assets/fortune-kurimanju-christmas.png'
import shisaChristmas from '../assets/fortune-shisa-christmas.png'

interface Character {
  id: string
  name: string
  title: string
  image: string
  christmasImage: string
  greeting: string
  charm: string
  advice: Record<string, string>
}

export const fortuneCast: readonly Character[] = [
  {
    id: 'chiikawa', name: '치이카와', title: '복주머니 도령', image: chiikawaHanbok, christmasImage: chiikawaChristmas,
    greeting: '으응… 오늘 복이 어디 숨어 있는지, 같이 볼래요?', charm: '복주머니에 챙길 물건',
    advice: {
      '목(木)': '처음부터 크게 키우려면 조금 떨리니까… 떠오른 생각 하나만 적어 둬도 좋아요.',
      '화(火)': '마음이 막 두근거릴 땐 차 한 모금 쉬고 다시 봐요. 그래도 좋으면 그때 골라도 돼요.',
      '토(土)': '새로 뭘 해야 한다고 서두르지 마요. 손에 익은 일 하나면 오늘은 충분해요.',
      '금(金)': '가지고 있는 것 중에 자주 쓰는 하나를 꺼내 봐요. 거기에도 복이 숨어 있을지도 몰라요.',
      '수(水)': '생각이 엉켜도 괜찮아요. 마음이 좀 가라앉은 뒤에 천천히 골라 봐요.',
    },
  },
  {
    id: 'usagi', name: '우사기', title: '깡총 도사', image: usagiHanbok, christmasImage: usagiChristmas,
    greeting: '야하! 깡총 도사가 오늘의 복괘를 펼친다!', charm: '야하! 오늘의 행운템',
    advice: {
      '목(木)': '야하! 미뤄 둔 것 중에 제일 작은 거 하나만 지금 해 봐!',
      '화(火)': '우라! 신나는 건 펼쳐 보고, 고르는 건 한 박자 쉬고!',
      '토(土)': '늘 걷던 길에서 딴 길로 딱 한 번! 작은 구경도 오늘의 복이지!',
      '금(金)': '야하! 장바구니에서 애매한 거 하나 빼고, 진짜 좋은 것만 남겨 봐!',
      '수(水)': '우라! 막힌 일은 잠깐 내려놓고 한 바퀴 돌자. 돌아와서 또 보면 돼!',
    },
  },
  {
    id: 'hachiware', name: '하치와레', title: '푸른귀 명리사', image: hachiwareHanbok, christmasImage: hachiwareChristmas,
    greeting: '오늘의 운세를 같이 읽어 보자! 내 생각도 한마디 들려줄게.', charm: '같이 챙겨볼 행운템',
    advice: {
      '목(木)': '좋은 생각이 있으면 친구한테 한마디 해 볼까? 말하다 보면 다음에 뭘 할지 보일지도 몰라.',
      '화(火)': '신나는 마음은 친구와 나누고, 결정은 잠깐 식혀 보자. 그래도 재미는 남아 있을 거야!',
      '토(土)': '평소 하던 일을 하나 마친 다음 스스로 칭찬해 주자. 작은 약속도 지키면 뿌듯하잖아.',
      '금(金)': '둘 중 하나만 골라야 하면, 내일 바로 쓸 수 있는 쪽이 어느 건지 같이 생각해 보자.',
      '수(水)': '마음이 복잡하면 편한 사람한테 오늘 있었던 일을 얘기해 봐. 답은 천천히 찾아도 돼.',
    },
  },
  {
    id: 'momonga', name: '모몽가', title: '달빛 선녀', image: momongaHanbok, christmasImage: momongaChristmas,
    greeting: '흠, 나한테까지 왔으니까 달빛에 비친 복을 살짝 보여줄게.', charm: '선녀가 골라 준 물건',
    advice: {
      '목(木)': '마음에 든 생각을 한 줄만 적어 둬. 나중에 얼마나 자랐는지 나한테도 보여줘야 해!',
      '화(火)': '제일 반짝이는 걸 바로 집지는 마. 달빛 아래서 다시 보면 다른 게 더 예쁠지도 몰라.',
      '토(土)': '내가 점을 봤는데, 오늘은 네 자리 한 칸만 예쁘게 정리해도 기분이 꽤 좋아질 거래.',
      '금(金)': '반짝인다고 다 귀한 건 아니야. 네가 자꾸 손이 가는 물건이 뭔지 한 번 봐.',
      '수(水)': '한참 봐도 마음을 모르겠으면 일단 접어 둬. 달이 뜰 때 다시 보면 되잖아.',
    },
  },
  {
    id: 'kurimanju', name: '쿠리만쥬', title: '밤참 역술가', image: kurimanjuHanbok, christmasImage: kurimanjuChristmas,
    greeting: '허어… 밤참 하나 놓고, 오늘 들어온 복부터 천천히 봅시다.', charm: '밤참 곁에 둘 물건',
    advice: {
      '목(木)': '시작은 아주 작게 합시다. 내일 또 손댈 수 있을 정도면 딱 좋아요.',
      '화(火)': '좋아 보이는 게 있다고요? 한 입 먹고 나서도 생각나면 그때 다시 봅시다.',
      '토(土)': '하던 일 하나를 마무리하고 느긋하게 쉬어요. 그 여유가 오늘 남는 장사예요.',
      '금(金)': '새 물건보다 오래 쓴 물건 하나를 손봐 봐요. 손에 익은 게 꽤 든든합니다.',
      '수(水)': '마음이 어수선하면 따뜻한 한 모금을 먼저 마셔요. 답은 그다음에 생각해도 늦지 않아요.',
    },
  },
  {
    id: 'shisa', name: '시사', title: '찻잔 점술사', image: shisaHanbok, christmasImage: shisaChristmas,
    greeting: '어서 오세요! 따뜻한 차를 따르는 동안 오늘의 기운을 같이 볼까요?', charm: '찻잔 옆에 챙겨 둘 물건',
    advice: {
      '목(木)': '배우고 싶은 일이 있으면 오늘 할 수 있는 첫 단계만 해 봐요. 처음엔 다 한 걸음부터예요!',
      '화(火)': '신나는 이야기는 가까운 사람에게 나누고, 할 일은 한 가지씩 챙겨 봐요!',
      '토(土)': '늘 하던 일을 정성껏 끝내 보세요. 그다음 따뜻한 차 한 잔을 스스로에게 대접해요.',
      '금(金)': '필요한 물건을 골라야 한다면 쓰게 될 장면부터 떠올려 봐요. 그럼 고르기 쉬울 거예요.',
      '수(水)': '혼자 생각해도 길이 안 보이면 편한 사람한테 물어봐요. 함께 살피면 놓친 게 보일 수 있어요.',
    },
  },
]

export default function FortuneCastPreview({ character, christmas }: { character: Character; christmas: boolean }) {
  return <img className="fortune-cast-avatar" data-character={character.id} src={christmas ? character.christmasImage : character.image}
    width="144" height="144" alt="" />
}
