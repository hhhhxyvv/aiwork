import { computed } from 'vue'
import { userSession } from '@/store/user'

export const workspaceRole = computed(() =>
  (userSession.roles[0] ?? '').replace(/^ROLE_/i, '').toLowerCase()
)

const demoNames: Record<string, string> = {
  student: '林晓宁',
  counselor: '周文静',
  hr: '陈思远',
  admin: '许明远',
  permission_admin: '沈亦舟'
}

export const workspaceDisplayName = computed(() => {
  const { realName, name, username } = userSession.userInfo
  const names = [realName, name, username].filter((value): value is string =>
    typeof value === 'string' && Boolean(value.trim())
  )
  return names.find(value => !/^([0-9])\1{2,}$/.test(value.trim())) ||
    (names.length ? demoNames[workspaceRole.value] : undefined) || '用户'
})

export function displayJobTitle(title: string) {
  const clean = title.replace(/^联调测试\s*[-－—：:]\s*/u, '').trim()
  if (clean === 'Java 实习 A') return 'Java 后端开发实习生'
  if (clean === 'Java 实习 B') return 'Java 应用开发实习生'
  return clean || '实习岗位'
}
