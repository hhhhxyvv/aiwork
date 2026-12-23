const labels: Record<number, string> = {
  1: '已投递',
  2: '已查阅',
  3: '邀请面试',
  4: '已同意（录用意向）',
  5: '已拒绝'
}

export function applicationStatusLabel(status: number) {
  return labels[status] ?? '状态待确认'
}
