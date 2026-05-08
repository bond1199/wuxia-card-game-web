export type WuxiaBattleResult = 'win' | 'lose' | 'draw'
export type WuxiaBattleMode = 'pve' | 'pvp' | 'coop'

export const WUXIA_UI_TEXT = {
  home: {
    stageName: '江湖主城',
    profileAction: '更名换像',
    objectiveKicker: '当前去处',
    squadKicker: '上阵名册',
    chatBadge: '江湖传音',
    chatTitle: '近来闻讯',
    primaryAction: {
      continue: '继续历练',
      start: '前往历练',
    },
    secondaryAction: '整备阵容',
    resourceNames: {
      diamond: '玉珏',
      gold: '铜钱',
      stamina: '心力',
    },
  },
  battle: {
    buttons: {
      back: '归去',
      status: '态势',
      auto: '自动',
      custody: '托管',
      skip: '调息',
      close: '知晓了',
    },
    status: {
      resolving: '局势推演中...',
      reconnecting: '连线暂断，正在续上此局...',
      resumed: (round: number) => `旧局已续，自第 ${round} 回合再起`,
      submitted: '已落子，静候对手',
      skipped: '已调息，静候对手',
      timeoutAuto: '时限已尽，阵中自行应变',
      disabledCard: '此人已退场，此式暂无着落',
      invalidTarget: '该目标已退场，请另择对手',
      allyTarget: '请选择我方目标',
      enemyTarget: '请选择敌方目标',
      skipTurn: '此回调息',
      attackSuffix: '出手',
      resultWaiting: '胜负既定，静候收局。',
    },
    labels: {
      hand: '招式笺',
      confirm: '定招',
      autoBattle: '自动应招',
      pvpAuto: '交予托管',
      skip: '调息',
      round: '回合',
      playerTurn: '我方执手',
      enemyTurn: '敌阵先动',
      playerAlive: '我方存阵',
      enemyAlive: '敌阵存阵',
      handCount: '可用招式',
      focus: '当前先机',
      followup: '局势提示',
      pveKicker: '单人历练',
      pvpKicker: '实时论战',
      coopKicker: '协力攻坚',
      pveTitle: '关隘历练',
      pvpTitle: '论剑争锋',
      coopTitle: '组队副本',
      pveMode: '历练',
      pvpMode: '论剑',
      coopMode: '攻坚',
    },
    focusHints: {
      player: '先观敌势，再定招路。',
      enemy: '敌阵已动，暂且稳守阵脚。',
    },
  },
  glossary: {
    task: '日程',
    challenge: '历练',
    dungeon: '关隘',
    shop: '商行',
    battle: '论战',
    hp: '气血',
    energy: '内劲',
    speed: '先机',
    shield: '护体',
  },
} as const

export const HOME_EDGE_ACTIONS = [
  { key: 'gacha', glyph: '招', name: '招贤', to: '/gacha', side: 'left' as const, badge: '新' },
  { key: 'deck', glyph: '阵', name: '布阵', to: '/deck', side: 'left' as const },
  { key: 'hero', glyph: '侠', name: '侠客', to: '/hero', side: 'left' as const },
  { key: 'guild', glyph: '门', name: '门派', to: '/guild', side: 'right' as const },
  { key: 'pvp', glyph: '论', name: '论剑', to: '/pvp', side: 'right' as const, badge: '热' },
  { key: 'activity', glyph: '告', name: '日程', to: '/activity', side: 'right' as const, badge: '红' },
  { key: 'dungeon', glyph: '历', name: '关隘', to: '/dungeon', side: 'right' as const },
]

export const HOME_BOTTOM_NAV = [
  { key: 'home', glyph: '城', name: '主城', to: '/' },
  { key: 'deck', glyph: '阵', name: '阵容', to: '/deck' },
	  { key: 'martial', glyph: '武', name: '武功', to: '/martial' },
	  { key: 'bag', glyph: '囊', name: '行囊', to: '/bag' },
	  { key: 'gacha', glyph: '招', name: '招贤', to: '/gacha' },
  { key: 'shop', glyph: '商', name: '商行', to: '/shop' },
  { key: 'dungeon', glyph: '历', name: '历练', to: '/dungeon' },
]

export function getBattleModeCopy(mode: WuxiaBattleMode) {
  if (mode === 'pvp') {
    return {
      kicker: WUXIA_UI_TEXT.battle.labels.pvpKicker,
      title: WUXIA_UI_TEXT.battle.labels.pvpTitle,
      pill: WUXIA_UI_TEXT.battle.labels.pvpMode,
    }
  }

  if (mode === 'coop') {
    return {
      kicker: WUXIA_UI_TEXT.battle.labels.coopKicker,
      title: WUXIA_UI_TEXT.battle.labels.coopTitle,
      pill: WUXIA_UI_TEXT.battle.labels.coopMode,
    }
  }

  return {
    kicker: WUXIA_UI_TEXT.battle.labels.pveKicker,
    title: WUXIA_UI_TEXT.battle.labels.pveTitle,
    pill: WUXIA_UI_TEXT.battle.labels.pveMode,
  }
}

export function getBattleResultCopy(result: WuxiaBattleResult) {
  if (result === 'win') {
    return {
      title: '得胜',
      desc: '此阵已破，气势尽归我方。',
      toast: '此战得胜。',
      toastType: 'success' as const,
    }
  }

  if (result === 'lose') {
    return {
      title: '失利',
      desc: '此局稍挫，整备之后仍可再试。',
      toast: '此战失利。',
      toastType: 'warning' as const,
    }
  }

  return {
    title: '和局',
    desc: '双方收势，各自按下锋芒。',
    toast: '此战未分高下。',
    toastType: 'info' as const,
  }
}
