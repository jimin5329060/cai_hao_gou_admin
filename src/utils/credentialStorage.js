// 「记住密码」本地存储工具
// 登录页勾选「记住密码」且登录成功后，把管理员手机号与密码保存在浏览器
// localStorage，下次打开登录页自动回填；未勾选并登录成功时清除旧记录。
//
// 安全说明：localStorage 属于浏览器本地存储，这里仅做 Base64 编码混淆
// （避免明文直接暴露在开发者工具中），并非真正加密；
// 当前仅用于内部管理后台 / 测试阶段，若后续有更高安全要求，
// 应改为服务端下发的短时凭证或接入专门的加密方案。

// localStorage 键名：记住的登录账号信息
const REMEMBER_KEY = 'caihaogou_admin_remember_login';

/**
 * 把字符串编码为可安全存入 localStorage 的 Base64（兼容中文密码）。
 * @param {string} text 原始字符串
 * @returns {string} Base64 字符串
 */
function encodeText(text) {
  // 先把 UTF-8 字符转成 %XX，再还原为单字节字符串，避免 btoa 遇到非 Latin1 字符报错
  const bytes = encodeURIComponent(text).replace(/%([0-9A-F]{2})/g, (_, hex) =>
    String.fromCharCode(parseInt(hex, 16))
  );
  return btoa(bytes);
}

/**
 * 解码 encodeText 生成的 Base64 字符串。
 * @param {string} encoded Base64 字符串
 * @returns {string} 原始字符串
 */
function decodeText(encoded) {
  const bytes = atob(encoded);
  let percentEncoded = '';
  for (let i = 0; i < bytes.length; i += 1) {
    // 逐字节还原为 %XX，再交给 decodeURIComponent 处理 UTF-8 中文
    percentEncoded += `%${bytes.charCodeAt(i).toString(16).padStart(2, '0')}`;
  }
  return decodeURIComponent(percentEncoded);
}

/**
 * 读取记住的登录账号信息。
 * @returns {{phone: string, password: string}|null} 存在且解析成功返回对象，否则 null
 */
export function loadRememberedCredential() {
  const raw = localStorage.getItem(REMEMBER_KEY);
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(decodeText(raw));
    const phone = typeof parsed?.phone === 'string' ? parsed.phone : '';
    const password = typeof parsed?.password === 'string' ? parsed.password : '';
    // 手机号和密码必须同时存在才算有效记录
    if (!phone || !password) {
      return null;
    }
    return { phone, password };
  } catch (error) {
    // 数据损坏（手工改坏 localStorage / 编码异常）时直接丢弃，避免登录页报错
    localStorage.removeItem(REMEMBER_KEY);
    return null;
  }
}

/**
 * 保存记住的登录账号信息（仅在勾选「记住密码」且登录成功时调用）。
 * @param {string} phone 手机号
 * @param {string} password 密码
 */
export function saveRememberedCredential(phone, password) {
  localStorage.setItem(
    REMEMBER_KEY,
    encodeText(JSON.stringify({ phone, password }))
  );
}

/**
 * 清除记住的登录账号信息（取消勾选「记住密码」且登录成功时调用）。
 */
export function clearRememberedCredential() {
  localStorage.removeItem(REMEMBER_KEY);
}
