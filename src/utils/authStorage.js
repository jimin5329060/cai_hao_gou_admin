// 登录态本地存储工具
// 把 token 与管理员信息统一存到 localStorage，供请求拦截器与 Pinia 共享。
// 单独抽成模块，避免 request.js 与 store/user.js 相互 import 造成循环依赖。

// localStorage 键名：登录 token
const TOKEN_KEY = 'caihaogou_admin_token';
// localStorage 键名：管理员信息 JSON
const USER_KEY = 'caihaogou_admin_user';

/**
 * 读取本地保存的登录 token。
 * @returns {string} token 字符串，不存在时返回空串
 */
export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

/**
 * 保存登录 token。
 * @param {string} token 后端返回的 JWT
 */
export function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

/**
 * 读取本地缓存的管理员信息。
 * @returns {object|null} 解析成功返回用户对象，不存在或损坏返回 null
 */
export function getStoredUser() {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw);
  } catch (error) {
    // 缓存损坏时丢弃，避免页面一直报解析错误
    localStorage.removeItem(USER_KEY);
    return null;
  }
}

/**
 * 保存管理员信息到本地。
 * @param {object} user 后端 /auth/me 返回的用户对象
 */
export function setStoredUser(user) {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

/**
 * 清空本地登录态（token + 用户信息）。
 * 退出登录或接口返回 401 时调用。
 */
export function clearAuth() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}
