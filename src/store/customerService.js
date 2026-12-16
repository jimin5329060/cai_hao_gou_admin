// 客服工作台全局实时通知 Store（Pinia）
// 负责：
// 1. 管理员登录后全局维持一条客服 WebSocket 连接，不依赖是否停留在客服工作台页面；
// 2. 同步全部会话的 admin_unread 未读数，汇总为侧边栏「未读消息总量」；
// 3. 当未读数缺失/列表同步失败时，通过 hasNewMessage 提供「有新消息」兜底提示；
// 4. 向客服工作台页面广播实时事件，页面无需自己重复建立 WebSocket。
import { defineStore } from 'pinia';
import { getWsTicket, listConversations } from '../api/customerService';

// 以下为模块级非响应式运行时状态：整个管理端同一时刻只保留一条连接
// 当前 WebSocket 实例
let ws = null;
// 心跳定时器（每 25 秒发送 ping）
let heartbeatTimer = null;
// 断线重连定时器
let reconnectTimer = null;
// 是否已主动停止（退出登录/离开布局）后不再重连
let manualClose = false;
// 当前连续重连次数（用于指数退避）
let retryCount = 0;
// 全局是否已启动，防止布局与页面重复初始化
let started = false;
// 订阅客服实时事件的监听集合（客服工作台页面挂载时注册，卸载时移除）
const eventListeners = new Set();

export const useCustomerServiceStore = defineStore('customerService', {
  state: () => ({
    // 各会话未读数映射：conversation_id -> admin_unread
    unreadByConversation: {},
    // 是否已完成一次会话列表全量同步（用于判断总量是否可信）
    countSynced: false,
    // 是否有新消息提示（未读数未知或推送缺少计数时兜底显示）
    hasNewMessage: false,
    // 当前客服 WebSocket 是否已连接（客服工作台顶部状态标签使用）
    wsConnected: false,
  }),

  getters: {
    /**
     * 全部会话的管理端未读消息总量。
     * 仅累加大于 0 的未读数，异常值按 0 处理，避免角标显示负数。
     * @param {object} state Pinia 状态
     * @returns {number} 未读消息总数
     */
    totalUnread(state) {
      let total = 0;
      for (const value of Object.values(state.unreadByConversation || {})) {
        const count = Number(value);
        if (Number.isFinite(count) && count > 0) {
          total += count;
        }
      }
      return total;
    },
  },

  actions: {
    /**
     * 启动全局客服通知：先拉取会话列表计算未读总量，再建立 WebSocket。
     * 重复调用会被忽略，避免布局与客服页面同时初始化产生重复连接。
     * @returns {Promise<void>} 初始化流程 Promise
     */
    async start() {
      if (started) {
        return;
      }
      started = true;
      manualClose = false;
      retryCount = 0;
      // 先同步未读总量再连 WebSocket，避免列表请求覆盖连接建立后收到的实时未读数
      await this.loadUnreadSummary();
      if (!manualClose) {
        await this.connectWebSocket();
      }
    },

    /**
     * 停止全局客服通知并清理连接与未读状态（布局卸载/退出登录时调用）。
     * @returns {void}
     */
    stop() {
      started = false;
      manualClose = true;
      this.closeSocket();
      // 清空事件订阅，避免退出登录后旧页面监听残留到下一次登录
      eventListeners.clear();
      this.unreadByConversation = {};
      this.countSynced = false;
      this.hasNewMessage = false;
      this.wsConnected = false;
    },

    /**
     * 拉取全部会话并同步未读总量。
     * 失败时保留现有状态不抛异常，由页面或后续事件兜底提示。
     * @returns {Promise<Array<object>|null>} 成功返回会话列表，失败返回 null
     */
    async loadUnreadSummary() {
      try {
        const list = await listConversations();
        this.syncFromConversations(list);
        return list;
      } catch (error) {
        // 请求拦截器已统一提示错误；这里保留状态并等待后续推送更新
        return null;
      }
    },

    /**
     * 用会话列表全量覆盖未读数映射（作为未读总量权威口径）。
     * @param {Array<object>} list 全部会话列表
     * @returns {void}
     */
    syncFromConversations(list) {
      if (!Array.isArray(list)) {
        return;
      }
      const nextMap = {};
      for (const conv of list) {
        if (!conv || conv.id == null) {
          continue;
        }
        const count = Number(conv.admin_unread) || 0;
        nextMap[conv.id] = count > 0 ? count : 0;
      }
      this.unreadByConversation = nextMap;
      this.countSynced = true;
      // 已拿到服务端全量数据：若仍有未读会直接显示数字，清掉兜底提示
      this.hasNewMessage = false;
    },

    /**
     * 用单个会话的最新数据更新其未读数（REST 已读/回复后或 WebSocket 会话事件）。
     * @param {object} conv 会话对象（含 id 与 admin_unread）
     * @returns {void}
     */
    updateFromConversation(conv) {
      if (!conv || conv.id == null) {
        return;
      }
      const count = Math.max(0, Number(conv.admin_unread) || 0);
      const nextMap = { ...this.unreadByConversation };
      if (count > 0) {
        nextMap[conv.id] = count;
      } else {
        delete nextMap[conv.id];
      }
      this.unreadByConversation = nextMap;
      // 全量数据可信且未读总量归零时，清除「新消息」兜底提示
      if (this.countSynced && this.totalUnread === 0) {
        this.hasNewMessage = false;
      }
    },

    /**
     * 订阅服务端推送事件（客服工作台页面用于更新消息列表与当前会话）。
     * @param {Function} listener 事件回调函数
     * @returns {Function} 取消订阅函数
     */
    subscribe(listener) {
      if (typeof listener !== 'function') {
        return () => {};
      }
      eventListeners.add(listener);
      return () => {
        eventListeners.delete(listener);
      };
    },

    /**
     * 处理服务端 WebSocket 推送事件：更新未读总量并转发给页面监听者。
     * @param {object} event 服务端推送事件对象
     * @returns {void}
     */
    handleSocketEvent(event) {
      if (!event || typeof event !== 'object') {
        return;
      }
      // 推送里的 conversation 带最新 admin_unread，直接同步该会话未读数
      if (event.conversation && event.conversation.id != null) {
        this.updateFromConversation(event.conversation);
      }
      if (event.type === 'message') {
        const msg = event.message;
        // 仅用户发来的新消息需要提醒管理员（客服自己的回复不计为新消息）
        if (msg && msg.sender_type === 'user') {
          this.hasNewMessage = true;
          // 兜底：若推送未携带会话未读数，则本地对对应会话未读数累加 1
          if (!event.conversation || event.conversation.admin_unread == null) {
            const conversationId = msg.conversation_id;
            if (conversationId != null) {
              const nextMap = { ...this.unreadByConversation };
              nextMap[conversationId] = (Number(nextMap[conversationId]) || 0) + 1;
              this.unreadByConversation = nextMap;
            }
          }
        }
      }
      // 转发给客服工作台页面，让页面复用同一条 WebSocket 连接
      for (const listener of Array.from(eventListeners)) {
        try {
          listener(event);
        } catch (error) {
          // 单个监听者异常不影响未读统计与其他监听者
        }
      }
    },

    /**
     * 开启 WebSocket 心跳定时器（每 25 秒发送 ping）。
     * @returns {void}
     */
    startHeartbeat() {
      this.stopHeartbeat();
      heartbeatTimer = setInterval(() => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping' }));
        }
      }, 25000);
    },

    /**
     * 停止 WebSocket 心跳定时器。
     * @returns {void}
     */
    stopHeartbeat() {
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
    },

    /**
     * 安排断线重连（指数退避，最长 10 秒）。
     * @returns {void}
     */
    scheduleReconnect() {
      if (manualClose || reconnectTimer) {
        return;
      }
      const delay = Math.min(1000 * 2 ** retryCount, 10000);
      retryCount += 1;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        this.connectWebSocket();
      }, delay);
    },

    /**
     * 关闭现有 WebSocket 并清理定时器。
     * @returns {void}
     */
    closeSocket() {
      this.stopHeartbeat();
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (ws) {
        ws.onclose = null;
        ws.onerror = null;
        ws.onmessage = null;
        ws.onopen = null;
        try {
          ws.close();
        } catch (error) {
          // 忽略关闭异常
        }
        ws = null;
      }
      this.wsConnected = false;
    },

    /**
     * 领取短时票据并建立 WebSocket 连接，断线自动重连。
     * @returns {Promise<void>}
     */
    async connectWebSocket() {
      if (manualClose || ws) {
        return;
      }
      try {
        const { ticket } = await getWsTicket();
        if (manualClose) {
          return;
        }
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const url = `${protocol}//${window.location.host}/api/v1/ws/customer-service?ticket=${encodeURIComponent(
          ticket
        )}`;
        ws = new WebSocket(url);
        ws.onopen = () => {
          this.wsConnected = true;
          retryCount = 0;
          this.startHeartbeat();
        };
        ws.onmessage = (event) => {
          try {
            this.handleSocketEvent(JSON.parse(event.data));
          } catch (error) {
            // 忽略无法解析的推送
          }
        };
        ws.onclose = () => {
          ws = null;
          this.stopHeartbeat();
          this.wsConnected = false;
          if (!manualClose) {
            this.scheduleReconnect();
          }
        };
        ws.onerror = () => {
          // onerror 后浏览器会触发 onclose，由 onclose 统一安排重连
          try {
            ws?.close();
          } catch (error) {
            // 忽略关闭异常
          }
        };
      } catch (error) {
        ws = null;
        this.wsConnected = false;
        this.scheduleReconnect();
      }
    },
  },
});
