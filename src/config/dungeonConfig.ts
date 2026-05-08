export type RewardTone = 'gold' | 'exp' | 'material' | 'rare'
export type StageType = 'normal' | 'elite' | 'boss'

export interface RewardItem {
  label: string
  value: string
  tone?: RewardTone
  resource?: 'gold' | 'exp' | 'diamond'
  count?: number
}

export interface MainlineStageConfig {
  id: string
  chapterId: string
  stageLabel: string
  name: string
  desc: string
  type: StageType
  staminaCost: number
  recommendedLevel: number
  recommendedPower: number
  enemyPreview: string
  clearRewards: RewardItem[]
  firstClearRewards: RewardItem[]
}

export interface MainlineChapterConfig {
  id: string
  chapterLabel: string
  name: string
  subtitle: string
  desc: string
  unlockLevel: number
  storyGoal: string
  chapterRewards: RewardItem[]
  stages: MainlineStageConfig[]
}

export interface SideDungeonConfig {
  id: string
  title: string
  subtitle: string
  desc: string
  unlockLevel: number
  staminaCost: number
  recommendedLevel: number
  recommendedPower: number
  maxAttempts?: number
  refreshLabel?: string
  rewards: RewardItem[]
  firstClearRewards: RewardItem[]
  enemyPreview: string
  battleStageId: string
}

export const MAINLINE_CHAPTERS: MainlineChapterConfig[] = [
  {
    id: 'chapter_1',
    chapterLabel: '第一章',
    name: '江湖初行',
    subtitle: '雨巷茶馆 · 白云城外',
    desc: '由令狐冲引路，初识江湖招式与侠客并肩之法。',
    unlockLevel: 1,
    storyGoal: '结识引路侠客，学会基础招式与阵容站位。',
    chapterRewards: [
      { label: '章节宝匣', value: '铜钱 x240', tone: 'gold', resource: 'gold', count: 240 },
      { label: '江湖见礼', value: '玉珏 x20', tone: 'rare', resource: 'diamond', count: 20 },
    ],
    stages: [
      {
        id: 'stage_1_1',
        chapterId: 'chapter_1',
        stageLabel: '1-1',
        name: '侠客初现',
        desc: '茶馆初遇令狐冲，学会第一式基础剑法。',
        type: 'normal',
        staminaCost: 6,
        recommendedLevel: 1,
        recommendedPower: 600,
        enemyPreview: '小喽啰 ×2',
        clearRewards: [
          { label: '铜钱', value: '80~120', tone: 'gold', resource: 'gold', count: 100 },
          { label: '阅历', value: '40~60', tone: 'exp', resource: 'exp', count: 50 },
        ],
        firstClearRewards: [
          { label: '首通之赏', value: '铜钱 x100', tone: 'gold', resource: 'gold', count: 100 },
          { label: '解锁', value: '武功背包', tone: 'rare' },
        ],
      },
      {
        id: 'stage_1_2',
        chapterId: 'chapter_1',
        stageLabel: '1-2',
        name: '武功传承',
        desc: '客栈内试招，分辨即时伤害与延迟伤害的差别。',
        type: 'normal',
        staminaCost: 8,
        recommendedLevel: 3,
        recommendedPower: 900,
        enemyPreview: '黑衣人 ×3',
        clearRewards: [
          { label: '铜钱', value: '100~150', tone: 'gold', resource: 'gold', count: 120 },
          { label: '阅历', value: '60~80', tone: 'exp', resource: 'exp', count: 70 },
        ],
        firstClearRewards: [
          { label: '武功材料', value: 'x3', tone: 'material' },
          { label: '解锁', value: '卡组编辑', tone: 'rare' },
        ],
      },
      {
        id: 'stage_1_3',
        chapterId: 'chapter_1',
        stageLabel: '1-3',
        name: '江湖险恶',
        desc: '白云城外见证天外飞仙，与叶孤城并肩迎敌。',
        type: 'boss',
        staminaCost: 12,
        recommendedLevel: 5,
        recommendedPower: 1400,
        enemyPreview: '神秘敌首 ×1',
        clearRewards: [
          { label: '铜钱', value: '150~200', tone: 'gold', resource: 'gold', count: 180 },
          { label: '阅历', value: '100~150', tone: 'exp', resource: 'exp', count: 120 },
        ],
        firstClearRewards: [
          { label: '侠客令', value: 'x10', tone: 'rare' },
          { label: '传说侠客', value: '叶孤城', tone: 'rare' },
        ],
      },
    ],
  },
  {
    id: 'chapter_2',
    chapterLabel: '第二章',
    name: '光明顶风云',
    subtitle: '群豪并起 · 六派围山',
    desc: '武林大会与正邪之争交织，逐步步入更深处的江湖漩涡。',
    unlockLevel: 6,
    storyGoal: '推进六派与明教冲突，补齐日常成长循环。',
    chapterRewards: [
      { label: '章节宝匣', value: '铜钱 x480', tone: 'gold', resource: 'gold', count: 480 },
      { label: '章末犒赏', value: '阅历 x220', tone: 'exp', resource: 'exp', count: 220 },
      { label: '风云赏', value: '玉珏 x50', tone: 'rare', resource: 'diamond', count: 50 },
    ],
    stages: [
      {
        id: 'stage_2_1',
        chapterId: 'chapter_2',
        stageLabel: '2-1',
        name: '武林大会',
        desc: '群雄会面，初闻明教与六大门派的冲突。',
        type: 'normal',
        staminaCost: 10,
        recommendedLevel: 6,
        recommendedPower: 2200,
        enemyPreview: '门派弟子 ×3',
        clearRewards: [
          { label: '铜钱', value: '220~280', tone: 'gold', resource: 'gold', count: 250 },
          { label: '阅历', value: '120~160', tone: 'exp', resource: 'exp', count: 140 },
        ],
        firstClearRewards: [
          { label: '侠客残卷', value: 'x5', tone: 'material' },
          { label: '解锁', value: '侠客图鉴', tone: 'rare' },
        ],
      },
      {
        id: 'stage_2_2',
        chapterId: 'chapter_2',
        stageLabel: '2-2',
        name: '正邪之争',
        desc: '六派与明教对峙，阵容搭配开始显出差异。',
        type: 'normal',
        staminaCost: 12,
        recommendedLevel: 7,
        recommendedPower: 2600,
        enemyPreview: '门派精锐 ×3',
        clearRewards: [
          { label: '铜钱', value: '260~320', tone: 'gold', resource: 'gold', count: 300 },
          { label: '阅历', value: '150~180', tone: 'exp', resource: 'exp', count: 160 },
        ],
        firstClearRewards: [
          { label: '武功残卷', value: 'x6', tone: 'material' },
          { label: '解锁', value: '日常任务', tone: 'rare' },
        ],
      },
      {
        id: 'stage_2_3',
        chapterId: 'chapter_2',
        stageLabel: '2-3',
        name: '襄阳城守卫',
        desc: '强敌压境，体验更完整的敌阵站位与回合节奏。',
        type: 'normal',
        staminaCost: 12,
        recommendedLevel: 8,
        recommendedPower: 3000,
        enemyPreview: '敌阵先锋 ×3',
        clearRewards: [
          { label: '铜钱', value: '300~360', tone: 'gold', resource: 'gold', count: 340 },
          { label: '阅历', value: '170~210', tone: 'exp', resource: 'exp', count: 180 },
        ],
        firstClearRewards: [
          { label: '侠客令', value: 'x6', tone: 'rare' },
          { label: '解锁', value: '活动中心', tone: 'rare' },
        ],
      },
      {
        id: 'stage_2_4',
        chapterId: 'chapter_2',
        stageLabel: '2-4',
        name: '扬州茶馆',
        desc: '局势转入暗潮，敌方将出现更完整的武功组合。',
        type: 'normal',
        staminaCost: 14,
        recommendedLevel: 9,
        recommendedPower: 3400,
        enemyPreview: '暗探 ×3',
        clearRewards: [
          { label: '铜钱', value: '320~400', tone: 'gold', resource: 'gold', count: 360 },
          { label: '阅历', value: '200~240', tone: 'exp', resource: 'exp', count: 220 },
        ],
        firstClearRewards: [
          { label: '聚宝引', value: 'x1', tone: 'material' },
          { label: '解锁', value: '每日历练', tone: 'rare' },
        ],
      },
      {
        id: 'stage_2_5',
        chapterId: 'chapter_2',
        stageLabel: '2-5',
        name: '险关试炼',
        desc: '精英敌手登场，需依靠完整阵容与内劲调度应对。',
        type: 'elite',
        staminaCost: 16,
        recommendedLevel: 10,
        recommendedPower: 4200,
        enemyPreview: '精英敌手 ×2',
        clearRewards: [
          { label: '铜钱', value: '420~520', tone: 'gold', resource: 'gold', count: 480 },
          { label: '武功材料', value: 'x5', tone: 'material' },
        ],
        firstClearRewards: [
          { label: '侠客令', value: 'x10', tone: 'rare' },
          { label: '精铁砂', value: 'x4', tone: 'material' },
        ],
      },
      {
        id: 'stage_2_6',
        chapterId: 'chapter_2',
        stageLabel: '2-6',
        name: '神秘敌首',
        desc: '第二章收束一战，首通后将彻底打开日常循环。',
        type: 'boss',
        staminaCost: 18,
        recommendedLevel: 12,
        recommendedPower: 5000,
        enemyPreview: '敌首 ×1 + 护卫 ×2',
        clearRewards: [
          { label: '铜钱', value: '520~680', tone: 'gold', resource: 'gold', count: 600 },
          { label: '阅历', value: '260~320', tone: 'exp', resource: 'exp', count: 300 },
        ],
        firstClearRewards: [
          { label: '首通之赏', value: '玉珏 x80', tone: 'rare', resource: 'diamond', count: 80 },
          { label: '解锁', value: '精英关隘', tone: 'rare' },
        ],
      },
    ],
  },
  {
    id: 'chapter_3',
    chapterLabel: '第三章',
    name: '京城暗流',
    subtitle: '风云再起 · 秘辛将明',
    desc: '更深层的朝堂与江湖交织其间，需更高境界方可涉入。',
    unlockLevel: 15,
    storyGoal: '踏入京城局势，承接更高阶副本与活动线索。',
    chapterRewards: [
      { label: '章节宝匣', value: '铜钱 x680', tone: 'gold', resource: 'gold', count: 680 },
      { label: '章末犒赏', value: '阅历 x360', tone: 'exp', resource: 'exp', count: 360 },
      { label: '暗流密报', value: '玉珏 x80', tone: 'rare', resource: 'diamond', count: 80 },
    ],
    stages: [
      {
        id: 'stage_3_1',
        chapterId: 'chapter_3',
        stageLabel: '3-1',
        name: '城门风波',
        desc: '第三章开启，敌阵开始拥有更完整的武功组合。',
        type: 'normal',
        staminaCost: 18,
        recommendedLevel: 15,
        recommendedPower: 6200,
        enemyPreview: '禁军斥候 ×3',
        clearRewards: [
          { label: '铜钱', value: '700~840', tone: 'gold', resource: 'gold', count: 760 },
          { label: '阅历', value: '320~380', tone: 'exp', resource: 'exp', count: 350 },
        ],
        firstClearRewards: [
          { label: '秘境令', value: 'x1', tone: 'rare' },
          { label: '限时秘境', value: '开启', tone: 'rare' },
        ],
      },
    ],
  },
]

export const DAILY_DUNGEONS: SideDungeonConfig[] = [
  {
    id: 'daily_gold',
    title: '聚宝副本',
    subtitle: '铜钱如雨',
    desc: '闯入聚宝阁，夺取丰厚金银。',
    unlockLevel: 9,
    staminaCost: 10,
    recommendedLevel: 9,
    recommendedPower: 2400,
    maxAttempts: 3,
    rewards: [{ label: '通关之赏', value: '铜钱 x200', tone: 'gold', resource: 'gold', count: 200 }],
    firstClearRewards: [{ label: '首日额外', value: '铜钱 x600', tone: 'gold', resource: 'gold', count: 600 }],
    enemyPreview: '守阁木人 ×3',
    battleStageId: 'dungeon_gold_easy',
  },
  {
    id: 'daily_exp',
    title: '修炼副本',
    subtitle: '心法磨砺',
    desc: '击败练功木人，汲取大量阅历。',
    unlockLevel: 9,
    staminaCost: 10,
    recommendedLevel: 9,
    recommendedPower: 2400,
    maxAttempts: 3,
    rewards: [{ label: '通关之赏', value: '阅历 x150', tone: 'exp', resource: 'exp', count: 150 }],
    firstClearRewards: [{ label: '首日额外', value: '阅历 x450', tone: 'exp', resource: 'exp', count: 450 }],
    enemyPreview: '练功木人 ×3',
    battleStageId: 'dungeon_exp_easy',
  },
  {
    id: 'daily_material',
    title: '秘境副本',
    subtitle: '材料采录',
    desc: '采夺武学炼材，稳步积累穴位所需之物。',
    unlockLevel: 9,
    staminaCost: 15,
    recommendedLevel: 10,
    recommendedPower: 3000,
    maxAttempts: 2,
    rewards: [{ label: '通关之赏', value: '精铁砂 x5', tone: 'material' }],
    firstClearRewards: [{ label: '首日额外', value: '灵石粉 x2', tone: 'material' }],
    enemyPreview: '秘境守卫 ×2',
    battleStageId: 'dungeon_material_easy',
  },
]

export const LIMITED_DUNGEONS: SideDungeonConfig[] = [
  {
    id: 'limited_fragment',
    title: '碎片副本',
    subtitle: '周期开启',
    desc: '周一、三、五轮转侠客碎片，周二、四、六轮转武功碎片。',
    unlockLevel: 15,
    staminaCost: 15,
    recommendedLevel: 15,
    recommendedPower: 5600,
    maxAttempts: 2,
    refreshLabel: '每周轮换',
    rewards: [{ label: '掉落池', value: '碎片 x5', tone: 'rare' }],
    firstClearRewards: [{ label: '首通之赏', value: '侠客令 x8', tone: 'rare' }],
    enemyPreview: '守关强敌 ×3',
    battleStageId: 'dungeon_fragment_weekly',
  },
  {
    id: 'limited_martial',
    title: '武功秘境',
    subtitle: '材料专场',
    desc: '掉落高阶武功材料，适合中后期稳步提升。',
    unlockLevel: 15,
    staminaCost: 18,
    recommendedLevel: 18,
    recommendedPower: 7600,
    maxAttempts: 2,
    refreshLabel: '每周轮换',
    rewards: [{ label: '掉落池', value: '寒冰玉 x3', tone: 'material' }],
    firstClearRewards: [{ label: '首通之赏', value: '灵石粉 x5', tone: 'material' }],
    enemyPreview: '秘境守卫 ×3',
    battleStageId: 'dungeon_martial_material',
  },
  {
    id: 'limited_event',
    title: '限时活动',
    subtitle: '高难试局',
    desc: '活动期间开放的主题战局，奖励更丰，敌手更难。',
    unlockLevel: 26,
    staminaCost: 20,
    recommendedLevel: 26,
    recommendedPower: 11000,
    maxAttempts: 1,
    refreshLabel: '依活动轮换',
    rewards: [{ label: '活动之赏', value: '玉珏 x80', tone: 'rare', resource: 'diamond', count: 80 }],
    firstClearRewards: [{ label: '首通之赏', value: '玉珏 x120', tone: 'rare', resource: 'diamond', count: 120 }],
    enemyPreview: '活动首领 ×1',
    battleStageId: 'dungeon_event_trial',
  },
]

export const TOWER_ENTRY_BASE: SideDungeonConfig = {
  id: 'tower_trial',
  title: '试炼高塔',
  subtitle: '层层登临',
  desc: '每层难度递增，记录最佳层数与本周登塔进度。',
  unlockLevel: 26,
  staminaCost: 0,
  recommendedLevel: 26,
  recommendedPower: 12000,
  rewards: [
    { label: '层数之赏', value: '玉珏 x50', tone: 'rare', resource: 'diamond', count: 50 },
    { label: '高塔铜印', value: 'x20', tone: 'material' },
  ],
  firstClearRewards: [
    { label: '十层奖励', value: '侠客令 x10', tone: 'rare' },
    { label: '二十层奖励', value: '玉珏 x120', tone: 'rare', resource: 'diamond', count: 120 },
  ],
  enemyPreview: '逐层轮换敌阵',
  battleStageId: 'tower_floor_1',
}

export function inferMainlineProgressByLevel(level: number) {
  const progress: Record<string, number> = {}
  if (level >= 1) progress.stage_1_1 = 3
  if (level >= 3) progress.stage_1_2 = 3
  if (level >= 5) progress.stage_1_3 = 2
  if (level >= 6) progress.stage_2_1 = 3
  if (level >= 7) progress.stage_2_2 = 2
  if (level >= 8) progress.stage_2_3 = 1
  if (level >= 9) progress.stage_2_4 = 1
  if (level >= 10) progress.stage_2_5 = 1
  if (level >= 12) progress.stage_2_6 = 1
  if (level >= 15) progress.stage_3_1 = 1
  return progress
}

export function getMainlineChapterById(chapterId: string) {
  return MAINLINE_CHAPTERS.find((chapter) => chapter.id === chapterId) || null
}

export function getDailyDungeonByBattleStageId(stageId: string) {
  return DAILY_DUNGEONS.find((dungeon) => dungeon.battleStageId === stageId) || null
}

export function getLimitedDungeonByBattleStageId(stageId: string) {
  return LIMITED_DUNGEONS.find((dungeon) => dungeon.battleStageId === stageId) || null
}

export function getTowerFloorFromStageId(stageId: string) {
  const match = stageId.match(/tower_floor_(\d+)/)
  return match ? Number(match[1]) : null
}

export function isTowerBattleStage(stageId: string) {
  return getTowerFloorFromStageId(stageId) !== null
}

export function buildTowerBattleStageId(floor: number) {
  return `tower_floor_${Math.max(1, floor)}`
}

export function getMainlineStageById(stageId: string) {
  for (const chapter of MAINLINE_CHAPTERS) {
    const stage = chapter.stages.find((item) => item.id === stageId)
    if (stage) {
      return { chapter, stage }
    }
  }
  return null
}
