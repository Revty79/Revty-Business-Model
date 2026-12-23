// Advisory only. The isolated financial engine accepts stress tests unchanged.
export function monthHours(month: string) {
  if (!/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month)) return null
  const [year, m] = month.split('-').map(Number)
  return new Date(Date.UTC(year, m, 0)).getUTCDate() * 24
}
export function exceedsMonth(month: string, minutes: number) {
  const limit = monthHours(month)
  return limit !== null && minutes > limit * 60
}
