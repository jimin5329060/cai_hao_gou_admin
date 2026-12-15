// axios 实例封装
// 统一处理：接口前缀、鉴权头、错误提示、401 登录失效跳转。
// 业务模块只写相对路径（如 /auth/login），不重复处理这些公共逻辑。
import axios from 'axios';
import { ElMessage } from 'element-plus';
import { getToken, clearAuth } from '../utils/authStorage';

// 创建 axios 实例
// baseURL 用相对路径 /api/v1：开发环境由 Vite 代理转发到后端（见 vite.config.js），
// 生产环境由 Nginx 等把 /api 转发到 FastAPI，前端无需关心真实主机。
const request = axios.create({
  baseURL: '/api/v1',
  // 请求超时时间（毫秒）：图片上传等慢请求会单独放宽或沿用该值
  timeout: 15000,
});

// 请求拦截器：每个请求自动带上 Authorization: Bearer <token>
request.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

/**
 * 从 FastAPI 的错误响应体中提取可读提示。
 * 兼容两种格式：
 * - 业务异常：{ detail: "手机号或密码错误" }
 * - 参数校验：{ detail: [{ msg: "字段必填", ... }] }
 * @param {object|undefined} data 响应体
 * @returns {string} 中文提示，提取不到时返回空串
 */
function extractErrorMessage(data) {
  if (!data || typeof data !== 'object') {
    return '';
  }
  const detail = data.detail;
  if (typeof detail === 'string' && detail) {
    return detail;
  }
  if (Array.isArray(detail) && detail.length > 0 && detail[0]?.msg) {
    return String(detail[0].msg);
  }
  return '';
}

// 响应拦截器：成功直接返回 data；失败统一弹提示并 reject
request.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const status = error.response?.status;
    let message = extractErrorMessage(error.response?.data);

    if (!message) {
      if (error.code === 'ECONNABORTED') {
        message = '请求超时，请稍后重试';
      } else if (!error.response) {
        message = '无法连接服务器，请确认后端服务可访问';
      } else if (status === 403) {
        message = '无权限执行该操作（需要管理员账号）';
      } else {
        message = `请求失败（${status ?? '未知错误'}）`;
      }
    }

    // 401：登录失效，清理本地登录态并回登录页
    if (status === 401) {
      clearAuth();
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }

    // 统一弹出中文错误提示，业务层只需 catch 终止后续流程即可
    ElMessage.error(message);
    return Promise.reject(new Error(message));
  }
);

export default request;
