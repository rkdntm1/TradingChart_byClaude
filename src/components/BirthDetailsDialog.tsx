import { useState, type FormEvent } from 'react'
import type { BirthDetails } from '../lib/cloudPreferences'
import AnalysisDialog from './AnalysisDialog'

export default function BirthDetailsDialog({ birth, onClose, onSave }: {
  birth?: BirthDetails
  onClose: () => void
  onSave: (details: BirthDetails) => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', dateStyle: 'short' }).format()

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    const fields = new FormData(event.currentTarget)
    const gender = fields.get('gender')
    const birth_date = fields.get('birth_date')
    const birth_time = fields.get('birth_time')
    if ((gender !== 'female' && gender !== 'male') || typeof birth_date !== 'string' || typeof birth_time !== 'string') return
    setBusy(true)
    setError('')
    try {
      await onSave({ gender, birth_date, birth_time })
    } catch {
      setError('사주 정보를 저장하지 못했습니다. 다시 시도해 주세요.')
      setBusy(false)
    }
  }

  return <AnalysisDialog title={birth ? '사주 정보 수정' : '사주 정보 입력'} onClose={() => { if (!busy) onClose() }}
    className="account-dialog birth-dialog" closeText="×">
    <p>양력 생년월일과 한국 시간 기준 출생 시간을 입력해 주세요.</p>
    <form className="birth-form" onSubmit={save}>
      <label>성별
        <select name="gender" defaultValue={birth?.gender ?? ''} required>
          <option value="" disabled>선택</option>
          <option value="female">여성</option>
          <option value="male">남성</option>
        </select>
      </label>
      <label>생년월일
        <input type="date" name="birth_date" defaultValue={birth?.birth_date} min="1900-01-01" max={today} required />
      </label>
      <label>출생 시간
        <input type="time" name="birth_time" defaultValue={birth?.birth_time.slice(0, 5)} required />
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="tb-btn on account-main-action" type="submit" disabled={busy}>
        {busy ? '저장 중…' : '저장하기'}
      </button>
    </form>
  </AnalysisDialog>
}
