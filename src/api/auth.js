// 认证接口模块
// 对应后端 /api/v1/auth/*，只负责发请求并返回数据（错误由 request 拦截器统一处理）。
import request from './request';

/**
 * 管理员登录。
 * @param {string} phone 手机号
 * @param {string} password 密码
 * @returns {Promise<{access_token: string, token_type: string}>} 登录成功后的 token
 */
export function login(phone, password) {
  return request.post('/auth/login', { phone, password });
}

/**
 * 获取当前登录用户信息。
 * 用于校验 token 是否有效，以及确认是否为管理员角色。
 * @returns {Promise<{id: number, phone: string, nickname: string|null, role: string}>} 用户信息
 */
export function getMe() {
  return request.get('/auth/me');
}
