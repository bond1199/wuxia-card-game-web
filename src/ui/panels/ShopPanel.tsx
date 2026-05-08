/**
 * 商店面板
 */
import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useGameStore } from '../../store/gameStore'
import { shopApi } from '../../net/api'
import './ShopPanel.css'

interface ShopItem {
  id: string | number
  name: string
  desc: string
  price: number
  currency: 'diamond' | 'gold'
  icon: string
  tag?: string
  discount?: number
  originalPrice?: number
}

function normalizeCurrency(value: unknown): ShopItem['currency'] {
  if (value === 'diamond' || value === 'gold') {
    return value
  }

  if (value === 'ingot' || value === 'jade' || value === 'gem') {
    return 'diamond'
  }

  return 'gold'
}

function normalizeShopItem(item: any): ShopItem | null {
  const id = item?.id ?? item?.goods_id ?? item?.product_id ?? ''

  if (!id) {
    return null
  }

  return {
    id,
    name: item?.name || item?.title || '未命名商品',
    desc: item?.desc || item?.description || '暂无说明',
    price: Number(item?.price ?? item?.cost ?? 0),
    currency: normalizeCurrency(item?.currency ?? item?.currencyType ?? item?.currency_type),
    icon: item?.icon || item?.icon_emoji || item?.emoji || '📦',
    tag: item?.tag || (item?.hot ? '热卖' : item?.limited ? '限时' : undefined),
    discount: typeof item?.discount === 'number' ? item.discount : undefined,
    originalPrice: item?.originalPrice ?? item?.original_price,
  }
}

function extractShopItems(data: any, activeTab: 'hot' | 'resource' | 'limit') {
  if (Array.isArray(data)) {
    return data.map(normalizeShopItem).filter((item: ShopItem | null): item is ShopItem => Boolean(item))
  }

  if (Array.isArray(data?.goods)) {
    return data.goods.map(normalizeShopItem).filter((item: ShopItem | null): item is ShopItem => Boolean(item))
  }

  if (Array.isArray(data?.list)) {
    return data.list.map(normalizeShopItem).filter((item: ShopItem | null): item is ShopItem => Boolean(item))
  }

  if (Array.isArray(data?.categories)) {
    const categoryMap: Record<string, string[]> = {
      hot: ['hot', 'recommend', 'featured', 'daily', 'pack'],
      resource: ['resource', 'material', 'currency', 'token', 'daily'],
      limit: ['limit', 'limited', 'event', 'skin', 'pack'],
    }
    const targetKeys = categoryMap[activeTab] || [activeTab]
    const category = data.categories.find((entry: any) => targetKeys.includes(String(entry?.id || entry?.key || entry?.category)))

    if (Array.isArray(category?.goods)) {
      return category.goods.map(normalizeShopItem).filter((item: ShopItem | null): item is ShopItem => Boolean(item))
    }

    return data.categories
      .flatMap((entry: any) => Array.isArray(entry?.goods) ? entry.goods : [])
      .map(normalizeShopItem)
      .filter((item: ShopItem | null): item is ShopItem => Boolean(item))
  }

  return []
}

const MOCK_ITEMS: Record<string, ShopItem[]> = {
  hot: [
    { id: 1, name: '侠客招募令', desc: '可招募一名随机侠客', price: 160, currency: 'diamond', icon: '🎭', tag: '热卖' },
    { id: 2, name: '十连招募令', desc: '可招募十名随机侠客', price: 1440, currency: 'diamond', icon: '🎭x10', tag: '超值', discount: 10, originalPrice: 1600 },
    { id: 3, name: '体力药水', desc: '恢复60点体力', price: 50, currency: 'diamond', icon: '🧪' },
    { id: 4, name: '经验丹', desc: '侠客获得500经验', price: 1000, currency: 'gold', icon: '💊' },
  ],
  resource: [
    { id: 5, name: '铜钱礼包', desc: '获得10000铜钱', price: 100, currency: 'diamond', icon: '💰' },
    { id: 6, name: '体力礼包', desc: '获得120点体力', price: 80, currency: 'diamond', icon: '🧪' },
    { id: 7, name: '精炼石x10', desc: '武功精炼材料', price: 2000, currency: 'gold', icon: '💎' },
  ],
  limit: [
    { id: 8, name: '传说武功宝箱', desc: '随机获得一本传说武功', price: 980, currency: 'diamond', icon: '📦', tag: '限时', discount: 35, originalPrice: 1500 },
    { id: 9, name: '侠客自选包', desc: '任选一名史诗侠客', price: 680, currency: 'diamond', icon: '🎁', tag: '限时' },
  ],
}

export default function ShopPanel() {
  const navigate = useNavigate()
  const { player, setPlayer, addToast } = useGameStore()
  const [activeTab, setActiveTab] = useState<'hot' | 'resource' | 'limit'>('hot')
  const [items, setItems] = useState<ShopItem[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [buyingItemId, setBuyingItemId] = useState<string | number | null>(null)

  // 获取商品列表
  useEffect(() => {
    setIsLoading(true)
    shopApi.getProducts(activeTab).then((res: any) => {
      if (res.code === 0 && res.data) {
        const shopItems = extractShopItems(res.data, activeTab)
        setItems(shopItems)
      }
    }).catch(() => {
      setItems(MOCK_ITEMS[activeTab] || [])
    }).finally(() => {
      setIsLoading(false)
    })
  }, [activeTab])

  // 购买商品
  const handleBuy = async (item: ShopItem) => {
    if (buyingItemId === item.id) {
      return
    }

    // 检查余额
    const balance = item.currency === 'diamond' ? (player?.diamond || 0) : (player?.gold || 0)
    if (balance < item.price) {
      addToast({ message: `${item.currency === 'diamond' ? '玉珏' : '铜钱'}不足`, type: 'warning' })
      return
    }
    
    setBuyingItemId(item.id)

    try {
      const res: any = await shopApi.buy(item.id, 1)
      if (res.code === 0 && res.data) {
        // 更新玩家货币
        if (res.data.player) {
          setPlayer(res.data.player)
        } else if (item.currency === 'diamond') {
          setPlayer({ diamond: res.data.diamond ?? balance - item.price })
        } else {
          setPlayer({ gold: res.data.gold ?? balance - item.price })
        }
        addToast({ message: '购买成功！', type: 'success' })
      } else {
        addToast({ message: res.msg || '购买失败', type: 'error' })
      }
    } catch (error: any) {
      addToast({ message: error?.msg || '购买失败', type: 'error' })
    } finally {
      setBuyingItemId(null)
    }
  }

  return (
    <div className="shop-panel">
      <div className="shop-header">
        <div className="back-btn" onClick={() => navigate(-1)}>←</div>
        <div className="header-title">🏪 商店</div>
        <div className="currency-group">
          <span className="currency-item">💎 {player?.diamond ?? 0}</span>
          <span className="currency-item">🪙 {player?.gold ?? 0}</span>
        </div>
      </div>

      <div className="shop-tabs">
        {(['hot', 'resource', 'limit'] as const).map(tab => (
          <div
            key={tab}
            className={`shop-tab ${activeTab === tab ? 'active' : ''}`}
            onClick={() => setActiveTab(tab)}
          >
            {tab === 'hot' ? '🔥 热门' : tab === 'resource' ? '📦 资源' : '⏰ 限时'}
          </div>
        ))}
      </div>

      <div className="shop-list">
        {isLoading ? <div className="shop-state">商品整理中...</div> : null}

        {!isLoading && items.length === 0 ? <div className="shop-state">当前分类暂无商品</div> : null}

        {!isLoading ? items.map(item => (
          <div key={item.id} className="shop-item">
            <div className="item-icon">{item.icon}</div>
            <div className="item-info">
              <div className="item-name">
                {item.name}
                {item.tag && <span className="item-tag">{item.tag}</span>}
              </div>
              <div className="item-desc">{item.desc}</div>
            </div>
            <div className="item-buy">
              <div className="item-price">
                {item.currency === 'diamond' ? '💎' : '🪙'}
                {item.discount ? (
                  <>
                    <span className="price-original">{item.originalPrice}</span>
                    <span className="price-current">{item.price}</span>
                  </>
                ) : (
                  <span className="price-current">{item.price}</span>
                )}
              </div>
              <button
                className="btn-buy"
                type="button"
                onClick={() => handleBuy(item)}
                disabled={buyingItemId === item.id}
              >
                {buyingItemId === item.id ? '购买中...' : '购买'}
              </button>
            </div>
          </div>
        )) : null}
      </div>
    </div>
  )
}
