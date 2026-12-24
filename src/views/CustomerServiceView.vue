<!--
  客服工作台页面
  功能：平台统一客服池，管理员可查看全部用户的会话与聊天记录并实时回复；
        用户发来的语音消息以气泡形式展示，可直接点击播放。
  布局：左侧会话列表 + 中间聊天窗口 + 右侧用户资料与最近订单侧栏。
  数据：REST 负责会话/历史/发送/已读/订单查询，WebSocket 负责实时推送与断线重连。
-->
<template>
  <div class="cs-page">
    <!-- 左侧：会话列表 -->
    <div class="cs-panel cs-left">
      <div class="panel-header">
        <span class="panel-title">会话列表</span>
        <div class="header-actions">
          <el-tag :type="wsConnected ? 'success' : 'warning'" size="small" effect="plain">
            {{ wsConnected ? '实时连接正常' : '重连中…' }}
          </el-tag>
          <el-button link type="primary" :loading="loadingConversations" @click="loadConversations">
            刷新
          </el-button>
        </div>
      </div>
      <div class="conv-list" v-loading="loadingConversations">
        <div
          v-for="conv in conversations"
          :key="conv.id"
          class="conv-item"
          :class="{ active: activeConversation && activeConversation.id === conv.id }"
          @click="selectConversation(conv)"
        >
          <el-avatar :size="40" :src="resolveAssetUrl(conv.user_avatar) || undefined" class="conv-avatar">
            {{ avatarText(conv) }}
          </el-avatar>
          <div class="conv-main">
            <div class="conv-top">
              <span class="conv-name">{{ displayUserName(conv) }}</span>
              <span class="conv-time">{{ formatConvTime(conv.last_message_at) }}</span>
            </div>
            <div class="conv-bottom">
              <span class="conv-preview">{{ conv.last_message_preview || '暂无消息' }}</span>
              <el-badge
                v-if="conv.admin_unread > 0"
                :value="conv.admin_unread > 99 ? '99+' : conv.admin_unread"
                class="unread-badge"
              />
            </div>
          </div>
        </div>
        <el-empty v-if="!loadingConversations && conversations.length === 0" description="暂无用户会话" :image-size="72" />
      </div>
    </div>

    <!-- 中间：聊天窗口 -->
    <div class="cs-panel cs-center">
      <template v-if="activeConversation">
        <div class="chat-header">
          <div class="chat-user">
            <span class="chat-name">{{ displayUserName(activeConversation) }}</span>
            <span class="chat-phone">{{ activeConversation.user_phone }}</span>
            <el-tag :type="activeConversation.status === 'OPEN' ? 'success' : 'info'" size="small">
              {{ activeConversation.status === 'OPEN' ? '进行中' : '已关闭' }}
            </el-tag>
            <span v-if="activeConversation.status === 'CLOSED'" class="closed-tip">
              用户再次发消息会自动重新打开
            </span>
          </div>
          <div class="chat-actions">
            <el-popconfirm
              :title="activeConversation.status === 'OPEN' ? '确定关闭当前会话吗？' : '确定重新打开当前会话吗？'"
              :confirm-button-text="activeConversation.status === 'OPEN' ? '关闭' : '打开'"
              cancel-button-text="取消"
              @confirm="toggleConversationStatus"
            >
              <template #reference>
                <el-button size="small" :type="activeConversation.status === 'OPEN' ? 'warning' : 'primary'">
                  {{ activeConversation.status === 'OPEN' ? '关闭会话' : '重新打开' }}
                </el-button>
              </template>
            </el-popconfirm>
          </div>
        </div>

        <div ref="messageListRef" class="message-list" v-loading="loadingMessages">
          <div v-if="hasMoreMessages" class="load-more-row">
            <el-button link type="primary" :loading="loadingMoreMessages" @click="loadOlderMessages">
              加载更早消息
            </el-button>
          </div>
          <div
            v-for="item in displayItems"
            :key="item.key"
            class="msg-row"
            :class="firstMsg(item).sender_type"
          >
            <template v-if="firstMsg(item).sender_type === 'system'">
              <div class="system-msg">{{ firstMsg(item).content }}</div>
            </template>
            <template v-else>
              <el-avatar
                v-if="firstMsg(item).sender_type === 'user'"
                :size="34"
                :src="resolveAssetUrl(activeConversation.user_avatar) || undefined"
                class="msg-avatar"
              >
                {{ avatarText(activeConversation) }}
              </el-avatar>
              <div class="msg-body">
                <div class="msg-bubble" :class="[firstMsg(item).sender_type, firstMsg(item).msg_type]">
                  <!-- 文本消息 -->
                  <template v-if="firstMsg(item).msg_type === 'text'">{{ firstMsg(item).content }}</template>
                  <!-- 同分钟连续图片：合并成微信式九宫格，最多显示 9 张，超出叠加 +N，
                       点任意缩略图进入可左右切换的大图画廊 -->
                  <div v-else-if="isGroup(item)" class="chat-image-grid">
                    <div
                      v-for="(url, index) in item.urls.slice(0, 9)"
                      :key="index"
                      class="grid-thumb-wrap"
                    >
                      <el-image
                        :src="url"
                        :preview-src-list="item.urls"
                        :initial-index="index"
                        fit="cover"
                        class="grid-thumb"
                        preview-teleported
                      />
                      <div
                        v-if="index === 8 && item.urls.length > 9"
                        class="grid-more"
                      >
                        +{{ item.urls.length - 9 }}
                      </div>
                    </div>
                  </div>
                  <!-- 单张图片：最大宽度 250px，高度按原图比例自适应，不裁切长图 -->
                  <el-image
                    v-else-if="firstMsg(item).msg_type === 'image'"
                    :src="resolveAssetUrl(firstMsg(item).image_url)"
                    :preview-src-list="[resolveAssetUrl(firstMsg(item).image_url)]"
                    fit="contain"
                    class="chat-image"
                    preview-teleported
                  />
                  <!-- 语音消息：原生 audio 控件点击播放，右侧展示时长 -->
                  <div v-else-if="firstMsg(item).msg_type === 'voice'" class="voice-bubble">
                    <audio
                      v-if="firstMsg(item).voice_url"
                      :src="resolveAssetUrl(firstMsg(item).voice_url)"
                      controls
                      preload="none"
                      class="voice-player"
                    />
                    <span v-else>[语音文件不可用]</span>
                    <span class="voice-duration">
                      {{ formatVoiceDuration(firstMsg(item).voice_duration) }}
                    </span>
                  </div>
                  <!-- 订单卡片消息 -->
                  <div v-else-if="firstMsg(item).msg_type === 'order' && firstMsg(item).order" class="order-card">
                    <div class="order-card-head">
                      <span class="order-no">订单 #{{ firstMsg(item).order.order_no || firstMsg(item).order.id }}</span>
                      <el-tag :type="statusMeta(firstMsg(item).order.status).tagType" size="small">
                        {{ statusMeta(firstMsg(item).order.status).label }}
                      </el-tag>
                    </div>
                    <div class="order-items">
                      <div v-for="(orderItem, index) in firstMsg(item).order.items" :key="orderItem.id ?? index" class="order-line">
                        <span>{{ orderItem.dish_name }} ×{{ orderItem.quantity }}</span>
                        <span>¥{{ formatMoney(orderItem.unit_price * orderItem.quantity) }}</span>
                      </div>
                      <div v-if="!firstMsg(item).order.items || firstMsg(item).order.items.length === 0" class="muted">暂无菜品明细</div>
                    </div>
                    <div class="order-card-foot">
                      <span>{{ firstMsg(item).order.delivery_time }}</span>
                      <strong>合计 ¥{{ formatMoney(firstMsg(item).order.total_amount) }}</strong>
                    </div>
                    <div v-if="firstMsg(item).order.shipping_address" class="order-address">
                      收货：{{ firstMsg(item).order.shipping_receiver }} {{ firstMsg(item).order.shipping_phone }} {{ firstMsg(item).order.shipping_address }}
                    </div>
                  </div>
                  <template v-else>{{ firstMsg(item).content || '[订单信息已不存在]' }}</template>
                </div>
                <div class="msg-meta">
                  {{ formatTime(lastMsg(item).created_at) }}
                  <span v-if="firstMsg(item).sender_type === 'user' && lastMsg(item).read_at"> · 已读</span>
                </div>
              </div>
              <el-avatar v-if="firstMsg(item).sender_type === 'admin'" :size="34" class="msg-avatar admin-avatar">
                客服
              </el-avatar>
            </template>
          </div>
          <el-empty
            v-if="!loadingMessages && messages.length === 0"
            description="还没有消息，发送第一条回复吧"
            :image-size="72"
          />
        </div>

        <!-- 快捷回复 + 输入区 -->
        <div class="composer">
          <div class="quick-replies">
            <span class="quick-label">快捷回复：</span>
            <el-tag
              v-for="(text, index) in QUICK_REPLIES"
              :key="index"
              class="quick-tag"
              effect="plain"
              @click="applyQuickReply(text)"
            >
              {{ text }}
            </el-tag>
          </div>
          <div class="composer-row">
            <input
              ref="imageInputRef"
              type="file"
              accept="image/*"
              class="hidden-file"
              @change="handleImageChange"
            />
            <div class="composer-tools">
              <el-button :loading="uploading" @click="chooseImage">图片</el-button>
              <el-button @click="openOrderDialog">订单卡片</el-button>
            </div>
            <el-input
              v-model="draft"
              type="textarea"
              :rows="2"
              resize="none"
              maxlength="2000"
              show-word-limit
              placeholder="输入回复内容，Ctrl + Enter 发送"
              @keydown="handleComposerKeydown"
            />
            <el-button type="primary" class="send-btn" :loading="sending" @click="sendText">
              发送
            </el-button>
          </div>
        </div>
      </template>
      <div v-else class="chat-placeholder">
        <el-empty description="请选择左侧会话开始回复" />
      </div>
    </div>

    <!-- 右侧：用户资料与最近订单 -->
    <div class="cs-panel cs-right">
      <template v-if="activeConversation">
        <div class="side-section">
          <div class="side-title">用户信息</div>
          <div class="user-card">
            <el-avatar :size="52" :src="resolveAssetUrl(activeConversation.user_avatar) || undefined">
              {{ avatarText(activeConversation) }}
            </el-avatar>
            <div class="user-card-info">
              <div class="user-card-name">{{ displayUserName(activeConversation) }}</div>
              <div class="user-card-phone">{{ activeConversation.user_phone || '-' }}</div>
              <div class="user-card-id">用户 ID：{{ activeConversation.user_id }}</div>
            </div>
          </div>
        </div>
        <div class="side-section orders-section">
          <div class="side-title">
            <span>最近订单</span>
            <el-button link type="primary" size="small" :loading="loadingOrders" @click="loadUserOrders(activeConversation.user_id)">
              刷新
            </el-button>
          </div>
          <div class="side-orders" v-loading="loadingOrders">
            <div v-for="order in userOrders" :key="order.id" class="side-order">
              <div class="side-order-head">
                <span class="order-no">#{{ order.order_no || order.id }}</span>
                <el-tag :type="statusMeta(order.status).tagType" size="small">
                  {{ statusMeta(order.status).label }}
                </el-tag>
              </div>
              <div class="side-order-items">
                <span v-for="(item, index) in order.items" :key="item.id ?? index" class="side-order-item">
                  {{ item.dish_name }} ×{{ item.quantity }}
                </span>
              </div>
              <div class="side-order-foot">
                <span>¥{{ formatMoney(order.total_amount) }}</span>
                <el-button link type="primary" size="small" @click="sendOrderCard(order)">
                  发送到聊天
                </el-button>
              </div>
            </div>
            <el-empty v-if="!loadingOrders && userOrders.length === 0" description="该用户暂无订单" :image-size="60" />
          </div>
        </div>
      </template>
      <div v-else class="side-placeholder">
        <span class="muted">选择会话后查看用户信息与订单</span>
      </div>
    </div>

    <!-- 选择订单卡片弹窗 -->
    <el-dialog v-model="orderDialogVisible" title="选择要发送的订单卡片" width="520px">
      <div v-loading="loadingOrders">
        <div v-for="order in userOrders" :key="order.id" class="dialog-order" @click="sendOrderCard(order)">
          <div class="side-order-head">
            <span class="order-no">订单 #{{ order.order_no || order.id }}</span>
            <el-tag :type="statusMeta(order.status).tagType" size="small">
              {{ statusMeta(order.status).label }}
            </el-tag>
          </div>
          <div class="side-order-items">
            <span v-for="(item, index) in order.items" :key="item.id ?? index" class="side-order-item">
              {{ item.dish_name }} ×{{ item.quantity }}
            </span>
          </div>
          <div class="side-order-foot">
            <span>{{ formatDateTime(order.created_at) }}</span>
            <strong>¥{{ formatMoney(order.total_amount) }}</strong>
          </div>
        </div>
        <el-empty v-if="!loadingOrders && userOrders.length === 0" description="该用户暂无订单" :image-size="72" />
      </div>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { ElMessage } from 'element-plus';
import {
  listConversations,
  listConversationMessages,
  sendConversationMessage,
  markConversationRead,
  updateConversationStatus,
  listUserOrders,
  uploadChatImage,
} from '../api/customerService';
import { useCustomerServiceStore } from '../store/customerService';
import { resolveAssetUrl, resolveAssetUrlList } from '../utils/assetUrl';

// 快捷回复短语（客服点击后填入输入框）
const QUICK_REPLIES = [
  '您好，在的，请问有什么可以帮您？',
  '稍等，我帮您查询一下',
  '已为您登记，请耐心等待',
  '给您带来不便非常抱歉',
];

// 订单 6 态展示配置（与订单管理页/后端保持一致）
const STATUS_OPTIONS = [
  { value: 'PENDING', label: '待处理', tagType: 'warning' },
  { value: 'ACCEPTED', label: '已接单', tagType: 'primary' },
  { value: 'PREPARING', label: '备货中', tagType: 'warning' },
  { value: 'DELIVERING', label: '配送中', tagType: 'primary' },
  { value: 'COMPLETED', label: '已完成', tagType: 'success' },
  { value: 'CANCELLED', label: '已取消', tagType: 'info' },
];

// ---------------- 响应式状态 ----------------
const conversations = ref([]);
const activeConversation = ref(null);
const messages = ref([]);
const userOrders = ref([]);
const draft = ref('');

const loadingConversations = ref(false);
const loadingMessages = ref(false);
const loadingMoreMessages = ref(false);
const loadingOrders = ref(false);
const sending = ref(false);
const uploading = ref(false);
const hasMoreMessages = ref(false);

const orderDialogVisible = ref(false);
const messageListRef = ref(null);
const imageInputRef = ref(null);

// 全局客服通知 Store：WebSocket 连接与未读总量由 Store 统一维护，页面复用同一条连接
const customerServiceStore = useCustomerServiceStore();

// 当前客服 WebSocket 是否已连接（跟随全局 Store 状态展示连接提示）
const wsConnected = computed(() => customerServiceStore.wsConnected);

// 消息展示单元：按「同发送方同分钟连续图片」合并后的列表，供聊天窗口 v-for 使用
const displayItems = computed(() => buildDisplayItems(messages.value));

// 页面卸载时取消对全局客服事件的订阅句柄
let unsubscribeSocket = null;

// 当前选中的会话 id 简写，模板与逻辑中复用
const activeId = computed(() => activeConversation.value?.id ?? null);

/**
 * 生成客户端消息唯一 id，用于后端幂等去重。
 * @returns {string} 客户端消息 id
 */
function createClientMsgId() {
  return `admin-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

/**
 * 姓名展示：优先昵称，否则“用户 + id”。
 * @param {object} conv 会话对象
 * @returns {string} 展示名
 */
function displayUserName(conv) {
  if (!conv) {
    return '';
  }
  return conv.user_nickname || `用户 #${conv.user_id}`;
}

/**
 * 头像兜底文字：取昵称首字，没有昵称取“用”。
 * @param {object} conv 会话对象
 * @returns {string} 一个字符
 */
function avatarText(conv) {
  const name = conv?.user_nickname || '';
  return name ? name.slice(0, 1) : '用';
}

/**
 * 根据订单状态返回展示文案与标签类型。
 * @param {string} status 订单状态枚举
 * @returns {{label: string, tagType: string}} 展示配置
 */
function statusMeta(status) {
  return STATUS_OPTIONS.find((item) => item.value === status) ?? {
    label: status || '-',
    tagType: 'info',
  };
}

/**
 * 金额格式化为两位小数。
 * @param {number|string} value 金额
 * @returns {string} 例如 12.50
 */
function formatMoney(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num.toFixed(2) : '0.00';
}

/**
 * 格式化时间为“YYYY-MM-DD HH:mm”。
 * @param {string} value 后端 ISO 时间字符串
 * @returns {string} 展示文本
 */
function formatTime(value) {
  if (!value) {
    return '';
  }
  const text = String(value).replace('T', ' ');
  return text.slice(0, 16);
}

/**
 * 把后端 ISO 时间截取到「YYYY-MM-DD HH:mm」，作为同一自然分钟的比较键。
 * 与 App 端按 年/月/日/时/分 判定同分钟的规则保持一致。
 * @param {string} value 后端 ISO 时间字符串
 * @returns {string} 分钟键，无时间返回空串
 */
function minuteKeyOf(value) {
  if (!value) {
    return '';
  }
  return String(value).replace('T', ' ').slice(0, 16);
}

/**
 * 把原始消息列表转换为页面展示单元（与 App 端 groupChatMessagesForDisplay 规则一致）：
 * 同一发送方、同一自然分钟、在原列表中连续出现的图片消息合并为一个展示单元，
 * 其它消息各自独立成单元。合并后聊天里多张图片只占一个气泡、一个时间标签。
 * 返回的每个单元：{ key, messages, urls }，key 取组内首条消息 id 保证列表项稳定复用；
 * urls 为过滤空地址后的图片列表，供九宫格与大图画廊按同一顺序展示。
 * @param {Array<object>} list 时间正序的原始消息
 * @returns {Array<{key: string, messages: Array<object>, urls: Array<string>}>} 展示单元
 */
function buildDisplayItems(list) {
  const items = [];
  let currentImages = null;

  for (const msg of list) {
    const isImage = msg.msg_type === 'image' && !!msg.created_at;
    if (isImage && currentImages) {
      const last = currentImages.messages[currentImages.messages.length - 1];
      if (
        last.sender_type === msg.sender_type &&
        last.sender_id === msg.sender_id &&
        minuteKeyOf(last.created_at) === minuteKeyOf(msg.created_at)
      ) {
        // 同一分钟、同一发送方且原列表连续：并入当前图片组
        currentImages.messages.push(msg);
        continue;
      }
    }

    // 不能并入：结束当前图片组，本条消息独立成组
    currentImages = null;
    const item = {
      // 用组内首条消息 id 作稳定 key，后续同组图片进来时 key 不变、DOM 可复用
      key: `msg-${msg.id}`,
      messages: [msg],
      urls: [],
    };
    items.push(item);
    if (isImage) {
      currentImages = item;
    }
  }

  // 每个展示单元的预览地址在末尾统一生成，保证分组增长后 urls 始终是最新顺序
  for (const item of items) {
    // 归一化历史 MinIO 明文地址，避免 HTTPS 后台里的图片被浏览器按混合内容拦截
    item.urls = resolveAssetUrlList(item.messages.map((msg) => msg.image_url));
  }
  return items;
}

/** 展示单元首条消息：决定发送方、气泡类型与业务内容 */
function firstMsg(item) {
  return item.messages[0];
}

/** 展示单元最后一条消息：决定时间标签与已读状态（与 App 取组内最后一条一致） */
function lastMsg(item) {
  return item.messages[item.messages.length - 1];
}

/** 是否为「同分钟连续图片」合并组（单张图片仍走原有单图气泡） */
function isGroup(item) {
  return item.messages.length > 1;
}

/**
 * 语音时长展示：后端返回秒数（1~60），追加角标符号便于识别。
 * 老消息或字段缺失时按 0 秒兜底，不抛异常。
 * @param {number|string|null} value 语音时长秒数
 * @returns {string} 展示文本，如 8″
 */
function formatVoiceDuration(value) {
  const seconds = Number(value) || 0;
  return `${seconds}″`;
}

/**
 * 格式化完整时间为“YYYY-MM-DD HH:mm:ss”。
 * @param {string} value 后端 ISO 时间字符串
 * @returns {string} 展示文本
 */
function formatDateTime(value) {
  if (!value) {
    return '-';
  }
  return String(value).replace('T', ' ').slice(0, 19);
}

/**
 * 会话列表时间简写：今天显示 HH:mm，非今天显示 MM-DD。
 * @param {string} value 后端 ISO 时间字符串
 * @returns {string} 展示文本
 */
function formatConvTime(value) {
  if (!value) {
    return '';
  }
  const text = String(value).replace('T', ' ');
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
  if (text.slice(0, 10) === today) {
    return text.slice(11, 16);
  }
  return text.slice(5, 10);
}

// ---------------- 数据加载 ----------------

/**
 * 拉取全部客服会话列表。
 */
async function loadConversations() {
  loadingConversations.value = true;
  try {
    const list = await listConversations();
    conversations.value = list;
    // 同步更新全局未读总量（侧边栏角标与页面会话列表保持一致）
    customerServiceStore.syncFromConversations(list);
    // 当前选中会话同步最新数据（例如未读数、状态、最后一条消息）
    if (activeId.value) {
      const latest = list.find((item) => item.id === activeId.value);
      if (latest) {
        activeConversation.value = latest;
      }
    }
  } finally {
    loadingConversations.value = false;
  }
}

/**
 * 选中一个会话：加载历史消息、标记已读并加载用户最近订单。
 * @param {object} conv 会话对象
 */
async function selectConversation(conv) {
  if (activeId.value === conv.id) {
    return;
  }
  activeConversation.value = conv;
  messages.value = [];
  hasMoreMessages.value = false;
  userOrders.value = [];
  orderDialogVisible.value = false;
  await loadMessages(conv.id);
  // 标记已读失败不阻塞聊天，仅由拦截器提示
  markReadIfActive(conv.id);
  loadUserOrders(conv.user_id);
}

/**
 * 加载指定会话的最新一页历史消息并滚动到底部。
 * @param {number} conversationId 会话 id
 */
async function loadMessages(conversationId) {
  loadingMessages.value = true;
  try {
    const page = await listConversationMessages(conversationId, null, 30);
    // 防并发：加载期间用户可能已切换到其它会话
    if (activeId.value !== conversationId) {
      return;
    }
    messages.value = page.items;
    hasMoreMessages.value = page.has_more;
    scrollToBottom();
  } finally {
    loadingMessages.value = false;
  }
}

/**
 * 加载更早的历史消息并保持当前滚动位置。
 */
async function loadOlderMessages() {
  if (!activeId.value || loadingMoreMessages.value || messages.value.length === 0) {
    return;
  }
  const conversationId = activeId.value;
  loadingMoreMessages.value = true;
  try {
    const oldest = messages.value[0];
    const page = await listConversationMessages(conversationId, oldest.id, 30);
    if (activeId.value !== conversationId) {
      return;
    }
    const existingIds = new Set(messages.value.map((item) => item.id));
    const older = page.items.filter((item) => !existingIds.has(item.id));
    const el = messageListRef.value;
    const oldHeight = el?.scrollHeight ?? 0;
    messages.value = [...older, ...messages.value];
    hasMoreMessages.value = page.has_more;
    // 插入更早消息后补偿滚动偏移，避免界面跳到顶部
    await nextTick();
    if (el) {
      el.scrollTop = el.scrollHeight - oldHeight;
    }
  } finally {
    loadingMoreMessages.value = false;
  }
}

/**
 * 加载指定用户的最近订单（右侧订单侧栏与订单卡片弹窗共用）。
 * @param {number} userId 用户 id
 */
async function loadUserOrders(userId) {
  loadingOrders.value = true;
  try {
    userOrders.value = await listUserOrders(userId, 10);
  } finally {
    loadingOrders.value = false;
  }
}

/**
 * 当前会话匹配时调用管理员已读接口，并本地清空未读角标。
 * @param {number} conversationId 会话 id
 */
async function markReadIfActive(conversationId) {
  if (activeId.value !== conversationId) {
    return;
  }
  try {
    const updated = await markConversationRead(conversationId);
    updateConversationLocal(updated);
  } catch (error) {
    // 错误提示已由请求拦截器统一弹出，这里不额外处理
  }
}

// ---------------- 消息发送 ----------------

/**
 * 把新消息按 id 去重写入当前会话消息列表。
 * @param {object} msg 消息对象
 */
function upsertMessage(msg) {
  if (!msg || (activeId.value && msg.conversation_id !== activeId.value)) {
    return;
  }
  const index = messages.value.findIndex((item) => item.id === msg.id);
  if (index >= 0) {
    messages.value.splice(index, 1, msg);
  } else {
    messages.value.push(msg);
  }
}

/**
 * 发送文本消息。
 */
async function sendText() {
  const text = draft.value.trim();
  if (!text) {
    ElMessage.warning('请输入回复内容');
    return;
  }
  if (!activeId.value || sending.value) {
    return;
  }
  const conversationId = activeId.value;
  sending.value = true;
  try {
    const msg = await sendConversationMessage(conversationId, {
      msg_type: 'text',
      content: text,
      client_msg_id: createClientMsgId(),
    });
    if (activeId.value === conversationId) {
      draft.value = '';
      upsertMessage(msg);
      scrollToBottom();
    }
  } finally {
    sending.value = false;
  }
}

/**
 * 发送图片消息：先上传图片拿到 URL，再发 image 类型消息。
 * @param {File} file 图片文件
 */
async function sendImageFile(file) {
  if (!file || !activeId.value || uploading.value) {
    return;
  }
  if (!file.type || !file.type.startsWith('image/')) {
    ElMessage.warning('只支持发送图片文件');
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    ElMessage.warning('图片大小不能超过 5MB');
    return;
  }
  const conversationId = activeId.value;
  uploading.value = true;
  try {
    const { url } = await uploadChatImage(file);
    const msg = await sendConversationMessage(conversationId, {
      msg_type: 'image',
      image_url: url,
      client_msg_id: createClientMsgId(),
    });
    if (activeId.value === conversationId) {
      upsertMessage(msg);
      scrollToBottom();
    }
  } finally {
    uploading.value = false;
  }
}

/**
 * 发送订单卡片消息。
 * @param {object} order 订单对象
 */
async function sendOrderCard(order) {
  if (!activeId.value || !order) {
    return;
  }
  const conversationId = activeId.value;
  try {
    const msg = await sendConversationMessage(conversationId, {
      msg_type: 'order',
      order_id: order.id,
      client_msg_id: createClientMsgId(),
    });
    orderDialogVisible.value = false;
    if (activeId.value === conversationId) {
      upsertMessage(msg);
      scrollToBottom();
    }
  } catch (error) {
    // 错误提示已由请求拦截器统一弹出
  }
}

/**
 * 关闭或重新打开当前会话。
 */
async function toggleConversationStatus() {
  if (!activeId.value) {
    return;
  }
  const target = activeConversation.value.status === 'OPEN' ? 'CLOSED' : 'OPEN';
  try {
    const updated = await updateConversationStatus(activeId.value, target);
    updateConversationLocal(updated);
    ElMessage.success(target === 'CLOSED' ? '会话已关闭' : '会话已重新打开');
  } catch (error) {
    // 错误提示已由请求拦截器统一弹出
  }
}

// ---------------- 交互辅助 ----------------

/**
 * 点击快捷回复：填入输入框并聚焦。
 * @param {string} text 快捷回复文案
 */
function applyQuickReply(text) {
  draft.value = text;
}

/**
 * 打开选择订单卡片弹窗；若订单还没加载则先拉取。
 */
function openOrderDialog() {
  if (!activeConversation.value) {
    return;
  }
  orderDialogVisible.value = true;
  if (userOrders.value.length === 0) {
    loadUserOrders(activeConversation.value.user_id);
  }
}

/**
 * 点击图片按钮触发隐藏的文件选择框。
 */
function chooseImage() {
  imageInputRef.value?.click();
}

/**
 * 文件选择变化后上传并发送图片，随后重置 input 允许重复选同一文件。
 * @param {Event} event change 事件
 */
async function handleImageChange(event) {
  const input = event.target;
  const file = input.files?.[0];
  input.value = '';
  if (file) {
    await sendImageFile(file);
  }
}

/**
 * 输入框快捷键：Ctrl/Cmd + Enter 发送消息。
 * @param {KeyboardEvent} event 键盘事件
 */
function handleComposerKeydown(event) {
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault();
    sendText();
  }
}

/**
 * 消息列表滚动到底部。
 */
function scrollToBottom() {
  nextTick(() => {
    const el = messageListRef.value;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  });
}

// ---------------- WebSocket 实时通信 ----------------

/**
 * 用事件里的最新会话数据更新本地列表与当前会话。
 * @param {object} conv 会话对象
 */
function updateConversationLocal(conv) {
  if (!conv) {
    return;
  }
  const index = conversations.value.findIndex((item) => item.id === conv.id);
  if (index >= 0) {
    conversations.value.splice(index, 1, conv);
  } else {
    conversations.value.unshift(conv);
  }
  // 按最近消息时间倒序重新排列
  conversations.value.sort((a, b) => {
    const ta = new Date(String(a.last_message_at).replace(' ', 'T')).getTime();
    const tb = new Date(String(b.last_message_at).replace(' ', 'T')).getTime();
    return (tb || 0) - (ta || 0);
  });
  if (activeId.value === conv.id) {
    activeConversation.value = conv;
  }
  // 会话未读数变化时同步更新全局未读总量角标（已读/状态变更/推送事件共用）
  customerServiceStore.updateFromConversation(conv);
}

/**
 * 处理服务端 WebSocket 推送事件。
 * @param {object} event 事件对象
 */
function handleSocketEvent(event) {
  if (!event || typeof event !== 'object') {
    return;
  }
  if (event.type === 'message') {
    updateConversationLocal(event.conversation);
    const msg = event.message;
    if (!msg) {
      return;
    }
    if (activeId.value === msg.conversation_id) {
      upsertMessage(msg);
      scrollToBottom();
      // 正在查看该会话时，收到的用户/系统消息立即标记已读
      if (msg.sender_type !== 'admin') {
        markReadIfActive(msg.conversation_id);
      }
    }
  } else if (event.type === 'conversation') {
    updateConversationLocal(event.conversation);
  }
}

// ---------------- 页面生命周期 ----------------

onMounted(() => {
  // 订阅全局客服 WebSocket 事件：连接与自动重连由 Store 统一负责
  unsubscribeSocket = customerServiceStore.subscribe(handleSocketEvent);
  loadConversations();
});

onBeforeUnmount(() => {
  // 离开工作台只取消页面事件订阅，全局连接继续为侧边栏未读角标服务
  if (unsubscribeSocket) {
    unsubscribeSocket();
    unsubscribeSocket = null;
  }
});
</script>

<style scoped>
.cs-page {
  display: flex;
  gap: 12px;
  height: calc(100vh - 100px);
  min-height: 520px;
}

.cs-panel {
  background-color: #fff;
  border-radius: 10px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.cs-left {
  width: 290px;
  flex-shrink: 0;
}

.cs-center {
  flex: 1;
  min-width: 0;
}

.cs-right {
  width: 280px;
  flex-shrink: 0;
}

.panel-header {
  height: 52px;
  padding: 0 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid #ebeef5;
  flex-shrink: 0;
}

.panel-title {
  font-size: 15px;
  font-weight: 600;
  color: #1d2129;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.conv-list {
  flex: 1;
  overflow-y: auto;
}

.conv-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  cursor: pointer;
  border-bottom: 1px solid #f5f7fa;
  transition: background-color 0.15s;
}

.conv-item:hover {
  background-color: #f5fbf8;
}

.conv-item.active {
  background-color: #e8f8f1;
}

.conv-avatar {
  flex-shrink: 0;
  background-color: #00b578;
  color: #fff;
}

.conv-main {
  flex: 1;
  min-width: 0;
}

.conv-top,
.conv-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.conv-top {
  margin-bottom: 4px;
}

.conv-name {
  font-size: 14px;
  font-weight: 600;
  color: #1d2129;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.conv-time {
  font-size: 11px;
  color: #a8abb2;
  flex-shrink: 0;
}

.conv-preview {
  font-size: 12px;
  color: #86909c;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.unread-badge {
  flex-shrink: 0;
}

.chat-header {
  height: 56px;
  padding: 0 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid #ebeef5;
  flex-shrink: 0;
  gap: 10px;
}

.chat-user {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.chat-name {
  font-size: 15px;
  font-weight: 600;
  color: #1d2129;
}

.chat-phone {
  font-size: 12px;
  color: #86909c;
}

.closed-tip {
  font-size: 12px;
  color: #a8abb2;
}

.message-list {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
  background-color: #f5f7fa;
}

.load-more-row {
  text-align: center;
  margin-bottom: 10px;
}

.msg-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-bottom: 14px;
}

.msg-row.user {
  justify-content: flex-start;
}

.msg-row.admin {
  justify-content: flex-end;
}

.msg-row.system {
  justify-content: center;
}

.msg-avatar {
  flex-shrink: 0;
  background-color: #00b578;
  color: #fff;
  font-size: 12px;
}

.admin-avatar {
  background-color: #1677ff;
}

.msg-body {
  max-width: 68%;
  display: flex;
  flex-direction: column;
  /* 气泡按自身内容宽度收缩，避免短文本被下方较长的时间/已读文案撑宽 */
  align-items: flex-start;
}

.msg-row.admin .msg-body {
  align-items: flex-end;
}

.msg-bubble {
  padding: 9px 12px;
  border-radius: 10px;
  font-size: 14px;
  line-height: 1.6;
  color: #1d2129;
  word-break: break-word;
  white-space: pre-wrap;
}

.msg-bubble.user {
  background-color: #fff;
  border: 1px solid #ebeef5;
}

.msg-bubble.admin {
  background-color: #00b578;
  color: #fff;
}

.msg-bubble.image {
  padding: 4px;
  background-color: #fff;
  border: 1px solid #ebeef5;
}

.msg-bubble.order {
  padding: 0;
  background-color: #fff;
  border: 1px solid #ebeef5;
  white-space: normal;
}

/* 语音气泡：白底 + 原生 audio 控件，宽度按内容收缩，用户/客服消息保持一致 */
.msg-bubble.voice {
  padding: 6px 10px;
  background-color: #fff;
  border: 1px solid #ebeef5;
  white-space: normal;
}

.voice-bubble {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 180px;
  color: #1d2129;
  font-size: 13px;
}

.voice-player {
  width: 165px;
  height: 32px;
}

.voice-duration {
  flex-shrink: 0;
  color: #86909c;
  font-size: 12px;
}

/* 聊天图片：外层不设固定宽高，最大宽度 250px，高度随原图比例自动放大 */
.chat-image {
  display: inline-block;
  max-width: 250px;
  border-radius: 8px;
  cursor: pointer;
  vertical-align: top;
}

/* 覆盖 Element Plus 默认的 100% 拉伸，改为按原图比例展示，宽度上限 250px、高度等比自适应 */
.chat-image :deep(.el-image__inner) {
  display: block;
  width: auto;
  height: auto;
  max-width: 250px;
  object-fit: contain;
}

/* 同分钟连续图片合并组的九宫格：三列等宽方形缩略图，与 App 端展示规则一致 */
.chat-image-grid {
  display: grid;
  grid-template-columns: repeat(3, 76px);
  gap: 3px;
}

.grid-thumb-wrap {
  position: relative;
  width: 76px;
  height: 76px;
}

.grid-thumb {
  width: 76px;
  height: 76px;
  border-radius: 4px;
  cursor: pointer;
}

/* 缩略图统一按方形裁切填满，避免长图把格子撑高 */
.grid-thumb :deep(.el-image__inner) {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

/* 超过 9 张时最后一张叠加「+N」蒙层，点击仍从该张进入大图画廊 */
.grid-more {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  background-color: rgba(0, 0, 0, 0.5);
  color: #fff;
  font-size: 18px;
  font-weight: 600;
  pointer-events: none;
}

.order-card {
  width: 250px;
  padding: 10px 12px;
}

.order-card-head,
.order-card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.order-card-head {
  margin-bottom: 8px;
}

.order-card-foot {
  border-top: 1px solid #f2f3f5;
  padding-top: 8px;
  font-size: 12px;
  color: #606266;
}

.order-card-foot strong {
  color: #00b578;
  font-size: 14px;
}

.order-no {
  font-size: 13px;
  font-weight: 600;
  color: #1d2129;
}

.order-items {
  font-size: 12px;
  color: #606266;
  margin-bottom: 8px;
}

.order-line {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  line-height: 1.7;
}

.order-address {
  margin-top: 6px;
  font-size: 11px;
  color: #86909c;
  line-height: 1.5;
  word-break: break-all;
}

.system-msg {
  font-size: 12px;
  color: #86909c;
  background-color: #eceff3;
  border-radius: 999px;
  padding: 4px 12px;
  text-align: center;
}

.msg-meta {
  margin-top: 4px;
  font-size: 11px;
  color: #a8abb2;
}

.chat-placeholder,
.side-placeholder {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.composer {
  border-top: 1px solid #ebeef5;
  padding: 10px 14px 12px;
  background-color: #fff;
  flex-shrink: 0;
}

.quick-replies {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 8px;
}

.quick-label {
  font-size: 12px;
  color: #86909c;
}

.quick-tag {
  cursor: pointer;
}

.composer-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.composer-tools {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.composer-tools .el-button + .el-button {
  margin-left: 0;
}

.hidden-file {
  display: none;
}

.composer-row .el-textarea {
  flex: 1;
}

.send-btn {
  height: 54px;
  padding: 0 20px;
}

.side-section {
  padding: 14px;
}

.side-section + .side-section {
  border-top: 1px solid #ebeef5;
}

.orders-section {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.side-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 14px;
  font-weight: 600;
  color: #1d2129;
  margin-bottom: 10px;
}

.user-card {
  display: flex;
  align-items: center;
  gap: 12px;
}

.user-card-info {
  min-width: 0;
}

.user-card-name {
  font-size: 14px;
  font-weight: 600;
  color: #1d2129;
}

.user-card-phone {
  font-size: 12px;
  color: #606266;
  margin-top: 2px;
}

.user-card-id {
  font-size: 11px;
  color: #a8abb2;
  margin-top: 2px;
}

.side-orders {
  flex: 1;
  overflow-y: auto;
}

.side-order {
  border: 1px solid #ebeef5;
  border-radius: 8px;
  padding: 9px 10px;
  margin-bottom: 8px;
}

.side-order-head,
.side-order-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.side-order-items {
  margin: 6px 0;
  display: flex;
  flex-wrap: wrap;
  gap: 4px 8px;
}

.side-order-item {
  font-size: 12px;
  color: #606266;
}

.side-order-foot {
  font-size: 12px;
  color: #86909c;
}

.side-order-foot strong {
  color: #00b578;
}

.dialog-order {
  border: 1px solid #ebeef5;
  border-radius: 8px;
  padding: 10px 12px;
  margin-bottom: 10px;
  cursor: pointer;
  transition: border-color 0.15s;
}

.dialog-order:hover {
  border-color: #00b578;
  background-color: #f5fbf8;
}

.muted {
  color: #86909c;
  font-size: 12px;
}
</style>
