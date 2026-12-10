import { useState, type FormEvent } from 'react'
import type { BirthDetails } from '../lib/cloudPreferences'
import AnalysisDialog from './AnalysisDialog'

export default function BirthDetailsDialog({ birth, onClose, onSave }: {
  birth?: BirthDetails
  onClose: () => void
  onSave: (details: BirthDetails) => Promise<void>
}) {
  const [unknownTime, setUnknownTime] = useState(birth?.birth_time === null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', dateStyle: 'short' }).format()

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    const fields = new FormData(event.currentTarget)
    const birth_name = String(fields.get('birth_name') ?? '').trim()
    const gender = fields.get('gender')
    const birth_date = fields.get('birth_date')
    const birth_time = unknownTime ? null : String(fields.get('birth_time') ?? '')
    if (!birth_name) {
      setError('이름을 입력해 주세요.')
      return
    }
    if ((gender !== 'female' && gender !== 'male') || typeof birth_date !== 'string' || !birth_date ||
        (!unknownTime && !birth_time)) return
    setBusy(true)
    setError('')
    try {
      await onSave({ birth_name, gender, birth_date, birth_time })
    } catch {
      setError('사주 정보를 저장하지 못했습니다. 다시 시도해 주세요.')
      setBusy(false)
    }
  }

  return <AnalysisDialog title={birth ? '사주 정보 수정' : '사주 정보 입력'} onClose={() => { if (!busy) onClose() }}
    className="account-dialog birth-dialog" closeText="×">
    <form className="birth-form" onSubmit={save}>
      <label>이름
        <input type="text" name="birth_name" autoComplete="name" defaultValue={birth?.birth_name ?? ''}
          required maxLength={80} />
      </label>
      <label>성별
        <select name="gender" defaultValue={birth?.gender ?? ''} required>
          <option value="" disabled>선택</option>
          <option value="female">여성</option>
          <option value="male">남성</option>
        </select>
      </label>
      <label>생년월일 (양력)
        <input type="date" name="birth_date" defaultValue={birth?.birth_date} min="1900-01-01" max={today} required />
      </label>
      <label>출생 시간 (한국 시간)
        <input type="time" name="birth_time" defaultValue={birth?.birth_time?.slice(0, 5)}
          required={!unknownTime} disabled={unknownTime} />
      </label>
      <label className="birth-time-unknown">
        <input type="checkbox" checked={unknownTime} onChange={(event) => setUnknownTime(event.target.checked)} />
        태어난 시간은 잘 몰라요
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="tb-btn on account-main-action" type="submit" disabled={busy}>
        {busy ? '저장 중…' : '저장하기'}
      </button>
    </form>
  </AnalysisDialog>
}
