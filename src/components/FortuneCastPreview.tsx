export const fortuneCast = [
  { id: 'chiikawa', name: '치이카와', greeting: '으응… 오늘의 운세를 가져왔어. 같이 볼래?', charm: '오늘 챙기면 좋을 물건' },
  { id: 'usagi', name: '우사기', greeting: '야하! 오늘의 운세다! 우라!', charm: '야하! 오늘의 행운템' },
  { id: 'hachiware', name: '하치와레', greeting: '같이 오늘의 운세를 읽어보자! 어떤 이야기가 나올까?', charm: '오늘 같이 챙겨볼 행운템' },
] as const

type Character = (typeof fortuneCast)[number]['id']

export default function FortuneCastPreview({ character }: { character: Character }) {
  const usagi = character === 'usagi'
  const hachiware = character === 'hachiware'
  const fur = usagi ? '#fff2c6' : '#fffdfa'
  return (
    <svg className="fortune-cast-avatar" data-character={character} viewBox="0 0 120 126" width="144" height="144" aria-hidden="true">
      <ellipse cx="61" cy="115" rx="42" ry="5" fill="#716558" opacity=".17" />
      <g className="fortune-cast-body" fill={fur} stroke="#272027" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
        {hachiware && <path fill="#80c4e9" d="M84 99c11 2 14-3 16-9 2-5 8-4 8 2 0 10-9 16-24 15z" />}
        <path d="M36 88c-7 6-7 17 2 22l2 5c1 3 6 2 7-2 6 2 17 2 22 0 1 4 7 5 8 1l2-5c8-4 10-15 3-22z" />
        {usagi ? <>
          <path d="M40 58c-12-13-16-45-5-48 10-2 13 21 16 34m18 0c2-17 4-34 13-34 12 0 8 32-2 47" />
          <path fill="#efa9b3" stroke="none" d="M39 43c-4-9-7-25-4-26 4-1 8 16 9 23zm36-2c1-9 5-25 8-24 4 1 1 17-4 26z" />
          <path d="M60 42c24 0 43 13 43 31 0 18-17 27-43 27S17 91 17 73c0-18 19-31 43-31z" />
        </> : hachiware ? <>
          <path fill="#80c4e9" d="M24 53c-3-9-7-24-2-30 5-5 17 4 25 10 8-2 18-2 26 0 8-6 20-15 25-10 5 6 1 22-2 30 5 7 8 14 7 22-1 16-16 25-43 25-27 0-42-9-43-25-1-8 2-15 7-22z" />
          <path stroke="none" d="M18 73c0-11 6-20 16-20 8 0 16 2 26-9 10 11 18 9 26 9 10 0 16 9 16 20 0 17-16 26-42 26s-42-9-42-26z" />
        </> : <path d="M28 48c-6-5-6-13 0-17 5-3 10 0 12 6 11-4 29-4 40 0 2-6 7-9 12-6 6 4 6 12 0 17 7 7 12 15 11 26-1 17-17 26-43 26-26 0-42-9-43-26-1-11 4-19 11-26z" />}
        <g fill="#f0a9b9" stroke="none">
          <ellipse cx="36" cy="76" rx="9" ry="5.8" />
          <ellipse cx="84" cy="76" rx="9" ry="5.8" />
        </g>
        <path fill="none" strokeWidth="1.6" d="m32 74-1.5 3m5-3.3L34 77m5-3-1.5 3m44-3-1.5 3m5-3.3L83.5 77m5-3L87 77" />
        <path fill="none" strokeWidth="2" d="M44 59q2.8-1.3 5.8-.7m20.4 0q3-.6 5.8.7" />
        {usagi ? <path fill="none" d="M42 70q4-6 8 0m20 0q4-6 8 0" /> : <g fill="#272027" stroke="none">
          <ellipse cx="47" cy="68" rx="5.1" ry="5.6" />
          <ellipse cx="73" cy="68" rx="5.1" ry="5.6" />
          <path fill="white" d="M44.5 67c0-2 5-2.7 5-1.2 0 1.8-5 2.6-5 1.2zm26 0c0-2 5-2.7 5-1.2 0 1.8-5 2.6-5 1.2z" />
        </g>}
        {usagi || hachiware
          ? <path fill="#f6b1b5" strokeWidth="2.2" d="M52 77q4 3 8-1 4 4 8 1c-1 5-4 9-8 9s-7-4-8-9z" />
          : <path fill="none" strokeWidth="2.2" d="M53 78q3 4 7-1 4 5 7 1m-9 5h4" />}
        <path d="M47 102q-5 2-9-2" fill="none" strokeWidth="2" />
        <g className="fortune-cast-paw">
          <path d="M83 96c5 0 8-4 9-8 1-4 5-5 7-2 3 6-3 14-10 15" />
          <path d="m95 88 2 1" fill="none" strokeWidth="1.6" />
        </g>
      </g>
    </svg>
  )
}
