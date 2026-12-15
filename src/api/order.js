// 管理端订单接口模块
// 对应后端 /api/v1/admin/orders/*（均需管理员 token，拦截器会自动附带）。
import request from './request';

/**
 * 获取订单列表（管理端，按创建时间倒序，含菜品明细）。
 * @param {string} [status] 可选状态筛选：PENDING/ACCEPTED/PREPARING/DELIVERING/COMPLETED/CANCELLED；不传或空串返回全部
 * @returns {Promise<Array<object>>} 订单数组
 */
export function listAdminOrders(status) {
  const params = status ? { status } : {};
  return request.get('/admin/orders', { params });
}

/**
 * 修改订单状态（后端按 6 态状态机校验，并通过 MQTT 通知下单用户）。
 * 取消订单（status=CANCELLED）时必须传 cancelReason，否则后端返回 400。
 * @param {number} id 订单 id
 * @param {string} status 目标状态
 * @param {string} [cancelReason] 取消/拒单原因；仅 status 为 CANCELLED 时需要，其余状态忽略
 * @returns {Promise<object>} 更新后的订单
 */
export function updateOrderStatus(id, status, cancelReason) {
  // 只有取消订单时才把原因放进请求体，避免普通状态流转带上无关字段
  const body = { status };
  if (status === 'CANCELLED') {
    body.cancel_reason = cancelReason;
  }
  return request.patch(`/admin/orders/${id}/status`, body);
}
