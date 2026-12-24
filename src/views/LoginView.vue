<!--
  管理员登录页
  手机号 + 密码登录；登录成功后后端会校验 role=admin，非管理员会被拒绝。
  支持「记住密码」：勾选并登录成功后保存账号密码，下次打开自动回填。
  登录成功跳到菜品管理页。
-->
<template>
  <div class="login-page">
    <el-card class="login-card" shadow="always">
      <div class="login-header">
        <div class="logo-dot"></div>
        <div>
          <div class="title">菜好记 · 管理后台</div>
          <div class="subtitle">请使用管理员账号登录</div>
        </div>
      </div>

      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        label-position="top"
        autocomplete="off"
        @submit.prevent="handleSubmit"
      >
        <el-form-item label="手机号" prop="phone">
          <el-input
            v-model="form.phone"
            name="admin-phone"
            autocomplete="off"
            placeholder="请输入管理员手机号"
            maxlength="11"
            clearable
          />
        </el-form-item>
        <el-form-item label="密码" prop="password">
          <el-input
            v-model="form.password"
            name="admin-password"
            autocomplete="new-password"
            type="password"
            placeholder="请输入密码"
            show-password
            @keyup.enter="handleSubmit"
          />
        </el-form-item>

        <!-- 记住密码：打开页面时若本地有记录会自动勾选并回填上方账号密码 -->
        <div class="remember-row">
          <el-checkbox v-model="form.remember" @change="handleRememberChange">
            记住密码
          </el-checkbox>
        </div>

        <el-button
          type="primary"
          class="login-btn"
          :loading="submitting"
          @click="handleSubmit"
        >
          登录
        </el-button>
      </el-form>
    </el-card>
  </div>
</template>

<script setup>
import { reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { useUserStore } from '../store/user';
import {
  loadRememberedCredential,
  saveRememberedCredential,
  clearRememberedCredential,
} from '../utils/credentialStorage';

const router = useRouter();
const userStore = useUserStore();

// 页面打开时先读取本地记住的账号密码，用于初始化表单并自动勾选
const remembered = loadRememberedCredential();

// 表单引用
const formRef = ref(null);
// 提交中状态：按钮 loading + 防重复提交
const submitting = ref(false);

// 登录表单数据
const form = reactive({
  phone: remembered?.phone ?? '',
  password: remembered?.password ?? '',
  // 本地存在有效的记住记录时默认勾选，否则不勾选
  remember: Boolean(remembered),
});

// 校验规则：手机号 11 位、密码至少 6 位（与后端注册规则保持一致）
const rules = {
  phone: [
    { required: true, message: '请输入手机号', trigger: 'blur' },
    {
      pattern: /^1\d{10}$/,
      message: '请输入正确的 11 位手机号',
      trigger: 'blur',
    },
  ],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 6, message: '密码至少 6 位', trigger: 'blur' },
  ],
};

/**
 * 「记住密码」勾选状态变化。
 * 取消勾选时立即清除本地保存的账号密码；
 * 否则用户取消勾选后未提交登录就刷新/关闭页面，旧记录仍会在下次被回填。
 * @param {boolean} checked 当前是否勾选
 */
function handleRememberChange(checked) {
  if (!checked) {
    clearRememberedCredential();
  }
}

/**
 * 提交登录。
 * 校验表单 → 调 store.login（含管理员角色校验）→ 成功跳菜品管理页。
 */
async function handleSubmit() {
  if (!formRef.value) {
    return;
  }
  const valid = await formRef.value.validate().catch(() => false);
  if (!valid || submitting.value) {
    return;
  }
  submitting.value = true;
  try {
    const phone = form.phone.trim();
    await userStore.login(phone, form.password);
    // 仅在登录成功后处理记住密码：勾选则保存，未勾选则清除旧记录
    if (form.remember) {
      saveRememberedCredential(phone, form.password);
    } else {
      // 未勾选「记住密码」：清除本地记录并立即清空表单内容，
      // 避免退出后重新登录时输入框仍残留本次填写的账号密码
      clearRememberedCredential();
      form.phone = '';
      form.password = '';
      form.remember = false;
    }
    ElMessage.success('登录成功');
    router.push('/dishes');
  } catch (error) {
    // 错误提示已由 request 拦截器弹出；这里仅处理角色不符等本地抛出的消息
    if (error?.message && !error.message.includes('请求')) {
      ElMessage.error(error.message);
    }
  } finally {
    submitting.value = false;
  }
}
</script>

<style scoped>
.login-page {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #e6f9f1 0%, #f5f7fa 60%);
}

.login-card {
  width: 380px;
  border-radius: 12px;
}

.login-header {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 24px;
}

.logo-dot {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background-color: #00b578;
}

.title {
  font-size: 20px;
  font-weight: 700;
  color: #1d2129;
}

.subtitle {
  margin-top: 4px;
  font-size: 13px;
  color: #86909c;
}

.remember-row {
  margin: -6px 0 14px;
  display: flex;
  align-items: center;
}

.login-btn {
  width: 100%;
  margin-top: 0;
}
</style>
