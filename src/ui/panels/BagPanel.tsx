import { CSSProperties, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { inventoryApi } from '../../net/api'
import { useGameStore } from '../../store/gameStore'
import {
  buildLocalInventoryFallback,
  getInventoryItemAction,
  getItemQualityColor,
  getItemQualityName,
  hasInventoryItemsPayload,
  ITEM_CATEGORY_LABELS,
  loadItemConfigs,
  normalizeInventoryItems,
  type InventoryItem,
  type ItemConfig,
} from '../../config/itemConfig'
import { createBagTabs, getVisibleItems, resolveSelectedBagItem, type BagTab } from './bagPanelState'
import { buildBagDetailFacts } from './bagItemDetail'
import { buildFallbackPackRewards, extractBagRewards, type BagRewardCard } from './bagRewardResult'
import './BagPanel.css'

const BAG_TABS = createBagTabs(ITEM_CATEGORY_LABELS)

function getInventorySummary(items: InventoryItem[]) {
  const totalKinds = items.length
  const totalCount = items.reduce((sum, item) => sum + item.count, 0)
  const skinCount = items.filter((item) => item.config.category === 'skin').reduce((sum, item) => sum + item.count, 0)
  return { totalKinds, totalCount, skinCount }
}

export default function BagPanel() {
  const navigate = useNavigate()
  const { addToast, setPlayer, player } = useGameStore()
  const [configs, setConfigs] = useState<ItemConfig[]>([])
  const [items, setItems] = useState<InventoryItem[]>([])
  const [activeTab, setActiveTab] = useState<BagTab>('all')
  const [selectedItemId, setSelectedItemId] = useState<string>('')
  const [isLoading, setIsLoading] = useState(false)
  const [fallbackMode, setFallbackMode] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [usingItemId, setUsingItemId] = useState<string>('')
  const [detailExpanded, setDetailExpanded] = useState(false)
  const [packRewardResults, setPackRewardResults] = useState<BagRewardCard[]>([])
  const [openedPackName, setOpenedPackName] = useState('')

  const applyInventoryItems = (nextItems: InventoryItem[]) => {
    setItems(nextItems)
    setSelectedItemId((prev) => {
      if (nextItems.some((item) => item.itemId === prev)) {
        return prev
      }

      return nextItems[0]?.itemId || ''
    })
  }

  const syncPlayerFromPayload = (payload: any) => {
    const data = payload?.data ?? payload ?? {}
    const playerPayload = data.player || data.player_info || data.profile || data
    const nextPlayer: Record<string, number> = {}

    const stamina = playerPayload.stamina ?? playerPayload.remaining_stamina
    const maxStamina = playerPayload.maxStamina ?? playerPayload.max_stamina
    const gold = playerPayload.gold ?? playerPayload.remaining_gold
    const diamond = playerPayload.diamond ?? playerPayload.remaining_diamond

    if (stamina !== undefined) nextPlayer.stamina = Number(stamina)
    if (maxStamina !== undefined) nextPlayer.maxStamina = Number(maxStamina)
    if (gold !== undefined) nextPlayer.gold = Number(gold)
    if (diamond !== undefined) nextPlayer.diamond = Number(diamond)

    if (Object.keys(nextPlayer).length > 0) {
      setPlayer(nextPlayer)
    }
  }

  const loadBag = async (showToast = false) => {
    setIsLoading(true)
    try {
      const loadedConfigs = configs.length > 0 ? configs : await loadItemConfigs()
      if (configs.length === 0) {
        setConfigs(loadedConfigs)
      }

      try {
        const res = await inventoryApi.getList()
        const normalized = normalizeInventoryItems(res, loadedConfigs)
        applyInventoryItems(normalized)
        syncPlayerFromPayload(res)
        setFallbackMode(false)
        setLoadError('')
        if (showToast) {
          addToast({ message: '行囊已刷新', type: 'success' })
        }
      } catch (error: any) {
        console.warn('加载行囊失败，启用本地样例:', error)
        const fallbackItems = buildLocalInventoryFallback(loadedConfigs)
        applyInventoryItems(fallbackItems)
        setFallbackMode(true)
        setLoadError(error?.msg || error?.message || '行囊名册暂未送达')
        if (showToast) {
          addToast({ message: '行囊名册暂未送达，先展示随身样例', type: 'warning' })
        }
      }
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadBag()
  }, [])

  useEffect(() => {
    setDetailExpanded(false)
  }, [selectedItemId, activeTab])

  const visibleItems = getVisibleItems(items, activeTab)
  const selectedItem = resolveSelectedBagItem(items, activeTab, selectedItemId)
  const summary = getInventorySummary(items)
  const selectedAction = selectedItem ? getInventoryItemAction(selectedItem) : null
  const detailFacts = selectedItem ? buildBagDetailFacts(selectedItem) : []

  const closePackRewards = () => {
    setPackRewardResults([])
    setOpenedPackName('')
  }

  const handlePrimaryAction = async (item: InventoryItem) => {
    const action = getInventoryItemAction(item)

    if (action.type === 'navigate') {
      navigate(action.route)
      return
    }

    if (action.type !== 'use') {
      setDetailExpanded((prev) => !prev)
      return
    }

    setUsingItemId(item.itemId)
    try {
      const res: any = fallbackMode
        ? { code: 0, data: {} }
        : await inventoryApi.useItem(item.itemId, 1)

      if (res?.code !== undefined && res.code !== 0) {
        throw new Error(res.msg || res.message || '使用失败')
      }

      if (!fallbackMode && hasInventoryItemsPayload(res)) {
        applyInventoryItems(normalizeInventoryItems(res, configs))
      } else {
        setItems((prev) => prev
          .map((entry) => entry.itemId === item.itemId ? { ...entry, count: entry.count - 1 } : entry)
          .filter((entry) => entry.count > 0))
      }

      syncPlayerFromPayload(res)

      if (item.config.useType === 'stamina') {
        const nextStamina = Math.min((player?.maxStamina || 150), (player?.stamina || 0) + 30)
        if (fallbackMode || (res?.data?.stamina === undefined && res?.data?.remaining_stamina === undefined)) {
          setPlayer({ stamina: nextStamina })
        }
      }

      if (item.config.useType === 'pack') {
        const rewardResults = extractBagRewards(res, configs)
        const visibleRewards = rewardResults.length > 0 ? rewardResults : buildFallbackPackRewards(item)
        setOpenedPackName(item.config.name)
        setPackRewardResults(visibleRewards)
      }

      addToast({ message: `${action.label}「${item.config.name}」成功`, type: 'success' })
    } catch (error: any) {
      addToast({ message: error?.msg || error?.message || '使用失败', type: 'error' })
    } finally {
      setUsingItemId('')
    }
  }

  return (
    <div className="bag-panel">
      <div className="bag-header">
        <button className="bag-back" type="button" onClick={() => navigate('/')}>← 返回</button>
        <div>
          <span className="bag-kicker">江湖行装</span>
          <h2>行囊</h2>
        </div>
        <button className={`bag-mode ${fallbackMode ? 'is-fallback' : ''}`} type="button" onClick={() => loadBag(true)}>
          {isLoading ? '刷新中' : fallbackMode ? '样例' : '刷新'}
        </button>
      </div>

      {fallbackMode && loadError && (
        <div className="bag-warning">行囊名册暂未送达：{loadError}</div>
      )}

      <section className="bag-summary">
        <div>
          <span>物品种类</span>
          <strong>{summary.totalKinds}</strong>
        </div>
        <div>
          <span>物品总数</span>
          <strong>{summary.totalCount}</strong>
        </div>
        <div>
          <span>外观道具</span>
          <strong>{summary.skinCount}</strong>
        </div>
      </section>

      <div className="bag-tabs">
        {BAG_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            className={activeTab === tab.key ? 'active' : ''}
            onClick={() => setActiveTab(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <main className="bag-body">
        <section className="bag-grid-wrap">
          {isLoading ? (
            <div className="bag-state">翻检行囊中...</div>
          ) : visibleItems.length === 0 ? (
            <div className="bag-state">此类暂无物品</div>
          ) : (
            <div className="bag-grid">
              {visibleItems.map((item) => (
                <button
                  key={item.itemId}
                  type="button"
                  className={`bag-item ${selectedItem?.itemId === item.itemId ? 'selected' : ''}`}
                  style={{ '--item-accent': getItemQualityColor(item.config.quality) } as CSSProperties}
                  onClick={() => setSelectedItemId(item.itemId)}
                >
                  <span className="bag-item-icon">{item.config.icon}</span>
                  <span className="bag-item-name">{item.config.name}</span>
                  <span className="bag-item-count">x{item.count}</span>
                </button>
              ))}
            </div>
          )}
        </section>

        {selectedItem && selectedAction && (
          <aside className="bag-detail" style={{ '--item-accent': getItemQualityColor(selectedItem.config.quality) } as CSSProperties}>
            <div className="bag-detail-icon">{selectedItem.config.icon}</div>
            <div className="bag-detail-copy">
              <span className="bag-detail-quality">{getItemQualityName(selectedItem.config.quality)}</span>
              <h3>{selectedItem.config.name}</h3>
              <p>{selectedItem.config.desc}</p>
              <div className="bag-detail-tags">
                <span>{ITEM_CATEGORY_LABELS[selectedItem.config.category]}</span>
                <span>拥有 {selectedItem.count}</span>
              </div>
              {(selectedAction?.type !== 'inspect' || detailExpanded) && detailFacts.length > 0 && (
                <div className="bag-detail-facts">
                  {detailFacts.map((fact) => (
                    <article key={fact.label} className="bag-detail-fact">
                      <span className="bag-detail-fact-label">{fact.label}</span>
                      <strong className="bag-detail-fact-value">{fact.value}</strong>
                    </article>
                  ))}
                </div>
              )}
            </div>
            <button
              className="bag-primary-action"
              type="button"
              onClick={() => handlePrimaryAction(selectedItem)}
              disabled={usingItemId === selectedItem.itemId}
            >
              {usingItemId === selectedItem.itemId
                ? '处理中...'
                : selectedAction?.type === 'inspect' && detailExpanded
                  ? '收起详情'
                  : selectedAction.label}
            </button>
          </aside>
        )}
      </main>

      {packRewardResults.length > 0 && (
        <div className="bag-reward-overlay" onClick={closePackRewards}>
          <div className="bag-reward-panel" onClick={(event) => event.stopPropagation()}>
            <span className="bag-reward-kicker">开启所得</span>
            <h3>{openedPackName || '礼包开启结果'}</h3>
            <p>以下奖赏已收入行囊或计入当前资源。</p>
            <div className="bag-reward-grid">
              {packRewardResults.map((reward) => (
                <article
                  key={reward.key}
                  className={`bag-reward-card quality-${reward.quality.toLowerCase()}`}
                  style={{ '--reward-accent': getItemQualityColor(reward.quality) } as CSSProperties}
                >
                  <span className="bag-reward-icon">{reward.icon}</span>
                  <strong>{reward.label}</strong>
                  <span className="bag-reward-count">x{reward.count}</span>
                  <small>{reward.desc}</small>
                </article>
              ))}
            </div>
            <button className="bag-reward-close" type="button" onClick={closePackRewards}>收下奖赏</button>
          </div>
        </div>
      )}
    </div>
  )
}
