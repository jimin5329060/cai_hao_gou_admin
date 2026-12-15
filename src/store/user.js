// 管理员登录态 Store（Pinia）
// 负责：保存 token 与管理员信息、登录流程、退出登录。
// token/用户信息同时写入 localStorage（见 utils/authStorage.js），刷新页面不丢登录态。
import { defineStore } from 'pinia';
import { login as loginApi, getMe } from '../api/auth';
import {
  getToken,
  setToken,
  getStoredUser,
  setStoredUser,
  clearAuth,
} from '../utils/authStorage';

export const useUserStore = defineStore('user', {
  // 初始状态：从 localStorage 恢复，避免刷新后需重新登录
  state: () => ({
    // 当前登录 token
    token: getToken(),
    // 当前管理员信息（含 role），null 表示未登录
    user: getStoredUser(),
  }),

  getters: {
    // 是否已登录
    isLoggedIn: (state) => Boolean(state.token),
    // 界面展示名：优先昵称，否则手机号
    displayName: (state) => state.user?.nickname || state.user?.phone || '管理员',
  },

  actions: {
    /**
     * 管理员登录。
     * 流程：登录拿 token → 保存 token → 拉取用户信息 → 校验 role === 'admin'。
     * 若非管理员，会清掉登录态并抛出错误（由页面弹提示）。
     * @param {string} phone 手机号
     * @param {string} password 密码
     * @returns {Promise<void>} 登录成功无返回值；失败抛出带中文消息的 Error
     */
    async login(phone, password) {
      const data = await loginApi(phone, password);
      const token = data.access_token;
      // 先存 token，后面的 /auth/me 请求拦截器才能带上
      setToken(token);
      this.token = token;

      try {
        const user = await getMe();
        // 管理端只允许管理员登录，普通用户账号拒绝进入
        if (user.role !== 'admin') {
          clearAuth();
          this.token = '';
          this.user = null;
          throw new Error('该账号不是管理员，无法登录管理后台');
        }
        this.user = user;
        setStoredUser(user);
      } catch (error) {
        // 拉取用户信息失败（如 token 无效）：清理半登录状态后继续抛出
        clearAuth();
        this.token = '';
        this.user = null;
        throw error;
      }
    },

    /**
     * 退出登录：清空本地与 Store 中的登录态。
     * 页面跳转由调用方负责（跳回 /login）。
     */
    logout() {
      clearAuth();
      this.token = '';
      this.user = null;
    },
  },
});
