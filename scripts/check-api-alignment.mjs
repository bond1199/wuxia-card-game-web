import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')

const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8')

const files = {
  api: read('src/net/api.ts'),
  hero: read('src/ui/panels/HeroPanel.tsx'),
  activity: read('src/ui/panels/ActivityPanel.tsx'),
  shop: read('src/ui/panels/ShopPanel.tsx'),
  guild: read('src/ui/panels/GuildPanel.tsx'),
  battle: read('src/ui/panels/BattlePanel.tsx'),
  gacha: read('src/ui/panels/GachaPanel.tsx'),
  martial: read('src/ui/panels/MartialPanel.tsx'),
}

const checks = [
  {
    name: 'HeroPanel keeps backend hero instance IDs as strings',
    pass: !/heroApi\.(?:levelUp|starUp)\(Number\(heroId\)\)/.test(files.hero),
  },
  {
    name: 'ActivityPanel preserves task_id strings for reward claims',
    pass: /rawID = task\?\.task_id/.test(files.activity) && /id:\s*String\(rawID\)/.test(files.activity),
  },
  {
    name: 'ShopPanel preserves string goods IDs',
    pass: !/const id = Number\(item\?\.id/.test(files.shop) && /interface ShopItem \{[\s\S]*id: string \| number/.test(files.shop),
  },
  {
    name: 'GuildPanel preserves string guild/member/shop IDs',
    pass: /interface GuildInfo \{[\s\S]*id: string \| number/.test(files.guild) &&
      /interface GuildShopItem \{[\s\S]*id: string \| number/.test(files.guild) &&
      !/id: Number\(data\.id/.test(files.guild) &&
      !/const id = Number\(data\?\.id/.test(files.guild),
  },
  {
    name: 'BattlePanel submits real PVE stageId',
    pass: /battleApi\.submitPve\(currentBattleId, result, \{[\s\S]*stageId: currentStageId/.test(files.battle),
  },
  {
    name: 'guildApi scoreboard/result wrappers accept matchId',
    pass: /getWarScoreboard: \(matchId\?: string \| number\)/.test(files.api) &&
      /getWarResult: \(matchId\?: string \| number\)/.test(files.api),
  },
  {
    name: 'API exposes gacha pools, tower, acupoint and social wrappers',
    pass: /getPools: \(\) => api\.get\('\/gacha\/pools'\)/.test(files.api) &&
      /export const towerApi =/.test(files.api) &&
      /export const acupointApi =/.test(files.api) &&
      /export const socialApi =/.test(files.api),
  },
  {
    name: 'GachaPanel reads backend result and pity field names',
    pass: /res\.data\.results/.test(files.gacha) &&
      /res\.data\.new_pity/.test(files.gacha) &&
      !/res\.data\.rewards/.test(files.gacha) &&
      !/res\.data\.pity_count/.test(files.gacha),
  },
  {
    name: 'Martial API and panel expose upgrade, exp infusion, rank-up and martial acupoints',
    pass: /upgrade: \(id: number \| string\)/.test(files.api) &&
      /addExp: \(id: number \| string, count: number/.test(files.api) &&
      /rankUp: \(id: number \| string\)/.test(files.api) &&
      /martialApi\.addExp/.test(files.martial) &&
      /martialApi\.upgrade/.test(files.martial) &&
      /martialApi\.rankUp/.test(files.martial) &&
      /acupointApi\.openMartial/.test(files.martial),
  },
]

const failures = checks.filter((check) => !check.pass)

if (failures.length > 0) {
  console.error('API alignment check failed:')
  for (const failure of failures) {
    console.error(`- ${failure.name}`)
  }
  process.exit(1)
}

console.log(`API alignment check passed (${checks.length} checks).`)
