import {
  filterRecruitableGuilds,
  hasJoinedGuild,
  normalizeGuildWarSignupState,
  normalizeGuildInfoForPanel,
  normalizeGuildListForRecruitment,
} from './guildPanelState'

function assert(condition: unknown, message: string) {
  if (!condition) {
    throw new Error(message)
  }
}

assert(normalizeGuildInfoForPanel({ guild: null }) === null, 'guild:null should be treated as not joined')
assert(normalizeGuildInfoForPanel({ joined: false, guild: null }) === null, 'explicit unjoined payload should be treated as not joined')
assert(normalizeGuildInfoForPanel({ has_guild: false }) === null, 'has_guild false should be treated as not joined')
assert(!hasJoinedGuild(null), 'null guild info should mean not joined')

const joined = normalizeGuildInfoForPanel({
  guild: { id: 'guild_1', name: '华山盟', member_count: 12, max_members: 20 },
  member: { contribution: 88, position: 'member' },
})
assert(joined?.name === '华山盟', 'joined payload should normalize guild name')
assert(joined?.members === 12 && joined.maxMembers === 20, 'joined payload should normalize member counts')
assert(hasJoinedGuild(joined), 'normalized guild with id and name should be treated as joined')

const donated = normalizeGuildInfoForPanel({
  guild: { id: 'guild_2', name: '丐帮', fund: 6000, exp: 120, next_level_exp: 300 },
  member: { today_contribution: 1000, contribution: 1800 },
})
assert(donated?.funds === 6000, 'guild fund should support MVP fund field')
assert(donated?.todayContribution === 1000, 'member today contribution should survive refresh')
assert(donated?.contributionBalance === 1800, 'member contribution balance should survive refresh')
assert(donated?.exp === 120 && donated.nextLevelExp === 300, 'guild growth progress should normalize exp fields')

const recruitable = normalizeGuildListForRecruitment({
  guilds: [
    { id: 'a', name: '可入一', member_count: 3, max_members: 5 },
    { id: 'b', name: '满员门派', member_count: 5, max_members: 5 },
    { id: 'c', name: '未达等级', member_count: 1, max_members: 5, min_level: 30 },
    { id: 'd', name: '可入二', member_count: 0, max_members: 0, allow_apply: true },
  ],
}, 20)

assert(
  recruitable.map((guild) => guild.name).join(',') === '可入一,可入二',
  'recruitment list should keep only guilds that can receive the player',
)

assert(filterRecruitableGuilds(recruitable, 20).length === 2, 'already normalized recruitable guilds should remain visible')

const signedState = normalizeGuildWarSignupState({
  status: 'signup',
  can_sign_up: true,
  registered: '1',
})
assert(signedState.signedUp, 'registered string flags should count as signed up')
assert(!signedState.canSignUp, 'already signed guilds should not show an active signup action')

const openState = normalizeGuildWarSignupState({
  status: 'preparing',
})
assert(!openState.signedUp && openState.canSignUp, 'preparing season should allow signup when not registered')
