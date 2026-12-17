const toDate = (value: string) => new Date(`${value}T00:00:00Z`)
const toISODate = (value: Date) => value.toISOString().slice(0, 10)

export function calendarDateForKey(date: string, key: string): string | null {
  const target = toDate(date)
  const weekday = (target.getUTCDay() + 6) % 7
  let offset: number | undefined
  if (key === 'ArrowLeft') offset = -1
  else if (key === 'ArrowRight') offset = 1
  else if (key === 'ArrowUp') offset = -7
  else if (key === 'ArrowDown') offset = 7
  else if (key === 'Home') offset = -weekday
  else if (key === 'End') offset = 6 - weekday
  else if (key === 'PageUp' || key === 'PageDown') {
    const day = target.getUTCDate()
    target.setUTCDate(1)
    target.setUTCMonth(target.getUTCMonth() + (key === 'PageUp' ? -1 : 1))
    const daysInTargetMonth = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
    target.setUTCDate(Math.min(day, daysInTargetMonth))
    return toISODate(target)
  } else return null

  target.setUTCDate(target.getUTCDate() + offset)
  return toISODate(target)
}
