// 静态资源地址归一化工具
// 背景：后端历史数据里保存的是 MinIO 明文地址 http://134.175.61.58:9000/changhaogou/...，
// 而线上管理端运行在 https://dev-api.jfyqlgc.cn/admin/ 的 HTTPS 页面中。浏览器会把 HTTPS 页面里
// 的 HTTP 图片/音频视为混合内容拦截（或自动升级到 https://134.175.61.58:9000 后 TLS 握手失败），
// 于是菜品图、客服聊天图片、头像与语音都加载不出来。
// 解决：Nginx 增加 /oss/ 同源 HTTPS 反代，后端新上传的资源改用 https://dev-api.jfyqlgc.cn/oss/...；
// 历史地址在渲染前统一转换成新地址，数据库里已有的数据无需刷库。

// 历史对象存储公开地址前缀（含桶名），兼容 http 与 https 两种写法，避免历史脏数据漏网
const LEGACY_OSS_PREFIX = /^https?:\/\/134\.175\.61\.58:9000\/changhaogou\//;

// 线上同源 HTTPS 代理前缀，对应 Nginx 的 location /oss/ -> http://127.0.0.1:9000/changhaogou/
// 使用绝对地址而非相对路径 /oss/：本地 5173 开发服没有该代理，绝对地址在本地调试同样能加载
const PUBLIC_OSS_PREFIX = 'https://dev-api.jfyqlgc.cn/oss/';

/**
 * 把后端返回的静态资源地址转换成浏览器可安全加载的 HTTPS 地址。
 * 只替换历史 MinIO 前缀；相对路径、data:/blob: 临时地址、以及已是新域名的地址保持原样，
 * 因此新旧数据、上传接口返回的新地址都能直接传入。
 * @param {string|null|undefined} value 后端返回的资源地址
 * @returns {string|null|undefined} 归一化后的地址，空值原样返回便于模板做 v-if 判断
 */
export function resolveAssetUrl(value) {
  // 空值直接返回：模板里还会用 || undefined 传给 el-avatar，避免变成字符串 "null"
  if (value === null || value === undefined) {
    return value;
  }
  const url = String(value).trim();
  if (!url) {
    return url;
  }
  return url.replace(LEGACY_OSS_PREFIX, PUBLIC_OSS_PREFIX);
}

/**
 * 批量归一化资源地址列表，并过滤空地址（用于客服图片九宫格与大图预览）。
 * @param {Array<string|null|undefined>} list 原始地址列表
 * @returns {Array<string>} 归一化且非空的地址列表
 */
export function resolveAssetUrlList(list) {
  if (!Array.isArray(list)) {
    return [];
  }
  return list
    .map((item) => resolveAssetUrl(item))
    .filter((url) => typeof url === 'string' && url.length > 0);
}
