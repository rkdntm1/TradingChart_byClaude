const images = 'https://www.anime-chiikawa.jp/images/'
export const fortuneCastSource = 'https://www.anime-chiikawa.jp/chara.html'

export const fortuneCast = [
  { id: 'chiikawa', name: '치이카와', image: `${images}img_chara_01.png`, greeting: '으응… 오늘의 운세를 가져왔어. 같이 볼래?', charm: '오늘 챙기면 좋을 물건' },
  { id: 'usagi', name: '우사기', image: `${images}img_chara_03.png`, greeting: '야하! 오늘의 운세다! 우라!', charm: '야하! 오늘의 행운템' },
  { id: 'hachiware', name: '하치와레', image: `${images}img_chara_02.png`, greeting: '같이 오늘의 운세를 읽어보자! 어떤 이야기가 나올까?', charm: '오늘 같이 챙겨볼 행운템' },
] as const

type Character = (typeof fortuneCast)[number]

export default function FortuneCastPreview({ character }: { character: Character }) {
  return <img className="fortune-cast-avatar" data-character={character.id} src={character.image}
    width="144" height="144" alt="" referrerPolicy="no-referrer" />
}
