// 管理端客服即时通信接口模块
// 对应后端 /api/v1/customer-service/* 与 /api/v1/admin/customer-service/*。
// 登录 token 由 request 拦截器统一附带，本文件只负责发请求与返回数据。
import request from './request';

/**
 * 领取客服 WebSocket 短时连接票据（60 秒有效）。
 * @returns {Promise<{ticket: string}>} 短时票据
 */
export function getWsTicket() {
  return request.post('/customer-service/ws-ticket');
}

/**
 * 获取全部用户客服会话列表（管理员可查看所有用户记录）。
 * @returns {Promise<Array<object>>} 按最近消息时间倒序的会话数组
 */
export function listConversations() {
  return request.get('/admin/customer-service/conversations');
}

/**
 * 分页获取指定会话的历史消息（时间正序）。
 * @param {number} conversationId 会话 id
 * @param {number|null} beforeId 可选游标，只取 id 小于该值的更早消息
 * @param {number} limit 每页条数，默认 20
 * @returns {Promise<{items: Array<object>, has_more: boolean}>} 消息分页结果
 */
export function listConversationMessages(conversationId, beforeId = null, limit = 20) {
  const params = { limit };
  if (beforeId) {
    params.before_id = beforeId;
  }
  return request.get(`/admin/customer-service/conversations/${conversationId}/messages`, {
    params,
  });
}

/**
 * 管理员向指定会话发送消息。
 * @param {number} conversationId 会话 id
 * @param {object} payload 消息体：msg_type/content/image_url/voice_url/voice_duration/order_id/client_msg_id
 * @returns {Promise<object>} 新建或幂等命中的消息
 */
export function sendConversationMessage(conversationId, payload) {
  return request.post(`/admin/customer-service/conversations/${conversationId}/messages`, payload);
}

/**
 * 管理员标记指定会话已读。
 * @param {number} conversationId 会话 id
 * @returns {Promise<object>} 更新后的会话
 */
export function markConversationRead(conversationId) {
  return request.post(`/admin/customer-service/conversations/${conversationId}/read`);
}

/**
 * 关闭或重新打开会话。
 * @param {number} conversationId 会话 id
 * @param {'OPEN'|'CLOSED'} status 目标状态
 * @returns {Promise<object>} 更新后的会话
 */
export function updateConversationStatus(conversationId, status) {
  return request.patch(`/admin/customer-service/conversations/${conversationId}/status`, {
    status,
  });
}

/**
 * 获取指定用户最近订单（客服工作台右侧订单信息栏）。
 * @param {number} userId 用户 id
 * @param {number} limit 最多返回条数，默认 10
 * @returns {Promise<Array<object>>} 订单数组（含明细）
 */
export function listUserOrders(userId, limit = 10) {
  return request.get(`/admin/customer-service/users/${userId}/orders`, {
    params: { limit },
  });
}

/**
 * 上传聊天图片（管理员与用户共用上传接口）。
 * 不手动设置 Content-Type，让浏览器自动带 multipart 边界。
 * @param {File} file 图片文件
 * @returns {Promise<{url: string}>} 图片可访问地址
 */
export function uploadChatImage(file) {
  const formData = new FormData();
  formData.append('file', file);
  return request.post('/customer-service/upload', formData);
}
