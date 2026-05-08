export interface GuildInfoForPanel {
  id: string | number
  name: string
  level: number
  members: number
  maxMembers: number
  president: string
  notice: string
  funds: number
  rank: number
  todayContribution: number
  contributionBalance: number
  myPosition?: string
  exp?: number
  nextLevelExp?: number
}

export interface RecruitableGuildForPanel {
  id: string | number
  name: string
  level: number
  memberCount: number
  maxMembers: number
  notice: string
  minLevel: number
  canApply: boolean
}

function toNumber(value: unknown, fallback = 0) {
  const numeric = Number(value)
  return Number.isFinite(numeric) ? numeric : fallback
}

function normalizeText(value: unknown) {
  return String(value ?? '').trim()
}

export function normalizeBooleanFlag(value: unknown) {
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return value > 0

  const text = normalizeText(value).toLowerCase()
  if (!text) return false

  return ['1', 'true', 'yes', 'y', 'signed', 'signed_up', 'registered', 'joined', '已报名'].includes(text)
}

function payloadSaysUnjoined(data: any) {
  return data?.joined === false ||
    data?.hasGuild === false ||
    data?.has_guild === false ||
    data?.inGuild === false ||
    data?.in_guild === false ||
    data?.guild_id === null ||
    data?.guildId === null
}

export function normalizeGuildInfoForPanel(data: any): GuildInfoForPanel | null {
  if (!data || payloadSaysUnjoined(data)) {
    return null
  }

  const payload = data.guild ?? data.guild_info ?? data.guildInfo ?? data
  const member = data.member || data.myMember || data.my_member

  if (!payload || payloadSaysUnjoined(payload)) {
    return null
  }

  const id = payload.id ?? payload.guild_id ?? payload.guildId ?? ''
  const name = normalizeText(payload.name || payload.guild_name)

  if (!id || !name) {
    return null
  }

  return {
    id,
    name,
    level: toNumber(payload.level),
    members: toNumber(payload.members ?? payload.member_count ?? payload.memberCount),
    maxMembers: toNumber(payload.maxMembers ?? payload.max_members),
    president: payload.president || payload.leader_name || payload.leaderName || payload.masterName || payload.master_name || '暂无',
    notice: payload.notice || payload.announcement || '暂无公告',
    funds: toNumber(
      payload.funds ??
        payload.fund ??
        payload.guild_fund ??
        payload.guildFund ??
        payload.guild_funds ??
        payload.guildFunds ??
        payload.treasury ??
        payload.capital ??
        payload.balance ??
        payload.total_donation ??
        payload.totalDonation ??
        payload.contribution,
    ),
    rank: toNumber(payload.rank),
    todayContribution: toNumber(
      payload.todayContribution ??
        payload.today_contribution ??
        payload.daily_contribution ??
        payload.today_donation ??
        payload.todayDonation ??
        payload.daily_donation ??
        payload.dailyDonation ??
        payload.my_today_contribution ??
        payload.myTodayContribution ??
        payload.self_daily_contribution ??
        member?.todayContribution ??
        member?.today_contribution ??
        member?.dailyContribution ??
        member?.daily_contribution ??
        member?.todayDonation ??
        member?.today_donation ??
        member?.weeklyContribution ??
        member?.weekly_contribution,
    ),
    contributionBalance: toNumber(
      payload.myContribution ??
        payload.my_contribution ??
        payload.member_contribution ??
        payload.personal_contribution ??
        payload.contribution_points ??
        payload.contributionBalance ??
        payload.contribution_balance ??
        payload.my_total_contribution ??
        payload.myTotalContribution ??
        member?.contribution,
    ),
    myPosition: data.myPosition || data.my_position || payload.myPosition || payload.my_position || member?.position || '',
    exp: toNumber(payload.exp ?? payload.guild_exp ?? payload.guildExp ?? payload.growth ?? payload.growth_value),
    nextLevelExp: toNumber(payload.nextLevelExp ?? payload.next_level_exp ?? payload.level_up_exp ?? payload.upgrade_exp),
  }
}

export function hasJoinedGuild(info: GuildInfoForPanel | null) {
  return Boolean(info?.id && info?.name)
}

export function normalizeRecruitableGuild(data: any): RecruitableGuildForPanel | null {
  const id = data?.id ?? data?.guild_id ?? data?.guildId ?? ''
  const name = normalizeText(data?.name || data?.guild_name)

  if (!id || !name) {
    return null
  }

  const memberCount = toNumber(data?.member_count ?? data?.memberCount ?? data?.members)
  const maxMembers = toNumber(data?.max_members ?? data?.maxMembers)
  const minLevel = toNumber(data?.min_level ?? data?.minLevel ?? data?.required_level ?? data?.requiredLevel)
  const rawCanApply = data?.can_apply ?? data?.canApply ?? data?.allow_apply ?? data?.allowApply

  return {
    id,
    name,
    level: toNumber(data?.level, 1),
    memberCount,
    maxMembers,
    notice: data?.notice || data?.announcement || '暂无公告',
    minLevel,
    canApply: rawCanApply === undefined ? true : Boolean(rawCanApply),
  }
}

export function filterRecruitableGuilds(guilds: RecruitableGuildForPanel[], playerLevel = 0) {
  return guilds.filter((guild) => {
    if (!guild.canApply) return false
    if (guild.maxMembers > 0 && guild.memberCount >= guild.maxMembers) return false
    if (guild.minLevel > 0 && playerLevel > 0 && playerLevel < guild.minLevel) return false
    return true
  })
}

export function normalizeGuildListForRecruitment(payload: any, playerLevel = 0) {
  const rawLists = [
    payload,
    payload?.list,
    payload?.guilds,
    payload?.records,
    payload?.data,
    payload?.data?.list,
    payload?.data?.guilds,
    payload?.data?.records,
  ]

  const rawList = rawLists.find(Array.isArray) || []
  const guilds = rawList
    .map(normalizeRecruitableGuild)
    .filter((guild): guild is RecruitableGuildForPanel => Boolean(guild))

  return filterRecruitableGuilds(guilds, playerLevel)
}

export function normalizeGuildWarSignupState(seasonLike: any, matchLike?: any) {
  const season = seasonLike?.season || seasonLike || {}
  const match = matchLike?.match || matchLike || {}
  const status = normalizeText(season.status || season.signup_status || season.sign_up_status).toLowerCase()
  const signedUp = [
    season.signed_up,
    season.signedUp,
    season.is_signed,
    season.isSigned,
    season.registered,
    season.is_registered,
    season.isRegistered,
    season.has_registered,
    season.hasRegistered,
    season.guild_signed_up,
    season.guildSignedUp,
    season.my_guild_signed_up,
    season.myGuildSignedUp,
    season.applied,
    match.signed_up,
    match.signedUp,
    match.registered,
    match.guild_signed_up,
    match.guildSignedUp,
  ].some(normalizeBooleanFlag) || ['signed', 'signed_up', 'registered', '已报名'].includes(status)

  const explicitCanSignUp =
    season.can_sign_up ??
    season.canSignUp ??
    season.can_register ??
    season.canRegister ??
    season.signup_open ??
    season.signupOpen

  const statusAllowsSignUp = ['preparing', 'prepare', 'signup', 'sign_up', 'register', 'registration'].some((value) => status.includes(value))
  const canSignUp = !signedUp && (explicitCanSignUp === undefined ? statusAllowsSignUp : normalizeBooleanFlag(explicitCanSignUp))

  return { signedUp, canSignUp }
}
