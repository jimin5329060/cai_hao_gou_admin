import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';

// Vite 构建配置
// - 使用 @vitejs/plugin-vue 编译 .vue 单文件组件
// - 开发服务器把 /api 代理到 FastAPI 后端，避免浏览器跨域
// - 代理目标可通过环境变量 VITE_API_TARGET 覆盖，默认指向备案域名下的 dev 实例
export default defineConfig(({ mode }) => {
  // 读取 .env 文件中的环境变量（第三个参数为空字符串表示读取全部前缀）
  const env = loadEnv(mode, process.cwd(), '');
  // 后端目标地址：优先用环境变量（shell 传入优先，其次 .env 文件），
  // 未配置时回退到备案域名 https://dev-api.jfyqlgc.cn（HTTPS 443 → nginx → 127.0.0.1:8003）。
  // ICP 备案完成后不再用公网 IP 明文直连；本地需连其它后端时用 VITE_API_TARGET 覆盖。
  const apiTarget =
    process.env.VITE_API_TARGET ||
    env.VITE_API_TARGET ||
    'https://dev-api.jfyqlgc.cn';

  return {
    // 插件列表：Vue 单文件组件支持
    plugins: [vue()],

    // 开发服务器配置
    server: {
      // 监听所有网卡，便于局域网访问调试
      host: '0.0.0.0',
      // 固定端口，方便记住管理端地址
      port: 5173,
      // 代理规则：把以 /api 开头的请求转发到后端
      proxy: {
        '/api': {
          target: apiTarget,
          // 开启跨域，代理层不阻止跨域请求
          changeOrigin: true,
          // 同时代理客服 WebSocket（/api/v1/ws/customer-service）升级请求
          ws: true,
        },
      },
    },
  };
});
