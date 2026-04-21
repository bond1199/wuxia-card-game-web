# 平台适配技术文档

> 版本：v1.0  
> 更新日期：2026-04-08  
> 作者：GameDesigner AI

---

## 一、架构概览

```
┌─────────────────────────────────────────────────────────────┐
│                      游戏业务层                              │
│         platform.storage / platform.network / platform.login │
├─────────────────────────────────────────────────────────────┤
│                      Platform 抽象层                         │
│         IPlatform (storage / network / system / login)       │
├──────────────────────┬──────────────────────────────────────┤
│   WxPlatform（微信）  │   WebPlatform（H5）                  │
│   wx.setStorageSync  │   localStorage.setItem               │
│   wx.request         │   XMLHttpRequest                     │
│   wx.connectSocket   │   WebSocket                          │
│   wx.login           │   游客登录                            │
└──────────────────────┴──────────────────────────────────────┘
```

---

## 二、平台类型

```typescript
enum PlatformType {
    WX_MINIGAME = 'wx_minigame',  // 微信小游戏
    WEB_H5 = 'web_h5',            // Web H5
}
```

---

## 三、平台接口定义

### 3.1 存储接口

```typescript
interface IPlatformStorage {
    setItem(key: string, value: string): void;
    getItem(key: string): string | null;
    removeItem(key: string): void;
}
```

| 平台 | 实现 |
|------|------|
| 微信 | `wx.setStorageSync` / `wx.getStorageSync` |
| H5 | `localStorage.setItem` / `localStorage.getItem` |

### 3.2 网络接口

```typescript
interface IPlatformNetwork {
    createWebSocket(url: string): any;
    wsSend(ws: any, data: string): void;
    wsClose(ws: any): void;
    httpRequest(config: {
        url: string;
        method: string;
        data?: any;
        header?: Record<string, string>;
        timeout?: number;
        success: (res) => void;
        fail: (err) => void;
    }): void;
}
```

| 平台 | HTTP | WebSocket |
|------|------|-----------|
| 微信 | `wx.request` | `wx.connectSocket` |
| H5 | `XMLHttpRequest` | `WebSocket` |

### 3.3 系统接口

```typescript
interface IPlatformSystem {
    getPerformanceInfo(): { used, total } | null;
    getSystemInfoSync(): Record<string, any>;
    getBenchmarkLevel(): number;
    getTotalMemoryMB(): number;
}
```

| 平台 | 性能信息 | 系统信息 |
|------|----------|----------|
| 微信 | `wx.getPerformanceInfo` | `wx.getSystemInfoSync` |
| H5 | `performance.memory` | `window` 属性 |

### 3.4 登录接口

```typescript
interface IPlatformLogin {
    loginType: 'wx' | 'guest' | 'phone' | 'password';
    getLoginCode(): Promise<string>;
}
```

| 平台 | 登录方式 | 获取凭证 |
|------|----------|----------|
| 微信 | `wx` | `wx.login` 返回 code |
| H5 | `guest` | 生成/恢复游客设备 ID |

---

## 四、平台检测

```typescript
export function getPlatform(): IPlatform {
    if (typeof wx !== 'undefined' && wx.login) {
        return createWxPlatform();  // 微信小游戏
    } else {
        return webPlatform;         // Web H5
    }
}
```

---

## 五、使用示例

### 5.1 存储

```typescript
import { platform, Storage } from './Platform';

// 方式一：通过 platform
platform.storage.setItem('token', 'xxx');
const token = platform.storage.getItem('token');

// 方式二：便捷方法
Storage.set('token', 'xxx');
const token = Storage.get('token');
```

### 5.2 网络

```typescript
// HTTP 请求
platform.network.httpRequest({
    url: 'https://api.example.com/login',
    method: 'POST',
    data: { code: 'xxx' },
    success: (res) => console.log(res.data),
    fail: (err) => console.error(err),
});

// WebSocket
const ws = platform.network.createWebSocket('wss://ws.example.com');
```

### 5.3 登录

```typescript
const code = await platform.login.getLoginCode();
// 微信：code 用于后端换取 openid
// H5：code 是游客设备 ID
```

---

## 六、H5 游客登录实现

```typescript
// Web H5 平台
login: {
    loginType: 'guest',
    async getLoginCode(): Promise<string> {
        const GUEST_KEY = 'guest_device_id';
        let deviceId = localStorage.getItem(GUEST_KEY);
        if (!deviceId) {
            deviceId = 'guest_' + Date.now() + '_' + Math.random().toString(36).substring(2, 10);
            localStorage.setItem(GUEST_KEY, deviceId);
        }
        return deviceId;
    },
}
```

---

## 七、迁移经验（微信小游戏 → H5）

### 7.1 触摸事件系统

微信小游戏的触摸事件与 Cocos Creator 的 Button 组件存在兼容性问题，导致按钮点击无响应。H5 平台无此问题。

### 7.2 API 注入方式

H5 平台通过环境变量注入 API 地址：

```typescript
// H5 入口 HTML
window.__SERVER_CONFIG__ = {
    HTTP_BASE_URL: 'https://api.wuxia-game.com',
    WS_BASE_URL: 'wss://ws.wuxia-game.com',
};

// 游戏代码
const config = (window as any).__SERVER_CONFIG__;
HttpClient.instance.init(config.HTTP_BASE_URL);
WsClient.instance.init(config.WS_BASE_URL);
```

---

## 八、参考文件

| 文件 | 说明 |
|------|------|
| `assets/scripts/platform/Platform.ts` | 平台抽象层 |

---

*本文档基于代码实现分析生成。*
